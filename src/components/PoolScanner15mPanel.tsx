import { useMemo, useState } from 'react';
import { ArrowUpRight, Flame, RefreshCw } from 'lucide-react';
import type { BlackmoneyPhase, PoolScannerResponse } from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface PoolScanner15mPanelProps {
  data: PoolScannerResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: (fresh?: boolean) => void;
  onSelectAndAnalyze15m: (symbol: string) => void;
}

type DirectionFilter = 'ALL' | 'LONG' | 'SHORT' | 'WATCH';

function formatScannerSetup(
  setupDirection: string,
  setupType: string,
  phase?: BlackmoneyPhase,
  missedEntry?: boolean,
  isRiskyCounterTrade?: boolean
): {
  label: string;
  tone: string;
} {
  if (phase === 'COUNTER_TARGET_HIT_BULL_WATCH' || phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
    return { label: 'Target Hit · Reversal Watch', tone: 'text-sky-700' };
  }
  if (phase === 'AVOID_SHORT_POOL_HEALTHY') {
    return { label: 'Avoid Short · Pool Healthy', tone: 'text-amber-700' };
  }
  if (phase === 'AVOID_LONG_POOL_HEALTHY') {
    return { label: 'Avoid Long · Pool Healthy', tone: 'text-amber-700' };
  }
  if (missedEntry) {
    return {
      label: setupDirection === 'SHORT' ? 'Missed Short' : setupDirection === 'LONG' ? 'Missed Long' : 'Missed Entry',
      tone: 'text-amber-700',
    };
  }
  if (isRiskyCounterTrade) {
    return {
      label: setupDirection === 'SHORT' ? 'Risky Short · Form Lower' : 'Risky Long · Form Upper',
      tone: setupDirection === 'SHORT' ? 'text-rose-700' : 'text-emerald-700',
    };
  }
  if (setupDirection === 'LONG') {
    return {
      label: setupType !== 'NONE' ? `LONG · ${setupType}` : 'LONG',
      tone: 'text-emerald-700',
    };
  }
  if (setupDirection === 'SHORT') {
    return {
      label: setupType !== 'NONE' ? `SHORT · ${setupType}` : 'SHORT',
      tone: 'text-rose-700',
    };
  }
  return {
    label: 'Neutral',
    tone: 'text-slate-600',
  };
}

function computeTargetDeltaPct(entry: number | null, target: number | null): number | null {
  if (entry === null || target === null || !Number.isFinite(entry) || !Number.isFinite(target) || entry <= 0) {
    return null;
  }
  return (Math.abs(target - entry) / entry) * 100;
}

