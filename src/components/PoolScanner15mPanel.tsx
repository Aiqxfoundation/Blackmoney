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
import type {
  BlackmoneyPhase,
  ChannelDirection,
  PoolScannerItem,
  PoolScannerResponse,
  SetupType,
} from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';
import { isStablecoinAsset } from '../utils/stablecoins';
import { NoticeBanner } from './NoticeBanner';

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

type ScannerFilter = 'ALL' | 'BEST' | 'RECENT' | 'LONG' | 'SHORT';

function isItemRecent70(item: PoolScannerItem): boolean {
  if (typeof item.isRecent70 === 'boolean') return item.isRecent70;
  if (typeof item.barsSincePoolMet === 'number' && Number.isFinite(item.barsSincePoolMet)) {
    return item.barsSincePoolMet <= 16;
  }
  return false;
}

function formatDirectionWord(dir: ChannelDirection): string {
  if (dir === 'BULLISH') return 'Bullish';
  if (dir === 'BEARISH') return 'Bearish';
  return 'Sideways';
}

function formatSetupTag(setupType: SetupType): string {
  switch (setupType) {
    case 'CONTINUATION':
      return 'Continuation';
    case 'REVERSAL':
      return 'Reversal';
    default:
      return '15M Setup';
  }
}

function formatPool70Timing(item: PoolScannerItem): string {
  const bars = item.barsSincePoolMet;
  if (typeof bars === 'number' && Number.isFinite(bars)) {
    if (bars === 0) return '70% hit live';
    const mins = bars * 15;
    if (mins < 60) return `70% hit ${mins}m ago`;
    const hours = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hours < 24) {
      return remMins > 0 && hours < 4
        ? `70% hit ${hours}h ${remMins}m ago`
        : `70% hit ${hours}h ago`;
    }
    const days = Math.floor(hours / 24);
    return `70% hit ${days}d ago`;
  }
  if (item.poolMetAt) {
    return `70% hit ${formatTimestampUTC(item.poolMetAt)}`;
  }
  return '70% pool met';
}

function formatStructureLine(item: PoolScannerItem): string {
  const mainLabel = `${formatDirectionWord(item.trend)} Main`;
  const formingLabel = ` -> ${formatDirectionWord(item.formingTrend)} Forming`;
  const timing = formatPool70Timing(item);
  const velocity =
    typeof item.poolVelocity4b === 'number' && item.poolVelocity4b > 0
      ? ` (+${item.poolVelocity4b.toFixed(1)}%/h)`
      : '';
  return `${mainLabel}${formingLabel} · ${timing}${velocity}`;
}

function computeDistancePct(entry: number | null, level: number | null): number | null {
  if (
    entry === null ||
    level === null ||
    !Number.isFinite(entry) ||
    !Number.isFinite(level) ||
    entry <= 0
  ) {
    return null;
  }
  return (Math.abs(level - entry) / entry) * 100;
}

function formatCompactUtcTime(msOrSec: number | null | undefined): string {
  if (!msOrSec || !Number.isFinite(msOrSec)) return '—';
  const ms = msOrSec < 1e11 ? msOrSec * 1000 : msOrSec;
  return (
    new Date(ms).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: 'UTC',
    }) + ' UTC'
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

