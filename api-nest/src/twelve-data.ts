import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

type RecordData = Record<string, unknown>;
type CacheEntry = { expires: number; pending: Promise<RecordData> };

export function record(value: unknown): RecordData {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new BadGatewayException('Invalid market-data response.');
  }
  return value as RecordData;
}

export function numeric(value: unknown, optional: true): number | null;
export function numeric(value: unknown, optional?: false): number;
export function numeric(value: unknown, optional = false): number | null {
  if (optional && (value == null || value === '')) return null;
  if ((typeof value === 'number' || (typeof value === 'string' && value.trim())) && Number.isFinite(Number(value))) {
    return Number(value);
  }
  throw new BadGatewayException('Invalid market-data number.');
}

@Injectable()
export class TwelveData {
  private readonly key = process.env.TWELVE_DATA_API_KEY?.trim() || 'demo';
  readonly demo = this.key === 'demo';
  private readonly cache = new Map<string, CacheEntry>();
  private rateLimitedUntil = 0;

  async request(path: string, params: Record<string, string>, ttl: number) {
    const url = new URL(path, 'https://api.twelvedata.com');
    url.search = new URLSearchParams(params).toString();
    const cacheKey = url.href;
    const existing = this.cache.get(cacheKey);
    if (existing && existing.expires > Date.now()) return existing.pending;

    const entry = {
      expires: Infinity,
      pending: this.load(url).then(data => {
        entry.expires = Date.now() + ttl;
        return data;
      }).catch((error: unknown) => {
        entry.expires = Date.now() + 60_000;
        throw error;
      }),
    };
    this.cache.set(cacheKey, entry);
    return entry.pending;
  }

  private async load(url: URL) {
    if (Date.now() < this.rateLimitedUntil) {
      throw new ServiceUnavailableException('Market-data provider rate limit reached. Try again shortly.');
    }

    let response: Response;
    let payload: unknown;
    try {
      response = await fetch(url, {
        headers: { Authorization: `apikey ${this.key}` },
        signal: AbortSignal.timeout(8000),
        redirect: 'error',
      });
      payload = await response.json();
    } catch {
      throw new BadGatewayException('Could not reach the market-data provider.');
    }

    const data = record(payload);
    if (response.status === 429 || Number(data.code) === 429) {
      this.rateLimitedUntil = Date.now() + 60_000;
      throw new ServiceUnavailableException('Market-data provider rate limit reached. Try again shortly.');
    }
    if (!response.ok || data.status === 'error') {
      throw new BadGatewayException('Market-data provider rejected the request. Check the API key and plan.');
    }
    return data;
  }
}
