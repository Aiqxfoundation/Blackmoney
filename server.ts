import 'dotenv/config';
import express, { type RequestHandler } from 'express';
import fs from 'node:fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { registerAuthRoutes } from './serverAuth.ts';
import { consumeAdvanceAuthVerification } from './serverless/verified-advance-auth.ts';
import { StrategyValidationEngine } from './src/engines/StrategyValidationEngine.ts';
import { evaluateLiveStrategyAlert } from './src/utils/strategyAlerts.ts';
import { detectTargetAlreadyHitOnCandles } from './src/utils/targetLifecycle.ts';
import {
  isDynamicUsdPegStablecoin,
  isExcludedNonCryptoAsset,
} from './src/utils/stablecoins.ts';
import { formatPrice } from './src/utils/formatters.ts';
import type {
  Candle,
  MarketProvider,
  MarketSymbol,
  PoolScannerItem,
  PoolScannerResponse,
  ScannerSetupGrade,
} from './src/types/market.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveListenPort(): number {
  const portFlagIdx = process.argv.indexOf('--port');
  if (portFlagIdx !== -1) {
    const cliPort = Number(process.argv[portFlagIdx + 1]);
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const eqArg = process.argv.find((arg) => arg.startsWith('--port='));
  if (eqArg) {
    const cliPort = Number(eqArg.slice('--port='.length));
    if (Number.isInteger(cliPort) && cliPort > 0) return cliPort;
  }
  const defaultAppPort = Number(process.env.DEFAULT_APP_PORT);
  if (Number.isInteger(defaultAppPort) && defaultAppPort > 0) {
    return defaultAppPort;
  }
  const envPort = Number(process.env.PORT);
  const nginxPort = Number(process.env.NGINX_PORT);
  if (Number.isInteger(envPort) && envPort > 0 && envPort !== nginxPort) {
    return envPort;
  }
  return 3000;
}

const PORT = resolveListenPort();
export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '1mb' }));

const ALLOWED_INTERVALS = new Set(['1d', '4h', '1h', '15m', '5m', '1m']);
const SYMBOL_REGEX = /^[A-Z0-9]{2,20}$/;

interface CacheEntry<T> {
  data: T;
  expiresAt: number;
}

const MAX_SERVER_CACHE_ENTRIES = 450;
const MAX_UNSUPPORTED_SYMBOL_CACHE = 500;
const BINANCE_UNSUPPORTED_TTL_MS = 15 * 60 * 1000;
const cache = new Map<string, CacheEntry<unknown>>();
const binanceUnsupportedSymbols = new Map<string, number>();
let binanceRateLimitedUntil = 0;

function isBinanceUnsupported(symbol: string): boolean {
  const exp = binanceUnsupportedSymbols.get(symbol);
  if (exp === undefined) return false;
  if (Date.now() > exp) {
    binanceUnsupportedSymbols.delete(symbol);
    return false;
  }
  return true;
}

function markBinanceUnsupported(symbol: string): void {
  const now = Date.now();
  if (binanceUnsupportedSymbols.size >= MAX_UNSUPPORTED_SYMBOL_CACHE) {
    for (const [k, exp] of binanceUnsupportedSymbols.entries()) {
      if (now > exp) binanceUnsupportedSymbols.delete(k);
    }
    while (binanceUnsupportedSymbols.size >= MAX_UNSUPPORTED_SYMBOL_CACHE) {
      const oldest = binanceUnsupportedSymbols.keys().next().value;
      if (oldest === undefined) break;
      binanceUnsupportedSymbols.delete(oldest);
    }
  }
  binanceUnsupportedSymbols.set(symbol, now + BINANCE_UNSUPPORTED_TTL_MS);
}

function getCached<T>(key: string): T | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data as T;
}

function setCached<T>(key: string, data: T, ttlMs: number): void {
  const now = Date.now();
  if (cache.size >= MAX_SERVER_CACHE_ENTRIES) {
    for (const [k, v] of cache.entries()) {
      if (now > v.expiresAt) cache.delete(k);
    }
    while (cache.size >= MAX_SERVER_CACHE_ENTRIES) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey === undefined) break;
      cache.delete(oldestKey);
    }
  }
  if (cache.has(key)) cache.delete(key);
  cache.set(key, { data, expiresAt: now + ttlMs });
}

const KNOWN_COIN_NAMES: Record<string, { name: string; rank: number }> = {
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
  UNI: { name: 'Uniswap', rank: 16 },
  NEAR: { name: 'NEAR Protocol', rank: 17 },
  APT: { name: 'Aptos', rank: 18 },
  ICP: { name: 'Internet Computer', rank: 19 },
  ETC: { name: 'Ethereum Classic', rank: 20 },
  ATOM: { name: 'Cosmos', rank: 21 },
  FIL: { name: 'Filecoin', rank: 22 },
  ARB: { name: 'Arbitrum', rank: 23 },
  OP: { name: 'Optimism', rank: 24 },
  INJ: { name: 'Injective', rank: 25 },
  AAVE: { name: 'Aave', rank: 26 },
  RENDER: { name: 'Render', rank: 27 },
  PEPE: { name: 'Pepe', rank: 28 },
  SHIB: { name: 'Shiba Inu', rank: 29 },
  XLM: { name: 'Stellar', rank: 30 },
  HBAR: { name: 'Hedera', rank: 31 },
  VET: { name: 'VeChain', rank: 32 },
  ALGO: { name: 'Algorand', rank: 33 },
  FET: { name: 'Artificial Superintelligence', rank: 34 },
  TAO: { name: 'Bittensor', rank: 35 },
  STX: { name: 'Stacks', rank: 36 },
};

async function fetchJsonWithTimeout(url: string, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'BLACKMONEY-AI-Terminal/1.0',
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

async function safeParseJson<T>(res: Response, providerLabel: string): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(`${providerLabel} returned non-JSON response (HTTP ${res.status})`);
  }
  return JSON.parse(trimmed) as T;
}

interface MarketCapMeta {
  name: string;
  rank: number;
  marketCapUsd: number;
}

async function getCoinGeckoMarketCaps(): Promise<Map<string, MarketCapMeta>> {
  const cacheKey = 'coingecko_caps';
  const cached = getCached<Array<[string, MarketCapMeta]>>(cacheKey);
  if (cached) return new Map(cached);

  const map = new Map<string, MarketCapMeta>();
  try {
    const res = await fetchJsonWithTimeout(
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=false',
      6000
    );
    if (res.ok) {
      const rows = await safeParseJson<
        Array<{
          symbol?: string;
          name?: string;
          market_cap_rank?: number;
          market_cap?: number;
        }>
      >(res, 'CoinGecko');
      for (const row of rows) {
        if (!row.symbol) continue;
        const sym = row.symbol.toUpperCase();
        if (!map.has(sym)) {
          map.set(sym, {
            name: row.name || sym,
            rank: typeof row.market_cap_rank === 'number' ? row.market_cap_rank : 999,
            marketCapUsd: typeof row.market_cap === 'number' ? row.market_cap : 0,
          });
        }
      }
      setCached(cacheKey, Array.from(map.entries()), 5 * 60 * 1000);
    }
  } catch {
    // CoinGecko is optional enrichment; ignore failure gracefully
  }
  return map;
}

interface BinanceAssetMeta {
  assetName: string;
  tags: string[];
  isLegalMoney: boolean;
  etf: boolean;
}

async function getBinanceAssetMetaMap(): Promise<Map<string, BinanceAssetMeta>> {
  const cacheKey = 'binance_asset_meta_v1';
  const cached = getCached<Array<[string, BinanceAssetMeta]>>(cacheKey);
  if (cached) return new Map(cached);

  const map = new Map<string, BinanceAssetMeta>();
  try {
    const res = await fetchJsonWithTimeout(
      'https://www.binance.com/bapi/asset/v2/public/asset/asset/get-all-asset',
      5000
    );
    if (res.ok) {
      const json = await safeParseJson<{
        data?: Array<{
          assetCode?: string;
          assetName?: string;
          assetDisplayName?: string;
          tags?: string[];
          isLegalMoney?: boolean;
          etf?: boolean;
        }>;
      }>(res, 'Binance asset meta');
      for (const row of json.data || []) {
        if (!row.assetCode) continue;
        const code = row.assetCode.toUpperCase();
        map.set(code, {
          assetName: row.assetDisplayName || row.assetName || code,
          tags: Array.isArray(row.tags) ? row.tags : [],
          isLegalMoney: Boolean(row.isLegalMoney),
          etf: Boolean(row.etf),
        });
      }
      if (map.size > 0) {
        setCached(cacheKey, Array.from(map.entries()), 15 * 60 * 1000);
      }
    }
  } catch {
    // Static fallback inside isExcludedNonCryptoAsset handles exclusion if unreachable
  }
  return map;
}

