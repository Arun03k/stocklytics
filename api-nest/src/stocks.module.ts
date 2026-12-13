import { Module } from '@nestjs/common';
import { StocksController } from './stocks.controller.js';
import { StocksService } from './stocks.service.js';
import { TwelveData } from './twelve-data.js';
import { YahooFinance } from './yahoo-finance.js';
import { HistoryStore } from './history-store.js';
import { HistoryRefresh } from './history-refresh.js';

@Module({
  controllers: [StocksController],
  providers: [StocksService, TwelveData, YahooFinance, HistoryStore, HistoryRefresh],
  exports: [HistoryStore],
})
export class StocksModule {}
