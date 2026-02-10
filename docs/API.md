# API Documentation - Fleet Ingestion Platform

## Quick Reference

Base URL: `http://localhost:3000`

### Health Check
- `GET /health` - Check system health

### Ingestion Endpoints  
- `POST /v1/telemetry/meter` - Single meter reading
- `POST /v1/telemetry/meter/batch` - Batch meter readings
- `POST /v1/telemetry/vehicle` - Single vehicle reading
- `POST /v1/telemetry/vehicle/batch` - Batch vehicle readings

### Analytics Endpoints
- `GET /v1/analytics/performance/:vehicleId` - 24-hour performance summary
- `GET /v1/analytics/current/:vehicleId` - Current vehicle status
- `GET /v1/analytics/efficiency-alerts` - Fleet-wide efficiency alerts

---

## Health Check

### Health Status

**Request:**
```http
GET /health HTTP/1.1
Host: localhost:3000
```

**Response (Success):**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "ok",
  "database": "connected",
  "timestamp": "2026-02-10T10:30:00.000Z",
  "uptime": 3600.5
}
```

**Response (Failure):**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "status": "error",
  "database": "disconnected",
  "error": "Connection refused",
  "timestamp": "2026-02-10T10:30:00.000Z"
}
```

---

## Meter Telemetry Ingestion

### Single Meter Reading

Ingest a single reading from a Smart Meter (grid-side AC consumption).

**Request:**
```http
POST /v1/telemetry/meter HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{
  "meterId": "meter_001",
  "kwhConsumedAc": 150.5,
  "voltage": 240.2,
  "timestamp": "2026-02-10T10:30:00Z"
}
```

**Response:**
```http
HTTP/1.1 202 Accepted
Content-Type: application/json

{}
```

**Parameters:**

| Name | Type | Required | Description |
|------|------|----------|-------------|
| meterId | string | ✓ | Unique meter identifier |
| kwhConsumedAc | number | ✓ | AC energy consumed (kWh), must be ≥ 0 |
| voltage | number | ✓ | AC voltage (V), must be ≥ 0 |
| timestamp | ISO8601 | ✓ | Reading timestamp |

**Error Responses:**

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "statusCode": 400,
  "message": [
    "kwhConsumedAc must not be less than 0"
  ],
  "error": "Bad Request"
}
```

---

### Batch Meter Readings

Ingest multiple meter readings in a single request (more efficient).

**Request:**
```http
POST /v1/telemetry/meter/batch HTTP/1.1
Host: localhost:3000
Content-Type: application/json

[
  {
    "meterId": "meter_001",
    "kwhConsumedAc": 150.6,
    "voltage": 240.1,
    "timestamp": "2026-02-10T10:30:00Z"
  },
  {
    "meterId": "meter_002",
    "kwhConsumedAc": 120.3,
    "voltage": 238.9,
    "timestamp": "2026-02-10T10:30:00Z"
  }
]
```

**Response:**
```http
HTTP/1.1 202 Accepted
Content-Type: application/json

{}
```

**Recommended Batch Size:** 10-100 readings per request

---

## Vehicle Telemetry Ingestion

### Single Vehicle Reading

Ingest a single reading from an EV Charger (vehicle-side DC delivery & SoC).

**Request:**
```http
POST /v1/telemetry/vehicle HTTP/1.1
Host: localhost:3000
Content-Type: application/json

{
  "vehicleId": "vehicle_001",
  "soc": 85.5,
  "kwhDeliveredDc": 42.3,
  "batteryTemp": 45.2,
  "timestamp": "2026-02-10T10:30:00Z"
}
```

**Response:**
```http
HTTP/1.1 202 Accepted
Content-Type: application/json

{}
```

**Parameters:**

| Name | Type | Required | Range | Description |
|------|------|----------|-------|-------------|
| vehicleId | string | ✓ | - | Unique vehicle/charger identifier |
| soc | number | ✓ | 0-100 | State of Charge (battery %), 0-100% |
| kwhDeliveredDc | number | ✓ | ≥ 0 | DC energy delivered (kWh) |
| batteryTemp | number | ✓ | -50..100 | Battery temperature (°C) |
| timestamp | ISO8601 | ✓ | - | Reading timestamp |

**Constraints:**
- SoC: Must be between 0 and 100 (battery percentage)
- batteryTemp: Must be between -50°C and 100°C (realistic battery range)
- kwhDeliveredDc: Must be non-negative

**Error Responses:**

```http
HTTP/1.1 400 Bad Request
Content-Type: application/json

