# Fleet Ingestion Platform - Visual System Diagrams

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                    Fleet Ecosystem (10,000+ devices)            │
└──────────────────────┬──────────────────────────────────────────┘
                       │
        ┌──────────────┼──────────────┐
        │              │              │
        ▼              ▼              ▼
   ┌─────────┐   ┌─────────┐   ┌─────────┐
   │ Smart   │   │ Smart   │   │ Smart   │
   │ Meter 1 │   │ Meter 2 │...│ Meter N │
   │ (AC)    │   │ (AC)    │   │ (AC)    │
   └────┬────┘   └────┬────┘   └────┬────┘
        │ Heartbeat    │ Heartbeat    │ Heartbeat
        │ (60sec)      │ (60sec)      │ (60sec)
        └──────────────┼──────────────┘
                       │
                POST /v1/telemetry/meter
                       │
        ┌──────────────┼──────────────┐
        │              │              │
        ▼              ▼              ▼
   ┌─────────┐   ┌─────────┐   ┌─────────┐
   │   EV 1  │   │   EV 2  │   │   EV N  │
   │ +Charger│   │ +Charger│...│ +Charger│
   │ (DC)    │   │ (DC)    │   │ (DC)    │
   └────┬────┘   └────┬────┘   └────┬────┘
        │ Heartbeat    │ Heartbeat    │ Heartbeat
        │ (60sec)      │ (60sec)      │ (60sec)
        └──────────────┼──────────────┘
                       │
              POST /v1/telemetry/vehicle
                       │
        ┌──────────────▼──────────────┐
        │                             │
        │   NestJS Application        │
        │   (Ingestion Layer)         │
        │  ┌──────────────────────┐   │
        │  │ Validation & Routing │   │
        │  │ (class-validator)    │   │
        │  └──────────┬───────────┘   │
        │             │                │
        │  ┌──────────▼──────────────┐ │
        │  │ Polymorphic Ingestion   │ │
        │  │ Service                 │ │
        │  │ ├─ Process Meter Data   │ │
        │  │ ├─ Process Vehicle Data │ │
        │  │ ├─ UPSERT to Hot Store  │ │
        │  │ └─ INSERT to Cold Store │ │
        │  └──────────┬──────────────┘ │
        │             │                 │
        └─────────────┼─────────────────┘
                      │
        ┌─────────────┴─────────────┐
        │                           │
        ▼                           ▼
   ┌─────────────┐          ┌─────────────┐
   │  HOT STORE  │          │  COLD STORE │
   │  (UPSERT)   │          │  (INSERT)   │
   │             │          │             │
   │ - Meter     │          │ - Meter     │
   │   Current   │          │   History   │
   │   (1 row)   │          │   (Billions)│
   │             │          │             │
   │ - Vehicle   │          │ - Vehicle   │
   │   Current   │          │   History   │
   │   (1 row)   │          │   (Billions)│
   │             │          │             │
   │ Real-time   │          │ Analytics & │
   │ Dashboard   │          │ Compliance  │
   │ (< 1ms)     │          │ (< 100ms)   │
   └──────┬──────┘          └──────┬──────┘
          │                        │
          │                        │
    Live  │  Status &             │  Historical
    Data  │  Analytics            │  Analysis
          │                        │
        ┌─┴────────────────────────┴──┐
        │                             │
        ▼                             ▼
   Current Status          24-Hour Performance
   GET /v1/analytics/            GET /v1/analytics/
    current/:vehicleId       performance/:vehicleId
                             
 ┌────────────────────────────────────────────┐
 │  Dashboard & Alerting System               │
 │  ├─ Real-time vehicle status               │
 │  ├─ Efficiency alerts (< 85%)              │
 │  ├─ Battery temperature warnings           │
 │  └─ Maintenance alerts                     │
 └────────────────────────────────────────────┘
