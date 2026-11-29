
const http = require("http");
const fs = require("fs");
const path = require("path");

const {
  buildGraph,
  findShortestPath
} = require("./services/routeFinder");

const PORT = process.env.PORT || 8000;

const dataPath = path.join(
  __dirname,
  "data",
  "dhaka_bus_routes.json"
);

const busData = JSON.parse(
  fs.readFileSync(dataPath, "utf8")
);

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type"
  );
  res.setHeader("Content-Type", "application/json");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const parsedUrl = new URL(
    req.url,
    `http://${req.headers.host}`
  );

  const pathname = parsedUrl.pathname;

  // Home API
  if (pathname === "/" && req.method === "GET") {
    res.writeHead(200);

    return res.end(
      JSON.stringify({
        success: true,
        message: "Dhaka Bus Finder backend is running",
        endpoints: [
          "/api/health",
          "/api/buses",
          "/api/search"
        ]
      })
    );
  }

  // Health Check
  if (pathname === "/api/health" && req.method === "GET") {
    res.writeHead(200);

    return res.end(
      JSON.stringify({
        success: true,
        message: "Backend is running!"
      })
    );
  }

  // Get All Buses
  if (pathname === "/api/buses" && req.method === "GET") {
    res.writeHead(200);

    return res.end(
      JSON.stringify({
        success: true,
        total: busData.buses.length,
        buses: busData.buses
      })
    );
  }

  // Search Bus Route
  if (pathname === "/api/search" && req.method === "GET") {
    const start = parsedUrl.searchParams.get("start");
    const end = parsedUrl.searchParams.get("end");

    if (!start || !end) {
      res.writeHead(400);

      return res.end(
        JSON.stringify({
          error: "Please provide both start and end stops."
        })
      );
    }

    try {
      // Use routeFinder.js implementation
      const graph = await buildGraph();

      const result = findShortestPath(
        graph,
        start,
        end
      );

      res.writeHead(200);

      return res.end(JSON.stringify(result));

    } catch (error) {
      console.error("Route search error:", error);

      res.writeHead(500);

      return res.end(
        JSON.stringify({
          error: "Internal Server Error"
        })
      );
    }
  }

  // Unknown API
  res.writeHead(404);

  res.end(
    JSON.stringify({
      success: false,
      message: "API route not found"
    })
  );
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend running on port ${PORT}`);
  console.log(`Total buses loaded: ${busData.buses.length}`);
});
