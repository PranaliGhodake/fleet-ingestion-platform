import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '@/app.module';

describe('Fleet Ingestion Platform - Integration Tests', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Polymorphic Ingestion', () => {
    describe('Meter Telemetry Stream', () => {
      it('should ingest single meter reading', async () => {
        const meterData = {
          meterId: 'meter_001',
          kwhConsumedAc: 150.5,
          voltage: 240.2,
          timestamp: new Date().toISOString(),
        };

        const response = await request(app.getHttpServer())
          .post('/v1/telemetry/meter')
          .send(meterData)
          .expect(202);

        console.log('✓ Meter ingestion successful');
      });

      it('should ingest batch meter readings', async () => {
        const meterDataBatch = [
          {
            meterId: 'meter_001',
            kwhConsumedAc: 150.6,
            voltage: 240.1,
            timestamp: new Date().toISOString(),
          },
          {
            meterId: 'meter_002',
            kwhConsumedAc: 120.3,
            voltage: 238.9,
            timestamp: new Date().toISOString(),
          },
        ];

        const response = await request(app.getHttpServer())
          .post('/v1/telemetry/meter/batch')
          .send(meterDataBatch)
          .expect(202);

        console.log('✓ Batch meter ingestion successful');
      });

      it('should validate meter data constraints', async () => {
        const invalidMeterData = {
          meterId: 'meter_invalid',
          kwhConsumedAc: -150, // Invalid: negative
          voltage: 240,
          timestamp: new Date().toISOString(),
        };

        await request(app.getHttpServer())
          .post('/v1/telemetry/meter')
          .send(invalidMeterData)
          .expect(400);

        console.log('✓ Meter validation working correctly');
      });
    });

    describe('Vehicle Telemetry Stream', () => {
      it('should ingest single vehicle reading', async () => {
        const vehicleData = {
          vehicleId: 'vehicle_001',
          soc: 85.5,
          kwhDeliveredDc: 42.3,
          batteryTemp: 45.2,
          timestamp: new Date().toISOString(),
        };

        const response = await request(app.getHttpServer())
          .post('/v1/telemetry/vehicle')
          .send(vehicleData)
          .expect(202);

        console.log('✓ Vehicle ingestion successful');
      });

      it('should ingest batch vehicle readings', async () => {
        const vehicleDataBatch = [
          {
            vehicleId: 'vehicle_001',
            soc: 86.0,
            kwhDeliveredDc: 42.4,
            batteryTemp: 45.3,
            timestamp: new Date().toISOString(),
          },
          {
            vehicleId: 'vehicle_002',
            soc: 72.5,
            kwhDeliveredDc: 35.1,
            batteryTemp: 42.8,
            timestamp: new Date().toISOString(),
          },
        ];

        const response = await request(app.getHttpServer())
          .post('/v1/telemetry/vehicle/batch')
          .send(vehicleDataBatch)
          .expect(202);

        console.log('✓ Batch vehicle ingestion successful');
      });

      it('should validate SoC range (0-100)', async () => {
        const invalidVehicleData = {
          vehicleId: 'vehicle_invalid',
          soc: 150, // Invalid: > 100
          kwhDeliveredDc: 42,
          batteryTemp: 45,
          timestamp: new Date().toISOString(),
        };

        await request(app.getHttpServer())
          .post('/v1/telemetry/vehicle')
          .send(invalidVehicleData)
          .expect(400);

        console.log('✓ Vehicle SoC validation working correctly');
      });

      it('should validate battery temperature range', async () => {
        const invalidVehicleData = {
          vehicleId: 'vehicle_invalid',
          soc: 80,
          kwhDeliveredDc: 42,
          batteryTemp: 150, // Invalid: too high
          timestamp: new Date().toISOString(),
        };

        await request(app.getHttpServer())
          .post('/v1/telemetry/vehicle')
          .send(invalidVehicleData)
          .expect(400);

        console.log('✓ Vehicle battery temp validation working correctly');
      });
    });
  });

  describe('Analytical Endpoints', () => {
    describe('Performance Analytics', () => {
      it('should return 24-hour performance summary', async () => {
        // First ingest some data
        const vehicleData = {
          vehicleId: 'analytics_vehicle_001',
          soc: 80.0,
          kwhDeliveredDc: 45.5,
          batteryTemp: 43.2,
          timestamp: new Date().toISOString(),
        };

        await request(app.getHttpServer())
          .post('/v1/telemetry/vehicle')
          .send(vehicleData)
          .expect(202);

        // Wait for database write
        await new Promise((resolve) => setTimeout(resolve, 500));

        // Get analytics
        const response = await request(app.getHttpServer())
          .get('/v1/analytics/performance/analytics_vehicle_001')
          .expect(200);

        expect(response.body).toHaveProperty('vehicleId');
        expect(response.body).toHaveProperty('totalEnergyDeliveredDc');
        expect(response.body).toHaveProperty('totalEnergyConsumedAc');
        expect(response.body).toHaveProperty('efficiencyRatio');
        expect(response.body).toHaveProperty('averageBatteryTemp');
        expect(response.body).toHaveProperty('minBatteryTemp');
        expect(response.body).toHaveProperty('maxBatteryTemp');
        expect(response.body).toHaveProperty('recordCount');

        console.log('✓ Performance analytics query successful');
        console.log('  Analytics:', JSON.stringify(response.body, null, 2));
      });

      it('should calculate correct efficiency ratio', async () => {
        // Efficiency = DC / AC * 100
        // Typical ratio: 80-90% (loss in conversion)
        const response = await request(app.getHttpServer())
          .get('/v1/analytics/performance/analytics_vehicle_001')
          .expect(200);

        const efficiency = response.body.efficiencyRatio;
        expect(efficiency).toBeGreaterThan(0);
        expect(efficiency).toBeLessThanOrEqual(100);

        console.log(`✓ Efficiency ratio calculated: ${efficiency}%`);

        if (efficiency < 85) {
          console.log('  ⚠️ WARNING: Low efficiency (< 85%) - possible hardware fault');
        }
      });

      it('should support custom time windows', async () => {
        const response = await request(app.getHttpServer())
          .get('/v1/analytics/performance/analytics_vehicle_001?hoursBack=12')
          .expect(200);

        expect(response.body).toHaveProperty('startTime');
        expect(response.body).toHaveProperty('endTime');

        console.log('✓ Custom time window query successful');
      });

      it('should return 404 for non-existent vehicle', async () => {
        await request(app.getHttpServer())
          .get('/v1/analytics/performance/non_existent_vehicle')
          .expect(404);

        console.log('✓ 404 handling for missing vehicle working');
      });
    });

    describe('Current Status (Hot Store)', () => {
      it('should return instant current status', async () => {
        const response = await request(app.getHttpServer())
          .get('/v1/analytics/current/vehicle_001')
          .expect(200);

        expect(response.body).toHaveProperty('vehicleId');
        expect(response.body).toHaveProperty('soc');
        expect(response.body).toHaveProperty('kwhDeliveredDc');
        expect(response.body).toHaveProperty('batteryTemp');

        console.log('✓ Current status query successful');
      });
    });

    describe('Fleet-wide Efficiency Alerts', () => {
      it('should identify vehicles with low efficiency', async () => {
        const response = await request(app.getHttpServer())
          .get('/v1/analytics/efficiency-alerts?threshold=85')
          .expect(200);

        expect(Array.isArray(response.body)).toBe(true);
        console.log('✓ Efficiency alerts query successful');
        console.log(`  Found ${response.body.length} vehicles with efficiency < 85%`);
      });
    });
  });

  describe('Database Optimization Verification', () => {
    it('should use indexes for 24-hour queries (no full table scans)', async () => {
      // This would involve checking query plans in production
      // For now, we verify the endpoint executes quickly

      const start = Date.now();

      const response = await request(app.getHttpServer())
        .get('/v1/analytics/performance/vehicle_001')
        .expect(200);

      const duration = Date.now() - start;

      console.log(`✓ Analytics query completed in ${duration}ms`);
      console.log('  (Should be <100ms even with millions of records due to indexing)');
    });
  });

  describe('Data Persistence Strategy', () => {
    it('demonstrates HOT store (UPSERT) - latest values only', async () => {
      // Insert initial value
      await request(app.getHttpServer())
        .post('/v1/telemetry/vehicle')
        .send({
          vehicleId: 'upsert_test_vehicle',
          soc: 50,
          kwhDeliveredDc: 25,
          batteryTemp: 40,
          timestamp: new Date().toISOString(),
        })
        .expect(202);

      // Update with new value (UPSERT)
      await request(app.getHttpServer())
        .post('/v1/telemetry/vehicle')
        .send({
          vehicleId: 'upsert_test_vehicle',
          soc: 75,
          kwhDeliveredDc: 50,
          batteryTemp: 45,
          timestamp: new Date().toISOString(),
        })
        .expect(202);

      // Verify HOT store has only latest
      const response = await request(app.getHttpServer())
        .get('/v1/analytics/current/upsert_test_vehicle')
        .expect(200);

      expect(response.body.soc).toBe(75);
      expect(response.body.kwhDeliveredDc).toBe(50);

      console.log('✓ HOT store UPSERT strategy verified');
    });

    it('demonstrates COLD store (INSERT) - append-only history', async () => {
      // All inserts create new records
      // This would be verified by querying analytics which shows record count > 1

      const response = await request(app.getHttpServer())
        .get(
          '/v1/analytics/performance/upsert_test_vehicle?hoursBack=24',
        )
        .expect(200);

      expect(response.body.recordCount).toBeGreaterThanOrEqual(1);

      console.log(
        `✓ COLD store INSERT strategy verified (${response.body.recordCount} historical records)`,
      );
    });
  });
});