// 1. Verified Market Symbols Endpoint
app.get('/api/market/symbols', async (_req, res) => {
  const cacheKey = 'market_symbols_v3';
  const cached = getCached<{ provider: string; symbols: unknown[]; updatedAt: number }>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  const errors: string[] = [];
  const [capMap, assetMetaMap] = await Promise.all([
    getCoinGeckoMarketCaps(),
    getBinanceAssetMetaMap(),
  ]);

  // Primary: Binance public market-data API
  if (Date.now() > binanceRateLimitedUntil) {
    try {
      const [infoRes, tickerRes] = await Promise.all([
        fetchJsonWithTimeout('https://data-api.binance.vision/api/v3/exchangeInfo', 8000),
        fetchJsonWithTimeout('https://data-api.binance.vision/api/v3/ticker/24hr', 8000),
      ]);

      if (infoRes.status === 429 || infoRes.status === 418 || tickerRes.status === 429 || tickerRes.status === 418) {
        const retryAfter = Number(infoRes.headers.get('Retry-After') || tickerRes.headers.get('Retry-After') || '30');
        binanceRateLimitedUntil = Date.now() + Math.max(15, retryAfter) * 1000;
        errors.push(`Binance rate limited (${infoRes.status}/${tickerRes.status})`);
      } else if (infoRes.ok && tickerRes.ok) {
        const infoData = await safeParseJson<{
          symbols: Array<{
            symbol: string;
            status: string;
            baseAsset: string;
            quoteAsset: string;
            isSpotTradingAllowed?: boolean;
          }>;
        }>(infoRes, 'Binance exchangeInfo');
        const tickerData = await safeParseJson<
          Array<{
            symbol: string;
            lastPrice: string;
            highPrice?: string;
            lowPrice?: string;
            priceChangePercent: string;
            quoteVolume: string;
          }>
        >(tickerRes, 'Binance ticker');

        const tickerMap = new Map<
          string,
          { lastPrice: number; highPrice: number; lowPrice: number; pct: number; quoteVol: number }
        >();
        for (const t of tickerData) {
          tickerMap.set(t.symbol, {
            lastPrice: Number(t.lastPrice),
            highPrice: Number(t.highPrice ?? t.lastPrice),
            lowPrice: Number(t.lowPrice ?? t.lastPrice),
            pct: Number(t.priceChangePercent),
            quoteVol: Number(t.quoteVolume),
          });
        }

        const verified = [];

        for (const s of infoData.symbols) {
          if (s.status !== 'TRADING' || s.quoteAsset !== 'USDT') continue;
          const cg = capMap.get(s.baseAsset);
          const known = KNOWN_COIN_NAMES[s.baseAsset];
          const meta = assetMetaMap.get(s.baseAsset);
          const rank = cg?.rank ?? known?.rank ?? null;
          const name = cg?.name ?? known?.name ?? meta?.assetName ?? s.baseAsset;
          if (
            isExcludedNonCryptoAsset(
              s.baseAsset,
              name,
              meta?.tags,
              meta?.isLegalMoney,
              meta?.etf
            )
          ) {
            continue;
          }
          const tick = tickerMap.get(s.symbol);
          if (!tick || !Number.isFinite(tick.lastPrice) || tick.lastPrice <= 0) continue;
          if (
            isDynamicUsdPegStablecoin(
              s.baseAsset,
              tick.lastPrice,
              tick.highPrice,
              tick.lowPrice
            )
          ) {
            continue;
          }

          verified.push({
            symbol: s.symbol,
            baseAsset: s.baseAsset,
            quoteAsset: s.quoteAsset,
            name,
            price: tick.lastPrice,
            priceChangePercent24h: Number.isFinite(tick.pct) ? tick.pct : 0,
            volume24hQuote: Number.isFinite(tick.quoteVol) ? tick.quoteVol : 0,
            marketCapRank: rank,
            marketCapUsd: cg?.marketCapUsd ?? null,
            provider: 'Binance',
            verified: true,
          });
        }

        // Sort: known / top market cap first, then by 24h quote volume
        verified.sort((a, b) => {
          const rankA = a.marketCapRank ?? 9999;
          const rankB = b.marketCapRank ?? 9999;
          if (rankA !== rankB) return rankA - rankB;
          return b.volume24hQuote - a.volume24hQuote;
        });

        const payload = {
          provider: 'Binance',
          symbols: verified,
          updatedAt: Date.now(),
        };
        setCached(cacheKey, payload, 20 * 1000);
        res.json(payload);
        return;
      } else {
        errors.push(`Binance returned HTTP ${infoRes.status}/${tickerRes.status}`);
      }
    } catch (err) {
      errors.push(`Binance error: ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  } else {
    errors.push('Binance temporarily rate-limited; using secondary provider');
  }

  // Secondary Provider: Coinbase Exchange public API
  try {
    const productsRes = await fetchJsonWithTimeout('https://api.exchange.coinbase.com/products', 8000);
    if (productsRes.ok) {
      const products = (await productsRes.json()) as Array<{
        id: string;
        base_currency: string;
        quote_currency: string;
        status: string;
      }>;
      const usdProducts = products
        .filter((p) => {
          if (p.status !== 'online' || p.quote_currency !== 'USD') return false;
          const cg = capMap.get(p.base_currency);
          const known = KNOWN_COIN_NAMES[p.base_currency];
          const meta = assetMetaMap.get(p.base_currency);
          return !isExcludedNonCryptoAsset(
            p.base_currency,
            cg?.name ?? known?.name ?? meta?.assetName,
            meta?.tags,
            meta?.isLegalMoney,
            meta?.etf
          );
        })
        .sort((a, b) => {
          const rA = capMap.get(a.base_currency)?.rank ?? KNOWN_COIN_NAMES[a.base_currency]?.rank ?? 9999;
          const rB = capMap.get(b.base_currency)?.rank ?? KNOWN_COIN_NAMES[b.base_currency]?.rank ?? 9999;
          return rA - rB;
        });

      const enriched = await Promise.all(
        usdProducts.slice(0, 60).map(async (p) => {
          try {
            const statsRes = await fetchJsonWithTimeout(
              `https://api.exchange.coinbase.com/products/${encodeURIComponent(p.id)}/stats`,
              5000
            );
            if (!statsRes.ok) return null;
            const st = (await statsRes.json()) as { last?: string; open?: string; volume?: string };
            const last = Number(st.last);
            const open = Number(st.open);
            const vol = Number(st.volume);
            if (!Number.isFinite(last) || last <= 0) return null;
            const pct = open > 0 ? ((last - open) / open) * 100 : 0;
            const cg = capMap.get(p.base_currency);
            const known = KNOWN_COIN_NAMES[p.base_currency];
            return {
              symbol: `${p.base_currency}USDT`,
              baseAsset: p.base_currency,
              quoteAsset: 'USD',
              name: cg?.name ?? known?.name ?? p.base_currency,
              price: last,
              priceChangePercent24h: pct,
              volume24hQuote: Number.isFinite(vol) ? vol * last : 0,
              marketCapRank: cg?.rank ?? known?.rank ?? null,
              marketCapUsd: cg?.marketCapUsd ?? null,
              provider: 'Coinbase',
              verified: true,
            };
          } catch {
            return null;
          }
        })
      );

      const valid = enriched.filter((x): x is NonNullable<typeof x> => x !== null);
      if (valid.length > 0) {
        valid.sort((a, b) => (a.marketCapRank ?? 9999) - (b.marketCapRank ?? 9999));
        const payload = {
          provider: 'Coinbase',
          symbols: valid,
          updatedAt: Date.now(),
          fallbackReason: 'Primary Blackmoney market list temporarily unavailable; showing Coinbase pairs.',
        };
        setCached(cacheKey, payload, 30 * 1000);
        res.json(payload);
        return;
      }
    }
  } catch (err) {
    errors.push(`Coinbase error: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }

  res.status(503).json({
    error: 'Unable to fetch verified market list from live exchanges.',
    details: errors,
  });
});

// 1b. On-demand Symbol Lookup (resolves any searched asset ticker even outside initial list)
app.get('/api/market/symbol/lookup', async (req, res) => {
  const raw = typeof req.query.q === 'string' ? req.query.q.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  if (raw.length < 2 || raw.length > 20) {
    res.status(400).json({ error: 'Invalid symbol query.' });
    return;
  }

  const candidateSymbol = raw.endsWith('USDT') || raw.endsWith('USD') ? raw : `${raw}USDT`;
  const baseAsset = candidateSymbol.replace(/USDT$|USD$/, '');
  const [capMap, assetMetaMap] = await Promise.all([
    getCoinGeckoMarketCaps(),
    getBinanceAssetMetaMap(),
  ]);
  const cg = capMap.get(baseAsset);
  const known = KNOWN_COIN_NAMES[baseAsset];
  const meta = assetMetaMap.get(baseAsset);
  if (
    isExcludedNonCryptoAsset(
      baseAsset,
      cg?.name ?? known?.name ?? meta?.assetName,
      meta?.tags,
      meta?.isLegalMoney,
      meta?.etf
    )
  ) {
    if (req.query.optional === '1') {
      res.json({ found: false, symbol: null });
      return;
    }
    res.status(404).json({ error: `${baseAsset} is excluded (crypto coins & alts only).` });
    return;
  }

  if (Date.now() > binanceRateLimitedUntil) {
    try {
      const bRes = await fetchJsonWithTimeout(
        `https://data-api.binance.vision/api/v3/ticker/24hr?symbol=${encodeURIComponent(candidateSymbol)}`,
        6000
      );
      if (bRes.ok) {
        const tick = await safeParseJson<{
          symbol: string;
          lastPrice: string;
          highPrice?: string;
          lowPrice?: string;
          priceChangePercent: string;
          quoteVolume: string;
        }>(bRes, 'Binance ticker');
        const price = Number(tick.lastPrice);
        const high = Number(tick.highPrice ?? tick.lastPrice);
        const low = Number(tick.lowPrice ?? tick.lastPrice);
        if (isDynamicUsdPegStablecoin(baseAsset, price, high, low)) {
          if (req.query.optional === '1') {
            res.json({ found: false, symbol: null });
            return;
          }
          res.status(404).json({ error: `${baseAsset} is a stablecoin and excluded.` });
          return;
        }
        if (Number.isFinite(price) && price > 0) {
          res.json({
            symbol: tick.symbol,
            baseAsset,
            quoteAsset: 'USDT',
            name: cg?.name ?? known?.name ?? baseAsset,
            price,
            priceChangePercent24h: Number(tick.priceChangePercent) || 0,
            volume24hQuote: Number(tick.quoteVolume) || 0,
            marketCapRank: cg?.rank ?? known?.rank ?? null,
            marketCapUsd: cg?.marketCapUsd ?? null,
            provider: 'Binance',
            verified: true,
          });
          return;
        }
      }
    } catch {
      // Fall through to Coinbase
    }
  }

  try {
    const statsRes = await fetchJsonWithTimeout(
      `https://api.exchange.coinbase.com/products/${encodeURIComponent(`${baseAsset}-USD`)}/stats`,
      6000
    );
    if (statsRes.ok) {
      const st = await safeParseJson<{ last?: string; open?: string; volume?: string }>(statsRes, 'Coinbase stats');
      const last = Number(st.last);
      const open = Number(st.open);
      const vol = Number(st.volume);
      if (Number.isFinite(last) && last > 0) {
        res.json({
          symbol: `${baseAsset}USDT`,
          baseAsset,
          quoteAsset: 'USD',
          name: cg?.name ?? known?.name ?? baseAsset,
          price: last,
          priceChangePercent24h: open > 0 ? ((last - open) / open) * 100 : 0,
          volume24hQuote: Number.isFinite(vol) ? vol * last : 0,
          marketCapRank: cg?.rank ?? known?.rank ?? null,
          marketCapUsd: cg?.marketCapUsd ?? null,
          provider: 'Coinbase',
          verified: true,
        });
        return;
      }
    }
  } catch {
    // Not found on Coinbase
  }

  // Secondary Provider 2: Kraken Public Ticker
  try {
    const krakenBase = baseAsset === 'BTC' ? 'XBT' : baseAsset === 'DOGE' ? 'XDG' : baseAsset;
    const kPair = `${krakenBase}USD`;
    const kRes = await fetchJsonWithTimeout(
      `https://api.kraken.com/0/public/Ticker?pair=${encodeURIComponent(kPair)}`,
      6000
    );
    if (kRes.ok) {
      const kJson = await safeParseJson<{
        error?: string[];
        result?: Record<string, { c?: [string, string]; o?: string; v?: [string, string] }>;
      }>(kRes, 'Kraken ticker');
      if ((!kJson.error || kJson.error.length === 0) && kJson.result) {
        const firstKey = Object.keys(kJson.result)[0];
        const entry = firstKey ? kJson.result[firstKey] : undefined;
        const last = Number(entry?.c?.[0]);
        const open = Number(entry?.o);
        const vol = Number(entry?.v?.[1]);
        if (Number.isFinite(last) && last > 0) {
          res.json({
            symbol: `${baseAsset}USDT`,
            baseAsset,
            quoteAsset: 'USD',
            name: cg?.name ?? known?.name ?? baseAsset,
            price: last,
            priceChangePercent24h: open > 0 ? ((last - open) / open) * 100 : 0,
            volume24hQuote: Number.isFinite(vol) ? vol * last : 0,
            marketCapRank: cg?.rank ?? known?.rank ?? null,
            marketCapUsd: cg?.marketCapUsd ?? null,
            provider: 'Kraken',
            verified: true,
          });
          return;
        }
      }
    }
  } catch {
    // Not found on Kraken
  }

  if (req.query.optional === '1') {
    res.json({ found: false, symbol: null });
    return;
  }

  res.status(404).json({ error: `Asset ${baseAsset}/USDT was not found on live exchanges.` });
});

