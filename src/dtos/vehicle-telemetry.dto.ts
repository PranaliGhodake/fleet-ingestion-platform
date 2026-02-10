import { IsString, IsNumber, IsISO8601, Min, Max } from 'class-validator';

/**
 * Incoming vehicle telemetry from EV & Charger
 * Vehicle-side DC delivery and battery performance metrics
 */
export class VehicleTelemetryDto {
  @IsString()
  vehicleId: string;

  @IsNumber()
  @Min(0)
  @Max(100)
  soc: number; // State of Charge: 0-100%

  @IsNumber()
  @Min(0)
  kwhDeliveredDc: number;

  @IsNumber()
  @Min(-50)
  @Max(100)
  batteryTemp: number; // Celsius: reasonable range for battery

  @IsISO8601()
  timestamp: string;
}
