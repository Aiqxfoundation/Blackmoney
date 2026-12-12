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

type DirectionFilter = 'ALL' | 'LONG' | 'SHORT' | 'WAIT';

function formatScannerSetup(setupDirection: string, setupType: string): {
  label: string;
  tone: string;
} {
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
    label: 'Wait · 2 Scenarios',
    tone: 'text-amber-700',
  };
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
    if (dirFilter === 'WAIT') return raw.filter((item) => item.setupDirection === 'NONE');
    return raw.filter((item) => item.setupDirection === dirFilter);
  }, [data?.items, dirFilter]);

  return (
    <section
      aria-label="Recent Opportunities 15M Pool Scanner"
      className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
    >
      <div className="px-4 sm:px-5 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <Flame className="w-4 h-4 text-emerald-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 whitespace-nowrap">
            Recent Opportunities
          </h2>
          <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap">
            · 15M Pool (≥ 70%){data ? ` · ${data.scannedCount} pairs` : ''}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center recessed-well p-1 rounded-lg">
            {(
              [
                ['ALL', 'All'],
                ['LONG', 'Long'],
                ['SHORT', 'Short'],
                ['WAIT', 'Wait'],
              ] as Array<[DirectionFilter, string]>
            ).map(([key, label]) => (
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
                {label}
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

      {/* Mobile Compact Opportunity List */}
      <div className="md:hidden divide-y divide-slate-200/70">
        {loading && !data ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-8 px-4 text-center text-xs text-slate-500">
            {data
              ? 'No recent 15M opportunities match this filter.'
              : 'Click "Scan 15M" to load opportunities at ≥ 70% Pool Health.'}
          </div>
        ) : (
          items.map((item, idx) => {
            const setup = formatScannerSetup(item.setupDirection, item.setupType);
            return (
              <div
                key={item.symbol}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                    <span className="font-mono text-slate-400">{idx + 1}</span>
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
                    <span className="font-mono tabular-nums font-bold text-emerald-700">
                      Pool {item.absorptionPct.toFixed(1)}%
                    </span>
                    {item.targetPrice !== null && (
                      <>
                        <span className="text-slate-300">·</span>
                        <span className="font-mono tabular-nums text-slate-600">
                          Target ${formatPrice(item.targetPrice)}
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectAndAnalyze15m(item.symbol)}
                  className="tactile-key px-2.5 py-1.5 rounded-md text-[11px] font-semibold text-sky-700 hover:text-sky-900 inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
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
          <thead>
            <tr className="border-b border-slate-200/80 bg-slate-50/40 text-[11px] text-slate-500">
              <th className="py-2.5 px-4 font-medium">Market</th>
              <th className="py-2.5 px-4 font-medium">15M Setup</th>
              <th className="py-2.5 px-4 font-medium">Pool Health</th>
              <th className="py-2.5 px-4 font-medium">Trigger → Target</th>
              <th className="py-2.5 px-4 font-medium text-right">Action</th>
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
                <td colSpan={5} className="py-8 px-4 text-center text-slate-500">
                  {data
                    ? 'No recent 15M opportunities match this filter.'
                    : 'Click "Scan 15M" to load opportunities at ≥ 70% Pool Health.'}
                </td>
              </tr>
            ) : (
              items.map((item, idx) => {
                const setup = formatScannerSetup(item.setupDirection, item.setupType);
                return (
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
                      <span className={`font-semibold ${setup.tone}`}>{setup.label}</span>
                      {item.setupDirection !== 'NONE' && (
                        <>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-[11px] text-slate-500">
                            {item.targetAlreadyHit ? 'Target Hit' : item.signalStatus}
                          </span>
                        </>
                      )}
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
                );
              })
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
