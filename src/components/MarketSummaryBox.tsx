import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Compass,
  Lock,
  Pause,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type {
  Candle,
  SingleTimeframeAnalysis,
  Timeframe,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatCompactNumber, formatPrice, formatTimestampUTC } from '../utils/formatters';
import {
  evaluateLiveStrategyAlert,
  formatTruePricePosition,
  type ChartSignalDirection,
  type StrategyAlertSeverity,
} from '../utils/strategyAlerts';
import { computeDirectionalGainPct } from '../utils/targetLifecycle';

interface MarketSummaryBoxProps {
  symbol: string;
  timeframe: Timeframe;
  currentPrice: number | null;
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
  effectiveAdvanceMode?: boolean;
  lastUpdatedAt?: number | null;
  activeRecord?: TrackedAnalysisRecord | null;
  onReAnalyze?: () => void;
  onPauseTracking?: () => void;
  isDailyLocked?: boolean;
  utcResetLabel?: string;
  onCountLive?: () => void;
  isCountingLive?: boolean;
  lastCountedAt?: number | null;
  hasPendingLiveDelta?: boolean;
  animateReveal?: boolean;
}

function directionColor(dir?: string): string {
  if (dir === 'BULLISH' || dir === 'LONG') return 'text-[#0ECB81]';
  if (dir === 'BEARISH' || dir === 'SHORT') return 'text-[#F6465D]';
  return 'text-[#EAECEF]';
}

function formatSignalStatus(status: SingleTimeframeAnalysis['xxx']['status']): string {
  switch (status) {
    case 'XXX_BULLISH_REVERSAL':
      return 'Bullish Trap Sweep';
    case 'XXX_BEARISH_REVERSAL':
      return 'Bearish Trap Sweep';
    case 'WICK_ONLY_PENETRATION':
      return 'Wick Sweep';
    case 'SUSTAINED_BREAKOUT':
      return 'Breakout';
    default:
      return 'Clean Structure';
  }
}

function renderSignalDirectionIcon(direction: ChartSignalDirection, className: string) {
  if (direction === 'UP') return <ArrowUp className={className} />;
  if (direction === 'DOWN') return <ArrowDown className={className} />;
  if (direction === 'CONSOLIDATE') return <ArrowLeftRight className={className} />;
  return <Pause className={className} />;
}

function alertBannerTheme(
  severity: StrategyAlertSeverity,
  decisionLabel: string
): {
  bg: string;
  text: string;
  iconColor: string;
  verdictColor: string;
} {
  if (decisionLabel === 'RISKY SHORT') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      iconColor: 'text-[#F6465D]',
      verdictColor: 'text-[#F6465D]',
    };
  }
  if (decisionLabel === 'RISKY LONG') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      iconColor: 'text-[#0ECB81]',
      verdictColor: 'text-[#0ECB81]',
    };
  }
  if (decisionLabel === 'MISSED ENTRY') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      iconColor: 'text-[#F0B90B]',
      verdictColor: 'text-[#F0B90B]',
    };
  }
  if (decisionLabel === 'WATCH REVERSAL') {
    return {
      bg: 'bg-[#F7931A]/10',
      text: 'text-[#FFB347]',
      iconColor: 'text-[#F7931A]',
      verdictColor: 'text-[#F7931A]',
    };
  }
  if (severity === 'CONFIRMED') {
    if (decisionLabel === 'SHORT') {
      return {
        bg: 'bg-[#F6465D]/10',
        text: 'text-[#FF8A9B]',
        iconColor: 'text-[#F6465D]',
        verdictColor: 'text-[#F6465D]',
      };
    }
    return {
      bg: 'bg-[#0ECB81]/10',
      text: 'text-[#6EE7B7]',
      iconColor: 'text-[#0ECB81]',
      verdictColor: 'text-[#0ECB81]',
    };
  }
  if (severity === 'INVALIDATED') {
    return {
      bg: 'bg-[#F6465D]/10',
      text: 'text-[#FF8A9B]',
      iconColor: 'text-[#F6465D]',
      verdictColor: 'text-[#F6465D]',
    };
  }
  if (severity === 'TRAP') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      iconColor: 'text-[#F0B90B]',
      verdictColor: 'text-[#F0B90B]',
    };
  }
  return {
    bg: 'bg-[#10141B]',
    text: 'text-[#EAECEF]',
    iconColor: 'text-[#F0B90B]',
    verdictColor: decisionLabel.includes('SHORT')
      ? 'text-[#F6465D]'
      : decisionLabel.includes('LONG')
      ? 'text-[#0ECB81]'
      : 'text-[#F0B90B]',
  };
}

