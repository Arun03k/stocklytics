import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { HistoryStore } from './history-store.js';
import { StocksService } from './stocks.service.js';

@Injectable()
export class HistoryRefresh implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(HistoryRefresh.name);
  private readonly symbols = [...new Set((process.env.HISTORY_REFRESH_SYMBOLS ?? '')
    .split(',').map(symbol => symbol.trim().toUpperCase()).filter(Boolean))];
  private readonly minutes = Number(process.env.HISTORY_REFRESH_INTERVAL_MINUTES ?? 60);
  private stopped = false;
  private timer?: ReturnType<typeof setTimeout>;
  private active?: Promise<void>;

  constructor(private readonly stocks: StocksService, private readonly store: HistoryStore) {}

  onApplicationBootstrap() {
    if (!this.store.enabled || !this.symbols.length) return;
    if (!Number.isInteger(this.minutes) || this.minutes < 15 || this.minutes > 1440) {
      throw new Error('HISTORY_REFRESH_INTERVAL_MINUTES must be an integer between 15 and 1440.');
    }
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.active;
  }

  private schedule(delay: number) {
    this.timer = setTimeout(() => {
      this.active = this.refresh().finally(() => {
        if (!this.stopped) this.schedule(this.minutes * 60_000);
      });
    }, delay);
    this.timer.unref();
  }

  private async refresh() {
    for (const symbol of this.symbols) {
      if (this.stopped) break;
      try {
        await this.stocks.history(symbol, 'y');
      } catch {
        this.logger.warn(`Could not refresh daily history for ${symbol}; retrying next cycle.`);
      }
    }
  }
}
