import type { Candle, MarketProvider, Timeframe } from '../types/market';

export interface HistoricalCandlesResponse {
  symbol: string;
  interval: Timeframe;
  provider: MarketProvider;
  hasOrderSideVolume: boolean;
  fallbackReason?: string;
  candles: Candle[];
  fetchedAt: number;
}

async function safeReadJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error('Endpoint returned HTML instead of JSON');
  }
  return JSON.parse(trimmed) as T;
}

export const FULL_CHANNEL_CANDLE_LIMIT = 3500;

export class HistoricalCandleService {
  private static cache = new Map<string, HistoricalCandlesResponse>();
  private static readonly MAX_CACHE_ENTRIES = 36;

  private static setBoundedCache(key: string, value: HistoricalCandlesResponse): void {
    const now = Date.now();
    for (const [k, v] of this.cache.entries()) {
      if (now - v.fetchedAt > 120_000) {
        this.cache.delete(k);
      }
    }
    if (this.cache.has(key)) {
      this.cache.delete(key);
    }
    while (this.cache.size >= this.MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey === undefined) break;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, value);
  }

  static async fetchKlines(
    symbol: string,
    interval: Timeframe,
    limit = 400,
    endTimeMs?: number,
    forceRefresh = false
  ): Promise<HistoricalCandlesResponse> {
    const upperSymbol = symbol.toUpperCase();
    const key = `${upperSymbol}:${interval}:${limit}:${endTimeMs ?? 'latest'}`;
    const existing = this.cache.get(key);
    const ttl = interval === '1m' ? 3500 : interval === '5m' ? 8000 : 18000;

    if (!forceRefresh && existing && !endTimeMs && Date.now() - existing.fetchedAt < ttl) {
      return existing;
    }

    const params = new URLSearchParams({
      symbol: upperSymbol,
      interval,
      limit: String(limit),
    });
    if (endTimeMs) {
      params.set('endTime', String(endTimeMs));
    }
    if (forceRefresh) {
      params.set('fresh', '1');
    }

    // 1. Primary path: Express backend market proxy (includes caching + Kraken/Coinbase fallback)
    let backendErrorMsg = '';
    try {
      const res = await fetch(`/api/market/klines?${params.toString()}`);
      if (res.ok) {
        const data = await safeReadJson<HistoricalCandlesResponse>(res);
        data.candles = this.normalizeAndDeduplicate(data.candles);
        this.setBoundedCache(key, data);
        return data;
      } else {
        const errBody = await safeReadJson<{ error?: string; details?: string[] }>(res).catch(() => ({
          error: `HTTP ${res.status}`,
          details: undefined,
        }));
        backendErrorMsg = errBody.error || `HTTP ${res.status}`;
      }
    } catch (err) {
      backendErrorMsg = err instanceof Error ? err.message : 'Backend proxy unreachable';
    }

    // 2. Direct browser fallback to CORS-enabled Binance Vision public market-data API (paginated up to limit)
    try {
      const nowMs = Date.now();
      const allCandles: Candle[] = [];
      let cursorEndTime = endTimeMs;
      const maxPages = Math.ceil(limit / 1000);

      for (let page = 0; page < maxPages && allCandles.length < limit; page++) {
        const pageLimit = Math.min(1000, limit - allCandles.length);
        const directParams = new URLSearchParams({
          symbol: upperSymbol,
          interval,
          limit: String(pageLimit),
        });
        if (cursorEndTime) {
          directParams.set('endTime', String(cursorEndTime));
        }
        const bRes = await fetch(
          `https://data-api.binance.vision/api/v3/klines?${directParams.toString()}`
        );
        if (!bRes.ok) {
          if (allCandles.length > 0) break;
          throw new Error(`EthicX Analysis feed HTTP ${bRes.status}`);
        }
        const rawRows = await safeReadJson<
          Array<[number, string, string, string, string, string, number, string, number, string, string, string]>
        >(bRes);
        if (!Array.isArray(rawRows) || rawRows.length === 0) break;

        const mapped = rawRows.map((row) => {
          const openTimeMs = Number(row[0]);
          const closeTimeMs = Number(row[6]);
          return {
            time: Math.floor(openTimeMs / 1000),
            open: Number(row[1]),
            high: Number(row[2]),
            low: Number(row[3]),
            close: Number(row[4]),
            volume: Number(row[5]),
            closeTime: closeTimeMs,
            isClosed: nowMs >= closeTimeMs,
            quoteVolume: Number(row[7]),
            takerBuyBaseVolume: Number(row[9]),
          };
        });
        allCandles.unshift(...mapped);

        const oldestOpenMs = Number(rawRows[0][0]);
        if (rawRows.length < pageLimit || !Number.isFinite(oldestOpenMs)) break;
        cursorEndTime = oldestOpenMs - 1;
      }

      const candles = this.normalizeAndDeduplicate(allCandles);

      const data: HistoricalCandlesResponse = {
        symbol: upperSymbol,
        interval,
        provider: 'Binance',
        hasOrderSideVolume: true,
        candles,
        fetchedAt: Date.now(),
      };
      this.setBoundedCache(key, data);
      return data;
    } catch (directErr) {
      const directMsg = directErr instanceof Error ? directErr.message : 'EthicX Analysis feed error';
      throw new Error(`Market data unavailable (${backendErrorMsg || directMsg})`);
    }
  }

  static normalizeAndDeduplicate(candles: Candle[]): Candle[] {
    const byTime = new Map<number, Candle>();
    for (const c of candles) {
      if (
        !Number.isFinite(c.time) ||
        !Number.isFinite(c.open) ||
        !Number.isFinite(c.high) ||
        !Number.isFinite(c.low) ||
        !Number.isFinite(c.close) ||
        c.close <= 0
      ) {
        continue;
      }
      const existing = byTime.get(c.time);
      if (!existing) {
        byTime.set(c.time, c);
      } else {
        // Keep the entry with the most complete order-side volume and latest state
        const incomingHasTaker =
          c.takerBuyBaseVolume !== null && Number.isFinite(c.takerBuyBaseVolume);
        const existingHasTaker =
          existing.takerBuyBaseVolume !== null && Number.isFinite(existing.takerBuyBaseVolume);

        if (!incomingHasTaker && existingHasTaker && Math.abs(c.volume - existing.volume) < 1e-6) {
          byTime.set(c.time, {
            ...c,
            takerBuyBaseVolume: existing.takerBuyBaseVolume,
          });
        } else {
          byTime.set(c.time, c);
        }
      }
    }
    return Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  }

  static mergeHistoricalAndLive(older: Candle[], current: Candle[]): Candle[] {
    return this.normalizeAndDeduplicate([...older, ...current]);
  }
}