function intervalToSeconds(interval: string): number {
  switch (interval) {
    case '1m':
      return 60;
    case '5m':
      return 300;
    case '15m':
      return 900;
    case '1h':
      return 3600;
    case '4h':
      return 14400;
    case '1d':
      return 86400;
    default:
      return 3600;
  }
}

function intervalTtlMs(interval: string): number {
  switch (interval) {
    case '1m':
      return 4000;
    case '5m':
      return 10000;
    case '15m':
      return 15000;
    default:
      return 25000;
  }
}

interface MarketKlinesResult {
  symbol: string;
  interval: string;
  provider: MarketProvider;
  hasOrderSideVolume: boolean;
  fallbackReason?: string;
  candles: Candle[];
  fetchedAt: number;
}

type FetchMarketKlinesOutcome =
  | { ok: true; payload: MarketKlinesResult }
  | { ok: false; status: number; error: string; details: string[] };

const FULL_SCANNER_CANDLE_LIMIT = 3500;

function mergeSortedCandles(parts: Candle[][], maxKeep?: number): Candle[] {
  const byTime = new Map<number, Candle>();
  for (const list of parts) {
    for (const c of list) {
      if (!Number.isFinite(c.time) || !Number.isFinite(c.close) || c.close <= 0) continue;
      byTime.set(c.time, c);
    }
  }
  const sorted = Array.from(byTime.values()).sort((a, b) => a.time - b.time);
  if (maxKeep && sorted.length > maxKeep) {
    return sorted.slice(sorted.length - maxKeep);
  }
  return sorted;
}

