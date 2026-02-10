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
 * - Latest vehicle/charger readings for dashboard
 * - UPSERT strategy (one record per vehicle)
 * - Indexed for fast lookup by vehicleId
 */
@Entity('vehicle_current_status')
@Index(['vehicleId'], { unique: true })
@Index(['timestamp'])
export class VehicleCurrentStatus {
  @PrimaryColumn('varchar')
  vehicleId: string;

  @Column('decimal', { precision: 5, scale: 2 })
  soc: number; // State of Charge percentage (0-100)

  @Column('decimal', { precision: 15, scale: 4 })
  kwhDeliveredDc: number;

  @Column('decimal', { precision: 6, scale: 2 })
  batteryTemp: number; // Celsius

  @Column('timestamp with time zone')
  timestamp: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
