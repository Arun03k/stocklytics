import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { isTimeframe, StocksService } from './stocks.service.js';

@Controller('stocks')
export class StocksController {
  constructor(private readonly stocks: StocksService) {}

  @Get()
  list(@Query('symbols') symbols?: string) {
    if (symbols !== undefined && typeof symbols !== 'string') {
      throw new BadRequestException('Pass symbols as one comma-separated list.');
    }
    return this.stocks.list(symbols);
  }

  @Get(':symbol')
  quote(@Param('symbol') symbol: string) {
    return this.stocks.quote(symbol);
  }

  @Get(':symbol/history')
  history(@Param('symbol') symbol: string, @Query('timeframe') timeframe: unknown = '1d') {
    if (!isTimeframe(timeframe)) {
      throw new BadRequestException('Unsupported timeframe.');
    }
    return this.stocks.history(symbol, timeframe);
  }
}