async function fetchMarketKlinesUnified(
  symbolRaw: string,
  interval: string,
  limit: number,
  endTime?: number,
  forceFresh = false
): Promise<FetchMarketKlinesOutcome> {
  const stepSec = intervalToSeconds(interval);
  const bucket = !endTime ? Math.floor(Date.now() / (stepSec * 1000)) : 0;
  const cacheKey = `klines:${symbolRaw}:${interval}:${limit}:${endTime ? endTime : `latest:b${bucket}`}`;
  const cached = !forceFresh ? getCached<MarketKlinesResult>(cacheKey) : null;
  if (cached) {
    return { ok: true, payload: cached };
  }

  const errors: string[] = [];
  let binanceMissingSymbol = isBinanceUnsupported(symbolRaw);
  let binanceTransientNotice: string | null = null;
  const tailCacheKey = `histTail:${symbolRaw}:${interval}:${limit}`;

  // Primary: Binance public market-data API (supports paginated fetches up to 3500 candles)
  if (binanceMissingSymbol) {
    errors.push(`Symbol ${symbolRaw} is not listed on Blackmoney spot; using secondary exchange.`);
  } else if (Date.now() > binanceRateLimitedUntil) {
    try {
      const nowMs = Date.now();
      const collectedMap = new Map<number, Candle>();
      let cursorEndTime = endTime;
      const maxPages = Math.ceil(limit / 1000);
      let fetchAborted = false;
      let resolvedFromTail = false;

      for (let page = 0; page < maxPages && collectedMap.size < limit; page++) {
        const pageLimit = Math.min(1000, limit - collectedMap.size);
        const params = new URLSearchParams({
          symbol: symbolRaw,
          interval,
          limit: String(pageLimit),
        });
        if (cursorEndTime) params.set('endTime', String(cursorEndTime));

        const url = `https://data-api.binance.vision/api/v3/klines?${params.toString()}`;
        const bRes = await fetchJsonWithTimeout(url, 8500);

        if (bRes.status === 429 || bRes.status === 418) {
          const retryAfter = Number(bRes.headers.get('Retry-After') || '30');
          binanceRateLimitedUntil = Date.now() + Math.max(15, retryAfter) * 1000;
          errors.push(`Blackmoney feed rate limited (${bRes.status})`);
          binanceTransientNotice = 'Blackmoney feed temporarily rate-limited; synced via secondary exchange.';
          fetchAborted = collectedMap.size === 0;
          break;
        } else if (bRes.ok) {
          const rawRows = await safeParseJson<
            Array<[number, string, string, string, string, string, number, string, number, string, string, string]>
          >(bRes, 'Binance klines');
          if (!Array.isArray(rawRows) || rawRows.length === 0) break;

          let pageOldestSec = Infinity;
          for (const row of rawRows) {
            const openTimeMs = Number(row[0]);
            const closeTimeMs = Number(row[6]);
            const timeSec = Math.floor(openTimeMs / 1000);
            const close = Number(row[4]);
            if (!Number.isFinite(timeSec) || !Number.isFinite(close) || close <= 0) continue;
            if (timeSec < pageOldestSec) pageOldestSec = timeSec;
            collectedMap.set(timeSec, {
              time: timeSec,
              open: Number(row[1]),
              high: Number(row[2]),
              low: Number(row[3]),
              close,
              volume: Number(row[5]),
              closeTime: closeTimeMs,
              isClosed: nowMs >= closeTimeMs,
              quoteVolume: Number(row[7]),
              takerBuyBaseVolume: Number(row[9]),
            });
          }

          // For live >=15m multi-page fetches, splice immutable cached historical closed bars cleanly
          // onto the fresh latest 1000-bar head whenever contiguous, eliminating redundant historical re-fetches.
          if (page === 0 && !endTime && limit > 1000 && Number.isFinite(pageOldestSec)) {
            const cachedTail = getCached<Candle[]>(tailCacheKey);
            if (cachedTail && cachedTail.length > 0) {
              const tailLastSec = cachedTail[cachedTail.length - 1].time;
              if (tailLastSec >= pageOldestSec - stepSec * 2) {
                const headCandles = Array.from(collectedMap.values());
                const merged = mergeSortedCandles([cachedTail, headCandles], limit);
                if (merged.length >= limit || rawRows.length < pageLimit) {
                  for (const mc of merged) collectedMap.set(mc.time, mc);
                  resolvedFromTail = true;
                  break;
                }
              }
            }
          }

          const oldestOpenMs = Number(rawRows[0][0]);
          if (rawRows.length < pageLimit || !Number.isFinite(oldestOpenMs)) break;
          cursorEndTime = oldestOpenMs - 1;
        } else if (bRes.status === 400) {
          markBinanceUnsupported(symbolRaw);
          binanceMissingSymbol = true;
          errors.push(`Symbol ${symbolRaw} is not listed on Blackmoney spot.`);
          fetchAborted = collectedMap.size === 0;
          break;
        } else {
          const errBody = await bRes.text();
          errors.push(`Blackmoney HTTP ${bRes.status}: ${errBody.slice(0, 120)}`);
          binanceTransientNotice = 'Blackmoney feed temporarily unavailable; synced via secondary exchange.';
          fetchAborted = collectedMap.size === 0;
          break;
        }
      }

      if (!fetchAborted && collectedMap.size > 0) {
        const candles = mergeSortedCandles([Array.from(collectedMap.values())], limit);
        if (!endTime && limit > 1000 && candles.length > 600) {
          const immutableTail = candles.slice(0, candles.length - 500);
          setCached(tailCacheKey, immutableTail, 30 * 60_000);
        }
        const payload: MarketKlinesResult = {
          symbol: symbolRaw,
          interval,
          provider: 'Binance',
          hasOrderSideVolume: true,
          candles,
          fetchedAt: Date.now(),
        };
        if (!resolvedFromTail || !forceFresh) {
          setCached(cacheKey, payload, endTime ? 120_000 : intervalTtlMs(interval));
        } else {
          setCached(cacheKey, payload, intervalTtlMs(interval));
        }
        return { ok: true, payload };
      }
    } catch (err) {
      errors.push(`Blackmoney fetch failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
      binanceTransientNotice = 'Blackmoney feed temporarily unreachable; synced via secondary exchange.';
    }
  } else {
    errors.push('Blackmoney feed temporarily rate-limited; falling back to secondary provider');
    binanceTransientNotice = 'Blackmoney feed temporarily rate-limited; synced via secondary exchange.';
  }

  // Secondary Provider 1: Kraken Public OHLC (supports 1m, 5m, 15m, 1h, 4h, 1d)
  const baseAsset = symbolRaw.replace(/USDT$|USD$/, '');
  const krakenBase = baseAsset === 'BTC' ? 'XBT' : baseAsset === 'DOGE' ? 'XDG' : baseAsset;
  const krakenIntervalMap: Record<string, number> = {
    '1m': 1,
    '5m': 5,
    '15m': 15,
    '1h': 60,
    '4h': 240,
    '1d': 1440,
  };
  try {
    const kPair = `${krakenBase}USD`;
    const kInterval = krakenIntervalMap[interval];
    const kUrl = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(kPair)}&interval=${kInterval}`;
    const kRes = await fetchJsonWithTimeout(kUrl, 8500);
    if (kRes.ok) {
      const kJson = await safeParseJson<{
        error: string[];
        result?: Record<string, Array<[number, string, string, string, string, string, string, number]>>;
      }>(kRes, 'Kraken');
      if ((!kJson.error || kJson.error.length === 0) && kJson.result) {
        const resultKey = Object.keys(kJson.result).find((k) => k !== 'last');
        if (resultKey && Array.isArray(kJson.result[resultKey])) {
          const nowMs = Date.now();
          let candles: Candle[] = kJson.result[resultKey].map((row) => {
            const openSec = Number(row[0]);
            const closeTimeMs = (openSec + stepSec) * 1000 - 1;
            const close = Number(row[4]);
            const vol = Number(row[6]);
            return {
              time: openSec,
              open: Number(row[1]),
              high: Number(row[2]),
              low: Number(row[3]),
              close,
              volume: vol,
              closeTime: closeTimeMs,
              isClosed: nowMs >= closeTimeMs,
              quoteVolume: vol * close,
              takerBuyBaseVolume: null,
            };
          });
          if (endTime) {
            const endSec = Math.floor(endTime / 1000);
            candles = candles.filter((c) => c.time <= endSec);
          }
          candles = mergeSortedCandles([candles], limit);

          if (candles.length > 0) {
            const payload: MarketKlinesResult = {
              symbol: symbolRaw,
              interval,
              provider: 'Kraken',
              hasOrderSideVolume: false,
              ...(!binanceMissingSymbol && binanceTransientNotice
                ? { fallbackReason: binanceTransientNotice }
                : {}),
              candles,
              fetchedAt: Date.now(),
            };
            setCached(cacheKey, payload, intervalTtlMs(interval));
            return { ok: true, payload };
          }
        }
      } else if (kJson.error?.length) {
        errors.push(`Kraken error: ${kJson.error.join(', ')}`);
      }
    }
  } catch (err) {
    errors.push(`Kraken fetch failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }

  // Secondary Provider 2: Coinbase Exchange Candles (supports 1m, 5m, 15m, 1h, 1d; synthesizes 4h from 1h)
  try {
    const cbProduct = `${baseAsset}-USD`;
    const is4h = interval === '4h';
    const granularity = is4h ? 3600 : stepSec;
    const cbUrl = `https://api.exchange.coinbase.com/products/${encodeURIComponent(cbProduct)}/candles?granularity=${granularity}`;
    const cbRes = await fetchJsonWithTimeout(cbUrl, 8500);
    if (cbRes.ok) {
      const rows = await safeParseJson<Array<[number, number, number, number, number, number]>>(
        cbRes,
        'Coinbase candles'
      );
      if (Array.isArray(rows) && rows.length > 0) {
        const nowMs = Date.now();
        let candles: Candle[] = rows
          .map((r) => {
            const t = Number(r[0]);
            const closeTimeMs = (t + granularity) * 1000 - 1;
            const close = Number(r[4]);
            const vol = Number(r[5]);
            return {
              time: t,
              open: Number(r[3]),
              high: Number(r[2]),
              low: Number(r[1]),
              close,
              volume: vol,
              closeTime: closeTimeMs,
              isClosed: nowMs >= closeTimeMs,
              quoteVolume: vol * close,
              takerBuyBaseVolume: null,
            };
          })
          .filter((c) => Number.isFinite(c.time) && Number.isFinite(c.close) && c.close > 0)
          .sort((a, b) => a.time - b.time);

        if (is4h) {
          const buckets = new Map<number, Candle[]>();
          for (const c of candles) {
            const bucketStart = Math.floor(c.time / 14400) * 14400;
            const list = buckets.get(bucketStart) ?? [];
            list.push(c);
            buckets.set(bucketStart, list);
          }
          candles = Array.from(buckets.entries())
            .sort((a, b) => a[0] - b[0])
            .map(([bucketTime, group]) => {
              const closeTimeMs = (bucketTime + 14400) * 1000 - 1;
              const last = group[group.length - 1];
              const vol = group.reduce((sum, x) => sum + x.volume, 0);
              return {
                time: bucketTime,
                open: group[0].open,
                high: Math.max(...group.map((x) => x.high)),
                low: Math.min(...group.map((x) => x.low)),
                close: last.close,
                volume: vol,
                closeTime: closeTimeMs,
                isClosed: nowMs >= closeTimeMs,
                quoteVolume: group.reduce((sum, x) => sum + x.quoteVolume, 0),
                takerBuyBaseVolume: null,
              };
            });
        }

        if (endTime) {
          const endSec = Math.floor(endTime / 1000);
          candles = candles.filter((c) => c.time <= endSec);
        }

        candles = mergeSortedCandles([candles], limit);
        if (candles.length > 0) {
          const payload: MarketKlinesResult = {
            symbol: symbolRaw,
            interval,
            provider: 'Coinbase',
            hasOrderSideVolume: false,
            ...(!binanceMissingSymbol && binanceTransientNotice
              ? { fallbackReason: binanceTransientNotice }
              : {}),
            candles,
            fetchedAt: Date.now(),
          };
          setCached(cacheKey, payload, intervalTtlMs(interval));
          return { ok: true, payload };
        }
      }
    }
  } catch (err) {
    errors.push(`Coinbase fetch failed: ${err instanceof Error ? err.message : 'Unknown error'}`);
  }

  return {
    ok: false,
    status: 503,
    error: `Unable to load real market data for ${symbolRaw} (${interval}) from Blackmoney or secondary providers.`,
    details: errors,
  };
}

// 2. Historical & Current OHLCV Endpoint (with Binance Primary + Coinbase/Kraken Secondary)
app.get('/api/market/klines', async (req, res) => {
  const symbolRaw = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase().trim() : '';
  const interval = typeof req.query.interval === 'string' ? req.query.interval.trim() : '';
  const limitRaw = typeof req.query.limit === 'string' ? Number(req.query.limit) : 500;
  const endTimeRaw = typeof req.query.endTime === 'string' ? Number(req.query.endTime) : undefined;

  if (!SYMBOL_REGEX.test(symbolRaw)) {
    res.status(400).json({ error: 'Invalid market symbol.' });
    return;
  }
  if (!ALLOWED_INTERVALS.has(interval)) {
    res.status(400).json({ error: 'Invalid timeframe interval.' });
    return;
  }

  const limit = Number.isFinite(limitRaw) ? Math.min(Math.max(Math.floor(limitRaw), 50), 3500) : 500;
  const endTime = endTimeRaw && Number.isFinite(endTimeRaw) && endTimeRaw > 0 ? Math.floor(endTimeRaw) : undefined;
  const forceFresh = req.query.fresh === '1';

  const result = await fetchMarketKlinesUnified(symbolRaw, interval, limit, endTime, forceFresh);
  if (result.ok) {
    res.json(result.payload);
    return;
  }
  res.status(result.status).json({ error: result.error, details: result.details });
});

// 3. Real Trade-Flow Endpoint (Binance aggTrades for order-side buy/sell verification)
app.get('/api/market/tradeflow', async (req, res) => {
  const symbolRaw = typeof req.query.symbol === 'string' ? req.query.symbol.toUpperCase().trim() : '';
  if (!SYMBOL_REGEX.test(symbolRaw)) {
    res.status(400).json({ error: 'Invalid market symbol.' });
    return;
  }

  const cacheKey = `tradeflow:${symbolRaw}`;
  const cached = getCached<unknown>(cacheKey);
  if (cached) {
    res.json(cached);
    return;
  }

  if (isBinanceUnsupported(symbolRaw)) {
    res.json({ supported: false });
    return;
  }

  if (Date.now() <= binanceRateLimitedUntil) {
    res.status(503).json({ error: 'Blackmoney tradeflow temporarily rate-limited' });
    return;
  }

  try {
    const url = `https://data-api.binance.vision/api/v3/aggTrades?symbol=${encodeURIComponent(symbolRaw)}&limit=500`;
    const r = await fetchJsonWithTimeout(url, 6000);
    if (r.status === 429 || r.status === 418) {
      const retryAfter = Number(r.headers.get('Retry-After') || '30');
      binanceRateLimitedUntil = Date.now() + Math.max(15, retryAfter) * 1000;
      res.status(503).json({ error: 'Blackmoney tradeflow temporarily rate-limited' });
      return;
    }
    if (r.status === 400) {
      markBinanceUnsupported(symbolRaw);
      res.json({ supported: false });
      return;
    }
    if (!r.ok) {
      res.status(r.status).json({ error: `Blackmoney tradeflow HTTP ${r.status}` });
      return;
    }
    const trades = await safeParseJson<Array<{ p: string; q: string; m: boolean; T: number }>>(
      r,
      'Blackmoney aggTrades'
    );
    let buyerQuote = 0;
    let sellerQuote = 0;
    let buyerCount = 0;
    let sellerCount = 0;

    for (const t of trades) {
      const notional = Number(t.p) * Number(t.q);
      if (!Number.isFinite(notional)) continue;
      // In Binance aggTrades, m === true means buyer is maker -> trade was a taker SELL
      if (t.m) {
        sellerQuote += notional;
        sellerCount += 1;
      } else {
        buyerQuote += notional;
        buyerCount += 1;
      }
    }

    const total = buyerQuote + sellerQuote;
    const payload = {
      symbol: symbolRaw,
      provider: 'Binance',
      sampleTradeCount: trades.length,
      takerBuyQuote: buyerQuote,
      takerSellQuote: sellerQuote,
      takerBuyRatio: total > 0 ? buyerQuote / total : 0.5,
      buyerCount,
      sellerCount,
      updatedAt: Date.now(),
    };
    setCached(cacheKey, payload, 4000);
    res.json(payload);
  } catch (err) {
    res.status(503).json({
      error: `Failed to fetch order-side trade flow: ${err instanceof Error ? err.message : 'Unknown error'}`,
    });
  }
});

// 4. Gemini AI Strategy Explanation Endpoint (strictly interprets structured math engine output)
app.post('/api/analysis/explain', async (req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Settings > Secrets.',
    });
    return;
  }

  const body = req.body as {
    validationRecord?: Record<string, unknown>;
    fibonacci?: Record<string, unknown>;
    volume?: Record<string, unknown>;
    volumePool?: Record<string, unknown> | null;
    xxx?: Record<string, unknown>;
    multiTimeframe?: Record<string, unknown>;
  };

  if (!body || !body.validationRecord || typeof body.validationRecord !== 'object') {
    res.status(400).json({ error: 'Missing structured strategy validation record.' });
    return;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are the BLACKMONEY AI Market Explanation Engine.',
      'Your ONLY job is to translate verified, deterministic mathematical output from the BLACKMONEY strategy engine into clear, plain-English technical analysis for traders and non-technical users.',
      'STRATEGY STRUCTURE:',
      '- The anchor channel is ALWAYS the PREVIOUS completed directional channel (mainChannel), with Fibonacci fitted from Peak to Bottom.',
      '- If Previous Channel is BEARISH: holding above Main 23.61% & Forming 23.61% keeps Long direction active toward 100% Peak. If price breaks below Forming 23.61% & Main 23.61%: if Forming Pool is healthy (>30%), advise AVOID SHORT until pool drains <=30% or Forming Lower Band breaks with Net Sell leading. If Forming Pool drains <=30% toward 0%, execute a very short-term risky counter-trade Short targeting ONLY the Forming Lower Band; once hit, target is completed—watch bullish reversal/accumulation, or bearish revival toward Main 0% if Forming Lower Band breaks down with Net Sell leading (Long invalid until buyers lead).',
      '- If Previous Channel is BULLISH: mirror rules symmetrically around Main 23.61%, Forming 23.61%, Bearish Pool (>30% avoid long / <=30% risky counter-long toward Forming Upper Band), and Forming Upper Band breakout with Net Buy leading.',
      '- Highlight MISSED ENTRY whenever a move has already traveled most of the distance toward its target so users do not chase late entries. Never use "Waiting Mode", "2 Scenarios", or "bias" phrasing.',
      'CRITICAL RULES:',
      '1. NEVER invent, alter, or override prices, trends, Fibonacci levels, 23.61% zone bounds, channel quality, volumePool percentages, or signal statuses. Always repeat the exact values provided.',
      '2. NEVER claim guaranteed accuracy, guaranteed profits, or arbitrary confidence percentages.',
      '3. NEVER call a FORMING or NO SETUP status a CONFIRMED signal.',
      '4. Do NOT recommend trading bots, wallets, or order execution — this is strictly analysis-only.',
      '5. Keep explanations concise, structured, and easy to understand (under 180 words for the narrative), always highlighting the 23.61% zone, Forming Band, and pool health cleanly.',
    ].join('\n');

    const prompt = `Explain this verified BLACKMONEY strategy engine result clearly:\n${JSON.stringify(body, null, 2)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            structuredHeader: {
              type: Type.STRING,
              description: 'Single-line summary header like "BTC/USDT — LONG-TERM ANALYSIS (4H)"',
            },
            narrative: {
              type: Type.STRING,
              description: 'Clear 2-4 sentence explanation matching the mathematical engine results and signal status.',
            },
            conditionsToWatch: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Up to 3 concrete objective conditions from the engine (e.g., 23.61% cross, volume confirmation, candle close).',
            },
            invalidationNote: {
              type: Type.STRING,
              description: 'Clear invalidation condition based on the 23.61% level and channel boundary.',
            },
          },
          required: ['structuredHeader', 'narrative', 'conditionsToWatch', 'invalidationNote'],
        },
      },
    });

    const text = (response.text ?? '').trim();
    if (!text) {
      res.status(502).json({ error: 'Gemini returned an empty response.' });
      return;
    }

    const parsed = JSON.parse(text) as {
      structuredHeader: string;
      narrative: string;
      conditionsToWatch: string[];
      invalidationNote: string;
    };

    res.json({
      ...parsed,
      modelUsed: 'gemini-4-hydrogen',
      generatedAt: Date.now(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gemini request failed';
    res.status(502).json({ error: `AI explanation unavailable: ${message}` });
  }
});

app.get('/api/market/health', (_req, res) => {
  res.json({ ok: true, timestamp: Date.now() });
});

app.get('/api/docs/blackmoney-strategy-audit.pdf', (_req, res) => {
  const candidates = [
    path.resolve(__dirname, 'public', 'BLACKMONEY_Strategy_Audit_Whitepaper.pdf'),
    path.resolve(__dirname, 'dist', 'BLACKMONEY_Strategy_Audit_Whitepaper.pdf'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));
  if (!filePath) {
    res.status(404).json({ error: 'Audit PDF not found.' });
    return;
  }
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    'attachment; filename="BLACKMONEY_Strategy_Audit_Whitepaper.pdf"'
  );
  res.sendFile(filePath);
});

const authGuards = registerAuthRoutes(app, __dirname);
const requireAdvanceAuthForScanner: RequestHandler = (req, res, next) => {
  if (consumeAdvanceAuthVerification(req)) {
    next();
    return;
  }
  authGuards.requireAdvanceAuth(req, res, next);
};

interface Pool70TraceResult {
  poolMetAt: number | null;
  barsSincePoolMet: number | null;
  isRecent70: boolean;
  poolVelocity4b: number | null;
}

function tracePool70Crossing(
  candles: Candle[],
  mainEndIndex: number,
  formingStartIndex: number,
  formingEndIndex: number,
  isBearishMain: boolean,
  targetBaseVolume: number
): Pool70TraceResult {
  if (targetBaseVolume <= 0) {
    return { poolMetAt: null, barsSincePoolMet: null, isRecent70: false, poolVelocity4b: null };
  }
  const start = Math.max(mainEndIndex + 1, formingStartIndex);
  const end = Math.min(candles.length - 1, formingEndIndex);
  if (end < start) {
    return { poolMetAt: null, barsSincePoolMet: null, isRecent70: false, poolVelocity4b: null };
  }

  let buyVol = 0;
  let sellVol = 0;
  let prevPct = 0;
  let metIdx = -1;
  const pctSeries: number[] = [];

  for (let i = start; i <= end; i++) {
    const c = candles[i];
    const vol = Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0;
    if (c.close >= c.open) buyVol += vol;
    else sellVol += vol;
    const netCounter = isBearishMain ? Math.max(0, buyVol - sellVol) : Math.max(0, sellVol - buyVol);
    const pct = (netCounter / targetBaseVolume) * 100;
    pctSeries.push(pct);

    // Trace the most recent upward crossing into >= 70% (so re-crossings capture fresh momentum)
    if (pct >= 70 && (i === start || prevPct < 70)) {
      metIdx = i;
    }
    prevPct = pct;
  }

  if (metIdx === -1) {
    return { poolMetAt: null, barsSincePoolMet: null, isRecent70: false, poolVelocity4b: null };
  }

  const endPct = pctSeries[pctSeries.length - 1] ?? 0;
  const compareIdx = Math.max(0, pctSeries.length - 5);
  const priorPct = pctSeries[compareIdx] ?? endPct;
  const barsSincePoolMet = Math.max(0, end - metIdx);

  return {
    poolMetAt: candles[metIdx].time * 1000,
    barsSincePoolMet,
    isRecent70: barsSincePoolMet <= 16,
    poolVelocity4b: Number((endPct - priorPct).toFixed(1)),
  };
}

async function fetchScannerBaseSymbols(): Promise<MarketSymbol[]> {
  const [cached, assetMetaMap] = await Promise.all([
    Promise.resolve(getCached<{ symbols: MarketSymbol[] }>('market_symbols_v3')),
    getBinanceAssetMetaMap(),
  ]);
  if (cached && Array.isArray(cached.symbols) && cached.symbols.length > 0) {
    return cached.symbols.filter((s) => {
      const base = (s.baseAsset || s.symbol.replace(/USDT$|USD$/i, '')).toUpperCase();
      const meta = assetMetaMap.get(base);
      return !isExcludedNonCryptoAsset(
        base,
        s.name ?? meta?.assetName,
        meta?.tags,
        meta?.isLegalMoney,
        meta?.etf
      );
    });
  }

  const capMap = await getCoinGeckoMarketCaps();
  if (Date.now() > binanceRateLimitedUntil) {
    try {
      const [infoRes, tickerRes] = await Promise.all([
        fetchJsonWithTimeout('https://data-api.binance.vision/api/v3/exchangeInfo', 8000),
        fetchJsonWithTimeout('https://data-api.binance.vision/api/v3/ticker/24hr', 8000),
      ]);
      if (infoRes.status === 429 || infoRes.status === 418 || tickerRes.status === 429 || tickerRes.status === 418) {
        const retryAfter = Number(infoRes.headers.get('Retry-After') || tickerRes.headers.get('Retry-After') || '30');
        binanceRateLimitedUntil = Date.now() + Math.max(15, retryAfter) * 1000;
      } else if (infoRes.ok && tickerRes.ok) {
        const infoData = await safeParseJson<{
          symbols: Array<{ symbol: string; status: string; baseAsset: string; quoteAsset: string }>;
        }>(infoRes, 'Binance exchangeInfo');
        const tickerData = await safeParseJson<
          Array<{
            symbol: string;
            lastPrice: string;
            highPrice?: string;
            lowPrice?: string;
            priceChangePercent: string;
            quoteVolume: string;
          }>
        >(tickerRes, 'Binance ticker');

        const tickerMap = new Map<
          string,
          { lastPrice: number; highPrice: number; lowPrice: number; pct: number; quoteVol: number }
        >();
        for (const t of tickerData) {
          tickerMap.set(t.symbol, {
            lastPrice: Number(t.lastPrice),
            highPrice: Number(t.highPrice ?? t.lastPrice),
            lowPrice: Number(t.lowPrice ?? t.lastPrice),
            pct: Number(t.priceChangePercent),
            quoteVol: Number(t.quoteVolume),
          });
        }

        const list: MarketSymbol[] = [];
        for (const s of infoData.symbols) {
          if (s.status !== 'TRADING' || s.quoteAsset !== 'USDT') continue;
          const cg = capMap.get(s.baseAsset);
          const known = KNOWN_COIN_NAMES[s.baseAsset];
          const meta = assetMetaMap.get(s.baseAsset);
          const resolvedName = cg?.name ?? known?.name ?? meta?.assetName ?? s.baseAsset;
          if (
            isExcludedNonCryptoAsset(
              s.baseAsset,
              resolvedName,
              meta?.tags,
              meta?.isLegalMoney,
              meta?.etf
            )
          ) {
            continue;
          }
          const tick = tickerMap.get(s.symbol);
          if (!tick || !Number.isFinite(tick.lastPrice) || tick.lastPrice <= 0) continue;
          if (
            isDynamicUsdPegStablecoin(
              s.baseAsset,
              tick.lastPrice,
              tick.highPrice,
              tick.lowPrice
            )
          ) {
            continue;
          }
          list.push({
            symbol: s.symbol,
            baseAsset: s.baseAsset,
            quoteAsset: 'USDT',
            name: resolvedName,
            price: tick.lastPrice,
            priceChangePercent24h: Number.isFinite(tick.pct) ? tick.pct : 0,
            volume24hQuote: Number.isFinite(tick.quoteVol) ? tick.quoteVol : 0,
            marketCapRank: cg?.rank ?? known?.rank ?? null,
            marketCapUsd: cg?.marketCapUsd ?? null,
            provider: 'Binance',
            verified: true,
          });
        }
        if (list.length > 0) return list;
      }
    } catch {
      // Fall through to Coinbase fallback
    }
  }

  // Secondary fallback when Binance is temporarily rate-limited or unreachable
  try {
    const productsRes = await fetchJsonWithTimeout('https://api.exchange.coinbase.com/products', 8000);
    if (productsRes.ok) {
      const products = await safeParseJson<
        Array<{ id: string; base_currency: string; quote_currency: string; status: string }>
      >(productsRes, 'Coinbase products');
      const usdProducts = products
        .filter((p) => {
          if (p.status !== 'online' || p.quote_currency !== 'USD') return false;
          const cg = capMap.get(p.base_currency);
          const known = KNOWN_COIN_NAMES[p.base_currency];
          const meta = assetMetaMap.get(p.base_currency);
          return !isExcludedNonCryptoAsset(
            p.base_currency,
            cg?.name ?? known?.name ?? meta?.assetName,
            meta?.tags,
            meta?.isLegalMoney,
            meta?.etf
          );
        })
        .sort((a, b) => {
          const rA = capMap.get(a.base_currency)?.rank ?? KNOWN_COIN_NAMES[a.base_currency]?.rank ?? 9999;
          const rB = capMap.get(b.base_currency)?.rank ?? KNOWN_COIN_NAMES[b.base_currency]?.rank ?? 9999;
          return rA - rB;
        })
        .slice(0, 35);

      const enriched = await Promise.all(
        usdProducts.map(async (p) => {
          try {
            const statsRes = await fetchJsonWithTimeout(
              `https://api.exchange.coinbase.com/products/${encodeURIComponent(p.id)}/stats`,
              5000
            );
            if (!statsRes.ok) return null;
            const st = await safeParseJson<{ last?: string; open?: string; volume?: string }>(statsRes, 'Coinbase stats');
            const last = Number(st.last);
            const open = Number(st.open);
            const vol = Number(st.volume);
            if (!Number.isFinite(last) || last <= 0) return null;
            const cg = capMap.get(p.base_currency);
            const known = KNOWN_COIN_NAMES[p.base_currency];
            return {
              symbol: `${p.base_currency}USDT`,
              baseAsset: p.base_currency,
              quoteAsset: 'USD',
              name: cg?.name ?? known?.name ?? p.base_currency,
              price: last,
              priceChangePercent24h: open > 0 ? ((last - open) / open) * 100 : 0,
              volume24hQuote: Number.isFinite(vol) ? vol * last : 0,
              marketCapRank: cg?.rank ?? known?.rank ?? null,
              marketCapUsd: cg?.marketCapUsd ?? null,
              provider: 'Coinbase' as const,
              verified: true,
            };
          } catch {
            return null;
          }
        })
      );
      return enriched.filter((x): x is NonNullable<typeof x> => x !== null);
    }
  } catch {
    // Ignore secondary failure
  }
  return [];
}

