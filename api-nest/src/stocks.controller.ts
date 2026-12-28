import { BadRequestException, Controller, Get, Param, Query } from '@nestjs/common';
import { isTimeframe, StocksService } from './stocks.service.js';
import { benchmarks } from './markets.js';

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

  @Get('portfolio')
  portfolio(@Query('symbols') symbols: string, @Query('base') base = 'USD') {
    const tickers = typeof symbols === 'string' ? [...new Set(symbols.split(','))] : [];
    if (!tickers.length || tickers.length > 20 || !['USD', 'EUR', 'INR'].includes(base)) {
      throw new BadRequestException('Choose 1–20 symbols and a USD, EUR or INR base.');
    }
    return this.stocks.portfolio(tickers, base);
  }

  @Get('search')
  search(@Query('q') query: unknown, @Query('market') market?: string) {
    if (typeof query !== 'string' || query.trim().length < 2 || query.length > 80) {
      throw new BadRequestException('Enter a ticker or company name of 2 to 80 characters.');
    }
    if (market !== undefined && !['US', 'Europe', 'India'].includes(market)) {
      throw new BadRequestException('Market must be US, Europe, or India.');
    }
    return this.stocks.search(query.trim(), market);
  }

  @Get('indices')
  indices(@Query('market') market: string) {
    if (typeof market !== 'string' || !Object.hasOwn(benchmarks, market)) {
      throw new BadRequestException('Market must be US, Europe, or India.');
    }
    return this.stocks.indices(market as keyof typeof benchmarks);
  }

  @Get(':symbol')
  quote(@Param('symbol') symbol: string) {
    return this.stocks.quote(symbol);
  }

  @Get(':symbol/risk')
  risk(@Param('symbol') symbol: string) {
    return this.stocks.analyze(symbol, 'forecast');
  }

  @Get(':symbol/anomalies')
  anomalies(@Param('symbol') symbol: string) {
    return this.stocks.analyze(symbol, 'anomalies');
  }

  @Get(':symbol/sentiment')
  sentiment(@Param('symbol') symbol: string) {
    return this.stocks.sentiment(symbol);
  }

  @Get(':symbol/history')
  history(@Param('symbol') symbol: string, @Query('timeframe') timeframe: unknown = '1d',
    @Query('warmup') warmup?: string) {
    if (!isTimeframe(timeframe)) {
      throw new BadRequestException('Unsupported timeframe.');
    }
    return this.stocks.history(symbol, timeframe, warmup === 'true');
  }
}
