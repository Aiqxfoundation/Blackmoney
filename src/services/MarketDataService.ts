import type { MarketProvider, MarketSymbol } from '../types/market';
import {
  isDynamicUsdPegStablecoin,
  isStablecoinAsset,
} from '../utils/stablecoins';

const FAVORITES_KEY = 'blackmoney_favorites_v1';
const RECENT_KEY = 'blackmoney_recent_v1';

export const CORE_DEFAULT_SYMBOLS = [
  'BTCUSDT',
  'ETHUSDT',
  'SOLUSDT',
  'BNBUSDT',
  'XRPUSDT',
  'DOGEUSDT',
  'ADAUSDT',
  'AVAXUSDT',
  'LINKUSDT',
  'LTCUSDT',
  'TRXUSDT',
  'DOTUSDT',
  'BCHUSDT',
  'SUIUSDT',
  'TONUSDT',
];

export const DEFAULT_FAVORITES = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'];

const KNOWN_COIN_META: Record<string, { name: string; rank: number }> = {
  BTC: { name: 'Bitcoin', rank: 1 },
  ETH: { name: 'Ethereum', rank: 2 },
  XRP: { name: 'XRP', rank: 3 },
  BNB: { name: 'BNB', rank: 4 },
  SOL: { name: 'Solana', rank: 5 },
  DOGE: { name: 'Dogecoin', rank: 6 },
  ADA: { name: 'Cardano', rank: 7 },
  TRX: { name: 'TRON', rank: 8 },
  AVAX: { name: 'Avalanche', rank: 9 },
  LINK: { name: 'Chainlink', rank: 10 },
  SUI: { name: 'Sui', rank: 11 },
  TON: { name: 'Toncoin', rank: 12 },
  DOT: { name: 'Polkadot', rank: 13 },
  BCH: { name: 'Bitcoin Cash', rank: 14 },
  LTC: { name: 'Litecoin', rank: 15 },
};

export interface SymbolsResponse {
  provider: MarketProvider;
  symbols: MarketSymbol[];
  updatedAt: number;
  fallbackReason?: string;
}

async function safeReadJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error('Server returned HTML instead of JSON');
  }
  return JSON.parse(trimmed) as T;
}

export class MarketDataService {
  private static symbolCache: SymbolsResponse | null = null;