async function fetch15mCandlesFull3500(
  symbol: string,
  forceFresh = false
): Promise<{ candles: Candle[]; hasOrderSideVolume: boolean } | null> {
  const result = await fetchMarketKlinesUnified(
    symbol,
    '15m',
    FULL_SCANNER_CANDLE_LIMIT,
    undefined,
    forceFresh
  );
  if (!result.ok || !Array.isArray(result.payload.candles) || result.payload.candles.length < 40) {
    return null;
  }
  return {
    candles: result.payload.candles,
    hasOrderSideVolume: result.payload.hasOrderSideVolume,
  };
}

let last15mScannerRefreshAt = 0;
let last15mScannerBucket = 0;
let inFlight15mScanPromise: Promise<PoolScannerResponse> | null = null;

async function run15mPoolScan(forceFreshCandles: boolean): Promise<PoolScannerResponse> {
  const allSymbols = await fetchScannerBaseSymbols();
  if (allSymbols.length === 0) {
    throw new Error(
      'Live exchange symbol list is temporarily unavailable. Please try scanning again shortly.'
    );
  }

  const liquidTargets = allSymbols
    .filter((s) => !isExcludedNonCryptoAsset(s.baseAsset || s.symbol, s.name))
    .sort((a, b) => b.volume24hQuote - a.volume24hQuote)
    .slice(0, 60);

  const qualifying: PoolScannerItem[] = [];
  const batchSize = 6;
  let successfulPairScans = 0;

  for (let i = 0; i < liquidTargets.length; i += batchSize) {
    const chunk = liquidTargets.slice(i, i + batchSize);
    const results = await Promise.all(
      chunk.map(async (symMeta) => {
        const kl = await fetch15mCandlesFull3500(symMeta.symbol, forceFreshCandles);
        if (!kl || kl.candles.length < 40) return null;
        successfulPairScans += 1;

        const candles3500 =
          kl.candles.length > FULL_SCANNER_CANDLE_LIMIT
            ? kl.candles.slice(kl.candles.length - FULL_SCANNER_CANDLE_LIMIT)
            : kl.candles;

        const analysis = StrategyValidationEngine.analyzeSingleTimeframe(
          candles3500,
          '15m',
          kl.hasOrderSideVolume
        );
        const pool = analysis.volumePool;
        if (!pool.meets70PctThreshold || !pool.mainPool || !pool.formingPool) {
          return null;
        }

        const isBearishMain = pool.mainPool.channelDirection === 'BEARISH';
        const poolTrace = tracePool70Crossing(
          candles3500,
          pool.mainPool.endIndex,
          pool.formingPool.startIndex,
          pool.formingPool.endIndex,
          isBearishMain,
          pool.targetBaseVolume
        );

        const hasMainChannel = Boolean(
          analysis.mainChannel &&
            analysis.mainChannel.tier === 'PREVIOUS' &&
            analysis.fibonacci?.sourceChannelTier === 'PREVIOUS'
        );
        const strictMainTarget =
          hasMainChannel && analysis.mainChannel && analysis.fibonacci
            ? analysis.setupDirection === 'LONG'
              ? Math.max(analysis.mainChannel.channelSwingHigh, analysis.fibonacci.topPrice)
              : analysis.setupDirection === 'SHORT'
              ? Math.min(analysis.mainChannel.channelSwingLow, analysis.fibonacci.bottomPrice)
              : null
            : null;

        const targetAlreadyHit =
          analysis.blackmoney.isRiskyCounterTrade || analysis.blackmoney.counterTargetCompleted
            ? analysis.blackmoney.counterTargetCompleted
            : detectTargetAlreadyHitOnCandles(candles3500, analysis).hit;

        const alert = evaluateLiveStrategyAlert({
          candles: candles3500,
          analysis,
          volumePool: pool,
        });

        const isDirectional =
          analysis.setupDirection === 'LONG' || analysis.setupDirection === 'SHORT';
        if (!isDirectional || targetAlreadyHit) {
          return null;
        }

        const gBuy =
          (pool.mainPool?.goldenBuyCount ?? 0) + (pool.formingPool?.goldenBuyCount ?? 0);
        const gSell =
          (pool.mainPool?.goldenSellCount ?? 0) + (pool.formingPool?.goldenSellCount ?? 0);
        const goldenBoost = gBuy + gSell > 0;

        const resolvedEntry =
          alert?.resolvedEntryPrice ??
          analysis.potentialEntry ??
          (hasMainChannel ? analysis.fibonacci?.fib2361 ?? null : null);
        const resolvedTarget =
          alert?.resolvedTargetPrice ?? analysis.primaryTarget ?? strictMainTarget;
        const resolvedStop = alert?.resolvedStopPrice ?? analysis.suggestedStopLoss;

        const poolMet = Boolean(pool.meets70PctThreshold && alert?.poolMet70);
        const triggerConfirmed = Boolean(
          alert &&
            (alert.code === 'CONFIRMED_LONG' ||
              alert.code === 'CONFIRMED_SHORT' ||
              alert.code === 'FORMING_BREAK_BULLISH_REVIVED' ||
              alert.code === 'FORMING_BREAK_BEARISH_REVIVED' ||
              (alert.severity === 'CONFIRMED' && alert.closedBeyondEntry))
        );
        const freshWindow = Boolean(
          !targetAlreadyHit &&
            !analysis.blackmoney.missedEntry &&
            !alert?.missedEntry &&
            analysis.blackmoney.phase !== 'AVOID_SHORT_POOL_HEALTHY' &&
            analysis.blackmoney.phase !== 'AVOID_LONG_POOL_HEALTHY' &&
            analysis.blackmoney.phase !== 'CONSOLIDATING_FORMING'
        );
        const riskDefined = Boolean(
          resolvedEntry !== null &&
            resolvedTarget !== null &&
            resolvedStop !== null &&
            resolvedEntry > 0 &&
            resolvedTarget > 0 &&
            resolvedStop > 0
        );

        const riskRewardRatio =
          riskDefined && resolvedEntry !== null && resolvedTarget !== null && resolvedStop !== null
            ? (() => {
                const risk = Math.abs(resolvedEntry - resolvedStop);
                const reward = Math.abs(resolvedTarget - resolvedEntry);
                return risk > 0 ? Number((reward / risk).toFixed(2)) : null;
              })()
            : null;

        const allConditionsMet = Boolean(
          poolMet && triggerConfirmed && freshWindow && riskDefined
        );

        const conditionsMetCount =
          (poolMet ? 1 : 0) +
          (triggerConfirmed ? 1 : 0) +
          (freshWindow ? 1 : 0) +
          (riskDefined ? 1 : 0) +
          (goldenBoost ? 1 : 0);

        let grade: ScannerSetupGrade = 'WATCH';
        if (allConditionsMet) {
          grade = 'BEST_TRADE';
        } else if (poolMet && !analysis.blackmoney.missedEntry && !alert?.missedEntry && riskDefined) {
          grade = 'HIGH_PROB';
        }

        const poolPoints = Math.round(Math.min(60, Math.max(42, ((pool.absorptionPct - 70) / 30) * 18 + 42)));
        const triggerPoints = triggerConfirmed ? 22 : analysis.signalStatus === 'FORMING' ? 10 : 4;
        const freshPoints = freshWindow
          ? analysis.blackmoney.moveProgressPct <= 45
            ? 10
            : 6
          : 0;
        const goldenPoints = goldenBoost ? 5 : 0;
        const rrPoints =
          riskRewardRatio !== null && riskRewardRatio >= 1.5
            ? 4
            : riskRewardRatio !== null && riskRewardRatio >= 1
            ? 2
            : 0;

        let probabilityScore = poolPoints + triggerPoints + freshPoints + goldenPoints + rrPoints;
        if (grade === 'BEST_TRADE') {
          probabilityScore = Math.max(86, Math.min(98, probabilityScore));
        } else if (grade === 'HIGH_PROB') {
          probabilityScore = Math.max(72, Math.min(85, probabilityScore));
        } else {
          probabilityScore = Math.max(58, Math.min(71, probabilityScore));
        }

        const entryStr = resolvedEntry !== null ? `$${formatPrice(resolvedEntry)}` : '—';
        const targetStr = resolvedTarget !== null ? `$${formatPrice(resolvedTarget)}` : '—';
        const stopStr = resolvedStop !== null ? `$${formatPrice(resolvedStop)}` : '—';
        const rrText = riskRewardRatio !== null ? ` · R:R ${riskRewardRatio.toFixed(1)}x` : '';
        const dirWord = analysis.setupDirection === 'LONG' ? 'Long' : 'Short';

        const alertHeadline = allConditionsMet
          ? `BEST ${analysis.setupDirection} ALERT · All Conditions Met`
          : grade === 'HIGH_PROB'
          ? `High Probability ${dirWord} · ${alert?.chartVerdictTitle || 'Structure Aligned'}`
          : alert?.chartVerdictTitle || `${dirWord} Setup · Monitoring Trigger`;

        const alertMessage = allConditionsMet
          ? `${symMeta.baseAsset}/USDT met all BLACKMONEY 15M conditions (${pool.absorptionPct.toFixed(1)}% pool, confirmed trigger close${goldenBoost ? ', golden order-flow boost' : ''}). Entry ${entryStr} -> Target ${targetStr} · Stop ${stopStr}${rrText}.`
          : alert?.advanceBrief ||
            `${dirWord} setup active on 15M with ${pool.absorptionPct.toFixed(1)}% pool health. Entry ${entryStr} -> Target ${targetStr} · Stop ${stopStr}.`;

        const item: PoolScannerItem = {
          symbol: symMeta.symbol,
          baseAsset: symMeta.baseAsset,
          name: symMeta.name,
          price: analysis.currentPrice || symMeta.price,
          priceChangePercent24h: symMeta.priceChangePercent24h,
          volume24hQuote: symMeta.volume24hQuote,
          timeframe: '15m',
          trend: analysis.trend,
          formingTrend: analysis.formingTrend,
          setupDirection: analysis.setupDirection,
          setupType: analysis.setupType,
          signalStatus: analysis.signalStatus,
          absorptionPct: pool.absorptionPct,
          healthLabel: pool.healthLabel,
          poolMetAt: poolTrace.poolMetAt,
          barsSincePoolMet: poolTrace.barsSincePoolMet,
          isRecent70: poolTrace.isRecent70,
          poolVelocity4b: poolTrace.poolVelocity4b,
          fib2361: hasMainChannel ? analysis.fibonacci?.fib2361 ?? null : null,
          entryPrice: resolvedEntry,
          targetPrice: resolvedTarget,
          stopLoss: resolvedStop,
          goldenBuyCount: gBuy,
          goldenSellCount: gSell,
          targetAlreadyHit,
          blackmoneyPhase: analysis.blackmoney.phase,
          isRiskyCounterTrade: analysis.blackmoney.isRiskyCounterTrade,
          missedEntry: analysis.blackmoney.missedEntry,
          counterTargetCompleted: analysis.blackmoney.counterTargetCompleted,
          grade,
          allConditionsMet,
          probabilityScore,
          riskRewardRatio,
          conditionsMetCount,
          conditionsTotal: 5,
          conditions: {
            poolMet,
            triggerConfirmed,
            freshWindow,
            riskDefined,
            goldenBoost,
          },
          decisionLabel: alert?.decisionLabel ?? analysis.setupDirection,
          alertHeadline,
          alertMessage,
        };
        return item;
      })
    );

    for (const r of results) {
      if (r) qualifying.push(r);
    }

    if (i + batchSize < liquidTargets.length) {
      await new Promise((r) => setTimeout(r, 90));
    }
  }

  if (successfulPairScans === 0) {
    throw new Error(
      'Live 15M exchange feeds are temporarily rate-limited or unreachable. Please retry shortly.'
    );
  }

  const gradeRank: Record<ScannerSetupGrade, number> = {
    BEST_TRADE: 0,
    HIGH_PROB: 1,
    WATCH: 2,
  };

  // Prioritize pools most recently reaching the 70% threshold first for Long/Short setups
  qualifying.sort((a, b) => {
    const metA = a.poolMetAt ?? 0;
    const metB = b.poolMetAt ?? 0;
    if (metA !== metB) return metB - metA;

    const rankA = gradeRank[a.grade ?? 'WATCH'];
    const rankB = gradeRank[b.grade ?? 'WATCH'];
    if (rankA !== rankB) return rankA - rankB;

    const probA = a.probabilityScore ?? 0;
    const probB = b.probabilityScore ?? 0;
    if (probA !== probB) return probB - probA;

    return b.absorptionPct - a.absorptionPct;
  });

  const recent70Count = qualifying.filter((item) => item.isRecent70).length;
  const bestTradeCount = qualifying.filter((item) => item.allConditionsMet).length;
  const highProbCount = qualifying.filter((item) => item.grade === 'HIGH_PROB').length;

  return {
    timeframe: '15m',
    scannedCount: successfulPairScans,
    qualifyingCount: qualifying.length,
    recent70Count,
    bestTradeCount,
    highProbCount,
    updatedAt: Date.now(),
    items: qualifying.slice(0, 20),
  };
}

