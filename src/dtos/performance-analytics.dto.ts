/**
 * 24-hour performance analytics for a vehicle
 */
export class PerformanceAnalyticsDto {
  vehicleId: string;

  // Energy metrics
  totalEnergyConsumedAc: number; // Total AC from grid
  totalEnergyDeliveredDc: number; // Total DC to battery
  efficiencyRatio: number; // DC/AC ratio (percentage)

  // Battery metrics
  averageBatteryTemp: number; // Celsius
  minBatteryTemp: number;
  maxBatteryTemp: number;

  // Analysis period
  startTime: Date;
  endTime: Date;

  // Data quality
  recordCount: number; // Number of readings in period
}