  static async fetchVerifiedSymbols(forceRefresh = false): Promise<SymbolsResponse> {
    if (!forceRefresh && this.symbolCache && Date.now() - this.symbolCache.updatedAt < 15_000) {
      return this.symbolCache;
    }

    try {
      const res = await fetch('/api/market/symbols');
      if (res.ok) {
        const data = await safeReadJson<SymbolsResponse>(res);
        const filtered: SymbolsResponse = {
          ...data,
          symbols: Array.isArray(data.symbols)
            ? data.symbols.filter((s) => !isStablecoinAsset(s.baseAsset || s.symbol, s.name))
            : [],
        };
        this.symbolCache = filtered;
        return filtered;
      }
    } catch {
      // Fall through to direct Binance Vision CORS endpoint if backend proxy is unavailable or returned HTML
    }

    // Direct CORS fallback to primary Binance public market-data API
    const [infoRes, tickerRes] = await Promise.all([
      fetch('https://data-api.binance.vision/api/v3/exchangeInfo'),
      fetch('https://data-api.binance.vision/api/v3/ticker/24hr'),
    ]);
    if (!infoRes.ok || !tickerRes.ok) {
      throw new Error(`Unable to fetch verified markets (EthicX Analysis HTTP ${infoRes.status}/${tickerRes.status})`);
    }
    const infoData = await safeReadJson<{
      symbols: Array<{ symbol: string; status: string; baseAsset: string; quoteAsset: string }>;
    }>(infoRes);
    const tickerData = await safeReadJson<
      Array<{
        symbol: string;
        lastPrice: string;
        highPrice?: string;
        lowPrice?: string;
        priceChangePercent: string;
        quoteVolume: string;
      }>
    >(tickerRes);

    const tickerMap = new Map(
      tickerData.map((t) => [
        t.symbol,
        {
          lastPrice: Number(t.lastPrice),
          highPrice: Number(t.highPrice ?? t.lastPrice),
          lowPrice: Number(t.lowPrice ?? t.lastPrice),
          pct: Number(t.priceChangePercent),
          quoteVol: Number(t.quoteVolume),
        },
      ])
    );

    const symbols: MarketSymbol[] = [];
    for (const s of infoData.symbols) {
      if (s.status !== 'TRADING' || s.quoteAsset !== 'USDT') continue;
      const known = KNOWN_COIN_META[s.baseAsset];
      if (isStablecoinAsset(s.baseAsset, known?.name)) continue;
      const tick = tickerMap.get(s.symbol);
      if (!tick || !Number.isFinite(tick.lastPrice) || tick.lastPrice <= 0) continue;
      if (isDynamicUsdPegStablecoin(s.baseAsset, tick.lastPrice, tick.highPrice, tick.lowPrice)) {
        continue;
      }
      symbols.push({
        symbol: s.symbol,
        baseAsset: s.baseAsset,
        quoteAsset: s.quoteAsset,
        name: known?.name ?? s.baseAsset,
        price: tick.lastPrice,
        priceChangePercent24h: Number.isFinite(tick.pct) ? tick.pct : 0,
        volume24hQuote: Number.isFinite(tick.quoteVol) ? tick.quoteVol : 0,
        marketCapRank: known?.rank ?? null,
        marketCapUsd: null,
        provider: 'Binance',
        verified: true,
      });
    }
    symbols.sort((a, b) => {
      const rA = a.marketCapRank ?? 9999;
      const rB = b.marketCapRank ?? 9999;
      if (rA !== rB) return rA - rB;
      return b.volume24hQuote - a.volume24hQuote;
    });

    const data: SymbolsResponse = {
      provider: 'Binance',
      symbols,
      updatedAt: Date.now(),
    };
    this.symbolCache = data;
    return data;
  }

  static async resolveSymbol(query: string): Promise<MarketSymbol | null> {
    const clean = query.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length < 2 || clean.length > 20) return null;
    if (isStablecoinAsset(clean)) return null;

    try {
      const res = await fetch(`/api/market/symbol/lookup?q=${encodeURIComponent(clean)}&optional=1`);
      if (res.ok) {
        const data = await safeReadJson<MarketSymbol | { found: false; symbol: null }>(res);
        if ('found' in data && data.found === false) {
          return null;
        }
        const sym = data as MarketSymbol;
        return isStablecoinAsset(sym.baseAsset || sym.symbol, sym.name) ? null : sym;
      }
    } catch {
      // Fall through to direct Binance Vision ticker check
    }