function resolveVerdict(
  item: PoolScannerItem,
  isShort: boolean,
  isLong: boolean,
  isBest: boolean,
  isHighProb: boolean
): string {
  const dir = isShort ? 'SHORT' : isLong ? 'LONG' : 'WATCH';
  const phase: BlackmoneyPhase | undefined = item.blackmoneyPhase;

  if (isBest) {
    return `${dir} · READY`;
  }
  if (
    item.counterTargetCompleted ||
    phase === 'COUNTER_TARGET_HIT_BULL_WATCH' ||
    phase === 'COUNTER_TARGET_HIT_BEAR_WATCH'
  ) {
    return 'REVERSAL WATCH';
  }
  if (item.missedEntry) {
    return `${dir} · EXTENDED`;
  }
  if (item.isRiskyCounterTrade) {
    return `COUNTER ${dir}`;
  }
  if (isHighProb) {
    return item.conditions?.triggerConfirmed ? `${dir} · HIGH PROB` : `${dir} · WAIT CLOSE`;
  }
  return `${dir} · WATCH`;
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
      : item.missedEntry || item.isRiskyCounterTrade
        ? 'text-[#F0B90B]'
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

  const verdictLabel = resolveVerdict(item, isShort, isLong, isBest, isHighProb);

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
    () => data?.recent70Count ?? allItems.filter((item) => isItemRecent70(item)).length,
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

  const highProbCount = useMemo(
    () => data?.highProbCount ?? allItems.filter((item) => item.grade === 'HIGH_PROB').length,
    [data?.highProbCount, allItems]
  );

  const longCount = useMemo(
    () => allItems.filter((item) => item.setupDirection === 'LONG').length,
    [allItems]
  );

  const shortCount = useMemo(
    () => allItems.filter((item) => item.setupDirection === 'SHORT').length,
    [allItems]
  );

  const items = useMemo(() => {
    if (filter === 'ALL') return allItems;
    if (filter === 'BEST') {
      return allItems.filter((item) =>
        Boolean(item.allConditionsMet || item.grade === 'BEST_TRADE')
      );
    }
    if (filter === 'RECENT') {
      return allItems.filter((item) => isItemRecent70(item));
    }
    return allItems.filter((item) => item.setupDirection === filter);
  }, [allItems, filter]);

  return (
    <section
      aria-label="Blackmoney Opportunities"
      className="w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      {/* Band 1: Desk Title + Live 15M Countdown + Scan Action */}
      <div className="px-4 h-12 bg-[#181D25] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <h1 className="text-sm font-display font-bold text-[#EAECEF] whitespace-nowrap">
            Blackmoney
          </h1>
          <span className="text-[11px] font-mono text-[#848E9C] whitespace-nowrap">
            · 15M Live Scanner
          </span>
        </div>

        {isAdvanceLocked ? (
          <span className="text-[11px] font-semibold text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Lock className="w-3 h-3 shrink-0" />
            <span>Advance Only</span>
          </span>
        ) : (
          <div className="flex items-center gap-2.5 shrink-0">
            <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap">
              Close{' '}
              <span className="font-semibold text-[#EAECEF]">{formatNext15mClose(nowMs)}</span>
            </span>

            <button
              type="button"
              disabled={loading}
              onClick={() => onRefresh(true)}
              className="tactile-cta h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loading ? 'animate-spin' : ''}`} />
              <span>{loading ? 'Scanning...' : 'Scan 15M'}</span>
            </button>
          </div>
        )}
      </div>

      {isAdvanceLocked ? (
        <div className="divide-y divide-[#2B3139] bg-[#10141B]">
          <div className="px-6 py-9 text-center space-y-4">
            <div className="w-10 h-10 rounded-xl bg-[#F0B90B]/10 border border-[#F0B90B]/30 flex items-center justify-center mx-auto">
              <Lock className="w-5 h-5 text-[#F0B90B]" />
            </div>
            <div className="space-y-1.5 max-w-sm mx-auto">
              <h2 className="font-display font-bold text-sm text-[#EAECEF]">
                Blackmoney 15M Scanner · Advance Feature
              </h2>
              <p className="text-xs text-[#848E9C] leading-relaxed">
                {hasAdvanceAccount
                  ? 'Switch to Advance mode to scan live 15M pairs with ≥70% Volume Pool, confirmed candle closes, and entry targets.'
                  : 'Activate Advance Mode to unlock live 15M scanning for confirmed Long and Short setups.'}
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

          <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F]">
            <div className="px-4 py-3 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Pool Gate
              </div>
              <div className="font-mono text-xs font-bold text-[#F0B90B]">≥ 70% Pool</div>
              <div className="text-[11px] text-[#848E9C]">Tracks fresh crossovers</div>
            </div>
            <div className="px-4 py-3 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Trigger Check
              </div>
              <div className="font-mono text-xs font-bold text-[#0ECB81]">15M Close</div>
              <div className="text-[11px] text-[#848E9C]">Confirmed entry level</div>
            </div>
            <div className="px-4 py-3 space-y-0.5">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Trade Plan
              </div>
              <div className="font-mono text-xs font-bold text-[#EAECEF]">Entry · SL · TP</div>
              <div className="text-[11px] text-[#848E9C]">Direct chart launch</div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Band 2: 3-Column Aligned Summary Grid */}
          <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F]">
            <div className="px-4 py-2.5 flex flex-col justify-between gap-0.5 min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                Ready Setups
              </div>
              <div className="font-mono font-bold text-base tabular-nums text-[#F0B90B]">
                {data ? bestCount : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {data ? `${highProbCount} High Prob` : 'All 4 checks met'}
              </div>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-between gap-0.5 min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                Fresh 70% (≤4h)
              </div>
              <div className="font-mono font-bold text-base tabular-nums text-[#EAECEF]">
                {data ? recent70Count : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums truncate">
                {data ? (
                  <>
                    <span className="text-[#0ECB81]">{recentLongCount} Long</span>
                    <span className="text-[#5E6673] mx-1">·</span>
                    <span className="text-[#F6465D]">{recentShortCount} Short</span>
                  </>
                ) : (
                  <span className="text-[#848E9C]">Recent crossovers</span>
                )}
              </div>
            </div>

            <div className="px-4 py-2.5 flex flex-col justify-between gap-0.5 min-w-0">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                Markets Scanned
              </div>
              <div className="font-mono font-bold text-base tabular-nums text-[#EAECEF]">
                {data ? data.scannedCount : '—'}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {data ? `${allItems.length} Qualifying` : 'Top liquid USDT'}
              </div>
            </div>
          </div>

          {/* Band 3: Single-Line Filter Bar & Sync Time (Never Wraps) */}
          <div className="px-4 h-11 bg-[#10141B] flex items-center justify-between gap-2">
            <div className="inline-flex items-center recessed-well p-0.5 rounded-lg gap-0.5 shrink-0">
              {(
                [
                  ['ALL', `All (${allItems.length})`, 'text-[#EAECEF]'],
                  ['BEST', `Ready (${bestCount})`, 'text-[#F0B90B]'],
                  ['RECENT', `Fresh (${recent70Count})`, 'text-[#F0B90B]'],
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
              {data ? `Synced ${formatCompactUtcTime(data.updatedAt)}` : 'Top 60 USDT · 15M'}
            </span>
          </div>

          {error && (
            <div className="px-4 py-2.5 bg-[#10141B]">
              <NoticeBanner
                tone="error"
                message={error}
                actionLabel="Retry"
                onAction={() => onRefresh(true)}
              />
            </div>
          )}

          {/* Band 4: Strictly Aligned Opportunity Feed */}
          <div className="divide-y divide-[#2B3139]">
            {loading && !data ? (
              <div className="divide-y divide-[#2B3139]">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="divide-y divide-[#232830] bg-[#14181F]">
                    <div className="px-4 py-2.5 flex items-center justify-between">
                      <div className="h-4 w-44 bg-[#1E2329] rounded" />
                      <div className="h-6 w-28 bg-[#1E2329] rounded" />
                    </div>
                    <div className="px-4 py-2.5 space-y-2">
                      <div className="h-3.5 w-64 bg-[#1E2329] rounded" />
                      <div className="h-1.5 w-full bg-[#0B0E11] rounded-full" />
                    </div>
                    <div className="grid grid-cols-4 divide-x divide-[#2B3139] bg-[#10141B]">
                      {Array.from({ length: 4 }).map((__, col) => (
                        <div key={col} className="px-3.5 py-2.5 space-y-1.5">
                          <div className="h-2.5 w-14 bg-[#1E2329] rounded" />
                          <div className="h-3.5 w-20 bg-[#1E2329] rounded" />
                          <div className="h-2.5 w-12 bg-[#1E2329] rounded" />
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : error && !data ? null : items.length === 0 ? (
              <div className="py-10 px-4 text-center bg-[#10141B] space-y-3">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#EAECEF]">
                    {filter === 'BEST'
                      ? 'No Ready Setups Right Now'
                      : filter === 'RECENT'
                        ? 'No Fresh 70% Crossovers in the Last 4 Hours'
                        : data
                          ? 'No Matching 15M Setups'
                          : '15M Scanner Ready'}
                  </div>
                  <p className="text-xs text-[#848E9C] max-w-md mx-auto">
                    {filter === 'BEST' || filter === 'RECENT'
                      ? 'View All qualifying pairs or run a fresh 15M scan.'
                      : data
                        ? 'Switch filters or scan again to check live 15M structures.'
                        : 'Run a 15M scan to surface Long and Short pools above 70%.'}
                  </p>
                </div>

                {filter !== 'ALL' && allItems.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('ALL')}
                    className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#F0B90B] hover:text-[#FCD535] cursor-pointer"
                  >
                    Show All ({allItems.length})
                  </button>
                )}
              </div>
            ) : (
              items.map((item, idx) => {
                const palette = resolveItemPalette(item);
                const refEntry = item.entryPrice ?? item.fib2361 ?? item.price;
                const stopPct = computeDistancePct(refEntry, item.stopLoss);
                const targetPct = computeDistancePct(refEntry, item.targetPrice);
                const prob = item.probabilityScore ?? Math.round(item.absorptionPct);
                const cond = item.conditions;
                const clampedPool = Math.max(0, Math.min(100, item.absorptionPct));
                const structureLine = formatStructureLine(item);

                return (
                  <article
                    key={item.symbol}
                    className="divide-y divide-[#232830] bg-[#14181F]"
                  >
                    {/* Row 1: Rank + Pair + Price + 24h | Clear Verdict + Analyze CTA */}
                    <div
                      className={`px-4 py-2.5 flex items-center justify-between gap-3 ${palette.headerBgClass}`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 font-mono text-[11px] tabular-nums text-[#5E6673] shrink-0">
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

                    {/* Row 2: Structure Trace + Pool % & Score + 70% Threshold Track */}
                    <div className="px-4 py-2.5 bg-[#14181F] space-y-2">
                      <div className="flex items-center justify-between gap-3 text-[11px]">
                        <span className="text-[#B7BDC6] truncate min-w-0" title={structureLine}>
                          {structureLine}
                        </span>
                        <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums whitespace-nowrap">
                          <span className={`font-semibold ${palette.directionTextClass}`}>
                            Pool {item.absorptionPct.toFixed(1)}%
                          </span>
                          <span className="text-[#5E6673]">·</span>
                          <span className="font-semibold text-[#EAECEF]">Score {prob}%</span>
                        </div>
                      </div>

                      <div className="relative h-1.5 w-full rounded-full bg-[#0B0E11] overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${palette.barFillClass}`}
                          style={{ width: `${Math.max(4, clampedPool)}%` }}
                        />
                        <span
                          aria-hidden="true"
                          title="70% Pool Threshold"
                          className="absolute top-0 bottom-0 w-px bg-[#EAECEF]/55"
                          style={{ left: '70%' }}
                        />
                      </div>
                    </div>

                    {/* Row 3: Aligned 4-Column Trade Plan (Identical 3-Line Cell Structure) */}
                    <div className="grid grid-cols-4 divide-x divide-[#2B3139] bg-[#10141B]">
                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          {palette.isShort
                            ? 'Short Entry'
                            : palette.isLong
                              ? 'Long Entry'
                              : 'Entry Level'}
                        </div>
                        <div
                          className={`font-mono text-xs font-bold tabular-nums truncate ${palette.directionTextClass}`}
                        >
                          {item.entryPrice !== null ? `$${formatPrice(item.entryPrice)}` : '—'}
                        </div>
                        <div className="font-mono text-[10px] text-[#848E9C] truncate">
                          {palette.isShort
                            ? 'Close below'
                            : palette.isLong
                              ? 'Close above'
                              : 'Key trigger'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          Stop-Loss
                        </div>
                        <div className="font-mono text-xs font-bold text-[#F6465D] tabular-nums truncate">
                          {item.stopLoss !== null ? `$${formatPrice(item.stopLoss)}` : '—'}
                        </div>
                        <div className="font-mono text-[10px] text-[#848E9C] tabular-nums truncate">
                          {stopPct !== null ? `-${stopPct.toFixed(1)}% risk` : 'Invalidation'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          Target
                        </div>
                        <div className="font-mono text-xs font-bold text-[#0ECB81] tabular-nums truncate">
                          {item.targetPrice !== null ? `$${formatPrice(item.targetPrice)}` : '—'}
                        </div>
                        <div className="font-mono text-[10px] text-[#0ECB81] tabular-nums truncate">
                          {targetPct !== null ? `+${targetPct.toFixed(1)}% move` : 'Primary target'}
                        </div>
                      </div>

                      <div className="px-3.5 py-2.5 space-y-0.5 min-w-0">
                        <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                          Reward / Risk
                        </div>
                        <div className="font-mono text-xs font-bold text-[#EAECEF] tabular-nums truncate">
                          {item.riskRewardRatio !== null && item.riskRewardRatio !== undefined
                            ? `${item.riskRewardRatio.toFixed(1)}R`
                            : `${prob}%`}
                        </div>
                        <div className="font-mono text-[10px] truncate">
                          {cond?.goldenBoost ? (
                            <span className="font-semibold text-[#F0B90B]">Golden Flow</span>
                          ) : (
                            <span className="text-[#848E9C]">{formatSetupTag(item.setupType)}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Row 4: Locked 4-Column Verification Strip (Same Column Dividers) */}
                    {cond && (
                      <div className="grid grid-cols-4 divide-x divide-[#232830] bg-[#14181F] text-[11px] font-mono">
                        <div
                          className={`px-3.5 py-2 flex items-center gap-1.5 min-w-0 ${
                            cond.poolMet ? palette.directionTextClass : 'text-[#5E6673]'
                          }`}
                        >
                          {renderCheckTick(cond.poolMet, palette.checkBgClass)}
                          <span className="truncate">Pool ≥70%</span>
                        </div>

                        <div
                          className={`px-3.5 py-2 flex items-center gap-1.5 min-w-0 ${
                            cond.triggerConfirmed ? palette.directionTextClass : 'text-[#5E6673]'
                          }`}
                        >
                          {renderCheckTick(cond.triggerConfirmed, palette.checkBgClass)}
                          <span className="truncate">Candle Close</span>
                        </div>

                        <div
                          className={`px-3.5 py-2 flex items-center gap-1.5 min-w-0 ${
                            cond.freshWindow ? palette.directionTextClass : 'text-[#5E6673]'
                          }`}
                        >
                          {renderCheckTick(cond.freshWindow, palette.checkBgClass)}
                          <span className="truncate">Early Entry</span>
                        </div>

                        <div
                          className={`px-3.5 py-2 flex items-center gap-1.5 min-w-0 ${
                            cond.riskDefined ? palette.directionTextClass : 'text-[#5E6673]'
                          }`}
                        >
                          {renderCheckTick(cond.riskDefined, palette.checkBgClass)}
                          <span className="truncate">SL &amp; Target</span>
                        </div>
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
