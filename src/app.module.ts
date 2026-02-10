import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import postgresConfig from './config/database.config';
import { IngestionModule } from './modules/ingestion/ingestion.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { MeterCurrentStatus } from './entities/meter-current-status.entity';
import { MeterHistory } from './entities/meter-history.entity';
import { VehicleCurrentStatus } from './entities/vehicle-current-status.entity';
import { VehicleHistory } from './entities/vehicle-history.entity';
import { HealthController } from './controllers/health.controller';
import { HealthService } from './services/health.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRoot({
      ...postgresConfig,
      entities: [
        MeterCurrentStatus,
        MeterHistory,
        VehicleCurrentStatus,
        VehicleHistory,
      ],
    }),
    IngestionModule,
    AnalyticsModule,
  ],
  controllers: [HealthController],
  providers: [HealthService],
})
export class AppModule {}
