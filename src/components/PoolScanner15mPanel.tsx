import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Flame,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { BlackmoneyPhase, PoolScannerItem, PoolScannerResponse } from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface PoolScanner15mPanelProps {
  data: PoolScannerResponse | null;
  loading: boolean;
  error: string | null;
  isAdvanceLocked?: boolean;
  hasAdvanceAccount?: boolean;
  onUnlockAdvance?: () => void;
  onRefresh: (fresh?: boolean) => void;
  onSelectAndAnalyze15m: (symbol: string) => void;
}

type ScannerFilter = 'ALL' | 'BEST' | 'LONG' | 'SHORT';

function formatFallbackSetupLabel(
  setupDirection: string,
  setupType: string,
  phase?: BlackmoneyPhase,
  missedEntry?: boolean,
  isRiskyCounterTrade?: boolean
): string {
  if (phase === 'COUNTER_TARGET_HIT_BULL_WATCH' || phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
    return 'Target Hit · Reversal Watch';
  }
  if (missedEntry) {
    return setupDirection === 'SHORT'
      ? 'Missed Short'
      : setupDirection === 'LONG'
        ? 'Missed Long'
        : 'Missed Entry';
  }
  if (isRiskyCounterTrade) {
    return setupDirection === 'SHORT' ? 'Counter Short' : 'Counter Long';
  }
  if (setupDirection === 'LONG') {
    return setupType !== 'NONE' ? `LONG · ${setupType}` : 'LONG';
  }
  if (setupDirection === 'SHORT') {
    return setupType !== 'NONE' ? `SHORT · ${setupType}` : 'SHORT';
  }
  return 'Watch';
}

function computeTargetDeltaPct(entry: number | null, target: number | null): number | null {
  if (
    entry === null ||
    target === null ||
    !Number.isFinite(entry) ||
    !Number.isFinite(target) ||
    entry <= 0
  ) {
    return null;
  }
  return (Math.abs(target - entry) / entry) * 100;
}

function resolveGradeVisual(item: PoolScannerItem): {
  tag: string;
  tone: string;
  cardAccent: string;
} {
  if (item.allConditionsMet || item.grade === 'BEST_TRADE') {
    return {
      tag: `BEST ${item.setupDirection} · ALL MET`,
      tone: 'text-[#0ECB81]',
      cardAccent: 'border-[#0ECB81]/35 bg-[#0ECB81]/6',
    };
  }
  if (item.grade === 'HIGH_PROB') {
    return {
      tag: `HIGH PROB · ${item.setupDirection}`,
      tone: 'text-[#F0B90B]',
      cardAccent: 'border-[#F0B90B]/25 bg-[#10141B]',
    };
  }
  return {
    tag: formatFallbackSetupLabel(
      item.setupDirection,
      item.setupType,
      item.blackmoneyPhase,
      item.missedEntry,
      item.isRiskyCounterTrade
    ),
    tone: 'text-[#B7BDC6]',
    cardAccent: 'border-[#232830] bg-[#10141B]',
  };
}