// 5. Advance-Only 15M Live Opportunities & Exact Chart-Parity Pool Scanner
app.get('/api/market/scanner/15m-pool', requireAdvanceAuthForScanner, async (req, res) => {
  const currentBucket = Math.floor(Date.now() / 900_000);
  const bucketRolled = last15mScannerBucket !== currentBucket;
  const forceFresh =
    bucketRolled ||
    (req.query.fresh === '1' && Date.now() - last15mScannerRefreshAt > 12_000);

  const cacheKey = `scanner_15m_pool_v6:b${currentBucket}`;
  const cached = !forceFresh ? getCached<PoolScannerResponse>(cacheKey) : null;
  if (cached) {
    res.json(cached);
    return;
  }

  try {
    if (!inFlight15mScanPromise) {
      last15mScannerBucket = currentBucket;
      if (forceFresh || req.query.fresh === '1') {
        last15mScannerRefreshAt = Date.now();
      }
      inFlight15mScanPromise = run15mPoolScan(Boolean(forceFresh || req.query.fresh === '1'))
        .then((payload) => {
          setCached(cacheKey, payload, 45_000);
          return payload;
        })
        .finally(() => {
          inFlight15mScanPromise = null;
        });
    }

    const responsePayload = await inFlight15mScanPromise;
    res.json(responsePayload);
  } catch (err) {
    res.status(503).json({
      error: `Unable to complete 15M Pool Health scan: ${
        err instanceof Error ? err.message : 'Unknown error'
      }`,
    });
  }
});

