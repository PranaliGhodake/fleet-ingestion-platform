/**
 * Database Schema Setup for Fleet Ingestion Platform
 * 
 * This file documents the optimal PostgreSQL schema with:
 * - HOT STORE: Operational tables optimized for UPSERT and real-time queries
 * - COLD STORE: Historical tables optimized for time-series analytics
 * - Strategic indexing for both writes and range queries
 * - Partition-ready design for scale
 */

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_stat_statements";

-- ============================================================================
-- OPERATIONAL STORE (HOT) - Current Status
-- ============================================================================

/**
 * Meter Current Status
 * - One row per meter (UPSERT pattern)
 * - Used for real-time dashboards
 * - Fast lookup by meterId
 */
CREATE TABLE IF NOT EXISTS meter_current_status (
  meter_id VARCHAR(255) PRIMARY KEY,
  kwh_consumed_ac DECIMAL(15, 4) NOT NULL,
  voltage DECIMAL(10, 2) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT meter_current_voltage_check CHECK (voltage >= 0)
);

CREATE INDEX IF NOT EXISTS idx_meter_current_timestamp 
  ON meter_current_status(timestamp DESC);

/**
 * Vehicle Current Status
 * - One row per vehicle (UPSERT pattern)
 * - Used for real-time dashboards
 * - Fast lookup by vehicleId
 */
CREATE TABLE IF NOT EXISTS vehicle_current_status (
  vehicle_id VARCHAR(255) PRIMARY KEY,
  soc DECIMAL(5, 2) NOT NULL,
  kwh_delivered_dc DECIMAL(15, 4) NOT NULL,
  battery_temp DECIMAL(6, 2) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT vehicle_current_soc_check CHECK (soc >= 0 AND soc <= 100),
  CONSTRAINT vehicle_current_battery_temp_check CHECK (battery_temp >= -50 AND battery_temp <= 100)
);

CREATE INDEX IF NOT EXISTS idx_vehicle_current_timestamp 
  ON vehicle_current_status(timestamp DESC);

-- ============================================================================
-- HISTORICAL STORE (COLD) - Event Audit Trail
-- ============================================================================

/**
 * Meter History
 * - Append-only audit trail (INSERT-only)
 * - Billions of rows for long-term reporting
 * - Optimized for time-range queries with meter filter
 * - Partition-ready by timestamp
 */
CREATE TABLE IF NOT EXISTS meter_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meter_id VARCHAR(255) NOT NULL,
  kwh_consumed_ac DECIMAL(15, 4) NOT NULL,
  voltage DECIMAL(10, 2) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT meter_history_voltage_check CHECK (voltage >= 0)
);

-- Composite index: (meter_id, timestamp) for efficient 24-hour queries
CREATE INDEX IF NOT EXISTS idx_meter_history_id_time 
  ON meter_history(meter_id, timestamp DESC);

-- Single column indexes for alternative access patterns
CREATE INDEX IF NOT EXISTS idx_meter_history_meter_id 
  ON meter_history(meter_id);

CREATE INDEX IF NOT EXISTS idx_meter_history_timestamp 
  ON meter_history(timestamp DESC);

-- BRIN index on timestamp for very large tables (better compression)
-- Uncomment for >100GB tables
-- CREATE INDEX IF NOT EXISTS idx_meter_history_timestamp_brin 
--   ON meter_history USING BRIN(timestamp);

/**
 * Vehicle History
 * - Append-only audit trail (INSERT-only)
 * - Billions of rows for long-term reporting
 * - Optimized for time-range queries with vehicle filter
 * - Partition-ready by timestamp
 */
CREATE TABLE IF NOT EXISTS vehicle_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  vehicle_id VARCHAR(255) NOT NULL,
  soc DECIMAL(5, 2) NOT NULL,
  kwh_delivered_dc DECIMAL(15, 4) NOT NULL,
  battery_temp DECIMAL(6, 2) NOT NULL,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT vehicle_history_soc_check CHECK (soc >= 0 AND soc <= 100),
  CONSTRAINT vehicle_history_battery_temp_check CHECK (battery_temp >= -50 AND battery_temp <= 100)
);

-- Composite index: (vehicle_id, timestamp) for efficient 24-hour queries
CREATE INDEX IF NOT EXISTS idx_vehicle_history_id_time 
  ON vehicle_history(vehicle_id, timestamp DESC);

-- Single column indexes for alternative access patterns
CREATE INDEX IF NOT EXISTS idx_vehicle_history_vehicle_id 
  ON vehicle_history(vehicle_id);

CREATE INDEX IF NOT EXISTS idx_vehicle_history_timestamp 
  ON vehicle_history(timestamp DESC);

-- BRIN index on timestamp for very large tables (better compression)
-- Uncomment for >100GB tables
-- CREATE INDEX IF NOT EXISTS idx_vehicle_history_timestamp_brin 
--   ON vehicle_history USING BRIN(timestamp);

-- ============================================================================
-- TABLE STATISTICS & MONITORING
-- ============================================================================

-- Gather statistics after initial setup
ANALYZE meter_current_status;
ANALYZE vehicle_current_status;
ANALYZE meter_history;
ANALYZE vehicle_history;

-- ============================================================================
-- PARTITION STRATEGY (For Scale Beyond 100M Records)
-- ============================================================================

/*
Future partitioning for historic tables by month:

ALTER TABLE meter_history 
PARTITION BY RANGE (DATE_TRUNC('month', timestamp));

-- Create partitions for recent data
CREATE TABLE meter_history_2026_01 PARTITION OF meter_history
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

CREATE TABLE meter_history_2026_02 PARTITION OF meter_history
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');

-- Archive old partitions to cold storage
-- DROP TABLE meter_history_2025_01;

This strategy enables:
- Efficient pruning of old data
- Parallel queries across partitions
- Drop old partitions without table locks
*/

-- ============================================================================
-- ANALYTICAL QUERIES (Sample)
-- ============================================================================

/*
Query Pattern 1: 24-hour Performance Analytics (no full table scan)
- Uses: idx_vehicle_history_id_time (composite index)
- Performance: O(log n) index scan + aggregation

SELECT 
  vehicle_id,
  COUNT(*) as record_count,
  SUM(kwh_delivered_dc) as total_kwh_dc,
  AVG(battery_temp) as avg_temp,
  MIN(battery_temp) as min_temp,
  MAX(battery_temp) as max_temp
FROM vehicle_history
WHERE vehicle_id = 'vehicle_123'
  AND timestamp >= NOW() - INTERVAL '24 hours'
  AND timestamp <= NOW()
GROUP BY vehicle_id;

Query Pattern 2: Fleet-wide Efficiency Alert
- Uses: Composite indexes on both tables
- Performance: Index scans with efficient JOIN

SELECT 
  vh.vehicle_id,
  SUM(vh.kwh_delivered_dc) / 
  NULLIF(SUM(mh.kwh_consumed_ac), 0) * 100 as efficiency_ratio
FROM vehicle_history vh
LEFT JOIN meter_history mh 
  ON ABS(EXTRACT(EPOCH FROM (vh.timestamp - mh.timestamp))) < 60
WHERE vh.timestamp >= NOW() - INTERVAL '1 hour'
GROUP BY vh.vehicle_id
HAVING (SUM(vh.kwh_delivered_dc) / NULLIF(SUM(mh.kwh_consumed_ac), 0) * 100) < 85;
*/