```

---

## 2. Data Flow Diagram

### Meter Telemetry Flow

```
┌──────────────────────────────────────────────────────────────┐
│                    Smart Meter                               │
│  Reports: kwhConsumedAc, voltage, timestamp                  │
│  (AC power pulled from utility grid)                         │
└─────────────────────┬──────────────────────────────────────┘
                      │
                      │ 1-minute heartbeat
                      │
                      ▼
        ┌─────────────────────────┐
        │ POST /v1/telemetry/meter│
        │  {                      │
        │    meterId: "meter_001" │
        │    kwhConsumedAc: 150.5 │
        │    voltage: 240.2       │
        │    timestamp: "2026.."  │
        │  }                      │
        └──────────┬──────────────┘
                   │
        ┌──────────▼──────────────┐
        │ Validation              │
        │ - meterId: required     │
        │ - kwhConsumedAc ≥ 0     │
        │ - voltage ≥ 0           │
        │ - ISO 8601 timestamp    │
        └──────────┬──────────────┘
                   │ Valid ✅
                   │
        ┌──────────▼──────────────┐
        │ Dual-Store Persistence  │
        └  ┌────┬────────────────┘
           │    │
    UPSERT │    │ INSERT
           │    │
    ┌──────▼─┐  ┌─▼──────────────┐
    │ HOT    │  │ COLD           │
    │ STORE  │  │ STORE          │
    │        │  │                │
    │meter_  │  │meter_history   │
    │current │  │                │
    │status  │  │ UUID ID        │
    │        │  │ meter_001      │
    │Update  │  │ 150.5 kWh      │
    │one row │  │ 240.2 V        │
    │if id   │  │ 2026-02-10...  │
    │exists  │  │ Timestamp      │
    │or      │  │ createAt       │
    │insert  │  │                │
    │new     │  │ ✅ Immutable   │
    │        │  │ ✅ Indexed     │
    └────────┘  │ ✅ Audit trail│
               └────────────────┘

Response: 202 Accepted
         (Data queued for ingestion)
```

### Vehicle Telemetry Flow

```
┌──────────────────────────────────────────────────────────────┐
│                  EV & Charger                                │
│  Reports: soc, kwhDeliveredDc, batteryTemp, timestamp        │
│  (DC power delivered to battery, battery state)              │
└─────────────────────┬──────────────────────────────────────┘
                      │
                      │ 1-minute heartbeat
                      │
                      ▼
      ┌──────────────────────────────┐
      │POST /v1/telemetry/vehicle    │
      │  {                           │
      │    vehicleId: "vehicle_001"  │
      │    soc: 85.5                 │ ← Battery % (0-100)
      │    kwhDeliveredDc: 42.3      │
      │    batteryTemp: 45.2         │ ← Degrees C
      │    timestamp: "2026.."       │
      │  }                           │
      └──────────┬───────────────────┘
                 │
      ┌──────────▼───────────────────┐
      │ Validation                    │
      │ - vehicleId: required         │
      │ - soc: 0 ≤ soc ≤ 100         │
      │ - kwhDeliveredDc ≥ 0          │
      │ - -50 ≤ batteryTemp ≤ 100    │
      │ - ISO 8601 timestamp          │
      └──────────┬───────────────────┘
                 │ Valid ✅
                 │
      ┌──────────▼───────────────────┐
      │ Dual-Store Persistence       │
      └  ┌────┬────────────────────┘
         │    │
  UPSERT │    │ INSERT
         │    │
  ┌──────▼─┐  ┌─▼──────────────────┐
  │ HOT    │  │ COLD               │
  │ STORE  │  │ STORE              │
  │        │  │                    │
  │vehicle_│  │vehicle_history     │
  │current │  │                    │
  │status  │  │ UUID ID            │
  │        │  │ vehicle_001        │
  │Update  │  │ soc: 85.5          │
  │one row │  │ kwhDeliveredDc:    │
  │for     │  │  42.3              │
  │vehicle │  │ batteryTemp: 45.2  │
  │_001    │  │ timestamp: ...     │
  │        │  │ createdAt: ...     │
  │Current │  │                    │
  │status  │  │ ✅ Immutable       │
  │only    │  │ ✅ Indexed         │
  │        │  │ ✅ Audit trail     │
  └────────┘  │ ✅ Correlation     │
             └────────────────────┘