{
  "statusCode": 400,
  "message": [
    "soc must not be greater than 100"
  ],
  "error": "Bad Request"
}
```

---

### Batch Vehicle Readings

Ingest multiple vehicle readings in a single request.

**Request:**
```http
POST /v1/telemetry/vehicle/batch HTTP/1.1
Host: localhost:3000
Content-Type: application/json

[
  {
    "vehicleId": "vehicle_001",
    "soc": 86.0,
    "kwhDeliveredDc": 42.4,
    "batteryTemp": 45.3,
    "timestamp": "2026-02-10T10:30:00Z"
  },
  {
    "vehicleId": "vehicle_002",
    "soc": 72.5,
    "kwhDeliveredDc": 35.1,
    "batteryTemp": 42.8,
    "timestamp": "2026-02-10T10:30:00Z"
  }
]
```

**Response:**
```http
HTTP/1.1 202 Accepted
Content-Type: application/json

{}
```

---

## Analytics Endpoints

### Performance Analytics

Get 24-hour (or custom) performance summary for a vehicle.

**Request:**
```http
GET /v1/analytics/performance/vehicle_001?hoursBack=24 HTTP/1.1
Host: localhost:3000
```

**Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "vehicleId": "vehicle_001",
  "totalEnergyConsumedAc": 2150.50,
  "totalEnergyDeliveredDc": 1895.35,
  "efficiencyRatio": 88.15,
  "averageBatteryTemp": 43.25,
  "minBatteryTemp": 38.10,
  "maxBatteryTemp": 52.30,
  "startTime": "2026-02-09T10:30:00Z",
  "endTime": "2026-02-10T10:30:00Z",
  "recordCount": 1440
}
```

**Path Parameters:**

| Name | Type | Description |
|------|------|-------------|
| vehicleId | string | Vehicle identifier to analyze |

**Query Parameters:**

| Name | Type | Default | Range | Description |
|------|------|---------|-------|-------------|
| hoursBack | number | 24 | ≥ 1 | Time window in hours |

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| vehicleId | string | Vehicle identifier |
| totalEnergyConsumedAc | number | Total AC energy from grid (kWh) |
| totalEnergyDeliveredDc | number | Total DC energy delivered to battery (kWh) |
| efficiencyRatio | number | DC / AC × 100 (%) |
| averageBatteryTemp | number | Mean battery temperature (°C) |
| minBatteryTemp | number | Minimum battery temperature (°C) |
| maxBatteryTemp | number | Maximum battery temperature (°C) |
| startTime | ISO8601 | Start of analysis period |
| endTime | ISO8601 | End of analysis period |
| recordCount | number | Number of readings analyzed |

**Efficiency Interpretation:**

- **85-90%**: ✅ Normal operation
- **80-85%**: ⚠️ Monitor (slight degradation)
- **< 80%**: ❌ Alert (possible hardware fault)

**Error Responses:**

```http
HTTP/1.1 404 Not Found
Content-Type: application/json

{
  "statusCode": 404,
  "message": "No readings found for vehicle vehicle_999 in last 24 hours",
  "error": "Not Found"
}
```

---

### Current Vehicle Status

Get the latest/current status of a vehicle from the hot store (instant dashboard data).

**Request:**
```http
GET /v1/analytics/current/vehicle_001 HTTP/1.1
Host: localhost:3000
```

**Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

{
  "vehicleId": "vehicle_001",
  "soc": 85.50,
  "kwhDeliveredDc": 42.30,
  "batteryTemp": 45.20,
  "timestamp": "2026-02-10T10:30:00Z",
  "updatedAt": "2026-02-10T10:30:01Z"
}
```

**Path Parameters:**

| Name | Type | Description |
|------|------|-------------|
| vehicleId | string | Vehicle identifier |

**Response Fields:**

| Field | Type | Description |
|-------|------|-------------|
| vehicleId | string | Vehicle identifier |
| soc | number | Current State of Charge (%) |
| kwhDeliveredDc | number | Latest DC energy delivered (kWh) |
| batteryTemp | number | Current battery temperature (°C) |
| timestamp | ISO8601 | When this reading was taken |
| updatedAt | ISO8601 | When record was last updated |

**Performance:** < 1ms (primary key lookup from hot store)

---

### Fleet Efficiency Alerts

Get list of vehicles with efficiency below threshold (identifies hardware faults).

**Request:**
```http
GET /v1/analytics/efficiency-alerts?threshold=85 HTTP/1.1
Host: localhost:3000
```

**Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json

[
  {
    "vehicleId": "vehicle_042",
    "efficiencyRatio": 82.50
  },
  {
    "vehicleId": "vehicle_128",
    "efficiencyRatio": 79.30
  },
  {
    "vehicleId": "vehicle_456",
    "efficiencyRatio": 81.75
  }
]
```

