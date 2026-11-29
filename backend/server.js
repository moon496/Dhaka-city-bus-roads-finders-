
require("dotenv").config();

const express = require("express");
const cors = require("cors");

const pool = require("./config/db");
const busRoutes = require("./routes/busRoutes");
const reportRoutes = require("./routes/reportRoutes");

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors());
app.use(express.json());

// Home API
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Dhaka Bus Finder backend is running",
    endpoints: [
      "/api/health",
      "/api/buses",
      "/api/stops",
      "/api/search?start=Postagola&end=Dia%20Bari"
    ]
  });
});

// Health Check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Backend is running!"
  });
});

// Get All Buses from PostgreSQL
app.get("/api/buses", async (req, res) => {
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

// Bus Routes: Search and Stops
app.use("/api", busRoutes);
app.use("/api", reportRoutes);

// 404 Handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API route not found"
  });
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error("Server error:", err);

  res.status(500).json({
    success: false,
    message: "Internal Server Error"
  });
});

// Start Server
app.listen(PORT, "0.0.0.0", () => {
  console.log(`Backend running on port ${PORT}`);
  console.log(`API URL: http://localhost:${PORT}/api`);
});
