import { Module } from '@nestjs/common';
import { HealthController } from './health.controller.js';
import { StocksModule } from './stocks.module.js';

@Module({ imports: [StocksModule], controllers: [HealthController] })
export class AppModule {}
