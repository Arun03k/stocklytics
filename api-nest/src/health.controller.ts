import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { HistoryStore } from './history-store.js';

@Controller('health')
export class HealthController {
  constructor(private readonly history: HistoryStore) {}

  @Get()
  async check() {
    try {
      await this.history.ping();
    } catch {
      throw new ServiceUnavailableException('PostgreSQL history is unavailable.');
    }
    return { status: 'healthy', service: 'stocklytics-nest-api' };
  }
}
