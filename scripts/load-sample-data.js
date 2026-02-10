#!/usr/bin/env node

/**
 * Sample Data Loader for Fleet Platform
 * Generates realistic telemetry and pushes to ingestion endpoints
 * 
 * Usage:
 *   npm install axios
 *   node scripts/load-sample-data.js
 */

const http = require('http');

const API_BASE = 'http://localhost:3000/v1/telemetry';
const BATCH_SIZE = 10;
const TOTAL_BATCHES = 5; // 50 readings total

/**
 * Generate realistic meter readings
 * AC power typically stable with small variations
 */
function generateMeterData(batch) {
  const meterIds = ['meter_001', 'meter_002', 'meter_003'];
  const readings = [];

  for (let i = 0; i < BATCH_SIZE; i++) {
    const meterId = meterIds[Math.floor(Math.random() * meterIds.length)];
    const baseAC = 130 + Math.random() * 40; // 130-170 kWh range
    const voltage = 236 + Math.random() * 8; // 236-244V range

    readings.push({
      meterId,
      kwhConsumedAc: Math.round(baseAC * 100) / 100,
      voltage: Math.round(voltage * 10) / 10,
      timestamp: new Date(Date.now() - (TOTAL_BATCHES - batch) * 60000).toISOString(),
    });
  }

  return readings;
}

/**
 * Generate realistic vehicle readings
 * SoC changes gradually, temperature varies, efficiency ratio ~85%
 */
function generateVehicleData(batch) {
  const vehicleIds = ['vehicle_001', 'vehicle_002', 'vehicle_003', 'vehicle_004'];
  const readings = [];

  for (let i = 0; i < BATCH_SIZE; i++) {
    const vehicleId = vehicleIds[Math.floor(Math.random() * vehicleIds.length)];

    // SoC gradually changes (0-2% per minute is realistic for charger)
    const baseSoC = 40 + Math.random() * 60;
    const socValue = Math.max(0, Math.min(100, baseSoC));

    // DC delivered: ~85% of AC consumed
    // So if AC is 150 kWh, DC is roughly 127.5 kWh
    const acConsumedEstimate = 130 + Math.random() * 40;
    const dcDelivered = acConsumedEstimate * 0.85 + (Math.random() - 0.5) * 5;

    // Battery temperature: 35-55°C is normal operating range
    const batteryTemp = 35 + Math.random() * 20;

    readings.push({
      vehicleId,
      soc: Math.round(socValue * 100) / 100,
      kwhDeliveredDc: Math.round(dcDelivered * 100) / 100,
      batteryTemp: Math.round(batteryTemp * 100) / 100,
      timestamp: new Date(Date.now() - (TOTAL_BATCHES - batch) * 60000).toISOString(),
    });
  }

  return readings;
}

/**
 * POST data to API endpoint
 */
function postData(endpoint, data) {
  return new Promise((resolve, reject) => {
    const url = new URL(`${API_BASE}${endpoint}`);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
    };

    const req = http.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        if (res.statusCode === 202 || res.statusCode === 200) {
          resolve();
        } else {
          reject(new Error(`Status ${res.statusCode}: ${responseData}`));
        }
      });
    });

    req.on('error', reject);
    req.write(JSON.stringify(data));
    req.end();
  });
}

/**
 * Main execution
 */
async function main() {
  console.log('🚀 Fleet Platform - Sample Data Loader\n');
  console.log(`Target: ${API_BASE}`);
  console.log(`Batches: ${TOTAL_BATCHES} (${BATCH_SIZE} readings each)\n`);

  try {
    // Load meter data
    console.log('📊 Loading meter telemetry...');
    for (let batch = 1; batch <= TOTAL_BATCHES; batch++) {
      const meterData = generateMeterData(batch);
      await postData('/meter/batch', meterData);
      console.log(`  ✓ Batch ${batch}: ${meterData.length} meter readings`);
    }

    console.log('\n🔋 Loading vehicle telemetry...');
    for (let batch = 1; batch <= TOTAL_BATCHES; batch++) {
      const vehicleData = generateVehicleData(batch);
      await postData('/vehicle/batch', vehicleData);
      console.log(`  ✓ Batch ${batch}: ${vehicleData.length} vehicle readings`);
    }

    console.log('\n✨ Sample data loaded successfully!');
    console.log('\nNow try:');
    console.log('  GET http://localhost:3000/v1/analytics/performance/vehicle_001');
    console.log('  GET http://localhost:3000/v1/analytics/efficiency-alerts');
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();
