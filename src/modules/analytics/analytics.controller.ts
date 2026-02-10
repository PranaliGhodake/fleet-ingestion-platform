import { Controller, Get, Param, Query } from '@nestjs/common';
import { AnalyticsService } from './analytics.service';
import { PerformanceAnalyticsDto } from '@/dtos/performance-analytics.dto';

/**
 * Analytics API Controller
 * Provides fast analytical insights into power efficiency and vehicle performance
 */
@Controller('v1/analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  /**
   * GET /v1/analytics/performance/:vehicleId
   * 
   * Returns 24-hour summary:
   * - Total energy consumed (AC) vs. delivered (DC)
   * - Efficiency Ratio (DC/AC)
   * - Average battery temperature
   * 
   * Query params:
   * - hoursBack: Optional, default 24
   * 
   * Performance: O(log n) index scan, not full table scan
   */
  @Get('performance/:vehicleId')
  async getPerformanceAnalytics(
    @Param('vehicleId') vehicleId: string,
    @Query('hoursBack') hoursBack?: string,
  ): Promise<PerformanceAnalyticsDto> {
    const hours = hoursBack ? parseInt(hoursBack) : 24;
    return this.analyticsService.getPerformanceAnalytics(vehicleId, hours);
  }

  /**
   * GET /v1/analytics/current/:vehicleId
   * Real-time vehicle status from HOT store
   * Returns instant dashboard data
   */
  @Get('current/:vehicleId')
  async getCurrentStatus(
    @Param('vehicleId') vehicleId: string,
  ) {
    return this.analyticsService.getCurrentVehicleStatus(vehicleId);
  }

  /**
   * GET /v1/analytics/efficiency-alerts
   * fleet-wide view of vehicles with efficiency issues
   * Identifies potential hardware faults
   */
  @Get('efficiency-alerts')
  async getEfficiencyAlerts(
    @Query('threshold') threshold?: string,
  ) {
    const efficiencyThreshold = threshold ? parseFloat(threshold) : 85;
    return this.analyticsService.getFleetsEfficiencyAlert(efficiencyThreshold);
  }
}
