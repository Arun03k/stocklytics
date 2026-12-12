import { Module } from '@nestjs/common';
import { StocksController } from './stocks.controller.js';
import { StocksService } from './stocks.service.js';
import { TwelveData } from './twelve-data.js';
import { YahooFinance } from './yahoo-finance.js';

@Module({ controllers: [StocksController], providers: [StocksService, TwelveData, YahooFinance] })
export class StocksModule {}