app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      res.status(400).json({ error: 'Invalid JSON request payload.' });
      return;
    }
    if (req.path.startsWith('/api')) {
      res.status(500).json({ error: 'Internal server error.' });
      return;
    }
    res.status(500).send('Internal Server Error');
  }
);

async function startServer() {
  let viteMiddleware: RequestHandler | null = null;
  let viteInitError: Error | null = null;
  let viteReadyPromise: Promise<void> | null = null;

  if (process.env.NODE_ENV !== 'production') {
    viteReadyPromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            hmr: false,
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteMiddleware = vite.middlewares as unknown as RequestHandler;
      })
      .catch((err) => {
        viteInitError = err instanceof Error ? err : new Error(String(err));
        console.error('Vite middleware initialization failed:', viteInitError);
      });

    app.use((req, res, next) => {
      if (viteMiddleware) {
        viteMiddleware(req, res, next);
        return;
      }
      if (viteInitError) {
        next(viteInitError);
        return;
      }
      void viteReadyPromise?.then(() => {
        if (viteMiddleware) {
          viteMiddleware(req, res, next);
        } else if (viteInitError) {
          next(viteInitError);
        } else {
          next();
        }
      });
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const indexHtml = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtml)) {
        res.status(503).send('Application build missing.');
        return;
      }
      res.sendFile(indexHtml);
    });
  }

  await new Promise<void>((resolve, reject) => {
    const server = app.listen(PORT, '0.0.0.0', () => {
      console.log(`BLACKMONEY AI server listening on http://0.0.0.0:${PORT}`);
      resolve();
    });
    server.on('error', reject);
  });

  if (viteReadyPromise) {
    await viteReadyPromise;
    if (viteInitError) {
      throw viteInitError;
    }
  }
}

if (process.env.NODE_ENV !== 'production' || process.env.VERCEL !== '1') {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
