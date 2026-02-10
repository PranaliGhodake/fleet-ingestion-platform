import { Controller, Post, Body, HttpCode, HttpStatus } from '@nestjs/common';
import { IngestionService } from './ingestion.service';
import { MeterTelemetryDto } from '@/dtos/meter-telemetry.dto';
import { VehicleTelemetryDto } from '@/dtos/vehicle-telemetry.dto';

/**
 * Polymorphic Ingestion Controller
 * Accepts two distinct types of telemetry via REST API
 */
@Controller('v1/telemetry')
export class IngestionController {
  constructor(private readonly ingestionService: IngestionService) {}

  /**
   * Single meter reading from Smart Meter
   * 1-minute heartbeat from grid-side device
   */
  @Post('meter')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingestMeter(@Body() telemetry: MeterTelemetryDto): Promise<void> {
    await this.ingestionService.ingestMeterTelemetry(telemetry);
  }

  /**
   * Batch meter readings
   * Optimized for bulk ingestion
   */
  @Post('meter/batch')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingestMeterBatch(
    @Body() telemetries: MeterTelemetryDto[],
  ): Promise<void> {
    await this.ingestionService.ingestMeterTelemetryBatch(telemetries);
  }

  /**
   * Single vehicle reading from EV & Charger
   * 1-minute heartbeat from vehicle-side device
   */
  @Post('vehicle')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingestVehicle(@Body() telemetry: VehicleTelemetryDto): Promise<void> {
    await this.ingestionService.ingestVehicleTelemetry(telemetry);
  }

  /**
   * Batch vehicle readings
   * Optimized for bulk ingestion
   */
  @Post('vehicle/batch')
  @HttpCode(HttpStatus.ACCEPTED)
  async ingestVehicleBatch(
    @Body() telemetries: VehicleTelemetryDto[],
  ): Promise<void> {
    await this.ingestionService.ingestVehicleTelemetryBatch(telemetries);
  }
}
