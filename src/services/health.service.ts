import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

/**
 * Health Check Service
 * Verifies database connectivity and system status
 */
@Injectable()
export class HealthService {
  constructor(private dataSource: DataSource) {}

  async check() {
    try {
      const db = await this.dataSource.query('SELECT NOW()');
      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        status: 'error',
        database: 'disconnected',
        error: errorMessage,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
