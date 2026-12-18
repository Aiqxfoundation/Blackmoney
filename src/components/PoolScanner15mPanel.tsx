import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  Flame,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { BlackmoneyPhase, PoolScannerItem, PoolScannerResponse } from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';
import { isStablecoinAsset } from '../utils/stablecoins';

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

type ScannerFilter = 'ALL' | 'RECENT' | 'BEST' | 'LONG' | 'SHORT';

function isItemRecent70(item: PoolScannerItem): boolean {
  if (typeof item.isRecent70 === 'boolean') return item.isRecent70;
  if (typeof item.barsSincePoolMet === 'number' && Number.isFinite(item.barsSincePoolMet)) {
    return item.barsSincePoolMet <= 16;
  }
  return false;
}

function formatPool70Trace(item: PoolScannerItem): string {
  const bars = item.barsSincePoolMet;
  if (typeof bars === 'number' && Number.isFinite(bars)) {
    if (bars === 0) return '70% Hit · Live Bar';
    const mins = bars * 15;
    if (mins < 60) return `70% Hit · ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours < 24) {
      return remMins > 0 && hours < 4 ? `70% Hit · ${hours}h ${remMins}m ago` : `70% Hit · ${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return `70% Hit · ${days}d ago`;
  }
  if (item.poolMetAt) {
    return `70% Hit · ${formatTimestampUTC(item.poolMetAt)}`;
  }
  return '70% Threshold Met';
}

function formatFallbackSetupLabel(
  setupDirection: string,
  setupType: string,
  phase?: BlackmoneyPhase,
  missedEntry?: boolean,
  isRiskyCounterTrade?: boolean
): string {
  if (phase === 'COUNTER_TARGET_HIT_BULL_WATCH' || phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
    return 'Reversal Watch';
  }
  if (missedEntry) {
    return setupDirection === 'SHORT'
      ? 'Missed Short'
      : setupDirection === 'LONG'
        ? 'Missed Long'
        : 'Extended';
  }
  if (isRiskyCounterTrade) {
    return setupDirection === 'SHORT' ? 'Counter Short' : 'Counter Long';
  }
  if (setupDirection === 'LONG') {
    return setupType !== 'NONE' ? `Long · ${setupType}` : 'Long Setup';
  }
  if (setupDirection === 'SHORT') {
    return setupType !== 'NONE' ? `Short · ${setupType}` : 'Short Setup';
  }
  return 'Watching';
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

function resolveItemPalette(item: PoolScannerItem): {
  isShort: boolean;
  isLong: boolean;
  isBest: boolean;
  isHighProb: boolean;
  verdictLabel: string;
  directionTextClass: string;
  gradeTextClass: string;
  headerBgClass: string;
  barFillClass: string;
  checkBgClass: string;
} {
  const isShort = item.setupDirection === 'SHORT';
  const isLong = item.setupDirection === 'LONG';
  const isBest = Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE');
  const isHighProb = !isBest && item.grade === 'HIGH_PROB';

  const directionTextClass = isShort
    ? 'text-[#F6465D]'
    : isLong
      ? 'text-[#0ECB81]'
      : 'text-[#EAECEF]';

  const gradeTextClass = isBest
    ? directionTextClass
    : isHighProb
      ? isShort
        ? 'text-[#F6465D]'
        : isLong
          ? 'text-[#0ECB81]'
          : 'text-[#F0B90B]'
      : 'text-[#848E9C]';

  const headerBgClass = isBest
    ? isShort
      ? 'bg-[#F6465D]/[0.06]'
      : 'bg-[#0ECB81]/[0.06]'
    : 'bg-[#14181F]';

  const barFillClass = isShort
    ? 'bg-[#F6465D]'
    : isLong
      ? 'bg-[#0ECB81]'
      : 'bg-[#F0B90B]';

  const checkBgClass = isShort
    ? 'bg-[#F6465D] text-white'
    : 'bg-[#0ECB81] text-[#0B0E11]';

  const verdictLabel = isBest
    ? isShort
      ? 'BEST SHORT · ALL MET'
      : 'BEST LONG · ALL MET'
    : isHighProb
      ? isShort
        ? 'HIGH PROB · SHORT'
        : 'HIGH PROB · LONG'
      : formatFallbackSetupLabel(
          item.setupDirection,
          item.setupType,
          item.blackmoneyPhase,
          item.missedEntry,
          item.isRiskyCounterTrade
        );

  return {
    isShort,
    isLong,
    isBest,
    isHighProb,
    verdictLabel,
    directionTextClass,
    gradeTextClass,
    headerBgClass,
    barFillClass,
    checkBgClass,
  };
}

function renderCheckTick(met: boolean, activeClass: string) {
  if (met) {
    return (
      <span
        aria-hidden="true"
        className={`w-3.5 h-3.5 rounded inline-flex items-center justify-center shrink-0 ${activeClass}`}
      >
        <Check className="w-2.5 h-2.5 stroke-[3]" />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="w-3.5 h-3.5 rounded bg-[#0B0E11] border border-[#2B3139] inline-flex items-center justify-center shrink-0"
    />
  );
}

function formatNext15mClose(nowMs: number): string {
  const intervalMs = 900_000;
  const remMs = Math.max(0, (Math.floor(nowMs / intervalMs) + 1) * intervalMs - nowMs);
  const totalSec = Math.floor(remMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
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
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    if (isAdvanceLocked) return;
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [isAdvanceLocked]);

  const allItems = useMemo(
    () => (data?.items ?? []).filter((item) => !isStablecoinAsset(item.baseAsset || item.symbol)),
    [data?.items]
  );

  const recent70Count = useMemo(
    () =>
      data?.recent70Count ?? allItems.filter((item) => isItemRecent70(item)).length,
    [data?.recent70Count, allItems]
  );

  const recentLongCount = useMemo(
    () => allItems.filter((item) => isItemRecent70(item) && item.setupDirection === 'LONG').length,
    [allItems]
  );

  const recentShortCount = useMemo(
    () => allItems.filter((item) => isItemRecent70(item) && item.setupDirection === 'SHORT').length,
    [allItems]
  );

  const bestCount = useMemo(
    () =>
      data?.bestTradeCount ??
      allItems.filter((item) => Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE'))
        .length,
    [data?.bestTradeCount, allItems]
  );

  const longCount = useMemo(
    () => allItems.filter((item) => item.setupDirection === 'LONG').length,
    [allItems]
  );

  const shortCount = useMemo(
    () => allItems.filter((item) => item.setupDirection === 'SHORT').length,
    [allItems]
  );

  const highProbCount = useMemo(
    () =>
      data?.highProbCount ??
      allItems.filter((item) => item.grade === 'HIGH_PROB').length,
    [data?.highProbCount, allItems]
  );

  const items = useMemo(() => {
    if (filter === 'ALL') return allItems;
    if (filter === 'RECENT') {
      return allItems.filter((item) => isItemRecent70(item));
    }
    if (filter === 'BEST') {
      return allItems.filter((item) =>
        Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE')
      );
    }
    return allItems.filter((item) => item.setupDirection === filter);
  }, [allItems, filter]);

  return (
    <section
      aria-label="Blackmoney Opportunities"
      className="w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      {/* Row 1: Desk Title + Scan CTA */}
      <div className="px-4 h-12 bg-[#181D25] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <h2 className="text-sm font-display font-semibold text-[#EAECEF] whitespace-nowrap">
            Blackmoney Opportunities
          </h2>
          <span className="text-[11px] font-mono text-[#848E9C] whitespace-nowrap">
            · 15M Pool &amp; Structure
          </span>
        </div>

        {isAdvanceLocked ? (
          <span className="text-[11px] font-semibold text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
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
              Blackmoney Opportunities · Advance Feature
            </h3>
            <p className="text-xs text-[#848E9C] leading-relaxed">
              {hasAdvanceAccount
                ? 'Switch to Advance mode to scan live 15M setups with ≥70% Volume Pool and confirmed candle closes.'
                : 'Activate Advance Mode to unlock live 15M market scanning for confirmed Long and Short setups.'}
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
          {/* Row 2: 3-Column Clean Summary Grid */}
          <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F]">
            <div className="px-4 py-2.5 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Recent 70% (≤4h)
              </div>
              <div className="font-mono font-bold text-sm tabular-nums text-[#EAECEF] flex items-baseline gap-2">
                <span>{data ? `${recent70Count} Fresh` : '—'}</span>
                {data && (recentLongCount > 0 || recentShortCount > 0) && (
                  <span className="text-[11px] font-semibold">
                    <span className="text-[#0ECB81]">{recentLongCount}L</span>
                    <span className="text-[#5E6673] mx-1">/</span>
                    <span className="text-[#F6465D]">{recentShortCount}S</span>
                  </span>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Best / High Prob
              </div>
              <div className="font-mono font-bold text-sm tabular-nums text-[#F0B90B] flex items-baseline gap-2">
                <span>{data ? `${bestCount} Best` : '—'}</span>
                {data && (
                  <span className="text-[11px] font-semibold text-[#848E9C]">
                    · {highProbCount} HP
                  </span>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Markets Scanned
              </div>
              <div className="font-mono font-bold text-sm tabular-nums text-[#EAECEF]">
                {data ? `${data.scannedCount} Pairs` : 'Ready'}
              </div>
            </div>
          </div>

          {/* Row 3: Filter Tabs & UTC Timestamp */}
          <div className="px-4 min-h-11 py-1.5 bg-[#10141B] flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center recessed-well p-0.5 rounded-lg gap-0.5">
              {(
                [
                  ['ALL', `All (${allItems.length})`, 'text-[#EAECEF]'],
                  ['RECENT', `Recent 70% (${recent70Count})`, 'text-[#F0B90B]'],
                  ['BEST', `Best (${bestCount})`, 'text-[#F0B90B]'],
                  ['LONG', `Long (${longCount})`, 'text-[#0ECB81]'],
                  ['SHORT', `Short (${shortCount})`, 'text-[#F6465D]'],
                ] as Array<[ScannerFilter, string, string]>
              ).map(([key, label, activeTone]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  className={`h-7 px-2.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors whitespace-nowrap inline-flex items-center ${
                    filter === key
                      ? `tactile-key font-semibold ${activeTone}`
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap shrink-0">
              {data
                ? `Auto 15M (${formatNext15mClose(nowMs)}) · ${formatTimestampUTC(data.updatedAt)}`
                : `Auto 15M (${formatNext15mClose(nowMs)}) · Top Liquid USDT`}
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

          {/* Opportunity List — Flat Architectural Hairline Rows */}
          <div className="divide-y divide-[#2B3139]">
            {loading && !data ? (
              <div className="divide-y divide-[#232830]">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="px-4 py-4 space-y-2.5 bg-[#14181F]">
                    <div className="h-4 w-48 bg-[#1E2329] rounded" />
                    <div className="h-10 w-full bg-[#10141B] rounded" />
                  </div>
                ))}
              </div>
            ) : items.length === 0 ? (
              <div className="py-10 px-4 text-center bg-[#10141B] space-y-1.5">
                <div className="text-xs font-semibold text-[#EAECEF]">
                  {filter === 'BEST'
                    ? 'No Confirmed Best Alerts Right Now'
                    : filter === 'RECENT'
                      ? 'No Pools Crossed 70% in the Last 4 Hours'
                      : data
                        ? 'No Matching 15M Setups'
                        : 'Blackmoney Opportunities Ready'}
                </div>
                <p className="text-xs text-[#848E9C] max-w-md mx-auto">
                  {filter === 'BEST' || filter === 'RECENT'
                    ? 'Switch to All to review earlier 70% setups, or click Scan 15M to trace fresh moves.'
                    : data
                      ? 'Try switching direction filters or click Scan 15M to refresh.'
                      : 'Click Scan 15M to trace Long and Short pools reaching ≥70%.'}
                </p>
              </div>
            ) : (
              items.map((item, idx) => {
                const palette = resolveItemPalette(item);
                const refEntry = item.entryPrice ?? item.fib2361 ?? item.price;
                const deltaPct = computeTargetDeltaPct(refEntry, item.targetPrice);
                const prob = item.probabilityScore ?? Math.round(item.absorptionPct);
                const cond = item.conditions;
                const clampedPool = Math.max(0, Math.min(100, item.absorptionPct));
                const entryPrefix = palette.isShort
                  ? 'Short < '
                  : palette.isLong
                    ? 'Long > '
                    : '';

                return (
                  <article
                    key={item.symbol}
                    className="divide-y divide-[#232830] bg-[#14181F]"
                  >
                    {/* 1. Pair Header + Directional Status + Analyze Action */}
                    <div
                      className={`px-4 py-2.5 flex items-center justify-between gap-2 ${palette.headerBgClass}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-mono text-[11px] tabular-nums text-[#5E6673] shrink-0">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="font-display font-bold text-sm text-[#EAECEF] whitespace-nowrap">
                          {item.baseAsset}/USDT
                        </span>
                        <span className="font-mono text-xs tabular-nums text-[#B7BDC6] whitespace-nowrap">
                          ${formatPrice(item.price)}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums font-medium whitespace-nowrap ${
                            item.priceChangePercent24h >= 0
                              ? 'text-[#0ECB81]'
                              : 'text-[#F6465D]'
                          }`}
                        >
                          {item.priceChangePercent24h >= 0 ? '+' : ''}
                          {item.priceChangePercent24h.toFixed(2)}%
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-mono font-bold whitespace-nowrap ${palette.gradeTextClass}`}
                        >
                          {palette.isShort ? (
                            <ArrowDown className="w-3 h-3 shrink-0" />
                          ) : palette.isLong ? (
                            <ArrowUp className="w-3 h-3 shrink-0" />
                          ) : null}
                          <span>{palette.verdictLabel}</span>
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

                    {/* 2. Clean 1-Line Context + 70% Crossover Trace + Thin Pool Meter */}
                    <div className="px-4 py-2 bg-[#14181F] space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-[11px]">
                        <p className="text-[#B7BDC6] leading-snug truncate">
                          {item.alertMessage ||
                            `${item.trend} → ${item.formingTrend} · Pool ${item.absorptionPct.toFixed(1)}%`}
                        </p>
                        <div className="flex items-center gap-2.5 shrink-0 font-mono tabular-nums whitespace-nowrap">
                          <span
                            title={item.poolMetAt ? `Crossed 70% at ${formatTimestampUTC(item.poolMetAt)}` : undefined}
                            className={`font-semibold ${
                              isItemRecent70(item) ? palette.directionTextClass : 'text-[#848E9C]'
                            }`}
                          >
                            {formatPool70Trace(item)}
                            {typeof item.poolVelocity4b === 'number' && item.poolVelocity4b > 0
                              ? ` (+${item.poolVelocity4b.toFixed(1)}%/1h)`
                              : ''}
                          </span>
                          <span className="text-[#5E6673]">·</span>
                          <span className="font-semibold text-[#EAECEF]">
                            Prob {prob}%
                          </span>
                        </div>
                      </div>

                      <div className="h-1 w-full rounded-full bg-[#0B0E11] overflow-hidden">
                        <div
                          className={`h-full ${palette.barFillClass}`}
                          style={{ width: `${Math.max(4, clampedPool)}%` }}
                        />
                      </div>
                    </div>

                    {/* 3. Edge-to-Edge 4-Column Trade Levels Grid */}
                    <div className="grid grid-cols-4 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          {palette.isShort
                            ? 'Short Entry'
                            : palette.isLong
                              ? 'Long Entry'
                              : 'Entry'}
                        </div>
                        <div
                          className={`font-mono text-xs font-bold tabular-nums truncate ${palette.directionTextClass}`}
                        >
                          {item.entryPrice !== null
                            ? `${entryPrefix}$${formatPrice(item.entryPrice)}`
                            : '—'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          Stop-Loss
                        </div>
                        <div className="font-mono text-xs font-bold text-[#F6465D] tabular-nums truncate">
                          {item.stopLoss !== null ? `$${formatPrice(item.stopLoss)}` : '—'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                            Target
                          </span>
                          {deltaPct !== null && (
                            <span className="font-mono text-[10px] font-semibold text-[#0ECB81] tabular-nums shrink-0">
                              +{deltaPct.toFixed(1)}%
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-xs font-bold text-[#0ECB81] tabular-nums truncate">
                          {item.targetPrice !== null ? `$${formatPrice(item.targetPrice)}` : '—'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="flex items-baseline justify-between gap-1">
                          <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                            Volume Pool
                          </span>
                          {item.riskRewardRatio !== null && item.riskRewardRatio !== undefined && (
                            <span className="font-mono text-[10px] font-semibold text-[#EAECEF] tabular-nums shrink-0">
                              {item.riskRewardRatio.toFixed(1)}R
                            </span>
                          )}
                        </div>
                        <div
                          className={`font-mono text-xs font-bold tabular-nums truncate ${palette.directionTextClass}`}
                        >
                          {item.absorptionPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>

                    {/* 4. Directional Verification Strip (Green Ticks for Long · Red Ticks for Short) */}
                    {cond && (
                      <div className="px-4 py-2 bg-[#14181F] flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-[11px] font-mono">
                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              cond.poolMet ? palette.directionTextClass : 'text-[#5E6673]'
                            }`}
                          >
                            {renderCheckTick(cond.poolMet, palette.checkBgClass)}
                            <span>Pool ≥70%</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              cond.triggerConfirmed ? palette.directionTextClass : 'text-[#5E6673]'
                            }`}
                          >
                            {renderCheckTick(cond.triggerConfirmed, palette.checkBgClass)}
                            <span>Close</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              cond.freshWindow ? palette.directionTextClass : 'text-[#5E6673]'
                            }`}
                          >
                            {renderCheckTick(cond.freshWindow, palette.checkBgClass)}
                            <span>Timing</span>
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 ${
                              cond.riskDefined ? palette.directionTextClass : 'text-[#5E6673]'
                            }`}
                          >
                            {renderCheckTick(cond.riskDefined, palette.checkBgClass)}
                            <span>SL/TP</span>
                          </span>
                        </div>

                        {cond.goldenBoost && (
                          <span className="text-[10px] font-semibold text-[#F0B90B] uppercase tracking-wider shrink-0">
                            Golden Flow
                          </span>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </>
      )}
    </section>
  );
}