export function PoolScanner15mPanel({
  data,
  loading,
  error,
  onRefresh,
  onSelectAndAnalyze15m,
}: PoolScanner15mPanelProps) {
  const [dirFilter, setDirFilter] = useState<DirectionFilter>('ALL');

  const items = useMemo(() => {
    const raw = data?.items ?? [];
    if (dirFilter === 'ALL') return raw;
    if (dirFilter === 'WATCH') {
      return raw.filter(
        (item) =>
          item.setupDirection === 'NONE' ||
          item.missedEntry ||
          item.counterTargetCompleted ||
          item.blackmoneyPhase === 'AVOID_SHORT_POOL_HEALTHY' ||
          item.blackmoneyPhase === 'AVOID_LONG_POOL_HEALTHY'
      );
    }
    return raw.filter((item) => item.setupDirection === dirFilter);
  }, [data?.items, dirFilter]);

  return (
    <section
      aria-label="Recent Opportunities 15M Pool Scanner"
      className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
    >
      <div className="px-4 sm:px-5 py-3 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <Flame className="w-4 h-4 text-emerald-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 whitespace-nowrap">
            Recent Opportunities
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
            · 15M Pool ≥ 70%{data ? ` · ${data.scannedCount} pairs` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center recessed-well p-1 rounded-lg">
            {(
              [
                ['ALL', 'All'],
                ['LONG', 'Long'],
                ['SHORT', 'Short'],
                ['WATCH', 'Watch / Missed'],
              ] as Array<[DirectionFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDirFilter(key)}
                className={`h-7 px-2.5 text-xs font-medium rounded-md cursor-pointer transition-all whitespace-nowrap inline-flex items-center ${
                  dirFilter === key
                    ? 'tactile-key text-slate-900 font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => onRefresh(true)}
            className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-slate-800 hover:text-slate-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Scanning...' : 'Scan 15M'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 sm:px-5 py-2.5 bg-rose-50/90 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => onRefresh(true)}
            className="font-semibold underline cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Mobile Compact Opportunity List */}
      <div className="md:hidden divide-y divide-slate-200/70">
        {loading && !data ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-9 px-4 text-center space-y-1">
            <div className="text-xs font-semibold text-slate-800">
              {data ? 'No Matching 15M Opportunities' : '15M Pool Scanner Ready'}
            </div>
            <p className="text-xs text-slate-500">
              {data
                ? 'Switch the directional filter above or run a fresh 15M scan.'
                : 'Click Scan 15M to load markets meeting the ≥ 70% Pool Health threshold.'}
            </p>
          </div>
        ) : (
          items.map((item, idx) => {
            const setup = formatScannerSetup(
              item.setupDirection,
              item.setupType,
              item.blackmoneyPhase,
              item.missedEntry,
              item.isRiskyCounterTrade
            );
            const deltaPct = computeTargetDeltaPct(item.fib2361, item.targetPrice);
            return (
              <div
                key={item.symbol}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                    <span className="font-mono tabular-nums text-slate-400">{idx + 1}</span>
                    <span className="font-semibold text-slate-900">{item.baseAsset}/USDT</span>
                    <span className="font-mono tabular-nums text-slate-700">
                      ${formatPrice(item.price)}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        item.priceChangePercent24h >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {item.priceChangePercent24h >= 0 ? '+' : ''}
                      {item.priceChangePercent24h.toFixed(2)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                    <span className={`font-semibold ${setup.tone}`}>{setup.label}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-700">
                      Pool {item.absorptionPct.toFixed(1)}%
                    </span>
                    {item.targetPrice !== null && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          Target ${formatPrice(item.targetPrice)}
                          {deltaPct !== null ? ` (${deltaPct.toFixed(1)}%)` : ''}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectAndAnalyze15m(item.symbol)}
                  className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>Open</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Aligned Data Grid */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead className="table-head-surface">
            <tr className="text-[11px] text-slate-500">
              <th className="py-2.5 px-4 font-semibold tracking-tight">Market</th>
              <th className="py-2.5 px-4 font-semibold tracking-tight">15M Signal</th>
              <th className="py-2.5 px-4 font-semibold tracking-tight">Pool Health</th>
              <th className="py-2.5 px-4 font-semibold tracking-tight">Entry → Target</th>
              <th className="py-2.5 px-4 font-semibold tracking-tight text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {loading && !data ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={i}>
                  <td className="py-3 px-4">
                    <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-4">
                    <div className="h-4 w-32 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-4">
                    <div className="h-4 w-28 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-4">
                    <div className="h-4 w-36 bg-slate-100 rounded animate-pulse" />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="h-6 w-20 ml-auto bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-10 px-4 text-center">
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-slate-800">
                      {data ? 'No Matching 15M Opportunities' : '15M Pool Scanner Ready'}
                    </div>
                    <p className="text-xs text-slate-500">
                      {data
                        ? 'Switch the directional filter above or run a fresh 15M scan.'
                        : 'Click Scan 15M to load markets meeting the ≥ 70% Pool Health threshold.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const setup = formatScannerSetup(
                  item.setupDirection,
                  item.setupType,
                  item.blackmoneyPhase,
                  item.missedEntry,
                  item.isRiskyCounterTrade
                );
                const deltaPct = computeTargetDeltaPct(item.fib2361, item.targetPrice);
                const clampedPool = Math.max(0, Math.min(100, item.absorptionPct));
                return (
                  <tr key={item.symbol} className="hover:bg-slate-50/85 transition-colors">
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className="font-mono tabular-nums text-slate-400 mr-2.5 text-[11px]">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span className="font-semibold text-slate-900">{item.baseAsset}/USDT</span>
                      <span className="ml-2.5 font-mono tabular-nums text-slate-700">
                        ${formatPrice(item.price)}
                      </span>
                      <span
                        className={`ml-2 font-mono tabular-nums text-[11px] font-medium ${
                          item.priceChangePercent24h >= 0 ? 'text-emerald-600' : 'text-rose-600'
                        }`}
                      >
                        {item.priceChangePercent24h >= 0 ? '+' : ''}
                        {item.priceChangePercent24h.toFixed(2)}%
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span className={`font-semibold ${setup.tone}`}>{setup.label}</span>
                      {item.setupDirection !== 'NONE' && (
                        <>
                          <span className="text-slate-300 mx-1.5">·</span>
                          <span className="text-[11px] text-slate-500">
                            {item.targetAlreadyHit ? 'Target Hit' : item.signalStatus}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <span className="font-bold text-emerald-700 w-11">
                          {item.absorptionPct.toFixed(1)}%
                        </span>
                        <span
                          className="h-1.5 w-14 rounded-full bg-slate-200/90 overflow-hidden inline-block shrink-0"
                          aria-hidden="true"
                        >
                          <span
                            className="block h-full bg-emerald-500 rounded-full"
                            style={{ width: `${clampedPool}%` }}
                          />
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {item.goldenBuyCount}▲ {item.goldenSellCount}▼
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-slate-800">
                      <span className="text-amber-700 font-medium">
                        {item.fib2361 !== null ? `$${formatPrice(item.fib2361)}` : '—'}
                      </span>
                      <span className="text-slate-400 mx-1.5">→</span>
                      <span className="text-emerald-700 font-semibold">
                        {item.targetPrice !== null ? `$${formatPrice(item.targetPrice)}` : '—'}
                      </span>
                      {deltaPct !== null && (
                        <span className="ml-1.5 text-[11px] text-slate-400">
                          ({deltaPct.toFixed(1)}%)
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectAndAnalyze15m(item.symbol)}
                        className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Open 15M</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/45 text-[11px] font-mono tabular-nums text-slate-500 flex items-center justify-between gap-2">
          <span>
            Showing {items.length} of {data.qualifyingCount} qualifying setups
          </span>
          <span>Updated {formatTimestampUTC(data.updatedAt)}</span>
        </div>
      )}
    </section>
  );
}