export function PoolScanner15mPanel({
  data,
  loading,
  error,
  isAdvanceLocked = false,
  hasAdvanceAccount = false,
  onUnlockAdvance,
  onRefresh,
  onSelectAndAnalyze15m,
}: PoolScanner15mPanelProps) {
  const [filter, setFilter] = useState<ScannerFilter>('ALL');

  const allItems = data?.items ?? [];

  const bestCount = useMemo(
    () =>
      data?.bestTradeCount ??
      allItems.filter((item) => Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE'))
        .length,
    [data?.bestTradeCount, allItems]
  );

  const highProbCount = useMemo(
    () =>
      data?.highProbCount ??
      allItems.filter((item) => item.grade === 'HIGH_PROB').length,
    [data?.highProbCount, allItems]
  );

  const items = useMemo(() => {
    if (filter === 'ALL') return allItems;
    if (filter === 'BEST') {
      return allItems.filter((item) =>
        Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE')
      );
    }
    return allItems.filter((item) => item.setupDirection === filter);
  }, [allItems, filter]);

  return (
    <section
      aria-label="BLACKMONEY 15M Opportunity Scanner"
      className="w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      {/* Row 1: Fixed Title + Scan 15M CTA */}
      <div className="px-4 h-12 bg-[#181D25] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-[#F7931A] shrink-0" />
          <h2 className="text-sm font-display font-semibold text-[#EAECEF] whitespace-nowrap">
            BLACKMONEY Scanner
          </h2>
          <span className="text-[11px] font-mono text-[#848E9C] whitespace-nowrap">
            · 15M Opportunities
          </span>
        </div>

        {isAdvanceLocked ? (
          <span className="h-8 px-3 rounded-lg bg-[#14181F] border border-[#2B3139] text-[11px] font-semibold text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Lock className="w-3 h-3 shrink-0" />
            <span>Advance Only</span>
          </span>
        ) : (
          <button
            type="button"
            disabled={loading}
            onClick={() => onRefresh(true)}
            className="tactile-cta h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Scanning...' : 'Scan 15M'}</span>
          </button>
        )}
      </div>

      {isAdvanceLocked ? (
        <div className="px-6 py-10 bg-[#10141B] text-center space-y-4">
          <div className="w-10 h-10 rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/30 flex items-center justify-center mx-auto">
            <Lock className="w-5 h-5 text-[#F0B90B]" />
          </div>
          <div className="space-y-1.5 max-w-sm mx-auto">
            <h3 className="font-display font-bold text-sm text-[#EAECEF]">
              BLACKMONEY 15M Scanner · Advance Feature
            </h3>
            <p className="text-xs text-[#848E9C] leading-relaxed">
              {hasAdvanceAccount
                ? 'Switch back to Advance view to scan live high-probability 15M setups and Best Trade Alerts with all conditions met.'
                : 'Activate Advance Mode to unlock live BLACKMONEY scanning for high-probability setups and Best Trade Alerts.'}
            </p>
          </div>
          {onUnlockAdvance && (
            <button
              type="button"
              onClick={onUnlockAdvance}
              className="tactile-cta h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {hasAdvanceAccount ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Switch to Advance</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5 shrink-0" />
                  <span>Explore Advance</span>
                </>
              )}
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Row 2: 3-Column Scanner Summary Strip */}
          <div className="grid grid-cols-3 divide-x divide-[#232830] bg-[#10141B]">
            <div className="px-3.5 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Best Trade Alerts
              </div>
              <div className="mt-0.5 font-mono font-bold text-sm tabular-nums text-[#0ECB81]">
                {data ? `${bestCount} All Met` : '—'}
              </div>
            </div>
            <div className="px-3.5 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                High Probability
              </div>
              <div className="mt-0.5 font-mono font-bold text-sm tabular-nums text-[#F0B90B]">
                {data ? `${highProbCount} Setups` : '—'}
              </div>
            </div>
            <div className="px-3.5 py-2.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Scanned Markets
              </div>
              <div className="mt-0.5 font-mono font-bold text-sm tabular-nums text-[#EAECEF]">
                {data ? `${data.scannedCount} Pairs` : 'Ready'}
              </div>
            </div>
          </div>

          {/* Row 3: Filter Strip + UTC Updated */}
          <div className="px-4 h-11 bg-[#14181F] flex items-center justify-between gap-2">
            <div className="flex items-center recessed-well p-0.5 rounded-lg gap-0.5 shrink-0">
              {(
                [
                  ['ALL', `All (${allItems.length})`],
                  ['BEST', `Best Alerts (${bestCount})`],
                  ['LONG', 'Long'],
                  ['SHORT', 'Short'],
                ] as Array<[ScannerFilter, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap inline-flex items-center ${
                    filter === key
                      ? 'tactile-key text-[#F0B90B] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap shrink-0">
              {data ? formatTimestampUTC(data.updatedAt) : '15M Scanner'}
            </span>
          </div>

          {error && (
            <div className="px-4 py-2.5 bg-[#F6465D]/10 text-xs text-[#FF8A9B] flex items-center justify-between gap-2">
              <span className="min-w-0 truncate">{error}</span>
              <button
                type="button"
                onClick={() => onRefresh(true)}
                className="font-semibold underline cursor-pointer shrink-0 text-[#F0B90B]"
              >
                Retry
              </button>
            </div>
          )}

          {/* Opportunity Feed */}
          <div className="divide-y divide-[#2B3139]">
            {loading && !data ? (
              <div className="p-3.5 space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-24 bg-[#181D25] rounded-xl" />
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-1.5">
                <div className="text-xs font-semibold text-[#EAECEF]">
                  {filter === 'BEST'
                    ? 'No Best Trade Alerts With All Conditions Met Right Now'
                    : data
                      ? 'No Matching High-Probability 15M Setups'
                      : 'BLACKMONEY 15M Scanner Ready'}
                </div>
                <p className="text-xs text-[#848E9C] max-w-md mx-auto">
                  {filter === 'BEST'
                    ? 'Switch to All to inspect high-probability setups building toward confirmation, or run a fresh 15M scan.'
                    : data
                      ? 'Try switching direction filters or click Scan 15M for a live market pass.'
                      : 'Click Scan 15M to detect high-probability setups and Best Trade Alerts across active USDT pairs.'}
                </p>
              </div>
            ) : (
              items.map((item, idx) => {
                const visual = resolveGradeVisual(item);
                const refEntry = item.entryPrice ?? item.fib2361 ?? item.price;
                const deltaPct = computeTargetDeltaPct(refEntry, item.targetPrice);
                const prob = item.probabilityScore ?? Math.round(item.absorptionPct);
                const cond = item.conditions;

                return (
                  <div
                    key={item.symbol}
                    className="p-3.5 space-y-2.5 hover:bg-[#181D25]/70 transition-colors"
                  >
                    {/* Header Row: Pair, Live Price, Grade Tag, Open Chart CTA */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] tabular-nums text-[#5E6673] shrink-0">
                          #{idx + 1}
                        </span>
                        <span className="font-display font-bold text-sm text-[#EAECEF] whitespace-nowrap">
                          {item.baseAsset}/USDT
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#B7BDC6] whitespace-nowrap">
                          ${formatPrice(item.price)}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums whitespace-nowrap ${
                            item.priceChangePercent24h >= 0
                              ? 'text-[#0ECB81]'
                              : 'text-[#F6465D]'
                          }`}
                        >
                          {item.priceChangePercent24h >= 0 ? '+' : ''}
                          {item.priceChangePercent24h.toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[11px] font-mono font-bold whitespace-nowrap ${visual.tone}`}
                        >
                          {visual.tag}
                        </span>
                        <button
                          type="button"
                          onClick={() => onSelectAndAnalyze15m(item.symbol)}
                          className="tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <span>Analyze</span>
                          <ArrowUpRight className="w-3 h-3 shrink-0" />
                        </button>
                      </div>
                    </div>

                    {/* Professional BLACKMONEY Trade Alert Message */}
                    <div className={`rounded-lg border px-3 py-2 space-y-1 ${visual.cardAccent}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold truncate ${visual.tone}`}>
                          {item.alertHeadline || visual.tag}
                        </span>
                        <span className="font-mono text-[11px] font-bold tabular-nums text-[#EAECEF] shrink-0">
                          Prob {prob}%
                        </span>
                      </div>
                      <p className="text-[11px] text-[#B7BDC6] leading-relaxed">
                        {item.alertMessage ||
                          `15M setup active with ${item.absorptionPct.toFixed(1)}% pool alignment.`}
                      </p>
                    </div>

                    {/* 4-Column Trade Levels Grid */}
                    <div className="grid grid-cols-4 divide-x divide-[#232830] rounded-lg border border-[#232830] bg-[#10141B] text-[11px]">
                      <div className="px-2.5 py-2 min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                          Entry
                        </div>
                        <div className="font-mono font-semibold text-[#EAECEF] tabular-nums truncate mt-0.5">
                          {item.entryPrice !== null ? `$${formatPrice(item.entryPrice)}` : '—'}
                        </div>
                      </div>
                      <div className="px-2.5 py-2 min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                          Target
                        </div>
                        <div className="font-mono font-semibold text-[#0ECB81] tabular-nums truncate mt-0.5">
                          {item.targetPrice !== null
                            ? `$${formatPrice(item.targetPrice)}${
                                deltaPct !== null ? ` (+${deltaPct.toFixed(1)}%)` : ''
                              }`
                            : '—'}
                        </div>
                      </div>
                      <div className="px-2.5 py-2 min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                          Stop-Loss
                        </div>
                        <div className="font-mono font-semibold text-[#F6465D] tabular-nums truncate mt-0.5">
                          {item.stopLoss !== null ? `$${formatPrice(item.stopLoss)}` : '—'}
                        </div>
                      </div>
                      <div className="px-2.5 py-2 min-w-0">
                        <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                          Pool Health
                        </div>
                        <div className="font-mono font-semibold text-[#F0B90B] tabular-nums truncate mt-0.5">
                          {item.absorptionPct.toFixed(1)}%
                          {item.riskRewardRatio ? ` · ${item.riskRewardRatio.toFixed(1)}R` : ''}
                        </div>
                      </div>
                    </div>

                    {/* Conditions Met Checklist */}
                    {cond && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
                        <span
                          className={`inline-flex items-center gap-1 ${
                            cond.poolMet ? 'text-[#0ECB81]' : 'text-[#5E6673]'
                          }`}
                        >
                          {cond.poolMet ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          <span>Pool ≥70%</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            cond.triggerConfirmed ? 'text-[#0ECB81]' : 'text-[#5E6673]'
                          }`}
                        >
                          {cond.triggerConfirmed ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          <span>Trigger Closed</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            cond.freshWindow ? 'text-[#0ECB81]' : 'text-[#5E6673]'
                          }`}
                        >
                          {cond.freshWindow ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          <span>Fresh Entry</span>
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 ${
                            cond.riskDefined ? 'text-[#0ECB81]' : 'text-[#5E6673]'
                          }`}
                        >
                          {cond.riskDefined ? (
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                          ) : (
                            <Clock className="w-3 h-3 shrink-0" />
                          )}
                          <span>SL/TP Set</span>
                        </span>
                        {cond.goldenBoost && (
                          <span className="inline-flex items-center gap-1 text-[#F0B90B]">
                            <CheckCircle2 className="w-3 h-3 shrink-0" />
                            <span>Golden Flow</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}
