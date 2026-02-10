import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { IngestionService } from './ingestion.service';
import { IngestionController } from './ingestion.controller';
import { MeterCurrentStatus } from '@/entities/meter-current-status.entity';
import { MeterHistory } from '@/entities/meter-history.entity';
import { VehicleCurrentStatus } from '@/entities/vehicle-current-status.entity';
import { VehicleHistory } from '@/entities/vehicle-history.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      MeterCurrentStatus,
      MeterHistory,
      VehicleCurrentStatus,
      VehicleHistory,
    ]),
  ],
  controllers: [IngestionController],
  providers: [IngestionService],
  exports: [IngestionService],
})
export class IngestionModule {}