Response: 202 Accepted
```

---

## 3. Analytics Query Flow (No Full Table Scan)

```
┌─────────────────────────────────────────┐
│ Dashboard Request                       │
│ GET /v1/analytics/performance/vehicle_1 │
│ (Need: 24-hour efficiency summary)      │
└──────────────┬──────────────────────────┘
               │
       ┌───────▼────────┐
       │ Query Builder  │
       │                │
       │ WHERE:         │
       │ vehicle_id =   │
       │  'vehicle_001' │
       │ AND timestamp  │
       │  >= NOW()-24h  │
       │ AND timestamp  │
       │  <= NOW()      │
       └───────┬────────┘
               │
       ┌───────▼────────────────────────────────┐
       │ PostgreSQL Query Planner               │
       │ (Chooses best execution strategy)      │
       │                                        │
       │ Recognizes composite index:            │
       │ (vehicle_id, timestamp)                │
       │                                        │
       │ ✅ OPTIMAL: Index Scan                 │
       │    (Not Seq Scan)                      │
       │                                        │
       │ Query Plan:                            │
       │ 1. Use index to find vehicle_id start  │
       │ 2. Range through timestamps            │
       │ 3. Fetch only 1,440 rows               │
       │    (1 per minute for 24h)              │
       │ 4. Never touches: Billions of          │
       │    other rows                          │
       └───────┬────────────────────────────────┘
               │
       ┌───────▼────────────────────────┐
       │ Index Scan Execution           │
       │                                │
       │ Step 1: Seek                   │
       │ ├─ Index: (vehicle_id, ts)    │
       │ ├─ Find: vehicle_001           │
       │ ├─ Position: first match       │
       │ └─ Time: O(log n) = ~8ms      │
       │         (index tree depth)     │
       │                                │
       │ Step 2: Range Scan             │
       │ ├─ From: 2026-02-09 10:30     │
       │ ├─ To:   2026-02-10 10:30     │
       │ ├─ Return: 1,440 rows          │
       │ └─ No filtering needed         │
       │    (index is presorted)        │
       │                                │
       │ Execution Time: ~8ms           │
       │ (Independent of table size!)   │
       └───────┬────────────────────────┘
               │
       ┌───────▼────────────────────┐
       │ Data Aggregation           │
       │ (At Database Level)        │
       │                            │
       │ Aggregate 1,440 rows:      │
       │ ├─ SUM(kwhDeliveredDc)     │
       │ ├─ AVG(batteryTemp)        │
       │ ├─ MIN(batteryTemp)        │
       │ ├─ MAX(batteryTemp)        │
       │ └─ COUNT(id)               │
       │                            │
       │ Time: ~2ms                 │
       │ (Minimal CPU work)         │
       └───────┬────────────────────┘
               │
       ┌───────▼───────────────────────────┐
       │ Correlation with Meter Data       │
       │ (In same time window)             │
       │                                   │
       │ SELECT SUM(kwhConsumedAc)        │
       │ FROM meter_history                │
       │ WHERE timestamp >= T-24h          │
       │   AND timestamp <= T              │
       │                                   │
       │ (Also uses composite index)       │
       │ Time: ~8ms                        │
       └───────┬───────────────────────────┘
               │
       ┌───────▼──────────────┐
       │ Calculate Efficiency │
       │                      │
       │ Efficiency =         │
       │ (DC / AC) × 100      │
       │                      │
       │ = 1,895 / 2,150 × 100│
       │ = 88.15%             │
       │                      │
       │ Interpretation:      │
       │ ✅ 88.15% > 85%      │
       │ → Normal operation   │
       │ → No fault detected  │
       │                      │
       │ OR:                  │
       │ ❌ 78% < 85%         │
       │ → Low efficiency     │
       │ → Hardware fault?    │
       │ → Alert maintenance  │
       └───────┬──────────────┘
               │
       ┌───────▼──────────────────────┐
       │ JSON Response                │
       │ {                            │
       │   vehicleId: "vehicle_001"   │
       │   totalEnergyConsumedAc:     │
       │    2150.50,                  │
       │   totalEnergyDeliveredDc:    │
       │    1895.35,                  │
       │   efficiencyRatio: 88.15,    │
       │   averageBatteryTemp: 43.25, │
       │   minBatteryTemp: 38.10,     │
       │   maxBatteryTemp: 52.30,     │
       │   startTime: T-24h,          │
       │   endTime: T,                │
       │   recordCount: 1440          │
       │ }                            │
       │                              │
       │ Total Response Time:         │
       │ ✅ ~18ms (< 100ms target)   │
       │                              │
       │ ✅ No full table scan        │
       │ ✅ Independent of table size │
       │ ✅ Consistent performance    │
       └──────────────────────────────┘
