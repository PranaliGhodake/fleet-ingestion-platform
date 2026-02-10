import { IsString, IsNumber, IsISO8601, Min, Max } from 'class-validator';

/**
 * Incoming meter telemetry from Smart Meter
 * Grid-side AC consumption measurement
 */
export class MeterTelemetryDto {
  @IsString()
  meterId: string;

  @IsNumber()
  @Min(0)
  kwhConsumedAc: number;

  @IsNumber()
  @Min(0)
  voltage: number;

  @IsISO8601()
  timestamp: string;
}