    const candidateSymbol = clean.endsWith('USDT') || clean.endsWith('USD') ? clean : `${clean}USDT`;
    const baseAsset = candidateSymbol.replace(/USDT$|USD$/, '');
    if (isStablecoinAsset(baseAsset)) return null;
    try {
      const bRes = await fetch(
        `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(candidateSymbol)}`
      );
      if (!bRes.ok) return null;
      const tick = await safeReadJson<{
        symbol: string;
        lastPrice: string;
        highPrice?: string;
        lowPrice?: string;
        priceChangePercent: string;
        quoteVolume: string;
      }>(bRes);
      const price = Number(tick.lastPrice);
      const high = Number(tick.highPrice ?? tick.lastPrice);
      const low = Number(tick.lowPrice ?? tick.lastPrice);
      if (!Number.isFinite(price) || price <= 0) return null;
      if (isDynamicUsdPegStablecoin(baseAsset, price, high, low)) return null;
      const known = KNOWN_COIN_META[baseAsset];
      return {
        symbol: tick.symbol,
        baseAsset,
        quoteAsset: 'USDT',
        name: known?.name ?? baseAsset,
        price,
        priceChangePercent24h: Number(tick.priceChangePercent) || 0,
        volume24hQuote: Number(tick.quoteVolume) || 0,
        marketCapRank: known?.rank ?? null,
        marketCapUsd: null,
        provider: 'Binance',
        verified: true,
      };
    } catch {
      return null;
    }
  }

  static async fetchTradeFlow(symbol: string): Promise<{
    takerBuyRatio: number;
    sampleTradeCount: number;
    takerBuyQuote: number;
    takerSellQuote: number;
    provider: string;
  } | null> {
    try {
      const res = await fetch(`/api/market/tradeflow?symbol=${encodeURIComponent(symbol)}`);
      if (res.ok) {
        const data = await safeReadJson<
          | { supported: false }
          | {
              takerBuyRatio: number;
              sampleTradeCount: number;
              takerBuyQuote: number;
              takerSellQuote: number;
              provider: string;
            }
        >(res);
        if ('supported' in data && data.supported === false) {
          return null;
        }
        return data as {
          takerBuyRatio: number;
          sampleTradeCount: number;
          takerBuyQuote: number;
          takerSellQuote: number;
          provider: string;
        };
      }
    } catch {
      // Fallback to direct Binance CORS aggTrades below
    }

    try {
      const bRes = await fetch(
        `https://data-api.binance.vision/api/v3/aggTrades?symbol=${encodeURIComponent(symbol.toUpperCase())}&limit=500`
      );
      if (!bRes.ok) return null;
      const trades = await safeReadJson<Array<{ p: string; q: string; m: boolean }>>(bRes);
      let buyerQuote = 0;
      let sellerQuote = 0;
      for (const t of trades) {
        const notional = Number(t.p) * Number(t.q);
        if (!Number.isFinite(notional)) continue;
        if (t.m) sellerQuote += notional;
        else buyerQuote += notional;
      }
      const total = buyerQuote + sellerQuote;
      return {
        takerBuyRatio: total > 0 ? buyerQuote / total : 0.5,
        sampleTradeCount: trades.length,
        takerBuyQuote: buyerQuote,
        takerSellQuote: sellerQuote,
        provider: 'Binance',
      };
    } catch {
      return null;
    }
  }

  static getFavorites(): string[] {
    try {
      const raw = localStorage.getItem(FAVORITES_KEY);
      if (!raw) return DEFAULT_FAVORITES;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEFAULT_FAVORITES;
      const clean = parsed.filter(
        (sym): sym is string => typeof sym === 'string' && !isStablecoinAsset(sym)
      );
      return clean.length > 0 ? clean : DEFAULT_FAVORITES;
    } catch {
      return DEFAULT_FAVORITES;
    }
  }

  static saveFavorites(favorites: string[]): string[] {
    const clean = Array.from(
      new Set(favorites.map((s) => s.toUpperCase()).filter((s) => !isStablecoinAsset(s)))
    );
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(clean));
    return clean;
  }

  static toggleFavorite(symbol: string): string[] {
    const upper = symbol.toUpperCase();
    if (isStablecoinAsset(upper)) return this.getFavorites();
    const current = this.getFavorites();
    const next = current.includes(upper) ? current.filter((s) => s !== upper) : [...current, upper];
    return this.saveFavorites(next);
  }

  static getRecentlyViewed(): string[] {
    try {
      const raw = localStorage.getItem(RECENT_KEY);
      if (!raw) return ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
      const clean = parsed.filter(
        (sym): sym is string => typeof sym === 'string' && !isStablecoinAsset(sym)
      );
      return clean.length > 0 ? clean : ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
    } catch {
      return ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'];
    }
  }

  static recordViewed(symbol: string): string[] {
    const upper = symbol.toUpperCase();
    if (isStablecoinAsset(upper)) return this.getRecentlyViewed();
    const current = this.getRecentlyViewed().filter((s) => s !== upper);
    const next = [upper, ...current].slice(0, 12);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    return next;
  }
}
