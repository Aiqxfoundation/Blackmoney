import { useMemo, useState } from 'react';
import { ArrowUpRight, Flame, RefreshCw } from 'lucide-react';
import type { PoolScannerResponse } from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface PoolScanner15mPanelProps {
  data: PoolScannerResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: (fresh?: boolean) => void;
  onSelectAndAnalyze15m: (symbol: string) => void;
}

type DirectionFilter = 'ALL' | 'LONG' | 'SHORT';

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
    return raw.filter((item) => item.setupDirection === dirFilter);
  }, [data?.items, dirFilter]);

  return (
    <section
      aria-label="Top 20 15M Pool Health Scanner"
      className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
    >
      <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-emerald-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 whitespace-nowrap">
            Top 20 · 15M Pool (≥ 70%)
          </h2>
          {data && (
            <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
              · {data.scannedCount} pairs
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center recessed-well p-1 rounded-lg">
            {(['ALL', 'LONG', 'SHORT'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setDirFilter(key)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-all whitespace-nowrap ${
                  dirFilter === key
                    ? 'tactile-key text-slate-900 font-semibold'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {key === 'ALL' ? 'All' : key === 'LONG' ? 'Long' : 'Short'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => onRefresh(true)}
            className="tactile-key px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-800 hover:text-slate-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Scanning...' : 'Scan 15M'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 sm:px-5 py-2.5 bg-rose-50 text-xs text-rose-700 flex items-center justify-between gap-2">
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

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/40 text-[11px] text-slate-500">
              <th className="py-2 px-4 font-medium">Market</th>
              <th className="py-2 px-4 font-medium">15M Setup</th>
              <th className="py-2 px-4 font-medium">Pool Health</th>
              <th className="py-2 px-4 font-medium">Trigger → Target</th>
              <th className="py-2 px-4 font-medium text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/70">
            {loading && !data ? (
              Array.from({ length: 4 }).map((_, i) => (
                <tr key={i}>
                  <td colSpan={5} className="py-2.5 px-4">
                    <div className="h-4 bg-slate-100 rounded animate-pulse" />
                  </td>
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-6 px-4 text-center text-slate-500">
                  {data
                    ? 'No 15M pairs match this filter.'
                    : 'Click "Scan 15M" to load pairs at ≥ 70% Pool Health.'}
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr key={item.symbol} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span className="font-mono text-slate-400 mr-2">{idx + 1}</span>
                    <span className="font-semibold text-slate-900">{item.baseAsset}/USDT</span>
                    <span className="ml-2 font-mono tabular-nums text-slate-600">
                      ${formatPrice(item.price)}
                    </span>
                    <span
                      className={`ml-1.5 font-mono tabular-nums text-[11px] ${
                        item.priceChangePercent24h >= 0 ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {item.priceChangePercent24h >= 0 ? '+' : ''}
                      {item.priceChangePercent24h.toFixed(2)}%
                    </span>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    <span
                      className={`font-semibold ${
                        item.setupDirection === 'LONG'
                          ? 'text-emerald-700'
                          : item.setupDirection === 'SHORT'
                          ? 'text-rose-700'
                          : 'text-slate-600'
                      }`}
                    >
                      {item.setupDirection} · {item.setupType}
                    </span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-[11px] text-slate-500">
                      {item.targetAlreadyHit ? 'Target Hit' : item.signalStatus}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap">
                    <span className="font-bold text-emerald-700">
                      {item.absorptionPct.toFixed(1)}%
                    </span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-[11px] text-slate-500">
                      {item.goldenBuyCount}▲ {item.goldenSellCount}▼
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums whitespace-nowrap text-slate-800">
                    <span className="text-amber-700">
                      {item.fib2361 !== null ? `$${formatPrice(item.fib2361)}` : '—'}
                    </span>
                    <span className="text-slate-400 mx-1">→</span>
                    <span className="text-emerald-700">
                      {item.targetPrice !== null ? `$${formatPrice(item.targetPrice)}` : '—'}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => onSelectAndAnalyze15m(item.symbol)}
                      className="tactile-key px-2.5 py-1 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>Open 15M</span>
                      <ArrowUpRight className="w-3 h-3" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {data && (
        <div className="px-4 sm:px-5 py-2 bg-slate-50/40 text-[11px] font-mono tabular-nums text-slate-500 flex items-center justify-between gap-2">
          <span>
            {items.length} of {data.qualifyingCount} qualifying pairs
          </span>
          <span>Updated {formatTimestampUTC(data.updatedAt)}</span>
        </div>
      )}
    </section>
  );
}
