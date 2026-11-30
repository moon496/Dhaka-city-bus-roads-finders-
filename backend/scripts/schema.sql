
DROP TABLE IF EXISTS route_stops CASCADE;
DROP TABLE IF EXISTS bus_services CASCADE;
DROP TABLE IF EXISTS routes CASCADE;
DROP TABLE IF EXISTS stops CASCADE;
DROP TABLE IF EXISTS buses CASCADE;

-- 1. Buses Table
CREATE TABLE buses (
    bus_id VARCHAR(20) PRIMARY KEY,
    bus_name VARCHAR(150) NOT NULL,
    source_name VARCHAR(150)
);

-- 2. Routes Table
CREATE TABLE routes (
    id VARCHAR(20) PRIMARY KEY,
    bus_id VARCHAR(20) NOT NULL,
    route_name VARCHAR(200) NOT NULL,

    CONSTRAINT fk_route_bus
        FOREIGN KEY (bus_id)
        REFERENCES buses(bus_id)
        ON DELETE CASCADE
);

-- 3. Stops Table
CREATE TABLE stops (
    id SERIAL PRIMARY KEY,
    name_en VARCHAR(150) NOT NULL UNIQUE,
    name_bn VARCHAR(150)
);

-- 4. Route Stops Table
CREATE TABLE route_stops (
    id SERIAL PRIMARY KEY,
    route_id VARCHAR(20) NOT NULL,
    stop_id INTEGER NOT NULL,
    stop_order INTEGER NOT NULL,

    CONSTRAINT fk_route
        FOREIGN KEY (route_id)
        REFERENCES routes(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_stop
        FOREIGN KEY (stop_id)
        REFERENCES stops(id)
        ON DELETE CASCADE,

    CONSTRAINT unique_route_order
        UNIQUE (route_id, stop_order)
);

-- Indexes for faster searching
CREATE INDEX idx_routes_bus_id
ON routes(bus_id);

CREATE INDEX idx_route_stops_route_id
ON route_stops(route_id);

CREATE INDEX idx_route_stops_stop_id
ON route_stops(stop_id);

CREATE INDEX idx_stops_name
ON stops(name_en);

-- Schema completed
