import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Gauge,
  ListChecks,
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
  type StrategyAlertState,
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
  advanceTab?: DeskTab;
  onAdvanceTabChange?: (tab: DeskTab) => void;
}

export type DeskTab = 'OVERVIEW' | 'MOMENTUM' | 'CHECKLIST';
type CheckStatus = 'PASS' | 'WAIT' | 'WARN';
type TradeColorSide = 'LONG' | 'SHORT' | 'NEUTRAL';

function resolveTradeColorSide(
  alertState: StrategyAlertState,
  analysis: SingleTimeframeAnalysis
): TradeColorSide {
  switch (alertState.code) {
    case 'CONFIRMED_LONG':
    case 'WATCH_LONG':
    case 'FORMING_BREAK_BULLISH_REVIVED':
    case 'COUNTER_LONG_RISKY':
    case 'AVOID_SHORT_POOL_HEALTHY':
    case 'COUNTER_TARGET_HIT_BULL_WATCH':
      return 'LONG';
    case 'CONFIRMED_SHORT':
    case 'WATCH_SHORT':
    case 'FORMING_BREAK_BEARISH_REVIVED':
    case 'COUNTER_SHORT_RISKY':
    case 'AVOID_LONG_POOL_HEALTHY':
    case 'COUNTER_TARGET_HIT_BEAR_WATCH':
      return 'SHORT';
    case 'CONSOLIDATING_FORMING':
      return analysis.trend === 'BEARISH'
        ? 'LONG'
        : analysis.trend === 'BULLISH'
        ? 'SHORT'
        : 'NEUTRAL';
    case 'MISSED_ENTRY':
    case 'INVALIDATED':
      return analysis.setupDirection === 'SHORT'
        ? 'SHORT'
        : analysis.setupDirection === 'LONG'
        ? 'LONG'
        : 'NEUTRAL';
    default:
      return 'NEUTRAL';
  }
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

function renderCheckBox(status: CheckStatus, side: TradeColorSide) {
  if (status === 'PASS') {
    const passClasses =
      side === 'SHORT'
        ? 'bg-[#F6465D] text-white'
        : 'bg-[#0ECB81] text-[#0B0E11]';
    return (
      <span
        aria-label="Confirmed"
        className={`w-4 h-4 rounded inline-flex items-center justify-center shrink-0 ${passClasses}`}
      >
        <Check className="w-3 h-3 stroke-[3]" />
      </span>
    );
  }
  if (status === 'WARN') {
    return (
      <span
        aria-label="Caution"
        className="w-4 h-4 rounded bg-[#F0B90B]/15 border border-[#F0B90B]/50 text-[#F0B90B] inline-flex items-center justify-center shrink-0"
      >
        <AlertTriangle className="w-2.5 h-2.5" />
      </span>
    );
  }
  return (
    <span
      aria-label="Waiting"
      className="w-4 h-4 rounded bg-[#0B0E11] border border-[#2B3139] inline-flex items-center justify-center shrink-0"
    />
  );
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

function resolvePublicBrief(
  code: StrategyAlertState['code'],
  decisionLabel: string,
  tfLabel: string
): {
  title: string;
  tag: string;
  summary: string;
} {
  switch (code) {
    case 'CONFIRMED_LONG':
    case 'WATCH_LONG':
    case 'FORMING_BREAK_BULLISH_REVIVED':
      return {
        title: 'Bullish Bias',
        tag: code === 'WATCH_LONG' ? 'Building' : 'Confirmed',
        summary: `Buyers lead on ${tfLabel} while support holds.`,
      };
    case 'CONFIRMED_SHORT':
    case 'WATCH_SHORT':
    case 'FORMING_BREAK_BEARISH_REVIVED':
      return {
        title: 'Bearish Bias',
        tag: code === 'WATCH_SHORT' ? 'Building' : 'Confirmed',
        summary: `Sellers lead on ${tfLabel} while resistance holds.`,
      };
    case 'COUNTER_LONG_RISKY':
      return {
        title: 'Short-Term Bounce',
        tag: 'Counter Move',
        summary: `Counter-trend bounce on ${tfLabel}. Keep position size small.`,
      };
    case 'COUNTER_SHORT_RISKY':
      return {
        title: 'Short-Term Pullback',
        tag: 'Counter Move',
        summary: `Counter-trend pullback on ${tfLabel}. Keep position size small.`,
      };
    case 'AVOID_SHORT_POOL_HEALTHY':
      return {
        title: 'Support Holds',
        tag: 'Buyers Active',
        summary: `Buyers defend support on ${tfLabel}. Avoid short entries.`,
      };
    case 'AVOID_LONG_POOL_HEALTHY':
      return {
        title: 'Resistance Holds',
        tag: 'Sellers Active',
        summary: `Sellers cap resistance on ${tfLabel}. Avoid long entries.`,
      };
    case 'COUNTER_TARGET_HIT_BULL_WATCH':
    case 'COUNTER_TARGET_HIT_BEAR_WATCH':
      return {
        title: 'Turning Zone',
        tag: 'Watch Turn',
        summary: `Price hit a turning area on ${tfLabel}. Wait for clear direction.`,
      };
    case 'CONSOLIDATING_FORMING':
      return {
        title: 'Sideways Range',
        tag: 'Consolidating',
        summary: `Price is range-bound on ${tfLabel}. Wait for a breakout close.`,
      };
    case 'MISSED_ENTRY':
      return {
        title: 'Extended Move',
        tag: 'Late Move',
        summary: `Move on ${tfLabel} is already far along. Do not chase.`,
      };
    case 'INVALIDATED':
      return {
        title: decisionLabel,
        tag: 'Wait',
        summary: `Prior ${tfLabel} direction failed. Wait for a fresh setup.`,
      };
    default:
      return {
        title: 'Neutral Range',
        tag: 'Wait',
        summary: `No clear trend on ${tfLabel}. Check other timeframes.`,
      };
  }
}

function computePublicMetrics(
  candles: Candle[],
  currentPrice: number | null,
  analysis: SingleTimeframeAnalysis,
  alertState: StrategyAlertState
) {
  const refPrice = currentPrice && currentPrice > 0 ? currentPrice : analysis.currentPrice;
  const recentWindow = candles.slice(-24);
  const windowHigh =
    recentWindow.length > 0 ? Math.max(...recentWindow.map((c) => c.high)) : refPrice;
  const windowLow =
    recentWindow.length > 0 ? Math.min(...recentWindow.map((c) => c.low)) : refPrice;
  const windowSpan = windowHigh - windowLow;
  const rangePct =
    windowSpan > 0
      ? Math.max(0, Math.min(100, ((refPrice - windowLow) / windowSpan) * 100))
      : 50;
  const rangeZoneLabel =
    rangePct >= 80
      ? 'Near 24-Bar High'
      : rangePct >= 60
      ? 'Upper Half'
      : rangePct >= 40
      ? 'Mid-Range'
      : rangePct >= 20
      ? 'Lower Half'
      : 'Near 24-Bar Low';

  const firstOpen = recentWindow[0]?.open ?? refPrice;
  const sessionChangePct = firstOpen > 0 ? ((refPrice - firstOpen) / firstOpen) * 100 : 0;

  const atrSlice = candles.slice(-49);
  const trueRanges: number[] = [];
  for (let i = 1; i < atrSlice.length; i++) {
    const cur = atrSlice[i];
    const prevClose = atrSlice[i - 1].close;
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prevClose),
      Math.abs(cur.low - prevClose)
    );
    if (Number.isFinite(tr) && tr >= 0) trueRanges.push(tr);
  }
  const recentTr = trueRanges.slice(-14);
  const atr14 =
    recentTr.length > 0 ? recentTr.reduce((sum, v) => sum + v, 0) / recentTr.length : 0;
  const baseAtr =
    trueRanges.length > 0 ? trueRanges.reduce((sum, v) => sum + v, 0) / trueRanges.length : atr14;
  const atrPct = refPrice > 0 ? (atr14 / refPrice) * 100 : 0;
  const atrRatio = baseAtr > 0 ? atr14 / baseAtr : 1;
  const volatilityLabel =
    atrRatio >= 1.2 ? 'Wide' : atrRatio <= 0.8 ? 'Tight' : 'Normal';

  const paceRatio = Number.isFinite(analysis.volume.volumeRatioVsAvg)
    ? analysis.volume.volumeRatioVsAvg
    : 1;
  const paceLabel = paceRatio >= 1.25 ? 'High' : paceRatio <= 0.75 ? 'Low' : 'Normal';

  const mainTrendLabel =
    analysis.trend === 'BULLISH'
      ? 'Bullish'
      : analysis.trend === 'BEARISH'
      ? 'Bearish'
      : 'Sideways';
  const shortTermLabel =
    analysis.formingTrend === 'BULLISH'
      ? 'Bullish'
      : analysis.formingTrend === 'BEARISH'
      ? 'Bearish'
      : 'Sideways';
  const alignmentStatus =
    analysis.trend === 'SIDEWAYS'
      ? 'Range-Bound'
      : analysis.trend === analysis.formingTrend
      ? 'In Line'
      : 'Counter Move';

  const progressInt = Math.max(0, Math.min(100, Math.round(analysis.blackmoney.moveProgressPct)));
  const isNeutral =
    alertState.code === 'NEUTRAL' ||
    alertState.code === 'INVALIDATED' ||
    alertState.code === 'CONSOLIDATING_FORMING';
  const maturityLabel = isNeutral
    ? 'Waiting'
    : alertState.missedEntry || progressInt >= 70
    ? 'Late Move'
    : progressInt >= 35
    ? 'Mid-Move'
    : 'Early Stage';
  const maturitySub = isNeutral
    ? 'Waiting for break'
    : alertState.missedEntry || progressInt >= 70
    ? `${progressInt}% · Late`
    : `${progressInt}% · Clean`;

  const flowTiltLabel =
    analysis.volume.buyingConfirmed && !analysis.volume.sellingConfirmed
      ? 'Buyers Stronger'
      : analysis.volume.sellingConfirmed && !analysis.volume.buyingConfirmed
      ? 'Sellers Stronger'
      : alertState.chartDirection === 'UP'
      ? 'Buyers Active'
      : alertState.chartDirection === 'DOWN'
      ? 'Sellers Active'
      : 'Balanced';
  const flowTiltDetail =
    analysis.volume.buyingConfirmed && !analysis.volume.sellingConfirmed
      ? 'Recent candles show stronger buying.'
      : analysis.volume.sellingConfirmed && !analysis.volume.buyingConfirmed
      ? 'Recent candles show stronger selling.'
      : 'Buying and selling are evenly balanced.';

  let riskPosture = 'Wait for Close';
  let riskDetail = 'Wait for candle confirmation.';
  if (
    alertState.code === 'INVALIDATED' ||
    alertState.code === 'AVOID_SHORT_POOL_HEALTHY' ||
    alertState.code === 'AVOID_LONG_POOL_HEALTHY'
  ) {
    riskPosture = 'Stand Aside';
    riskDetail = 'Opposite side holds firm. Protect capital.';
  } else if (alertState.missedEntry) {
    riskPosture = 'Do Not Chase';
    riskDetail = 'Move is extended. Wait for a pullback.';
  } else if (alertState.isRiskyCounterTrade) {
    riskPosture = 'Small Size';
    riskDetail = 'Counter move only. Keep size small.';
  } else if (alertState.severity === 'CONFIRMED') {
    riskPosture = 'Confirmed';
    riskDetail = 'Trend and candle close align.';
  }

  const isConfirmedTrade = alertState.severity === 'CONFIRMED';
  const isFormingBreakConfirmed =
    isConfirmedTrade &&
    (alertState.code === 'FORMING_BREAK_BEARISH_REVIVED' ||
      alertState.code === 'FORMING_BREAK_BULLISH_REVIVED');

  const structureState: CheckStatus = isConfirmedTrade
    ? 'PASS'
    : alertState.severity === 'INVALIDATED'
    ? 'WARN'
    : 'WAIT';
  const participationState: CheckStatus =
    alertState.poolMet70 || isFormingBreakConfirmed
      ? 'PASS'
      : alertState.code === 'AVOID_SHORT_POOL_HEALTHY' ||
        alertState.code === 'AVOID_LONG_POOL_HEALTHY'
      ? 'WARN'
      : 'WAIT';
  const windowState: CheckStatus =
    isConfirmedTrade && !alertState.missedEntry && !alertState.isRiskyCounterTrade
      ? 'PASS'
      : alertState.missedEntry || alertState.isRiskyCounterTrade
      ? 'WARN'
      : 'WAIT';

  const checklist: Array<{
    id: string;
    title: string;
    status: CheckStatus;
    statusLabel: string;
    detail: string;
  }> = [
    {
      id: '01',
      title: 'Trend Direction',
      status: structureState,
      statusLabel:
        structureState === 'PASS' ? 'Confirmed' : structureState === 'WARN' ? 'Failed' : 'Waiting',
      detail:
        structureState === 'PASS'
          ? 'Price direction confirmed on this timeframe.'
          : structureState === 'WARN'
          ? 'Prior direction failed to hold.'
          : 'Waiting for candle confirmation.',
    },
    {
      id: '02',
      title: 'Volume Backing',
      status: participationState,
      statusLabel:
        participationState === 'PASS'
          ? 'Confirmed'
          : participationState === 'WARN'
          ? 'Opposing'
          : 'Building',
      detail:
        participationState === 'PASS'
          ? 'Volume supports the active direction.'
          : participationState === 'WARN'
          ? 'Opposite flow defends this zone.'
          : 'Volume still building.',
    },
    {
      id: '03',
      title: 'Entry Timing',
      status: windowState,
      statusLabel:
        windowState === 'PASS'
          ? 'Valid'
          : windowState === 'WARN'
          ? alertState.missedEntry
            ? 'Too Late'
            : 'Risky'
          : 'Waiting',
      detail:
        windowState === 'PASS'
          ? 'Clean timing — not overextended.'
          : windowState === 'WARN'
          ? alertState.missedEntry
            ? 'Move is already extended.'
            : 'Counter move only — small size.'
          : 'Waiting for confirmed setup.',
    },
  ];

  const shiftTrigger =
    alertState.chartDirection === 'UP'
      ? 'Close below support shifts bias to Wait.'
      : alertState.chartDirection === 'DOWN'
      ? 'Reclaim with buying shifts bias to Wait.'
      : 'Close outside range sets next direction.';

  return {
    rangePct,
    rangeZoneLabel,
    sessionChangePct,
    sessionBars: recentWindow.length,
    atrPct,
    volatilityLabel,
    paceRatio,
    paceLabel,
    mainTrendLabel,
    shortTermLabel,
    alignmentStatus,
    maturityLabel,
    maturitySub,
    flowTiltLabel,
    flowTiltDetail,
    riskPosture,
    riskDetail,
    checklist,
    shiftTrigger,
  };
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
  advanceTab: controlledAdvanceTab,
  onAdvanceTabChange,
}: MarketSummaryBoxProps) {
  const [publicTab, setPublicTab] = useState<DeskTab>('OVERVIEW');
  const [internalAdvanceTab, setInternalAdvanceTab] = useState<DeskTab>('OVERVIEW');
  const advanceTab = controlledAdvanceTab ?? internalAdvanceTab;
  const handleSelectAdvanceTab = (tab: DeskTab) => {
    setInternalAdvanceTab(tab);
    onAdvanceTabChange?.(tab);
  };
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label={effectiveAdvanceMode ? 'Decision and Pool Overview' : 'Market Brief'}
        className="w-full min-w-0 slab-surface rounded-xl p-4 space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <h2 className="text-sm font-display font-semibold text-[#EAECEF]">
            {effectiveAdvanceMode ? 'Strategy Desk' : 'Market Brief'}
          </h2>
        </div>
        <p className="text-xs text-[#848E9C]">
          Checking {baseAsset}/USDT · {tfLabel}...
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
  const tradeSide = resolveTradeColorSide(alertState, analysis);
  const confirmTextClass = tradeSide === 'SHORT' ? 'text-[#F6465D]' : 'text-[#0ECB81]';
  const rangeBarFillClass =
    tradeSide === 'SHORT'
      ? 'bg-[#F6465D]'
      : tradeSide === 'LONG'
      ? 'bg-[#0ECB81]'
      : 'bg-[#F0B90B]';

  // ==========================
  // PUBLIC MODE (3 TABS + MINIMAL GRIDS)
  // ==========================
  if (!effectiveAdvanceMode) {
    const brief = resolvePublicBrief(alertState.code, alertState.decisionLabel, tfLabel);
    const metrics = computePublicMetrics(candles, currentPrice, analysis, alertState);
    const publicTickedCount = metrics.checklist.filter((c) => c.status === 'PASS').length;
    const isPublicAllConfirmed = publicTickedCount === metrics.checklist.length;

    return (
      <section
        aria-label="Public Market Brief Desk"
        className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139] ${
          animateReveal ? 'bm-reveal-row bm-d-0' : ''
        }`}
      >
        {/* Header */}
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

        {/* 3 Clean Tabs */}
        <div className="px-4 py-2 bg-[#14181F] flex items-center justify-between gap-2">
          <div className="flex items-center recessed-well p-1 rounded-lg gap-0.5 shrink-0">
            {(
              [
                ['OVERVIEW', 'Overview', Compass],
                ['MOMENTUM', 'Momentum', Gauge],
                ['CHECKLIST', 'Checklist', ListChecks],
              ] as Array<[DeskTab, string, typeof Compass]>
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPublicTab(key)}
                className={`h-7 px-2.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                  publicTab === key
                    ? 'tactile-key text-[#EAECEF] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                <Icon
                  className={`w-3 h-3 shrink-0 ${
                    publicTab === key ? 'text-[#F0B90B]' : 'text-[#848E9C]'
                  }`}
                />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <span className={`text-[11px] font-mono font-semibold truncate ${theme.verdictColor}`}>
            {alertState.publicDecisionLabel} · {brief.tag}
          </span>
        </div>

        {/* Public Tab 1: Overview */}
        {publicTab === 'OVERVIEW' && (
          <div className="divide-y divide-[#2B3139]">
            <div className={`px-4 py-3.5 space-y-1 ${theme.bg}`}>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
                  Market Brief
                </span>
                <span className="text-[11px] font-mono text-[#848E9C]">{brief.tag}</span>
              </div>

              <div
                className={`flex items-center gap-2 text-lg font-display font-bold tracking-tight ${theme.verdictColor}`}
              >
                {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
                <span>{brief.title}</span>
              </div>

              <p className="text-xs text-[#B7BDC6] leading-snug">{brief.summary}</p>
            </div>

            <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F] text-xs">
              <div className="px-3.5 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Signal Bias
                </div>
                <div className={`font-display font-bold text-sm ${theme.verdictColor}`}>
                  {alertState.publicDecisionLabel}
                </div>
                <div className="text-[11px] text-[#848E9C] leading-snug">
                  {alertState.severity === 'CONFIRMED'
                    ? 'Confirmed'
                    : alertState.isRiskyCounterTrade
                    ? 'Counter'
                    : alertState.missedEntry
                    ? 'Extended'
                    : 'Waiting'}
                </div>
              </div>

              <div className="px-3.5 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Trend Alignment
                </div>
                <div className="font-display font-bold text-sm text-[#EAECEF]">
                  {metrics.alignmentStatus}
                </div>
                <div className="text-[11px] text-[#848E9C] leading-snug truncate">
                  {metrics.mainTrendLabel} · {metrics.shortTermLabel}
                </div>
              </div>

              <div className="px-3.5 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Candle Status
                </div>
                <div className="font-display font-bold text-sm text-[#EAECEF]">
                  {analysis.candleCloseConfirmed ? 'Closed' : 'Live'}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#848E9C] leading-snug">
                  {tfLabel} · {metrics.sessionBars} bars
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
              <div className="px-4 py-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                    24-Bar Range Position
                  </span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#EAECEF]">
                    {metrics.rangePct.toFixed(0)}%
                  </span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-xs font-semibold text-[#EAECEF]">
                    {metrics.rangeZoneLabel}
                  </span>
                  <span
                    className={`font-mono tabular-nums text-[11px] font-medium ${
                      metrics.sessionChangePct >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                    }`}
                  >
                    {metrics.sessionChangePct >= 0 ? '+' : ''}
                    {metrics.sessionChangePct.toFixed(2)}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[#1E2329] overflow-hidden">
                  <div
                    className={`h-full ${rangeBarFillClass}`}
                    style={{ width: `${Math.max(4, Math.min(100, metrics.rangePct))}%` }}
                  />
                </div>
              </div>

              <div className="px-4 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Suggested Action
                </div>
                <div className="text-xs font-semibold text-[#F0B90B]">{metrics.riskPosture}</div>
                <p className="text-[11px] text-[#B7BDC6] leading-snug">{metrics.riskDetail}</p>
              </div>
            </div>
          </div>
        )}

        {/* Public Tab 2: Momentum */}
        {publicTab === 'MOMENTUM' && (
          <div className="divide-y divide-[#2B3139]">
            <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F] text-xs">
              <div className="px-3.5 py-3.5 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Move Stage
                </div>
                <div
                  className={`font-display font-bold text-sm ${
                    metrics.maturityLabel === 'Late Move'
                      ? 'text-[#F0B90B]'
                      : metrics.maturityLabel === 'Early Stage'
                      ? confirmTextClass
                      : 'text-[#EAECEF]'
                  }`}
                >
                  {metrics.maturityLabel}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#848E9C] leading-snug">
                  {metrics.maturitySub}
                </div>
              </div>

              <div className="px-3.5 py-3.5 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Price Swings
                </div>
                <div className="font-display font-bold text-sm text-[#EAECEF]">
                  {metrics.volatilityLabel}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#848E9C] leading-snug">
                  {metrics.atrPct.toFixed(2)}% avg
                </div>
              </div>

              <div className="px-3.5 py-3.5 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Trading Volume
                </div>
                <div className="font-display font-bold text-sm text-[#EAECEF]">
                  {metrics.paceLabel}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-[#848E9C] leading-snug">
                  {metrics.paceRatio.toFixed(2)}x avg
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
              <div className="px-4 py-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  <Activity className="w-3 h-3 text-[#F0B90B] shrink-0" />
                  <span>Buying vs Selling</span>
                </div>
                <div
                  className={`text-sm font-display font-bold ${
                    metrics.flowTiltLabel.includes('Buyer')
                      ? 'text-[#0ECB81]'
                      : metrics.flowTiltLabel.includes('Seller')
                      ? 'text-[#F6465D]'
                      : 'text-[#EAECEF]'
                  }`}
                >
                  {metrics.flowTiltLabel}
                </div>
                <p className="text-[11px] text-[#B7BDC6] leading-snug">
                  {metrics.flowTiltDetail}
                </p>
              </div>

              <div className="px-4 py-3.5 space-y-1">
                <div className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  <ShieldAlert className="w-3 h-3 text-[#F0B90B] shrink-0" />
                  <span>Risk Guide</span>
                </div>
                <div className="text-sm font-display font-bold text-[#F0B90B]">
                  {metrics.riskPosture}
                </div>
                <p className="text-[11px] text-[#B7BDC6] leading-snug">{metrics.riskDetail}</p>
              </div>
            </div>
          </div>
        )}

        {/* Public Tab 3: Checklist */}
        {publicTab === 'CHECKLIST' && (
          <div className="divide-y divide-[#2B3139]">
            <div className="px-4 py-2 bg-[#14181F] flex items-center justify-between gap-2 text-[11px]">
              <span className="font-medium text-[#848E9C]">Signal Checks</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  isPublicAllConfirmed ? confirmTextClass : 'text-[#EAECEF]'
                }`}
              >
                {publicTickedCount}/{metrics.checklist.length}{' '}
                {isPublicAllConfirmed && tradeSide === 'SHORT'
                  ? 'Confirmed Short'
                  : isPublicAllConfirmed && tradeSide === 'LONG'
                  ? 'Confirmed Long'
                  : 'Confirmed'}
              </span>
            </div>

            <div className="divide-y divide-[#2B3139] bg-[#14181F] text-xs">
              {metrics.checklist.map((item) => (
                <div key={item.id} className="px-4 py-2.5 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <div className="pt-0.5">{renderCheckBox(item.status, tradeSide)}</div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-[#EAECEF] truncate">{item.title}</div>
                      <p className="text-[11px] text-[#848E9C] leading-snug">{item.detail}</p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 ${
                      item.status === 'PASS'
                        ? confirmTextClass
                        : item.status === 'WARN'
                        ? 'text-[#F0B90B]'
                        : 'text-[#848E9C]'
                    }`}
                  >
                    {item.statusLabel}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
              <div className="px-4 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  What Changes This View
                </div>
                <p className="text-[11px] text-[#B7BDC6] leading-snug">
                  {metrics.shiftTrigger}
                </p>
              </div>

              <div className="px-4 py-3 space-y-1">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Timeframe Tip
                </div>
                <p className="text-[11px] text-[#B7BDC6] leading-snug">
                  Compare 15M, 1H, 4H, and 1D together for clearer direction.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Public Footer */}
        <div className="px-4 py-2 bg-[#10141B] text-[11px] text-[#848E9C] flex items-center justify-between gap-2">
          <span>Public Market Brief · Overlays &amp; Pools Hidden</span>
          <span className="text-[#F0B90B] font-medium">Switch to Advance for Full Levels</span>
        </div>
      </section>
    );
  }

  // ==========================
  // ADVANCE MODE (OVERVIEW · MOMENTUM · CHECKLIST — PERFECTION POOLS & DIRECTIONAL COLORING)
  // ==========================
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

  // Directional Pool Confirmation Color:
  // Always follow what the Volume Pool itself measures (pool.targetDirection):
  //   BEARISH_DISTRIBUTION -> Sell Pool (Short, Red #F6465D)
  //   BULLISH_ABSORPTION   -> Buy Pool (Long, Green #0ECB81)
  const poolConfirmSide: 'LONG' | 'SHORT' =
    pool.targetDirection === 'BEARISH_DISTRIBUTION'
      ? 'SHORT'
      : pool.targetDirection === 'BULLISH_ABSORPTION'
      ? 'LONG'
      : tradeSide === 'SHORT'
      ? 'SHORT'
      : 'LONG';

  const isShortPool = poolConfirmSide === 'SHORT';
  const poolConfirmFillClass = isShortPool ? 'bg-[#F6465D]' : 'bg-[#0ECB81]';
  const poolConfirmTextClass = isShortPool ? 'text-[#F6465D]' : 'text-[#0ECB81]';

  const barFillColor = pool.meets70PctThreshold
    ? poolConfirmFillClass
    : pool.healthStatus === 'BUILDING'
    ? 'bg-[#F0B90B]'
    : pool.absorptionPct > 0
    ? 'bg-[#F7931A]'
    : 'bg-[#363D47]';

  const healthColor =
    pool.meets70PctThreshold || pool.healthStatus === 'STRONG_HEALTH'
      ? poolConfirmTextClass
      : pool.healthStatus === 'BUILDING'
      ? 'text-[#F0B90B]'
      : pool.healthStatus === 'EARLY'
      ? 'text-[#F7931A]'
      : 'text-[#848E9C]';

  const poolShortStatusLabel = pool.meets70PctThreshold
    ? isShortPool
      ? '70%+ Short Ready'
      : '70%+ Long Ready'
    : pool.absorptionPct >= 40
    ? 'Building Flow'
    : pool.absorptionPct > 0
    ? 'Early Flow'
    : '0% Balanced';

  const poolRoleTitle =
    pool.targetDirection === 'BEARISH_DISTRIBUTION'
      ? 'Sell Pool (Short)'
      : pool.targetDirection === 'BULLISH_ABSORPTION'
      ? 'Buy Pool (Long)'
      : 'Forming Pool';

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

  const mainLevelStr = analysis.fibonacci ? `$${formatPrice(analysis.fibonacci.fib2361)}` : null;
  const triggerShowsMainLevel = Boolean(
    mainLevelStr && alertState.entryPriceLabel.includes(mainLevelStr)
  );
  const entrySubline = !analysis.fibonacci
    ? 'No Main Channel'
    : !triggerShowsMainLevel && mainLevelStr
    ? `Main ${mainLevelStr}`
    : analysis.fibonacci.fib2361ZoneLow !== analysis.fibonacci.fib2361ZoneHigh
    ? `Zone $${formatPrice(analysis.fibonacci.fib2361ZoneLow)}–$${formatPrice(
        analysis.fibonacci.fib2361ZoneHigh
      )}`
    : `${analysis.trend} Main`;

  const mainExtremeTargetStr = analysis.fibonacci
    ? `$${formatPrice(
        analysis.fibonacci.channelDirection === 'BEARISH'
          ? analysis.fibonacci.fib100
          : analysis.fibonacci.fib0
      )}`
    : null;
  const targetSubline =
    gBuy + gSell > 0
      ? `Golden ${gBuy}▲ · ${gSell}▼`
      : analysis.extraFibonacci &&
        mainExtremeTargetStr &&
        !alertState.targetLabel.includes(mainExtremeTargetStr)
      ? `Main ${mainExtremeTargetStr}`
      : `${analysis.setupType} Target`;

  const mainPoolLabel = analysis.extraFibonacci
    ? isBearishMain
      ? 'Move Supply Pool'
      : isBullishMain
      ? 'Move Demand Pool'
      : 'Move Pool'
    : isBearishMain
    ? 'Main Supply Pool'
    : isBullishMain
    ? 'Main Demand Pool'
    : 'Main Pool';

  const moveProgressInt = Math.max(0, Math.min(100, Math.round(analysis.blackmoney.moveProgressPct)));
  const isConfirmedTrade = alertState.severity === 'CONFIRMED';
  const isFormingBreakFlowConfirmed =
    isConfirmedTrade &&
    (alertState.code === 'FORMING_BREAK_BEARISH_REVIVED' ||
      alertState.code === 'FORMING_BREAK_BULLISH_REVIVED');

  // Checklist — every step verifies its actual condition (no fake overrides)
  const setupCheckStatus: CheckStatus =
    alertState.severity === 'INVALIDATED'
      ? 'WARN'
      : isConfirmedTrade ||
        (analysis.setupDirection !== 'NONE' &&
          alertState.code !== 'AVOID_SHORT_POOL_HEALTHY' &&
          alertState.code !== 'AVOID_LONG_POOL_HEALTHY' &&
          alertState.code !== 'CONSOLIDATING_FORMING' &&
          alertState.code !== 'COUNTER_TARGET_HIT_BEAR_WATCH' &&
          alertState.code !== 'COUNTER_TARGET_HIT_BULL_WATCH')
      ? 'PASS'
      : 'WAIT';

  const candleCheckStatus: CheckStatus = alertState.closedBeyondEntry
    ? 'PASS'
    : alertState.severity === 'INVALIDATED'
    ? 'WARN'
    : 'WAIT';

  const poolCheckStatus: CheckStatus =
    alertState.poolMet70 || isFormingBreakFlowConfirmed
      ? 'PASS'
      : alertState.code === 'AVOID_SHORT_POOL_HEALTHY' ||
        alertState.code === 'AVOID_LONG_POOL_HEALTHY' ||
        (alertState.isRiskyCounterTrade && !alertState.poolMet70)
      ? 'WARN'
      : 'WAIT';

  const timingCheckStatus: CheckStatus =
    isConfirmedTrade && !alertState.missedEntry && !alertState.isRiskyCounterTrade
      ? 'PASS'
      : alertState.missedEntry || alertState.isRiskyCounterTrade
      ? 'WARN'
      : 'WAIT';

  const isWatchTrigger =
    alertState.code === 'WATCH_LONG' || alertState.code === 'WATCH_SHORT';

  const advanceChecklist: Array<{
    title: string;
    detail: string;
    status: CheckStatus;
    statusLabel: string;
  }> = [
    {
      title: 'Channel & Trend',
      detail: `${analysis.trend} → ${analysis.formingTrend} (${analysis.setupType})`,
      status: setupCheckStatus,
      statusLabel:
        setupCheckStatus === 'PASS'
          ? alertState.isRiskyCounterTrade
            ? 'Counter'
            : 'Aligned'
          : setupCheckStatus === 'WARN'
          ? 'Failed'
          : 'Waiting',
    },
    {
      title: 'Candle Close',
      detail:
        candleCheckStatus === 'PASS'
          ? `Closed ${alertState.entryPriceLabel}`
          : `Await close ${alertState.entryPriceLabel}`,
      status: candleCheckStatus,
      statusLabel:
        candleCheckStatus === 'PASS'
          ? 'Confirmed'
          : candleCheckStatus === 'WARN'
          ? 'Broken'
          : 'Waiting',
    },
    {
      title: 'Volume Pool (70%+)',
      detail:
        isFormingBreakFlowConfirmed && !alertState.poolMet70
          ? `Breakout flow confirmed (${pool.absorptionPct.toFixed(1)}%)`
          : `${poolRoleTitle} · ${pool.absorptionPct.toFixed(1)}% (${poolShortStatusLabel})`,
      status: poolCheckStatus,
      statusLabel: alertState.poolMet70
        ? '70%+ Met'
        : isFormingBreakFlowConfirmed
        ? 'Confirmed'
        : poolCheckStatus === 'WARN'
        ? 'Blocked'
        : 'Building',
    },
    {
      title: 'Entry Timing',
      detail: alertState.missedEntry
        ? `${moveProgressInt}% moved — do not chase`
        : alertState.isRiskyCounterTrade
        ? 'Counter move — keep size small'
        : isConfirmedTrade
        ? `Clean window (${moveProgressInt}% moved)`
        : isWatchTrigger
        ? `Pending close ${alertState.entryPriceLabel}`
        : 'Stand aside until trigger hits',
      status: timingCheckStatus,
      statusLabel:
        timingCheckStatus === 'PASS'
          ? 'Valid'
          : timingCheckStatus === 'WARN'
          ? alertState.missedEntry
            ? 'Too Late'
            : 'Risky'
          : 'Waiting',
    },
  ];

  const advanceTickedCount = advanceChecklist.filter((c) => c.status === 'PASS').length;
  const isAdvanceAllConfirmed = advanceTickedCount === advanceChecklist.length;

  return (
    <section
      aria-label="Decision and Pool Overview"
      className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139] ${
        animateReveal ? 'bm-reveal-row bm-d-0' : ''
      }`}
    >
      {/* 1. Desk Header */}
      <div
        className={`px-4 py-2.5 bg-[#181D25] flex items-center justify-between gap-2 ${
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
          <span className="font-mono text-[11px] text-[#848E9C] whitespace-nowrap">
            {analysis.trend} → {analysis.formingTrend}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {liveGain !== null && (
            <span
              className={`text-xs font-mono tabular-nums font-semibold ${
                liveGain >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
              }`}
            >
              {liveGain >= 0 ? '+' : ''}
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

      {/* 2. Clean 3-Tab Bar: Overview · Momentum · Checklist */}
      <div className="px-4 py-2 bg-[#14181F] flex items-center justify-between gap-2">
        <div className="flex items-center recessed-well p-1 rounded-lg gap-0.5 shrink-0">
          {(
            [
              ['OVERVIEW', 'Overview', Compass],
              ['MOMENTUM', 'Momentum', Gauge],
              ['CHECKLIST', 'Checklist', ListChecks],
            ] as Array<[DeskTab, string, typeof Compass]>
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectAdvanceTab(key)}
              className={`h-7 px-2.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                advanceTab === key
                  ? 'tactile-key text-[#EAECEF] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <Icon
                className={`w-3 h-3 shrink-0 ${
                  advanceTab === key ? 'text-[#F0B90B]' : 'text-[#848E9C]'
                }`}
              />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="text-[11px] font-mono tabular-nums flex items-center gap-1.5 truncate">
          <span className="text-[#848E9C] truncate">{alertState.badgeHint}</span>
          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span className={`font-semibold shrink-0 ${healthColor}`}>
            Pool {pool.absorptionPct.toFixed(1)}%
          </span>
        </div>
      </div>

      {/* ADVANCE TAB 1: OVERVIEW */}
      {advanceTab === 'OVERVIEW' && (
        <div className="divide-y divide-[#2B3139]">
          <div
            className={`px-4 py-3.5 space-y-1 ${theme.bg} ${
              animateReveal ? 'bm-reveal-row bm-d-1' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
                {isConfirmedTrade ? (
                  <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 ${theme.iconColor}`} />
                ) : alertState.severity === 'INVALIDATED' ? (
                  <ShieldAlert className={`w-3.5 h-3.5 shrink-0 ${theme.iconColor}`} />
                ) : alertState.severity === 'TRAP' ? (
                  <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${theme.iconColor}`} />
                ) : (
                  <Clock className={`w-3.5 h-3.5 shrink-0 ${theme.iconColor}`} />
                )}
                <span>Trade Decision</span>
              </div>

              <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
                {alertState.closedBeyondEntry ? 'Close Confirmed' : 'Awaiting Close'}
                {alertState.missedEntry ? ` · ${moveProgressInt}% Moved` : ''}
              </span>
            </div>

            <div className="flex items-baseline justify-between gap-2">
              <div
                className={`flex items-center gap-1.5 text-lg font-display font-bold tracking-tight ${theme.verdictColor}`}
              >
                {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
                <span>{alertState.decisionLabel}</span>
              </div>
              <span
                className={`text-[11px] font-mono font-semibold ${
                  isAdvanceAllConfirmed ? confirmTextClass : 'text-[#848E9C]'
                }`}
              >
                {advanceTickedCount}/{advanceChecklist.length} Ready
              </span>
            </div>

            <p className="text-xs text-[#B7BDC6] leading-snug">{alertState.advanceHeadline}</p>
          </div>

          {/* 3-Column Levels Grid */}
          <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F] text-xs">
            <div
              className={`px-3.5 py-3 space-y-1 ${
                animateReveal ? 'bm-reveal-row bm-d-2' : ''
              }`}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                {alertState.entryActionTitle}
              </div>
              <div
                className={`text-sm font-mono font-bold tabular-nums whitespace-nowrap ${
                  analysis.setupDirection === 'SHORT'
                    ? 'text-[#F6465D]'
                    : analysis.setupDirection === 'LONG'
                    ? 'text-[#0ECB81]'
                    : 'text-[#EAECEF]'
                }`}
              >
                {alertState.entryPriceLabel}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {entrySubline}
              </div>
            </div>

            <div
              className={`px-3.5 py-3 space-y-1 ${
                animateReveal ? 'bm-reveal-row bm-d-3' : ''
              }`}
            >
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                {alertState.stopRowLabel}
              </div>
              <div className="text-sm font-mono font-bold tabular-nums text-[#F6465D] whitespace-nowrap">
                {alertState.stopLabel}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#F0B90B] truncate">
                {alertState.invalidationLabel}
              </div>
            </div>

            <div
              className={`px-3.5 py-3 space-y-1 ${
                animateReveal ? 'bm-reveal-row bm-d-4' : ''
              }`}
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                  {alertState.targetColumnTitle}
                </span>
                {expectedTargetMovePct !== null && Number.isFinite(expectedTargetMovePct) && (
                  <span className="text-[11px] font-mono tabular-nums font-semibold text-[#0ECB81] shrink-0">
                    {expectedTargetMovePct >= 0 ? '+' : ''}
                    {expectedTargetMovePct.toFixed(2)}%
                  </span>
                )}
              </div>
              <div className="text-sm font-mono font-bold tabular-nums text-[#0ECB81] whitespace-nowrap">
                {alertState.targetLabel}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {targetSubline}
              </div>
            </div>
          </div>

          {/* 2-Column Below Grid */}
          <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
            <div
              className={`px-4 py-3 space-y-1 ${
                animateReveal ? 'bm-reveal-row bm-d-5' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Price Position
                </span>
                <span className="text-[11px] font-mono text-[#848E9C] truncate">
                  {formatSignalStatus(analysis.xxx.status)}
                </span>
              </div>
              <div className="text-xs font-semibold text-[#EAECEF] leading-snug">
                {formatTruePricePosition(analysis)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {analysis.trend} → {analysis.formingTrend} · {analysis.setupType}
              </div>
            </div>

            <div
              className={`px-4 py-3 space-y-1.5 ${
                animateReveal ? 'bm-reveal-row bm-d-6' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                  {poolRoleTitle}
                </span>
                {onCountLive && (
                  <button
                    type="button"
                    onClick={onCountLive}
                    disabled={isCountingLive}
                    className={`tactile-key h-6 px-2 text-[10px] font-semibold rounded cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors ${
                      hasPendingLiveDelta
                        ? '!border-[#F0B90B]/60 text-[#F0B90B]'
                        : 'text-[#EAECEF] hover:text-[#F0B90B]'
                    }`}
                  >
                    <RefreshCw className="w-2.5 h-2.5 text-[#F0B90B]" />
                    <span>{isCountingLive ? 'Counting...' : 'Count Live'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <span className={`font-mono font-bold tabular-nums text-sm ${healthColor}`}>
                  {pool.absorptionPct.toFixed(1)}%
                </span>
                <span className={`text-[11px] font-mono font-semibold truncate ${healthColor}`}>
                  {poolShortStatusLabel}
                </span>
              </div>

              <div className="relative h-1.5 w-full rounded-full bg-[#0B0E11] border border-[#2B3139] overflow-hidden">
                <div
                  className={`h-full ${barFillColor} ${
                    animateReveal ? 'bm-reveal-bar bm-d-7' : ''
                  }`}
                  style={{ width: `${clampedFillPct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#F7931A]"
                  style={{ left: '30%' }}
                  title="30% Drain Gate"
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[#EAECEF]"
                  style={{ left: '70%' }}
                  title="70% Confirm Threshold"
                />
              </div>

              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] flex items-center justify-between gap-2">
                <span>
                  {pool.meets70PctThreshold
                    ? isShortPool
                      ? 'Short Confirmed'
                      : 'Long Confirmed'
                    : pool.targetBaseVolume > 0
                    ? `Needs ${formatCompactNumber(remainingVolumeFor70Pct)} ${baseAsset}`
                    : 'No Baseline'}
                </span>
                <span>Goal 70%</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ADVANCE TAB 2: MOMENTUM (CLEAN STRUCTURED POOL BREAKDOWN & FULL-WIDTH METER) */}
      {advanceTab === 'MOMENTUM' && (
        <div className="divide-y divide-[#2B3139]">
          {/* 3-Column Metrics Header */}
          <div className="grid grid-cols-3 divide-x divide-[#2B3139] bg-[#14181F] text-xs">
            <div className="px-3.5 py-3 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C] truncate">
                {mainPoolLabel}
              </div>
              <div
                className={`font-display font-bold text-sm font-mono tabular-nums ${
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
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                {mainPool
                  ? `${mainPool.greenCandleCount}G / ${mainPool.redCandleCount}R · ${mainPool.candleCount} bars`
                  : 'Waiting'}
              </div>
            </div>

            <div className="px-3.5 py-3 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                {poolRoleTitle}
              </div>
              <div className={`font-display font-bold text-sm font-mono tabular-nums ${healthColor}`}>
                {pool.absorptionPct.toFixed(1)}%
              </div>
              <div className={`text-[11px] font-mono truncate ${healthColor}`}>
                {poolShortStatusLabel}
              </div>
            </div>

            <div className="px-3.5 py-3 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Move Progress
              </div>
              <div
                className={`font-display font-bold text-sm font-mono tabular-nums ${
                  alertState.missedEntry
                    ? 'text-[#F0B90B]'
                    : isConfirmedTrade
                    ? confirmTextClass
                    : 'text-[#EAECEF]'
                }`}
              >
                {moveProgressInt}%
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#848E9C] truncate">
                Golden {gBuy}▲ · {gSell}▼
              </div>
            </div>
          </div>

          {/* 2-Column Symmetric Pool Comparison Grid (Main vs Forming) */}
          <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
            {/* Left: Main Channel Pool */}
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Main Pool Balance
                </span>
                <span className="text-[11px] font-mono text-[#848E9C]">
                  {mainPool ? `${mainPool.candleCount} bars` : '—'}
                </span>
              </div>

              {mainPool ? (
                <>
                  <div className="space-y-1 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#848E9C]">Buy</span>
                      <span className="font-semibold text-[#0ECB81]">
                        {formatCompactNumber(mainPool.buyVolume)} ({mainPool.buySharePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#848E9C]">Sell</span>
                      <span className="font-semibold text-[#F6465D]">
                        {formatCompactNumber(mainPool.sellVolume)} ({mainPool.sellSharePct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#0B0E11] overflow-hidden flex">
                    <div
                      className="h-full bg-[#0ECB81]"
                      style={{ width: `${Math.max(0, Math.min(100, mainPool.buySharePct))}%` }}
                    />
                    <div
                      className="h-full bg-[#F6465D]"
                      style={{ width: `${Math.max(0, Math.min(100, mainPool.sellSharePct))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[#848E9C]">Net Target</span>
                    <span
                      className={`font-semibold ${
                        isBearishMain ? 'text-[#F6465D]' : 'text-[#0ECB81]'
                      }`}
                    >
                      {formatCompactNumber(pool.targetBaseVolume)} {baseAsset}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-[#848E9C]">Waiting for main channel.</div>
              )}
            </div>

            {/* Right: Forming Channel Pool */}
            <div className="px-4 py-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Forming Pool Balance
                </span>
                <span className="text-[11px] font-mono text-[#848E9C]">
                  {formingPool ? `${formingPool.candleCount} bars` : '—'}
                </span>
              </div>

              {formingPool ? (
                <>
                  <div className="space-y-1 text-[11px] font-mono tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#848E9C]">Buy</span>
                      <span className="font-semibold text-[#0ECB81]">
                        {formatCompactNumber(formingPool.buyVolume)} ({formingPool.buySharePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#848E9C]">Sell</span>
                      <span className="font-semibold text-[#F6465D]">
                        {formatCompactNumber(formingPool.sellVolume)} ({formingPool.sellSharePct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#0B0E11] overflow-hidden flex">
                    <div
                      className="h-full bg-[#0ECB81]"
                      style={{ width: `${Math.max(0, Math.min(100, formingPool.buySharePct))}%` }}
                    />
                    <div
                      className="h-full bg-[#F6465D]"
                      style={{ width: `${Math.max(0, Math.min(100, formingPool.sellSharePct))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-[#848E9C]">Net Flow</span>
                    <span
                      className={`font-semibold ${
                        formingHasNetBuy
                          ? 'text-[#0ECB81]'
                          : formingHasNetSell
                          ? 'text-[#F6465D]'
                          : 'text-[#EAECEF]'
                      }`}
                    >
                      {formingHasNetBuy ? '+' : formingHasNetSell ? '-' : ''}
                      {formatCompactNumber(Math.abs(formingNetSigned))} {baseAsset}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-[11px] text-[#848E9C]">No forming bars counted yet.</div>
              )}
            </div>
          </div>

          {/* Full-Width Pool Confirmation Bar & Count Live */}
          <div className="px-4 py-3 bg-[#14181F] space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
                  {isShortPool ? 'Short Confirmation Bar' : 'Long Confirmation Bar'}
                </span>
                <span className={`font-mono font-bold tabular-nums ${healthColor}`}>
                  {pool.absorptionPct.toFixed(1)}%
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {lastCountedAt && (
                  <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
                    {formatTimestampUTC(lastCountedAt)}
                  </span>
                )}
                {onCountLive && (
                  <button
                    type="button"
                    onClick={onCountLive}
                    disabled={isCountingLive}
                    className={`tactile-key h-6 px-2 text-[10px] font-semibold rounded cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 inline-flex items-center gap-1 transition-colors ${
                      hasPendingLiveDelta
                        ? '!border-[#F0B90B]/60 text-[#F0B90B]'
                        : 'text-[#EAECEF] hover:text-[#F0B90B]'
                    }`}
                  >
                    <RefreshCw className="w-2.5 h-2.5 text-[#F0B90B]" />
                    <span>{isCountingLive ? 'Counting...' : 'Count Live'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative h-2 w-full rounded-full bg-[#0B0E11] border border-[#2B3139] overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${barFillColor}`}
                style={{ width: `${clampedFillPct}%` }}
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#F7931A]"
                style={{ left: '30%' }}
                title="30% Drain Gate"
              />
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-[#EAECEF]"
                style={{ left: '70%' }}
                title="70% Confirm Goal"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-[#848E9C]">
              <span>0% · Drain Gate 30%</span>
              <span className={pool.meets70PctThreshold ? `${poolConfirmTextClass} font-semibold` : ''}>
                {pool.meets70PctThreshold
                  ? isShortPool
                    ? '70%+ Short Confirmed'
                    : '70%+ Long Confirmed'
                  : pool.targetBaseVolume > 0
                  ? `Needs ${formatCompactNumber(remainingVolumeFor70Pct)} ${baseAsset} for 70%`
                  : 'Awaiting baseline volume'}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* ADVANCE TAB 3: CHECKLIST (Red Ticks for Short · Green Ticks for Long) */}
      {advanceTab === 'CHECKLIST' && (
        <div className="divide-y divide-[#2B3139]">
          <div className="px-4 py-2 bg-[#14181F] flex items-center justify-between gap-2 text-[11px]">
            <span className="font-medium text-[#848E9C]">Trade Checklist</span>
            <span
              className={`font-mono font-semibold tabular-nums ${
                isAdvanceAllConfirmed ? confirmTextClass : 'text-[#EAECEF]'
              }`}
            >
              {advanceTickedCount}/{advanceChecklist.length}{' '}
              {isAdvanceAllConfirmed
                ? tradeSide === 'SHORT'
                  ? 'Confirmed Short'
                  : 'Confirmed Long'
                : 'Ready'}
            </span>
          </div>

          <div className="divide-y divide-[#2B3139] bg-[#14181F] text-xs">
            {advanceChecklist.map((item) => (
              <div key={item.title} className="px-4 py-2.5 flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="pt-0.5">{renderCheckBox(item.status, tradeSide)}</div>
                  <div className="min-w-0 space-y-0.5">
                    <div className="font-semibold text-[#EAECEF] truncate">{item.title}</div>
                    <p className="text-[11px] text-[#848E9C] leading-snug truncate">{item.detail}</p>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-mono font-semibold whitespace-nowrap shrink-0 ${
                    item.status === 'PASS'
                      ? confirmTextClass
                      : item.status === 'WARN'
                      ? 'text-[#F0B90B]'
                      : 'text-[#848E9C]'
                  }`}
                >
                  {item.statusLabel}
                </span>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 divide-x divide-[#2B3139] bg-[#10141B] text-xs">
            <div className="px-4 py-3 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Key Levels
              </div>
              <div className="text-[11px] font-mono tabular-nums text-[#EAECEF] space-y-0.5">
                {analysis.fibonacci && (
                  <div className="truncate">
                    {analysis.fibonacci.channelDirection === 'BEARISH' ? 'Main Long' : 'Main Short'}:{' '}
                    <strong className="text-[#F0B90B]">
                      ${formatPrice(analysis.fibonacci.fib2361)}
                    </strong>
                  </div>
                )}
                {(analysis.extraFibonacci || analysis.formingFibonacci) && (
                  <div className="truncate text-[#848E9C]">
                    {analysis.extraFibonacci ? 'Key Trigger' : 'Form Trigger'}:{' '}
                    <strong className="text-[#EAECEF]">
                      ${formatPrice((analysis.extraFibonacci ?? analysis.formingFibonacci)!.fib2361)}
                    </strong>
                  </div>
                )}
                <div className="truncate text-[#848E9C]">
                  {alertState.stopRowLabel}:{' '}
                  <strong className="text-[#F6465D]">{alertState.stopLabel}</strong>
                </div>
              </div>
            </div>

            <div className="px-4 py-3 space-y-1">
              <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                Next Action
              </div>
              <p className="text-[11px] text-[#B7BDC6] leading-snug">
                {alertState.guidelines[0]?.detail ?? pool.summary}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Advance Footer */}
      <div className="px-4 py-2 bg-[#10141B] text-[11px] text-[#848E9C] flex items-center justify-between gap-2">
        <span>
          Advance Desk · {analysis.trend} → {analysis.formingTrend}
        </span>
        <span className="font-mono text-[#EAECEF]">
          {analysis.candleCloseConfirmed ? 'Closed Candle Confirmed' : 'Live Candle Updating'}
        </span>
      </div>
    </section>
  );
}
