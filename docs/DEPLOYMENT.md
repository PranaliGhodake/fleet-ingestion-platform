# Deployment Guide - Fleet Ingestion Platform

## Pre-Deployment Checklist

- [ ] Node.js v18+ installed
- [ ] PostgreSQL 14+ instance available
- [ ] Environment variables configured
- [ ] Database migrations applied
- [ ] All tests passing
- [ ] Security review completed

---

## Development Deployment

### 1. Environment Setup

```bash
# Clone and install
cd backend
npm install

# Create .env file
cp .env.example .env
```

Edit `.env`:
```
DB_HOST=localhost
DB_PORT=5432
DB_USER=fleet_user
DB_PASSWORD=fleet_password
DB_NAME=fleet_platform
NODE_ENV=development
PORT=3000
```

### 2. Database Setup (Using Docker)

```bash
# Start PostgreSQL
docker-compose up -d postgres

# Wait for database to be ready
docker-compose exec postgres pg_isready -U fleet_user -d fleet_platform

# Initialize schema
docker-compose exec postgres psql -U fleet_user -d fleet_platform -f /docker-entrypoint-initdb.d/001-initial-schema.sql
```

### 3. Start Development Server

```bash
npm run start:dev
```

The server will start on `http://localhost:3000`

### 4. Verify Health

```bash
curl http://localhost:3000/health

# Expected response:
# {
#   "status": "ok",
#   "database": "connected",
#   "timestamp": "2026-02-10T10:30:00.000Z",
#   "uptime": 3.45
# }
```

---

## Production Deployment

### Architecture

```
┌─────────────────────────────────────┐
│   Load Balancer (Optional)          │
│   (nginx, HAProxy, AWS ALB)         │
└────────────────┬────────────────────┘
                 │
         ┌───────┴────────┐
         │                │
    ┌────▼───┐        ┌───▼────┐
    │ App 1  │        │ App 2  │
    │ Port   │        │ Port   │
    │ 3000   │        │ 3000   │
    └────┬───┘        └───┬────┘
         │                │
         └────────┬───────┘
                  │
         ┌────────▼─────────┐
         │  PostgreSQL      │
         │  Primary + Read  │
         │  Replicas        │
         └──────────────────┘
```

### 1. Build Docker Image

Create `Dockerfile`:

```dockerfile
FROM node:18-alpine

WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm ci --only=production

# Copy source
COPY . .

# Build
RUN npm run build

EXPOSE 3000

CMD ["npm", "run", "start:prod"]
```

Build and push:

```bash
docker build -t fleet-ingestion:1.0.0 .
docker tag fleet-ingestion:1.0.0 myregistry.azurecr.io/fleet-ingestion:1.0.0
docker push myregistry.azurecr.io/fleet-ingestion:1.0.0
```

### 2. Database Setup

**Primary Instance:**
```sql
-- Create user and database
CREATE USER fleet_user WITH PASSWORD 'secure_password_here';
CREATE DATABASE fleet_platform OWNER fleet_user;
GRANT ALL PRIVILEGES ON DATABASE fleet_platform TO fleet_user;

-- Apply schema
\c fleet_platform
\i schema.sql

-- Enable WAL for replication
ALTER SYSTEM SET wal_level = replica;
ALTER SYSTEM SET max_wal_senders = 10;
ALTER SYSTEM SET max_replication_slots = 10;
```

**Read Replicas:**
```bash
# Create standby server
pg_basebackup -h <primary-host> -U fleet_user -D /var/lib/postgresql/data -Fp -Xs -R
```

### 3. Kubernetes Deployment (Recommended)

Create `deployment.yaml`:

```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: fleet-ingestion
spec:
  replicas: 3
  selector:
    matchLabels:
      app: fleet-ingestion
  template:
    metadata:
      labels:
        app: fleet-ingestion
    spec:
      containers:
      - name: app
        image: myregistry.azurecr.io/fleet-ingestion:1.0.0
        ports:
        - containerPort: 3000
        env:
        - name: NODE_ENV
          value: "production"
        - name: DB_HOST
          value: postgresql-primary.default.svc.cluster.local
        - name: DB_PORT
          value: "5432"
        - name: DB_USER
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: user
        - name: DB_PASSWORD
          valueFrom:
            secretKeyRef:
              name: db-credentials
              key: password
        - name: DB_NAME
          value: fleet_platform
        livenessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 10
          periodSeconds: 10
        readinessProbe:
          httpGet:
            path: /health
            port: 3000
          initialDelaySeconds: 5
          periodSeconds: 5
        resources:
          requests:
            memory: "256Mi"
            cpu: "100m"
          limits:
            memory: "512Mi"
            cpu: "500m"

---
apiVersion: v1
kind: Service
metadata:
  name: fleet-ingestion
spec:
  type: LoadBalancer
  selector:
    app: fleet-ingestion
  ports:
  - protocol: TCP
    port: 80
    targetPort: 3000

---
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: fleet-ingestion-hpa
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: fleet-ingestion
  minReplicas: 3
  maxReplicas: 10
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 70
  - type: Resource
    resource:
      name: memory
      target:
        type: Utilization
        averageUtilization: 80
```

Deploy:
```bash
kubectl apply -f deployment.yaml
```

### 4. Environment Variables (Production)

```bash
# Production .env
NODE_ENV=production
PORT=3000
LOG_LEVEL=info

# Database
DB_HOST=postgresql-primary.database.azure.com
DB_PORT=5432
DB_USER=fleet_user@servername
DB_PASSWORD=SecurePassword123!
DB_NAME=fleet_platform
DB_POOL_SIZE=20
DB_SSL=true

# Analytics database (read replica)
ANALYTICS_DB_HOST=postgresql-replica.database.azure.com
ANALYTICS_DB_PORT=5432
ANALYTICS_DB_USER=fleet_user@servername
ANALYTICS_DB_PASSWORD=SecurePassword123!
```

### 5. Monitoring & Logging

With ELK Stack or similar:

```yaml
# filebeat.yml
filebeat.inputs:
- type: log
  enabled: true
  paths:
    - /var/log/fleet-app/*.log

output.elasticsearch:
  hosts: ["elasticsearch:9200"]

processors:
  - add_kubernetes_metadata:
  - add_docker_metadata:
```

### 6. Database Optimization (Production)

```sql
-- Increase connection pool
ALTER SYSTEM SET max_connections = 200;

-- Enable query parallelization
ALTER SYSTEM SET max_parallel_workers_per_gather = 4;
ALTER SYSTEM SET max_parallel_workers = 8;

-- Adjust memory settings
ALTER SYSTEM SET shared_buffers = '4GB';
ALTER SYSTEM SET effective_cache_size = '12GB';
ALTER SYSTEM SET maintenance_work_mem = '1GB';
ALTER SYSTEM SET work_mem = '10MB';

-- Apply changes
SELECT pg_reload_conf();
```

### 7. Backup Strategy

```bash
#!/bin/bash
# daily-backup.sh

BACKUP_DIR="/backups/fleet"
DATE=$(date +%Y%m%d_%H%M%S)

# Full database backup
pg_dump -h $DB_HOST -U $DB_USER -d $DB_NAME \
  | gzip > "$BACKUP_DIR/fleet_${DATE}.sql.gz"

# Verify backup
gunzip -t "$BACKUP_DIR/fleet_${DATE}.sql.gz"

# Upload to S3
aws s3 cp "$BACKUP_DIR/fleet_${DATE}.sql.gz" \
  s3://backup-bucket/fleet-db/

# Clean old backups (keep 30 days)
find $BACKUP_DIR -name "fleet_*.sql.gz" -mtime +30 -delete
```

Schedule with cron:
```bash
0 2 * * * /scripts/daily-backup.sh
```

---

## Performance Tuning

### Connection Pooling

```typescript
// src/config/database.config.ts
const postgresConfig: TypeOrmModuleOptions = {
  // ...
  poolSize: 20,              // Connections per pool
  maxConnection: 100,        // Maximum connections
  // ...
};
```

### Query Optimization

```bash
# Enable slow query logging
ALTER SYSTEM SET log_min_duration_statement = 1000;  # Log queries > 1s
ALTER SYSTEM SET log_statement = 'all';               # Log all statements
```

### Caching Strategy

For future enhancement:

```typescript
// Add Redis cache layer
import * as redis from 'redis';

const cache = redis.createClient({ host: 'redis', port: 6379 });

// Cache current status queries
async function getCurrentStatus(vehicleId: string) {
  const cacheKey = `current:${vehicleId}`;
  const cached = await cache.get(cacheKey);
  if (cached) return JSON.parse(cached);
  
  const result = await db.query(...);
  cache.setex(cacheKey, 60, JSON.stringify(result));  // 60s TTL
  return result;
}
```

---

## Security Hardening

### 1. Database Security

```sql
-- Restrict user permissions
REVOKE ALL ON DATABASE fleet_platform FROM PUBLIC;
GRANT CONNECT ON DATABASE fleet_platform TO fleet_user;

-- Create read-only user for analytics
CREATE ROLE fleet_analytics WITH LOGIN PASSWORD 'analytics_pwd';
GRANT CONNECT ON DATABASE fleet_platform TO fleet_analytics;
GRANT USAGE ON SCHEMA public TO fleet_analytics;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO fleet_analytics;
```

### 2. API Security

Add to `app.module.ts`:

```typescript
import { RateLimitGuard } from '@nestjs/throttler';

app.useGlobalGuards(new RateLimitGuard());

// Configure rate limiting
app.use(
  rateLimit({
    windowMs: 60 * 1000,        // 1 minute
    max: 10000,                 // requests per window
    message: 'Too many requests'
  })
);
```

### 3. HTTPS/TLS

```typescript
// main.ts
import * as fs from 'fs';

const httpsOptions = {
  key: fs.readFileSync('/etc/ssl/private/key.pem'),
  cert: fs.readFileSync('/etc/ssl/certs/cert.pem'),
};

await app.listen(443, '0.0.0.0', () => {
  console.log('HTTPS server listening on 443');
});
```

### 4. API Keys

```typescript
// Add to guards
import { CanActivate, Injectable } from '@nestjs/common';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.headers['x-api-key'];
    return this.validateApiKey(apiKey);
  }

  private validateApiKey(apiKey: string): boolean {
    const validKeys = process.env.VALID_API_KEYS?.split(',') || [];
    return validKeys.includes(apiKey);
  }
}
```

---

## Health Check & Monitoring

### Liveness Probe

```http
GET /health
```

Returns 200 if system is healthy.

### Metrics Endpoint (Optional)

Add Prometheus metrics:

```bash
npm install @nestjs/metrics prom-client
```

### Log Aggregation

```bash
# View logs
kubectl logs -f deployment/fleet-ingestion

# Search logs
kubectl logs deployment/fleet-ingestion | grep ERROR
```

---

## Rollback Procedure

```bash
# If deployment fails, rollback
kubectl rollout undo deployment/fleet-ingestion

# Check status
kubectl rollout status deployment/fleet-ingestion

# Get deployment history
kubectl rollout history deployment/fleet-ingestion
```

---

## Post-Deployment Validation

```bash
#!/bin/bash

echo "Testing health endpoint..."
curl -s http://localhost:3000/health | jq .

echo "Testing ingestion endpoint..."
curl -X POST http://localhost:3000/v1/telemetry/meter \
  -H "Content-Type: application/json" \
  -d '{
    "meterId": "test_meter",
    "kwhConsumedAc": 100,
    "voltage": 240,
    "timestamp": "'$(date -u +%Y-%m-%dT%H:%M:%SZ)'"
  }'

echo "Testing analytics endpoint..."
curl http://localhost:3000/v1/analytics/current/test_vehicle

echo "✅ Deployment validation complete!"
```

---

## Support & Troubleshooting

### Common Issues

**Database Connection Failed**
```bash
# Check PostgreSQL is running
docker ps | grep postgres

# Check connection
psql -h localhost -U fleet_user -d fleet_platform -c "SELECT NOW();"
```

**High Memory Usage**
```bash
# Reduce connection pool size
DB_POOL_SIZE=10

# Reduce memory in database config
work_mem = 5MB
```

**Slow Queries**
```sql
-- Check slow queries
SELECT query, calls, mean_time 
FROM pg_stat_statements 
ORDER BY mean_time DESC LIMIT 10;
```

For additional support, see [docs/ARCHITECTURE.md](./ARCHITECTURE.md).