function resolvePublicMoodSummary(
  code: ReturnType<typeof evaluateLiveStrategyAlert> extends infer T
    ? T extends { code: infer C }
      ? C
      : never
    : never,
  decisionLabel: string,
  tfLabel: string
): {
  moodTitle: string;
  moodTag: string;
  summary: string;
} {
  switch (code) {
    case 'CONFIRMED_LONG':
    case 'WATCH_LONG':
    case 'FORMING_BREAK_BULLISH_REVIVED':
      return {
        moodTitle: 'Bullish Mood',
        moodTag: 'BUYERS LEADING',
        summary: `Buyers hold directional momentum on ${tfLabel}. Current market mood favors upside strength.`,
      };
    case 'CONFIRMED_SHORT':
    case 'WATCH_SHORT':
    case 'FORMING_BREAK_BEARISH_REVIVED':
      return {
        moodTitle: 'Bearish Mood',
        moodTag: 'SELLERS LEADING',
        summary: `Sellers hold directional momentum on ${tfLabel}. Current market mood favors downside pressure.`,
      };
    case 'COUNTER_LONG_RISKY':
      return {
        moodTitle: 'Cautious Bounce Mood',
        moodTag: 'SHORT-TERM BOUNCE',
        summary: `A short-term upward bounce is visible on ${tfLabel}, while broader market mood remains cautious.`,
      };
    case 'COUNTER_SHORT_RISKY':
      return {
        moodTitle: 'Cautious Pullback Mood',
        moodTag: 'SHORT-TERM PULLBACK',
        summary: `A short-term downward pullback is visible on ${tfLabel}, while broader market mood remains cautious.`,
      };
    case 'AVOID_SHORT_POOL_HEALTHY':
      return {
        moodTitle: 'Support Holding · Caution',
        moodTag: 'AVOID SHORT',
        summary: `Underlying buying demand is defending support on ${tfLabel}. Downside mood lacks confirmation right now.`,
      };
    case 'AVOID_LONG_POOL_HEALTHY':
      return {
        moodTitle: 'Resistance Holding · Caution',
        moodTag: 'AVOID LONG',
        summary: `Overhead selling pressure is capping price on ${tfLabel}. Upside mood lacks confirmation right now.`,
      };
    case 'COUNTER_TARGET_HIT_BULL_WATCH':
    case 'COUNTER_TARGET_HIT_BEAR_WATCH':
      return {
        moodTitle: 'Reaction Zone · Wait',
        moodTag: 'WATCH REVERSAL',
        summary: `Price on ${tfLabel} is reacting at an active turning area. Wait for a clear directional mood shift.`,
      };
    case 'CONSOLIDATING_FORMING':
      return {
        moodTitle: 'Consolidating Mood',
        moodTag: 'SIDEWAYS RANGE',
        summary: `Price is moving sideways within a tight range on ${tfLabel}. Wait for direction to break clearly.`,
      };
    case 'MISSED_ENTRY':
      return {
        moodTitle: 'Extended Move · Wait',
        moodTag: 'LATE STAGE',
        summary: `The current directional move on ${tfLabel} has already extended. Avoid chasing extended candles.`,
      };
    case 'INVALIDATED':
      return {
        moodTitle: 'Wait / Unconfirmed Mood',
        moodTag: decisionLabel,
        summary: `Prior ${tfLabel} momentum weakened. Market mood is waiting for fresh confirmation.`,
      };
    default:
      return {
        moodTitle: 'Neutral Mood',
        moodTag: 'NO CLEAR BIAS',
        summary: `Current market mood on ${tfLabel} is neutral. Check other timeframes or wait for clearer momentum.`,
      };
  }
}

