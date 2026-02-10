import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MeterCurrentStatus } from '@/entities/meter-current-status.entity';
import { MeterHistory } from '@/entities/meter-history.entity';
import { VehicleCurrentStatus } from '@/entities/vehicle-current-status.entity';
import { VehicleHistory } from '@/entities/vehicle-history.entity';
import { MeterTelemetryDto } from '@/dtos/meter-telemetry.dto';
import { VehicleTelemetryDto } from '@/dtos/vehicle-telemetry.dto';

/**
 * Polymorphic Telemetry Ingestion Service
 * 
 * Handles two distinct data streams:
 * 1. Meter Stream: Grid-side AC consumption (Smart Meter)
 * 2. Vehicle Stream: Vehicle-side DC delivery & SoC (EV & Charger)
 * 
 * Strategy:
 * - HOT STORE: Current Status (UPSERT) for real-time dashboards
 * - COLD STORE: History (INSERT) for long-term audit trails
 */
@Injectable()
export class IngestionService {
  private readonly logger = new Logger(IngestionService.name);

  constructor(
    @InjectRepository(MeterCurrentStatus)
    private meterCurrentRepo: Repository<MeterCurrentStatus>,

    @InjectRepository(MeterHistory)
    private meterHistoryRepo: Repository<MeterHistory>,

    @InjectRepository(VehicleCurrentStatus)
    private vehicleCurrentRepo: Repository<VehicleCurrentStatus>,

    @InjectRepository(VehicleHistory)
    private vehicleHistoryRepo: Repository<VehicleHistory>,
  ) {}

  /**
   * Process meter telemetry from Smart Meter
   * 
   * HOT STORE: UPSERT latest reading for dashboard
   * COLD STORE: INSERT for audit trail
   */
  async ingestMeterTelemetry(telemetry: MeterTelemetryDto): Promise<void> {
    const timestamp = new Date(telemetry.timestamp);

    try {
      // 1. COLD STORE: Append-only history (audit trail)
      await this.meterHistoryRepo.insert({
        meterId: telemetry.meterId,
        kwhConsumedAc: telemetry.kwhConsumedAc,
        voltage: telemetry.voltage,
        timestamp,
      });

      // 2. HOT STORE: UPSERT for current status (atomic update)
      // PostgreSQL UPSERT: INSERT ... ON CONFLICT UPDATE
      await this.meterCurrentRepo
        .createQueryBuilder()
        .insert()
        .into(MeterCurrentStatus)
        .values({
          meterId: telemetry.meterId,
          kwhConsumedAc: telemetry.kwhConsumedAc,
          voltage: telemetry.voltage,
          timestamp,
        })
        .orUpdate(
          ['kwhConsumedAc', 'voltage', 'timestamp'],
          ['meterId'],
        )
        .execute();

      this.logger.debug(
        `Meter ${telemetry.meterId}: ${telemetry.kwhConsumedAc} kWh AC`,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `Failed to ingest meter telemetry: ${errorMessage}`,
        errorStack,
      );
      throw error;
    }
  }

  /**
   * Process vehicle telemetry from EV & Charger
   * 
   * HOT STORE: UPSERT latest reading for dashboard
   * COLD STORE: INSERT for audit trail
   */
  async ingestVehicleTelemetry(telemetry: VehicleTelemetryDto): Promise<void> {
    const timestamp = new Date(telemetry.timestamp);

    try {
      // 1. COLD STORE: Append-only history (audit trail)
      await this.vehicleHistoryRepo.insert({
        vehicleId: telemetry.vehicleId,
        soc: telemetry.soc,
        kwhDeliveredDc: telemetry.kwhDeliveredDc,
        batteryTemp: telemetry.batteryTemp,
        timestamp,
      });

      // 2. HOT STORE: UPSERT for current status (atomic update)
      // PostgreSQL UPSERT: INSERT ... ON CONFLICT UPDATE
      await this.vehicleCurrentRepo
        .createQueryBuilder()
        .insert()
        .into(VehicleCurrentStatus)
        .values({
          vehicleId: telemetry.vehicleId,
          soc: telemetry.soc,
          kwhDeliveredDc: telemetry.kwhDeliveredDc,
          batteryTemp: telemetry.batteryTemp,
          timestamp,
        })
        .orUpdate(
          ['soc', 'kwhDeliveredDc', 'batteryTemp', 'timestamp'],
          ['vehicleId'],
        )
        .execute();

      this.logger.debug(
        `Vehicle ${telemetry.vehicleId}: SoC=${telemetry.soc}%, ${telemetry.kwhDeliveredDc} kWh DC`,
      );
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      const errorStack = error instanceof Error ? error.stack : undefined;
      this.logger.error(
        `Failed to ingest vehicle telemetry: ${errorMessage}`,
        errorStack,
      );
      throw error;
    }
  }

  /**
   * Batch ingest multiple meter readings
   * Optimized for high-throughput scenarios
   */
  async ingestMeterTelemetryBatch(
    telemetries: MeterTelemetryDto[],
  ): Promise<void> {
    for (const telemetry of telemetries) {
      await this.ingestMeterTelemetry(telemetry);
    }
    this.logger.log(`Ingested ${telemetries.length} meter readings`);
  }

  /**
   * Batch ingest multiple vehicle readings
   * Optimized for high-throughput scenarios
   */
  async ingestVehicleTelemetryBatch(
    telemetries: VehicleTelemetryDto[],
  ): Promise<void> {
    for (const telemetry of telemetries) {
      await this.ingestVehicleTelemetry(telemetry);
    }
    this.logger.log(`Ingested ${telemetries.length} vehicle readings`);
  }
}