**Query Parameters:**

| Name | Type | Default | Range | Description |
|------|------|---------|-------|-------------|
| threshold | number | 85 | 0-100 | Efficiency threshold (%) |

**Response:**
Array of vehicles with efficiency below threshold, sorted by efficiency descending.

**Use Cases:**
- Identify chargers needing maintenance
- Detect battery degradation
- Find electrical issues (resistance)

---

## Error Handling

### Common Error Responses

**400 Bad Request** - Validation failure
```json
{
  "statusCode": 400,
  "message": ["error message"],
  "error": "Bad Request"
}
```

**404 Not Found** - Resource not found
```json
{
  "statusCode": 404,
  "message": "No readings found for vehicle vehicle_001",
  "error": "Not Found"
}
```

**500 Internal Server Error** - Database or server error
```json
{
  "statusCode": 500,
  "message": "Internal server error",
  "error": "Internal Server Error"
}
```

---

## Rate Limiting Recommendations

For production deployment:

```
Ingestion Endpoints:
  Per IP:        10,000 requests/minute
  Per API key:   100,000 requests/minute

Analytics Endpoints:
  Per IP:        1,000 requests/minute
  Per API key:   10,000 requests/minute
```

---

## Examples

### Example 1: Basic Ingestion Loop

```bash
#!/bin/bash

# Send meter reading every 60 seconds
while true; do
  TIMESTAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  
  curl -X POST http://localhost:3000/v1/telemetry/meter \
    -H "Content-Type: application/json" \
    -d "{
      \"meterId\": \"meter_001\",
      \"kwhConsumedAc\": $((130 + RANDOM % 40)),
      \"voltage\": $(echo "scale=1; 236 + $RANDOM % 8" | bc),
      \"timestamp\": \"$TIMESTAMP\"
    }"
  
  sleep 60
done
```

### Example 2: Dashboard Refresh

```typescript
// Get current status of all vehicles
async function getFleetStatus(vehicleIds: string[]) {
  const statuses = await Promise.all(
    vehicleIds.map(vid =>
      fetch(`http://localhost:3000/v1/analytics/current/${vid}`)
        .then(r => r.json())
    )
  );
  return statuses;
}

// Get it every 5 seconds for dashboard
setInterval(() => {
  getFleetStatus(['vehicle_001', 'vehicle_002', ...])
    .then(statuses => updateDashboard(statuses));
}, 5000);
```

### Example 3: Alert Detection

```typescript
// Check for efficiency issues
async function checkEfficiency() {
  const alerts = await fetch(
    'http://localhost:3000/v1/analytics/efficiency-alerts?threshold=85'
  ).then(r => r.json());
  
  if (alerts.length > 0) {
    console.log('⚠️ Vehicles with low efficiency:');
    alerts.forEach(({ vehicleId, efficiencyRatio }) => {
      console.log(`  ${vehicleId}: ${efficiencyRatio}%`);
    });
    
    // Send alerts to maintenance team
    await notifyMaintenance(alerts);
  }
}

// Check every 5 minutes
setInterval(checkEfficiency, 5 * 60 * 1000);
```

---

## Implementation Notes

### Timestamps
- All timestamps must be ISO 8601 format: `YYYY-MM-DDTHH:MM:SSZ`
- Use UTC timezone for consistency
- JavaScript: `new Date().toISOString()`
- Python: `datetime.utcnow().isoformat() + 'Z'`

### Decimal Precision
- Energy values: 4 decimal places
- Voltage: 2 decimal places
- SoC: 2 decimal places
- Temperature: 2 decimal places

### Device Identifiers
- alphanumeric: `[a-zA-Z0-9_-]{1,255}`
- Unique per fleet
- Immutable (don't reuse)
- Examples: `meter_001`, `vehicle_ev_12345`, `charger_site_03`