export function MarketSummaryBox({
  symbol,
  timeframe,
  currentPrice,
  candles,
  analysis,
  volumePoolOverride,
  effectiveAdvanceMode = true,
  lastUpdatedAt,
  activeRecord,
  onReAnalyze,
  onPauseTracking,
  isDailyLocked = false,
  utcResetLabel,
  onCountLive,
  isCountingLive = false,
  lastCountedAt,
  hasPendingLiveDelta = false,
  animateReveal = false,
}: MarketSummaryBoxProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label={effectiveAdvanceMode ? 'Decision and Pool Overview' : 'Current Market Mood'}
        className="w-full min-w-0 slab-surface rounded-xl p-4 space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <h2 className="text-sm font-display font-semibold text-[#EAECEF]">
            {effectiveAdvanceMode ? 'Decision & Pool Desk' : 'Current Market Mood'}
          </h2>
        </div>
        <p className="text-xs text-[#848E9C]">
          Evaluating {baseAsset}/USDT · {tfLabel}...
        </p>
      </section>
    );
  }

  const pool = volumePoolOverride ?? analysis.volumePool;
  const alertState = evaluateLiveStrategyAlert({
    candles,
    analysis,
    volumePool: pool,
    activeRecord,
  });

  if (!alertState) return null;

  const theme = alertBannerTheme(alertState.severity, alertState.decisionLabel);

  if (!effectiveAdvanceMode) {
    const mood = resolvePublicMoodSummary(alertState.code, alertState.decisionLabel, tfLabel);
    return (
      <section
        aria-label="Current Market Mood"
        className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139] ${
          animateReveal ? 'bm-reveal-row bm-d-0' : ''
        }`}
      >
        {/* Public Header */}
        <div className="px-4 py-3 bg-[#181D25] flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 text-xs">
            <span className="flex items-center gap-1.5 font-display font-semibold text-[#EAECEF] whitespace-nowrap">
              <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <span>
                {baseAsset}/USDT · {tfLabel}
              </span>
            </span>
            {currentPrice !== null && currentPrice > 0 && (
              <>
                <span aria-hidden="true" className="text-[#363D47]">·</span>
                <span className="font-mono tabular-nums font-medium text-[#EAECEF]">
                  ${formatPrice(currentPrice)}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lastUpdatedAt && (
              <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
                {formatTimestampUTC(lastUpdatedAt)}
              </span>
            )}
            {isDailyLocked ? (
              <span
                title="Re-Analyze is locked until 00:00 UTC reset"
                className="h-7 px-2.5 rounded-md text-[11px] font-semibold bg-[#1E2329] border border-[#2B3139] text-[#848E9C] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Lock className="w-3 h-3 text-[#848E9C]" />
                <span>Locked · {utcResetLabel ?? '00:00 UTC'}</span>
              </span>
            ) : (
              onPauseTracking && (
                <button
                  type="button"
                  onClick={onPauseTracking}
                  className="h-7 px-2 rounded-md text-[11px] font-medium text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Clear
                </button>
              )
            )}
          </div>
        </div>

        {/* Public Current Market Mood Card (No Pools, No Overlays, No Internal Rules) */}
        <div className={`px-4 py-4 space-y-2 ${theme.bg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
              Current Market Mood
            </span>
            <span className={`text-[11px] font-mono font-semibold ${theme.verdictColor}`}>
              {mood.moodTag}
            </span>
          </div>

          <div
            className={`flex items-center gap-2 text-lg font-display font-bold tracking-tight ${theme.verdictColor}`}
          >
            {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
            <span>{mood.moodTitle}</span>
          </div>

          <p className="text-xs text-[#B7BDC6] leading-relaxed">{mood.summary}</p>
        </div>

        <div className="px-4 py-2.5 bg-[#10141B] text-[11px] text-[#848E9C] flex items-center justify-between gap-2">
          <span>Public Mode · Current Market Mood Only</span>
          <span className="text-[#F0B90B] font-medium">Advance = Full Unlimited Access</span>
        </div>
      </section>
    );
  }

  const { mainPool, formingPool } = pool;
  const isBearishMain = mainPool?.channelDirection === 'BEARISH';
  const isBullishMain = mainPool?.channelDirection === 'BULLISH';

  const formingNetSigned = formingPool?.netSignedVolume ?? 0;
  const formingHasNetBuy = formingNetSigned > 0;
  const formingHasNetSell = formingNetSigned < 0;

  const thresholdVolumeNeeded = pool.targetBaseVolume * (pool.thresholdPct / 100);
  const remainingVolumeFor70Pct = Math.max(
    0,
    thresholdVolumeNeeded - pool.formingNetCounterVolume
  );
  const clampedFillPct = Math.max(0, Math.min(100, pool.absorptionPct));
  const barFillColor = pool.meets70PctThreshold
    ? 'bg-[#0ECB81]'
    : pool.healthStatus === 'BUILDING'
    ? 'bg-[#F0B90B]'
    : pool.absorptionPct <= 30
    ? 'bg-[#F6465D]'
    : 'bg-[#F7931A]';
  const healthColor =
    pool.healthStatus === 'STRONG_HEALTH'
      ? 'text-[#0ECB81]'
      : pool.healthStatus === 'BUILDING'
      ? 'text-[#F0B90B]'
      : pool.healthStatus === 'EARLY'
      ? 'text-[#F7931A]'
      : 'text-[#EAECEF]';

  const gBuy = (mainPool?.goldenBuyCount ?? 0) + (formingPool?.goldenBuyCount ?? 0);
  const gSell = (mainPool?.goldenSellCount ?? 0) + (formingPool?.goldenSellCount ?? 0);

  const liveGain =
    activeRecord && activeRecord.status === 'TRACKING'
      ? computeDirectionalGainPct(
          activeRecord.setupDirection,
          activeRecord.entryPrice ?? activeRecord.fib2361 ?? activeRecord.lockedPrice,
          currentPrice
        )
      : null;

  const expectedTargetMovePct =
    analysis.potentialEntry && analysis.primaryTarget
      ? computeDirectionalGainPct(
          analysis.setupDirection,
          analysis.potentialEntry,
          analysis.primaryTarget
        )
      : null;

  return (
    <section
      aria-label="Decision and Pool Overview"
      className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139] ${
        animateReveal ? 'bm-reveal-row bm-d-0' : ''
      }`}
    >
      {/* 1. Unified Desk Header & Tracking Controls */}
      <div
        className={`px-4 py-3 bg-[#181D25] flex items-center justify-between gap-2 ${
          animateReveal ? 'bm-reveal-row bm-d-0' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0 text-xs">
          <span className="flex items-center gap-1.5 font-display font-semibold text-[#EAECEF] whitespace-nowrap">
            {activeRecord?.status === 'TRACKING' ? (
              <ShieldCheck className="w-4 h-4 text-[#F0B90B] shrink-0" />
            ) : (
              <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
            )}
            <span>
              {activeRecord?.status === 'TRACKING'
                ? `Tracking · ${baseAsset}/USDT · ${tfLabel}`
                : `${baseAsset}/USDT · ${tfLabel}`}
            </span>
          </span>

          {currentPrice !== null && currentPrice > 0 && (
            <>
              <span aria-hidden="true" className="text-[#363D47]">·</span>
              <span className="font-mono tabular-nums font-medium text-[#EAECEF]">
                ${formatPrice(currentPrice)}
              </span>
            </>
          )}

          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap">
            <span className={`font-semibold ${directionColor(analysis.trend)}`}>{analysis.trend}</span>
            {' → '}
            <span className={`font-semibold ${directionColor(analysis.formingTrend)}`}>
              {analysis.formingTrend}
            </span>
          </span>

          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span className="text-[11px] text-[#848E9C] leading-snug">
            {formatTruePricePosition(analysis)}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {liveGain !== null && (
            <span
              className={`text-xs font-mono tabular-nums font-semibold ${
                liveGain >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
              }`}
            >
              Live {liveGain >= 0 ? '+' : ''}
              {liveGain.toFixed(2)}%
            </span>
          )}
          {lastUpdatedAt && activeRecord?.status !== 'TRACKING' && (
            <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
              {formatTimestampUTC(lastUpdatedAt)}
            </span>
          )}
          {isDailyLocked ? (
            <button
              type="button"
              disabled
              title="Re-Analyze is locked until 00:00 UTC reset"
              className="h-7 px-2.5 rounded-md text-[11px] font-semibold bg-[#1E2329] border border-[#2B3139] text-[#848E9C] inline-flex items-center gap-1.5 whitespace-nowrap cursor-not-allowed"
            >
              <Lock className="w-3 h-3 text-[#848E9C]" />
              <span>Locked · {utcResetLabel ?? '00:00 UTC'}</span>
            </button>
          ) : (
            <>
              {onReAnalyze && (
                <button
                  type="button"
                  onClick={onReAnalyze}
                  className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-[#EAECEF] hover:text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3 text-[#F0B90B]" />
                  <span>Re-Analyze</span>
                </button>
              )}
              {onPauseTracking && (
                <button
                  type="button"
                  onClick={onPauseTracking}
                  className="h-7 px-2 rounded-md text-[11px] font-medium text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Pause
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. Live Anchored Strategy Status Banner */}
      <div
        className={`px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 ${theme.bg} ${
          animateReveal ? 'bm-reveal-row bm-d-1' : ''
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {alertState.severity === 'CONFIRMED' ? (
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${theme.iconColor}`} />
          ) : alertState.severity === 'INVALIDATED' ? (
            <ShieldAlert className={`w-4 h-4 shrink-0 ${theme.iconColor}`} />
          ) : alertState.severity === 'TRAP' ? (
            <AlertTriangle className={`w-4 h-4 shrink-0 ${theme.iconColor}`} />
          ) : (
            <Clock className={`w-4 h-4 shrink-0 ${theme.iconColor}`} />
          )}
          <span className={`text-xs font-semibold leading-snug ${theme.text}`}>
            {alertState.advanceHeadline}
          </span>
        </div>

        <div className="text-[11px] font-mono tabular-nums text-[#B7BDC6] flex flex-wrap items-center gap-2 shrink-0">
          {alertState.missedEntry && (
            <>
              <span className="text-[#F0B90B] font-semibold">
                Missed Entry ({Math.round(alertState.moveProgressPct)}%)
              </span>
              <span aria-hidden="true" className="text-[#363D47]">·</span>
            </>
          )}
          <span className={alertState.closedBeyondEntry ? 'text-[#0ECB81] font-semibold' : 'text-[#848E9C]'}>
            {alertState.closedBeyondEntry ? 'Trigger Confirmed' : 'Awaiting Candle Close'}
          </span>
          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span
            className={
              alertState.poolMet70
                ? 'text-[#0ECB81] font-semibold'
                : pool.absorptionPct <= 30 && alertState.isRiskyCounterTrade
                ? 'text-[#F6465D] font-semibold'
                : ''
            }
          >
            Pool {pool.absorptionPct.toFixed(1)}%{' '}
            {alertState.poolMet70
              ? '(Confirmed)'
              : pool.absorptionPct > 30
              ? '(Building)'
              : '(Drained ≤ 30%)'}
          </span>
        </div>
      </div>

      {/* 3. Execution Matrix (Execution Decision · Entry · Invalidation & Stop · Objective) */}
      <div className="grid grid-cols-2 text-xs">
        <div
          className={`px-4 py-3.5 space-y-1.5 border-b border-r border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-2' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium text-[#848E9C]">Execution Verdict</span>
            <span
              className={`text-[11px] font-medium truncate ${
                alertState.missedEntry
                  ? 'text-[#F0B90B] font-semibold'
                  : alertState.isRiskyCounterTrade
                  ? 'text-[#F6465D] font-semibold'
                  : 'text-[#848E9C]'
              }`}
            >
              {alertState.badgeHint}
            </span>
          </div>
          <div
            className={`flex items-center gap-1.5 text-lg font-display font-bold tracking-tight ${theme.verdictColor}`}
          >
            {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
            <span>{alertState.decisionLabel}</span>
          </div>
          <p className="text-[11px] text-[#B7BDC6] leading-relaxed">{alertState.advanceBrief}</p>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1.5 border-b border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-3' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">{alertState.entryActionTitle}</div>
          <div
            className={`text-sm font-mono font-bold tabular-nums ${
              analysis.setupDirection === 'SHORT'
                ? 'text-[#F6465D]'
                : analysis.setupDirection === 'LONG'
                ? 'text-[#0ECB81]'
                : 'text-[#EAECEF]'
            }`}
          >
            {alertState.entryPriceLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#848E9C] leading-relaxed break-words">
            {analysis.trend === 'BEARISH' ? 'Main Long' : 'Main Short'}{' '}
            {analysis.fibonacci ? `$${formatPrice(analysis.fibonacci.fib2361)}` : '—'}
            {analysis.extraFibonacci
              ? ` · Extra 23.61% $${formatPrice(analysis.extraFibonacci.fib2361)}`
              : analysis.formingFibonacci
              ? ` · Form $${formatPrice(analysis.formingFibonacci.fib2361)}`
              : ''}
            {analysis.extraFibonacci && analysis.blackmoney.formingUpperBand !== null
              ? ` · Form High $${formatPrice(analysis.blackmoney.formingUpperBand)}`
              : ''}
            {analysis.extraFibonacci && analysis.blackmoney.formingLowerBand !== null
              ? ` · Form Low $${formatPrice(analysis.blackmoney.formingLowerBand)}`
              : !analysis.extraFibonacci && analysis.blackmoney.counterTargetPrice !== null
              ? ` · ${analysis.trend === 'BEARISH' ? 'Form Low' : 'Form High'} $${formatPrice(
                  analysis.blackmoney.counterTargetPrice
                )}`
              : ''}
          </div>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1.5 border-r border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-4' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">Invalidation &amp; Stop-Loss</div>
          <div className="text-sm font-mono font-semibold tabular-nums text-[#F0B90B]">
            {alertState.invalidationLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#F6465D]">
            {alertState.stopRowLabel}: {alertState.stopLabel}
          </div>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1.5 ${
            animateReveal ? 'bm-reveal-row bm-d-5' : ''
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium text-[#848E9C]">
              {alertState.targetColumnTitle}
            </span>
            {expectedTargetMovePct !== null && Number.isFinite(expectedTargetMovePct) && (
              <span className="text-[11px] font-mono tabular-nums font-semibold text-[#0ECB81]">
                {expectedTargetMovePct >= 0 ? '+' : ''}
                {expectedTargetMovePct.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="text-sm font-mono font-bold tabular-nums text-[#0ECB81]">
            {alertState.targetLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#848E9C]">
            Golden {gBuy}▲ · {gSell}▼ · {formatSignalStatus(analysis.xxx.status)}
          </div>
        </div>
      </div>

      {/* 4. Action Playbook (3-Step Stacked Guideline List) */}
      <div className="grid grid-cols-1 divide-y divide-[#2B3139] bg-[#14181F] text-xs">
        {alertState.guidelines.map((step, idx) => {
          const delayClass =
            idx === 0 ? 'bm-d-6' : idx === 1 ? 'bm-d-7' : 'bm-d-8';
          return (
            <div
              key={step.title}
              className={`px-4 py-3 space-y-1 ${
                animateReveal ? `bm-reveal-line ${delayClass}` : ''
              }`}
            >
              <div className="text-xs font-semibold text-[#EAECEF] flex items-center gap-2">
                <span className="font-mono text-[11px] font-bold text-[#F0B90B]">0{idx + 1}</span>
                <span>{step.title}</span>
              </div>
              <p className="text-[11px] text-[#B7BDC6] leading-relaxed">{step.detail}</p>
            </div>
          );
        })}
      </div>

      {/* 5. Stacked Volume Pool Health Grid */}
      <div className="grid grid-cols-1 divide-y divide-[#2B3139] bg-[#10141B] text-xs">
        {/* Main Baseline Pool */}
        <div
          className={`px-4 py-3.5 space-y-2 ${
            animateReveal ? 'bm-reveal-row bm-d-9' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#EAECEF]">
              {analysis.extraFibonacci
                ? isBearishMain
                  ? 'Move Supply Pool (Top → Bot)'
                  : isBullishMain
                  ? 'Move Demand Pool (Bot → Top)'
                  : 'Move Pool Baseline'
                : isBearishMain
                ? 'Main Supply Pool'
                : isBullishMain
                ? 'Main Demand Pool'
                : 'Main Pool Baseline'}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isBearishMain
                  ? 'text-[#F6465D]'
                  : isBullishMain
                  ? 'text-[#0ECB81]'
                  : 'text-[#EAECEF]'
              }`}
            >
              {mainPool
                ? `${formatCompactNumber(pool.targetBaseVolume)} ${baseAsset}`
                : 'No Baseline'}
            </span>
          </div>

          {mainPool ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[#B7BDC6]">
                <span>
                  Buy{' '}
                  <strong className="text-[#0ECB81]">
                    {formatCompactNumber(mainPool.buyVolume)}
                  </strong>{' '}
                  ({mainPool.buySharePct.toFixed(1)}%) · Sell{' '}
                  <strong className="text-[#F6465D]">
                    {formatCompactNumber(mainPool.sellVolume)}
                  </strong>{' '}
                  ({mainPool.sellSharePct.toFixed(1)}%)
                </span>
                <span className="text-[#848E9C]">
                  {mainPool.candleCount} bars ({mainPool.greenCandleCount}G/{mainPool.redCandleCount}R)
                </span>
              </div>
              <div
                className={`h-1.5 w-full rounded-full bg-[#F6465D]/20 overflow-hidden flex ${
                  animateReveal ? 'bm-reveal-bar bm-d-10' : ''
                }`}
              >
                <div
                  className="h-full bg-[#0ECB81]"
                  style={{ width: `${Math.max(0, Math.min(100, mainPool.buySharePct))}%` }}
                />
                <div
                  className="h-full bg-[#F6465D]"
                  style={{ width: `${Math.max(0, Math.min(100, mainPool.sellSharePct))}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-[11px] text-[#848E9C]">{pool.summary}</p>
          )}
        </div>

        {/* Forming Live Pool */}
        <div
          className={`px-4 py-3.5 space-y-2 ${
            animateReveal ? 'bm-reveal-row bm-d-11' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-semibold text-[#EAECEF] whitespace-nowrap">
                Forming Pool Health
              </span>
              <span className={`font-mono font-bold tabular-nums whitespace-nowrap ${healthColor}`}>
                {pool.absorptionPct.toFixed(1)}%
              </span>
              <span className="text-[11px] text-[#848E9C] leading-tight truncate">{pool.healthLabel}</span>
            </div>

            {onCountLive && (
              <button
                type="button"
                onClick={onCountLive}
                disabled={isCountingLive}
                className={`tactile-key h-7 px-2.5 text-[11px] font-semibold rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  hasPendingLiveDelta
                    ? '!border-[#F0B90B]/60 text-[#F0B90B]'
                    : 'text-[#EAECEF] hover:text-[#F0B90B]'
                }`}
              >
                <RefreshCw
                  className="w-3 h-3 text-[#F0B90B]"
                />
                <span>{isCountingLive ? 'Counting...' : 'Count Live'}</span>
              </button>
            )}
          </div>

          {formingPool ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-[#B7BDC6]">
                <span>
                  Buy{' '}
                  <strong className="text-[#0ECB81]">
                    {formatCompactNumber(formingPool.buyVolume)}
                  </strong>{' '}
                  · Sell{' '}
                  <strong className="text-[#F6465D]">
                    {formatCompactNumber(formingPool.sellVolume)}
                  </strong>{' '}
                  · Net{' '}
                  <strong
                    className={
                      formingHasNetBuy
                        ? 'text-[#0ECB81]'
                        : formingHasNetSell
                        ? 'text-[#F6465D]'
                        : 'text-[#EAECEF]'
                    }
                  >
                    {formatCompactNumber(Math.abs(formingNetSigned))}
                  </strong>
                </span>
                <span className="text-[#848E9C]">
                  {pool.meets70PctThreshold
                    ? '70% Threshold Met'
                    : pool.targetBaseVolume > 0
                    ? `Needs ${formatCompactNumber(remainingVolumeFor70Pct)} ${baseAsset}`
                    : `${formingPool.candleCount} bars`}
                  {lastCountedAt ? ` · ${formatTimestampUTC(lastCountedAt)}` : ''}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-full bg-[#0B0E11] border border-[#2B3139] overflow-hidden">
                <div
                  className={`h-full ${barFillColor} ${
                    animateReveal ? 'bm-reveal-bar bm-d-12' : ''
                  }`}
                  style={{ width: `${clampedFillPct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#F7931A]"
                  style={{ left: '30%' }}
                  title="30% Pool Drain Gate"
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#EAECEF]"
                  style={{ left: '70%' }}
                  title="70% Pool Confirmation Threshold"
                />
              </div>
            </>
          ) : (
            <p className="text-[11px] text-[#848E9C]">{pool.summary}</p>
          )}
        </div>
      </div>
    </section>
  );
}
