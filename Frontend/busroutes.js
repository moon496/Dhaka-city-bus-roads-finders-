
const express = require("express");
const router = express.Router();

const pool = require("../config/db");

const {
  buildGraph,
  findShortestPath
} = require("../services/routeFinder");

// GET /api/buses
// Get all buses and their routes from PostgreSQL
router.get("/buses", async (req, res) => {
  try {
    const query = `
      SELECT
        b.bus_id,
        b.bus_name,
        b.source_name,
        r.id AS route_id,
        r.route_name,
        s.name_en AS stop_name,
        rs.stop_order
      FROM buses b
      LEFT JOIN routes r
        ON b.bus_id = r.bus_id
      LEFT JOIN route_stops rs
        ON r.id = rs.route_id
      LEFT JOIN stops s
        ON rs.stop_id = s.id
      ORDER BY b.bus_id, r.id, rs.stop_order;
    `;

    const result = await pool.query(query);

    const busesMap = new Map();

    for (const row of result.rows) {
      if (!busesMap.has(row.bus_id)) {
        busesMap.set(row.bus_id, {
          bus_id: row.bus_id,
          bus_name: row.bus_name,
          source_name: row.source_name,
          routes: []
        });
      }

      const bus = busesMap.get(row.bus_id);

      if (row.route_id) {
        let route = bus.routes.find(
          item => item.route_id === row.route_id
        );

        if (!route) {
          route = {
            route_id: row.route_id,
            route_name: row.route_name,
            stop_names: []
          };

          bus.routes.push(route);
        }

        if (row.stop_name) {
          route.stop_names.push(row.stop_name);
        }
      }
    }

    const buses = Array.from(busesMap.values());

    res.json({
      success: true,
      total: buses.length,
      buses
    });

  } catch (error) {
    console.error("Get buses error:", error);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve buses from database."
    });
  }
});


// GET /api/search?start=...&end=...
router.get("/search", async (req, res) => {
  try {
    const { start, end } = req.query;

    if (!start || !end) {
      return res.status(400).json({
        success: false,
        error: "Please provide both start and end stops."
      });
    }

    const graph = await buildGraph();

    const result = findShortestPath(
      graph,
      start,
      end
    );

    res.json(result);

  } catch (error) {
    console.error("Route search error:", error);

    res.status(500).json({
      success: false,
      error: "Internal Server Error"
    });
  }
});


// GET /api/stops
router.get("/stops", async (req, res) => {
  try {
    const graph = await buildGraph();

    res.json({
      success: true,
      total: Object.keys(graph).length,
      stops: Object.keys(graph).sort()
    });

  } catch (error) {
    console.error("Get stops error:", error);

    res.status(500).json({
      success: false,
      error: "Failed to retrieve stops."
    });
  }
});

module.exports = router;
