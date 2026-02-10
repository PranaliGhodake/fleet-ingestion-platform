import {
  Entity,
  PrimaryColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

/**
 * OPERATIONAL STORE (HOT)
 * - Latest meter readings for dashboard
 * - UPSERT strategy (one record per meter)
 * - Indexed for fast lookup by meterId
 */
@Entity('meter_current_status')
@Index(['meterId'], { unique: true })
@Index(['timestamp'])
export class MeterCurrentStatus {
  @PrimaryColumn('varchar')
  meterId: string;

  @Column('decimal', { precision: 15, scale: 4 })
  kwhConsumedAc: number;

  @Column('decimal', { precision: 10, scale: 2 })
  voltage: number;

  @Column('timestamp with time zone')
  timestamp: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
