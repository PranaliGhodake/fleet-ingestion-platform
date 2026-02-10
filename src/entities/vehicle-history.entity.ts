import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

/**
 * HISTORICAL STORE (COLD)
 * - Append-only audit trail for billions of readings
 * - INSERT-only strategy
 * - Composite index on (vehicleId, timestamp) for 24-hour analytics
 * - Partition-ready design (can partition by timestamp)
 */
@Entity('vehicle_history')
@Index('idx_vehicle_history_id_time', (entity: VehicleHistory) => [entity.vehicleId, entity.timestamp])
@Index('idx_vehicle_history_id', (entity: VehicleHistory) => [entity.vehicleId])
@Index('idx_vehicle_history_time', (entity: VehicleHistory) => [entity.timestamp])
export class VehicleHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar')
  vehicleId: string;

  @Column('decimal', { precision: 5, scale: 2 })
  soc: number; // State of Charge percentage

  @Column('decimal', { precision: 15, scale: 4 })
  kwhDeliveredDc: number;

  @Column('decimal', { precision: 6, scale: 2 })
  batteryTemp: number; // Celsius

  @Column('timestamp with time zone')
  timestamp: Date;

  @CreateDateColumn()
  createdAt: Date;
}
