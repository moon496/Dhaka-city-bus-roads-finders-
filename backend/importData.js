
const fs = require("fs");
const path = require("path");
const pool = require("./config/db");

async function importData() {
  const filePath = path.join(__dirname, "data", "dhaka_bus_routes.json");
  const data = JSON.parse(fs.readFileSync(filePath, "utf8"));

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    for (const bus of data.buses) {
      // Insert bus
      await client.query(
        `INSERT INTO buses (bus_id, bus_name, source_name)
         VALUES ($1, $2, $3)
         ON CONFLICT (bus_id) DO UPDATE SET
           bus_name = EXCLUDED.bus_name,
           source_name = EXCLUDED.source_name`,
        [bus.bus_id, bus.bus_name, bus.source_name]
      );

      for (const route of bus.routes) {
        // Insert route
        await client.query(
          `INSERT INTO routes (id, bus_id, route_name)
           VALUES ($1, $2, $3)
           ON CONFLICT (id) DO UPDATE SET
             bus_id = EXCLUDED.bus_id,
             route_name = EXCLUDED.route_name`,
          [route.route_id, bus.bus_id, route.route_name]
        );

        // Remove old stop links for this route before re-importing
        await client.query(
          "DELETE FROM route_stops WHERE route_id = $1",
          [route.route_id]
        );

        // Insert stops and route-stop relationships
        for (let i = 0; i < route.stop_names.length; i++) {
          const stopName = route.stop_names[i];

          const stopResult = await client.query(
            `INSERT INTO stops (name_en)
             VALUES ($1)
             ON CONFLICT (name_en) DO UPDATE
             SET name_en = EXCLUDED.name_en
             RETURNING id`,
            [stopName]
          );

          const stopId = stopResult.rows[0].id;

          await client.query(
            `INSERT INTO route_stops (route_id, stop_id, stop_order)
             VALUES ($1, $2, $3)`,
            [route.route_id, stopId, i + 1]
          );
        }
      }
    }

    await client.query("COMMIT");

    const buses = await client.query("SELECT COUNT(*) FROM buses");
    const routes = await client.query("SELECT COUNT(*) FROM routes");
    const stops = await client.query("SELECT COUNT(*) FROM stops");
    const routeStops = await client.query("SELECT COUNT(*) FROM route_stops");

    console.log("\nData imported successfully!");
    console.log("Buses:", buses.rows[0].count);
    console.log("Routes:", routes.rows[0].count);
    console.log("Unique Stops:", stops.rows[0].count);
    console.log("Route-Stop Links:", routeStops.rows[0].count);

  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Import failed:", error.message);
  } finally {
    client.release();
    await pool.end();
  }
}

importData().catch(async (error) => {
  console.error("Error:", error.message);
  await pool.end();
  process.exitCode = 1;
});
