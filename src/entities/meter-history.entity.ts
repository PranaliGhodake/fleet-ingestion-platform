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
 * - Composite index on (meterId, timestamp) for 24-hour analytics
 * - Partition-ready design (can partition by timestamp)
 */
@Entity('meter_history')
@Index('idx_meter_history_id_time', (entity: MeterHistory) => [entity.meterId, entity.timestamp])
@Index('idx_meter_history_id', (entity: MeterHistory) => [entity.meterId])
@Index('idx_meter_history_time', (entity: MeterHistory) => [entity.timestamp])
export class MeterHistory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column('varchar')
  meterId: string;

  @Column('decimal', { precision: 15, scale: 4 })
  kwhConsumedAc: number;

  @Column('decimal', { precision: 10, scale: 2 })
  voltage: number;

  @Column('timestamp with time zone')
  timestamp: Date;

  @CreateDateColumn()
  createdAt: Date;
}
