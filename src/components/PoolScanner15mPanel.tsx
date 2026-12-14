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
    return { label: 'Target Hit · Reversal Watch', tone: 'text-[#F7931A]' };
  }
  if (phase === 'AVOID_SHORT_POOL_HEALTHY') {
    return { label: 'Avoid Short · Pool Healthy', tone: 'text-[#F0B90B]' };
  }
  if (phase === 'AVOID_LONG_POOL_HEALTHY') {
    return { label: 'Avoid Long · Pool Healthy', tone: 'text-[#F0B90B]' };
  }
  if (missedEntry) {
    return {
      label: setupDirection === 'SHORT' ? 'Missed Short' : setupDirection === 'LONG' ? 'Missed Long' : 'Missed Entry',
      tone: 'text-[#F0B90B]',
    };
  }
  if (isRiskyCounterTrade) {
    return {
      label: setupDirection === 'SHORT' ? 'Risky Short · Form Lower' : 'Risky Long · Form Upper',
      tone: setupDirection === 'SHORT' ? 'text-[#F6465D]' : 'text-[#0ECB81]',
    };
  }
  if (setupDirection === 'LONG') {
    return {
      label: setupType !== 'NONE' ? `LONG · ${setupType}` : 'LONG',
      tone: 'text-[#0ECB81]',
    };
  }
  if (setupDirection === 'SHORT') {
    return {
      label: setupType !== 'NONE' ? `SHORT · ${setupType}` : 'SHORT',
      tone: 'text-[#F6465D]',
    };
  }
  return {
    label: 'Neutral',
    tone: 'text-[#848E9C]',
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
      className="slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      <div className="px-4 sm:px-5 py-3 bg-[#181D25] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
          <Flame className="w-4 h-4 text-[#F7931A] shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-[#EAECEF] whitespace-nowrap">
            Recent Opportunities
          </h2>
          <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap">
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
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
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
            className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#F0B90B] ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Scanning...' : 'Scan 15M'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="px-4 sm:px-5 py-2.5 bg-[#F6465D]/10 text-xs text-[#FF8A9B] flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => onRefresh(true)}
            className="font-semibold underline cursor-pointer shrink-0 text-[#F0B90B]"
          >
            Retry
          </button>
        </div>
      )}

      {/* Compact Opportunity List */}
      <div className="divide-y divide-[#2B3139]">
        {loading && !data ? (
          <div className="p-3 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-14 bg-[#1E2329] rounded-lg animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="py-9 px-4 text-center space-y-1">
            <div className="text-xs font-semibold text-[#EAECEF]">
              {data ? 'No Matching 15M Opportunities' : '15M Pool Scanner Ready'}
            </div>
            <p className="text-xs text-[#848E9C]">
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
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#181D25] transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs whitespace-nowrap">
                    <span className="font-mono tabular-nums text-[#5E6673]">{idx + 1}</span>
                    <span className="font-semibold text-[#EAECEF]">{item.baseAsset}/USDT</span>
                    <span className="font-mono tabular-nums text-[#B7BDC6]">
                      ${formatPrice(item.price)}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        item.priceChangePercent24h >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                      }`}
                    >
                      {item.priceChangePercent24h >= 0 ? '+' : ''}
                      {item.priceChangePercent24h.toFixed(2)}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]">
                    <span className={`font-semibold ${setup.tone}`}>{setup.label}</span>
                    <span className="text-[#363D47]">·</span>
                    <span className="font-mono tabular-nums font-semibold text-[#0ECB81]">
                      Pool {item.absorptionPct.toFixed(1)}%
                    </span>
                    {item.targetPrice !== null && (
                      <>
                        <span className="text-[#363D47]">·</span>
                        <span className="font-mono tabular-nums text-[#B7BDC6]">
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
                  className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <span>Open</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {data && (
        <div className="px-4 sm:px-5 py-2.5 bg-[#10141B] text-[11px] font-mono tabular-nums text-[#848E9C] flex items-center justify-between gap-2">
          <span>
            Showing {items.length} of {data.qualifyingCount} qualifying setups
          </span>
          <span>Updated {formatTimestampUTC(data.updatedAt)}</span>
        </div>
      )}
    </section>
  );
}
