
const pool = require("../config/db");

// Build graph from PostgreSQL database
async function buildGraph() {
  const graph = {};

  const query = `
    SELECT
      r.id AS route_id,
      r.route_name,
      b.bus_id,
      b.bus_name,
      s.name_en AS stop_name,
      rs.stop_order
    FROM routes r
    JOIN buses b ON r.bus_id = b.bus_id
    JOIN route_stops rs ON r.id = rs.route_id
    JOIN stops s ON rs.stop_id = s.id
    ORDER BY r.id, rs.stop_order
  `;

  const result = await pool.query(query);
  const routesMap = {};

  result.rows.forEach((row) => {
    if (!routesMap[row.route_id]) {
      routesMap[row.route_id] = {
        routeId: row.route_id,
        route: row.route_name,
        busId: row.bus_id,
        bus: row.bus_name,
        stops: [],
      };
    }

    routesMap[row.route_id].stops.push(row.stop_name);
  });

  Object.values(routesMap).forEach((route) => {
    const stops = route.stops;

    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i];
      const to = stops[i + 1];

      if (!graph[from]) graph[from] = [];
      if (!graph[to]) graph[to] = [];

      const edge = {
        to,
        routeId: route.routeId,
        route: route.route,
        busId: route.busId,
        bus: route.bus,
        cost: 1,
      };

      graph[from].push(edge);

      graph[to].push({
        ...edge,
        to: from,
      });
    }
  });

  return graph;
}

// Find shortest path
function findShortestPath(graph, start, end) {
  if (!graph[start]) {
    return { message: "Start stop not found", path: [], legs: [] };
  }

  if (!graph[end]) {
    return { message: "End stop not found", path: [], legs: [] };
  }

  if (start === end) {
    return {
      totalStops: 0,
      totalTransfers: 0,
      path: [start],
      legs: [],
      buses: [],
    };
  }

  // STEP 1: Try each route independently
  const routeGroups = {};

  for (const [from, edges] of Object.entries(graph)) {
    for (const edge of edges) {
      if (!routeGroups[edge.routeId]) {
        routeGroups[edge.routeId] = {
          routeId: edge.routeId,
          route: edge.route,
          busId: edge.busId,
          bus: edge.bus,
          graph: {},
        };
      }

      const routeGraph = routeGroups[edge.routeId].graph;

      if (!routeGraph[from]) routeGraph[from] = [];
      routeGraph[from].push(edge.to);
    }
  }

  for (const route of Object.values(routeGroups)) {
    const routeGraph = route.graph;

    if (!routeGraph[start]) continue;

    const queue = [[start]];
    const visited = new Set([start]);
    let foundPath = null;

    while (queue.length > 0) {
      const path = queue.shift();
      const current = path[path.length - 1];

      if (current === end) {
        foundPath = path;
        break;
      }

      for (const next of routeGraph[current] || []) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push([...path, next]);
        }
      }
    }

    if (foundPath) {
      return {
        totalStops: foundPath.length - 1,
        totalTransfers: 0,
        path: foundPath,
        legs: [
          {
            routeId: route.routeId,
            busId: route.busId,
            bus: route.bus,
            route: route.route,
            from: start,
            to: end,
          },
        ],
        buses: [route.bus],
      };
    }
  }

  // STEP 2: If no single route works, search multiple routes
  const startKey = JSON.stringify([start, null]);

  const distances = new Map();
  const previous = new Map();
  const visited = new Set();

  distances.set(startKey, 0);

  const queue = [{
    key: startKey,
    stop: start,
    routeId: null,
    busId: null,
    distance: 0,
  }];

  let finalKey = null;

  while (queue.length > 0) {
    queue.sort((a, b) => a.distance - b.distance);

    const current = queue.shift();

    if (visited.has(current.key)) continue;
    visited.add(current.key);

    if (current.stop === end) {
      finalKey = current.key;
      break;
    }

    for (const edge of graph[current.stop] || []) {
      const transferPenalty =
        current.busId && current.busId !== edge.busId ? 5 : 0;

      const newDistance =
        current.distance + edge.cost + transferPenalty;

      const nextKey = JSON.stringify([edge.to, edge.routeId]);

      if (
        !distances.has(nextKey) ||
        newDistance < distances.get(nextKey)
      ) {
        distances.set(nextKey, newDistance);

        previous.set(nextKey, {
          previousKey: current.key,
          edge,
        });

        queue.push({
          key: nextKey,
          stop: edge.to,
          routeId: edge.routeId,
          busId: edge.busId,
          distance: newDistance,
        });
      }
    }
  }

  if (finalKey === null) {
    return { message: "No route found", path: [], legs: [] };
  }

  // STEP 3: Reconstruct path
  const selectedEdges = [];
  let currentKey = finalKey;

  while (currentKey !== startKey) {
    const record = previous.get(currentKey);

    if (!record) {
      return { message: "No route found", path: [], legs: [] };
    }

    selectedEdges.unshift(record.edge);
    currentKey = record.previousKey;
  }

  const path = [start];

  selectedEdges.forEach((edge) => {
    path.push(edge.to);
  });

  const legs = [];

  selectedEdges.forEach((edge, index) => {
    const from = path[index];
    const to = edge.to;

    const lastLeg = legs[legs.length - 1];

    if (lastLeg && lastLeg.routeId === edge.routeId) {
      lastLeg.to = to;
    } else {
      legs.push({
        routeId: edge.routeId,
        busId: edge.busId,
        bus: edge.bus,
        route: edge.route,
        from,
        to,
      });
    }
  });

  let totalTransfers = 0;

  for (let i = 1; i < legs.length; i++) {
    if (legs[i - 1].busId !== legs[i].busId) {
      totalTransfers++;
    }
  }

  return {
    totalStops: path.length - 1,
    totalTransfers,
    path,
    legs,
    buses: [...new Set(legs.map((leg) => leg.bus))],
  };
}

module.exports = {
  buildGraph,
  findShortestPath,
};