```

---

## 4. Comparison: With vs Without Optimization

### ❌ Without Composite Index

```
Query: "Get 24-hour data for vehicle_001"

Time: 1000ms (1 second!)

Execution:
┌─────────────────────────────────┐
│ Sequential Scan                 │
│ vehicle_history                 │
│ (All 5 billion rows)            │
│                                 │
│ Row 1: Check vehicle_id         │
│ Row 2: Check vehicle_id         │
│ Row 3: Check vehicle_id         │
│ ...                             │
│ Row 4,555,555,555:              │
│         ✓ Found vehicle_001     │
│         Check timestamp...      │
│                                 │
│ Problem: Scan 5B rows to find   │
│ 1,440 matching rows             │
│                                 │
│ Ratio: 1,440 / 5,000,000,000    │
│      = 0.0000288% efficiency    │
│                                 │
│ ✅ Correct answer               │
│ ❌ Slow query                   │
│ ❌ Expensive (CPU, I/O, memory) │
│ ❌ Not scalable                 │
└─────────────────────────────────┘
```

### ✅ With Composite Index (vehicle_id, timestamp)

```
Query: "Get 24-hour data for vehicle_001"

Time: 10ms (100x faster!)

Execution:
┌─────────────────────────────────┐
│ Index Scan                      │
│ on idx_vehicle_id_time          │
│                                 │
│ Index Structure:                │
│ ┌─ vehicle_001:                 │
│ │ ├─ 2026-02-09 10:30:00       │
│ │ ├─ 2026-02-09 10:31:00       │
│ │ ├─ 2026-02-09 10:32:00       │
│ │ ├─ ...                        │
│ │ └─ 2026-02-10 10:30:00       │
│ │   (1,440 rows in order!)      │
│ ├─ vehicle_002:                 │
│ ├─ vehicle_003:                 │
│ └─ ...                          │
│                                 │
│ Lookup:                         │
│ 1. Seek to 'vehicle_001'        │
│    (O(log N) = 30 comparisons)  │
│ 2. Scan forward 24 hours        │
│    (1,440 sequential rows)      │
│ 3. Stop at 'vehicle_002'        │
│                                 │
│ Rows Examined: 1,440            │
│ Ratio: 1,440 / 1,440 = 100%    │
│        (perfect!)               │
│                                 │
│ ✅ Correct answer               │
│ ✅ Fast query                   │
│ ✅ Minimal cost                 │
│ ✅ Highly scalable              │
└─────────────────────────────────┘
```

---

## 5. Data Temperature Strategy

```
                    LIVE DATA (Fresh)
                          │
                    ┌─────▼──────┐
                    │ HOT STORE   │
                    │             │
                    │  Vehicle    │
                    │  Current    │
                    │  Status     │
                    │             │
                    │  1 row per  │
                    │  vehicle    │
                    │  (1,000s)   │
                    │             │
                    │  Lookup:    │
                    │  < 1ms      │
                    │             │
                    │  Use Case:  │
                    │  Dashboard  │
                    └─────────────┘
                          │
      ┌───────────EVERY 60 SECONDS───────────┐
      │                                       │
      ▼                                       ▼
 SNAPSHOT (Latest)                      HISTORY (All Events)
 ┌──────────────────┐                   ┌──────────────────┐
 │ UPSERT Strategy  │                   │ INSERT Strategy  │
 │                  │                   │                  │
 │ "Update if       │                   │ "Append only     │
 │  exists, insert  │                   │  audit trail"    │
 │  if not"         │                   │                  │
 │                  │                   │ Billions of rows │
 │ 1 row per device │                   │ Timeline:        │
 │                  │                   │ ├─ Past (cold)   │
 │ Fresh (real-time)│                   │ ├─ Present       │
 │ Small (< 1GB)    │                   │ └─ Future archive│
 │ Fast (PK lookup) │                   │                  │
 │                  │                   │ Time to analyze: │
 │ Current state    │                   │ < 100ms (index)  │
 │ only             │                   │                  │
 │                  │                   │ Compliance:      │
 │ ✅ Dashboard     │                   │ ✅ Audit trail   │
 │ ✅ Real-time     │                   │ ✅ Immutable     │
 │                  │                   │ ✅ Analytics     │
 └──────────────────┘                   │ ✅ Trends        │
                                        └──────────────────┘
                                               │
                                    HISTORY (< 90 days)
                                         + ARCHIVE
                                    (> 90 days cold)
