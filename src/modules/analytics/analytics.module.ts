import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AnalyticsService } from './analytics.service';
import { AnalyticsController } from './analytics.controller';
import { VehicleHistory } from '@/entities/vehicle-history.entity';
import { MeterHistory } from '@/entities/meter-history.entity';
import { VehicleCurrentStatus } from '@/entities/vehicle-current-status.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      VehicleHistory,
      MeterHistory,
      VehicleCurrentStatus,
    ]),
  ],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