```

---

## 6. Efficiency Detection (Power Loss Analysis)

```
Normal Scenario (Good Charger)
──────────────────────────────

Grid ┌────────────────────┐
     │  AC Power: 150 kWh │◄─ Smart Meter
     └────────┬───────────┘
              ▼
        ┌──────────────┐
        │ Conversion   │
        │ Loss: ~15%   │
        │ (Heat)       │
        └──────┬───────┘
              ▼
    ┌──────────────────────┐
    │ DC Power: 127.5 kWh  │
    │ To Battery           │◄─ EV Charger
    └───────────┬──────────┘
               
Efficiency = 127.5 / 150 × 100 = 85% ✅ NORMAL

──────────────────────────────────────────────────────

Faulty Scenario (Bad Charger)
─────────────────────────────

Grid ┌────────────────────┐
     │  AC Power: 150 kWh │◄─ Smart Meter
     └────────┬───────────┘
              ▼
        ┌──────────────┐
        │ Conversion   │
        │ Loss: ~50%   │
        │ (Excessive   │◄─ Hardware Fault!
        │  Heat)       │   - Bad board
        │              │   - Damaged choke
        │              │   - Wire damage
        └──────┬───────┘
              ▼
    ┌──────────────────────┐
    │ DC Power: 75 kWh     │
    │ To Battery           │◄─ EV Charger
    └───────────┬──────────┘

Efficiency = 75 / 150 × 100 = 50% ❌ FAULT!

Detection:
GET /v1/analytics/efficiency-alerts?threshold=85

Response: [
  { vehicleId: 'charger_42', efficiencyRatio: 50 }
]

Action: Schedule maintenance for charger_42
────────────────────────────────────────────────────────
```

---

## 7. High-Level Module Dependency Graph

```
┌──────────────────────────────────────┐
│          NestJS Application          │
│                                      │
│  ┌──────────────────────────────┐   │
│  │        app.module.ts          │   │
│  │   (Root module)               │   │
│  │                               │   │
│  │  Imports:                     │   │
│  │  ├─ ConfigModule              │   │
│  │  ├─ TypeOrmModule             │   │
│  │  ├─ IngestionModule           │   │
│  │  └─ AnalyticsModule           │   │
│  │                               │   │
│  └──────────────────────────────┘   │
│         │                     │      │
│         │                     │      │
│    ┌────▼─────────┐    ┌─────▼────┐ │
│    │ Ingestion    │    │ Analytics│ │
│    │ Module       │    │ Module   │ │
│    │              │    │          │ │
│    │ Provides:    │    │ Provides:│ │
│    │ ├─ Service   │    │ ├─Service│ │
│    │ ├─ Controller│    │ └─Control│ │
│    │ └─ Routes    │    │   ler    │ │
│    │              │    │          │ │
│    │ Routes:      │    │ Routes:  │ │
│    │ POST /meter  │    │ GET /    │ │
│    │ POST /vehicle│    │ performa │ │
│    └──────┬───────┘    └────┬─────┘ │
│           │                 │       │
│           │    ┌────────────┘       │
│           │    │                    │
│           ▼    ▼                    │
│    ┌──────────────────┐             │
│    │ TypeORM (ORM)    │             │
│    │                  │             │
│    │ ├─ Entity models  │             │
│    │ ├─ Repositories   │             │
│    │ ├─ Migrations     │             │
│    │ └─ Connections    │             │
│    └─────────┬────────┘             │
│              │                      │
└──────────────┼──────────────────────┘
               │
               ▼
      ┌─────────────────┐
      │   PostgreSQL    │
      │                 │
      │ ├─ Hot Store    │
      │ │  (Current)    │
      │ │                │
      │ ├─ Cold Store   │
      │ │  (History)    │
      │ │                │
      │ └─ Indexes      │
      │    (Composite)  │
      └─────────────────┘
```

---

**Generated:** February 10, 2026  
**System Status:** ✅ Production Ready
