import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
  Clock,
  Compass,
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
  lastUpdatedAt?: number | null;
  activeRecord?: TrackedAnalysisRecord | null;
  onReAnalyze?: () => void;
  onPauseTracking?: () => void;
  onCountLive?: () => void;
  isCountingLive?: boolean;
  lastCountedAt?: number | null;
  hasPendingLiveDelta?: boolean;
}

function directionColor(dir?: string): string {
  if (dir === 'BULLISH' || dir === 'LONG') return 'text-emerald-700';
  if (dir === 'BEARISH' || dir === 'SHORT') return 'text-rose-700';
  return 'text-slate-700';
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
      bg: 'bg-amber-50/85',
      text: 'text-amber-950',
      iconColor: 'text-rose-700',
      verdictColor: 'text-rose-700',
    };
  }
  if (decisionLabel === 'RISKY LONG') {
    return {
      bg: 'bg-amber-50/85',
      text: 'text-amber-950',
      iconColor: 'text-emerald-700',
      verdictColor: 'text-emerald-700',
    };
  }
  if (decisionLabel === 'MISSED ENTRY') {
    return {
      bg: 'bg-amber-50/90',
      text: 'text-amber-950',
      iconColor: 'text-amber-700',
      verdictColor: 'text-amber-700',
    };
  }
  if (decisionLabel === 'WATCH REVERSAL') {
    return {
      bg: 'bg-sky-50/80',
      text: 'text-sky-950',
      iconColor: 'text-sky-700',
      verdictColor: 'text-sky-700',
    };
  }
  if (severity === 'CONFIRMED') {
    if (decisionLabel === 'SHORT') {
      return {
        bg: 'bg-rose-50/70',
        text: 'text-rose-900',
        iconColor: 'text-rose-700',
        verdictColor: 'text-rose-700',
      };
    }
    return {
      bg: 'bg-emerald-50/75',
      text: 'text-emerald-950',
      iconColor: 'text-emerald-700',
      verdictColor: 'text-emerald-700',
    };
  }
  if (severity === 'INVALIDATED') {
    return {
      bg: 'bg-rose-50/75',
      text: 'text-rose-900',
      iconColor: 'text-rose-700',
      verdictColor: 'text-rose-700',
    };
  }
  if (severity === 'TRAP') {
    return {
      bg: 'bg-amber-50/80',
      text: 'text-amber-950',
      iconColor: 'text-amber-700',
      verdictColor: 'text-amber-700',
    };
  }
  return {
    bg: 'bg-slate-50/85',
    text: 'text-slate-800',
    iconColor: 'text-slate-600',
    verdictColor: decisionLabel.includes('SHORT')
      ? 'text-rose-700'
      : decisionLabel.includes('LONG')
      ? 'text-emerald-700'
      : 'text-amber-700',
  };
}

export function MarketSummaryBox({
  symbol,
  timeframe,
  currentPrice,
  candles,
  analysis,
  volumePoolOverride,
  lastUpdatedAt,
  activeRecord,
  onReAnalyze,
  onPauseTracking,
  onCountLive,
  isCountingLive = false,
  lastCountedAt,
  hasPendingLiveDelta = false,
}: MarketSummaryBoxProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label="Decision and Pool Overview"
        className="slab-surface rounded-xl p-4 sm:p-5 space-y-1.5"
      >
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-950">
            Decision &amp; Pool Desk
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Loading {baseAsset}/USDT · {tfLabel} structure...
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
    ? 'bg-emerald-500'
    : pool.healthStatus === 'BUILDING'
    ? 'bg-amber-500'
    : pool.absorptionPct <= 30
    ? 'bg-rose-500'
    : 'bg-sky-500';
  const healthColor =
    pool.healthStatus === 'STRONG_HEALTH'
      ? 'text-emerald-700'
      : pool.healthStatus === 'BUILDING'
      ? 'text-amber-700'
      : pool.healthStatus === 'EARLY'
      ? 'text-sky-700'
      : 'text-slate-700';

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
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/80"
    >
      {/* 1. Unified Desk Header & Tracking Controls */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0 text-xs">
          <span className="flex items-center gap-1.5 font-display font-semibold text-slate-950">
            {activeRecord?.status === 'TRACKING' ? (
              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            ) : (
              <Compass className="w-4 h-4 text-sky-600 shrink-0" />
            )}
            <span>
              {activeRecord?.status === 'TRACKING'
                ? `Tracking · ${baseAsset}/USDT · ${tfLabel}`
                : `${baseAsset}/USDT · ${tfLabel}`}
            </span>
          </span>

          {currentPrice !== null && currentPrice > 0 && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="font-mono tabular-nums font-medium text-slate-700">
                ${formatPrice(currentPrice)}
              </span>
            </>
          )}

          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500">
            <span className={`font-semibold ${directionColor(analysis.trend)}`}>{analysis.trend}</span>
            {' → '}
            <span className={`font-semibold ${directionColor(analysis.formingTrend)}`}>
              {analysis.formingTrend}
            </span>
          </span>

          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
          <span className="text-[11px] text-slate-500 leading-snug">
            {formatTruePricePosition(analysis)}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {liveGain !== null && (
            <span
              className={`text-xs font-mono tabular-nums font-semibold ${
                liveGain >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
            >
              Live {liveGain >= 0 ? '+' : ''}
              {liveGain.toFixed(2)}%
            </span>
          )}
          {lastUpdatedAt && activeRecord?.status !== 'TRACKING' && (
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {formatTimestampUTC(lastUpdatedAt)}
            </span>
          )}
          {onReAnalyze && (
            <button
              type="button"
              onClick={onReAnalyze}
              className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-slate-700 hover:text-slate-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3 h-3 text-sky-600" />
              <span>Re-Analyze</span>
            </button>
          )}
          {onPauseTracking && (
            <button
              type="button"
              onClick={onPauseTracking}
              className="h-7 px-2 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/50 transition-colors whitespace-nowrap cursor-pointer"
            >
              Pause
            </button>
          )}
        </div>
      </div>

      {/* 2. Live Anchored Strategy Status Banner */}
      <div
        className={`px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 ${theme.bg}`}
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

        <div className="text-[11px] font-mono tabular-nums text-slate-600 flex flex-wrap items-center gap-2 shrink-0">
          {alertState.missedEntry && (
            <>
              <span className="text-amber-800 font-semibold">
                Missed Entry ({Math.round(alertState.moveProgressPct)}%)
              </span>
              <span aria-hidden="true" className="text-slate-300">·</span>
            </>
          )}
          <span className={alertState.closedBeyondEntry ? 'text-emerald-700 font-semibold' : ''}>
            Close {alertState.closedBeyondEntry ? 'Confirmed' : 'Pending'}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span
            className={
              alertState.poolMet70
                ? 'text-emerald-700 font-semibold'
                : pool.absorptionPct <= 30 && alertState.isRiskyCounterTrade
                ? 'text-rose-700 font-semibold'
                : ''
            }
          >
            Pool {pool.absorptionPct.toFixed(1)}%{' '}
            {alertState.poolMet70
              ? '(Confirmed)'
              : pool.absorptionPct > 30
              ? '(Holding)'
              : '(Drained ≤ 30%)'}
          </span>
        </div>
      </div>

      {/* 3. Execution Matrix (Execution Decision · Entry · Invalidation & Stop · Objective) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 text-xs">
        <div className="px-4 sm:px-5 py-4 space-y-1.5 border-b border-slate-200/80 xl:border-b-0 md:border-r">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">Execution Verdict</span>
            <span
              className={`text-[11px] font-medium truncate ${
                alertState.missedEntry
                  ? 'text-amber-700 font-semibold'
                  : alertState.isRiskyCounterTrade
                  ? 'text-rose-700 font-semibold'
                  : 'text-slate-500'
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
          <p className="text-[11px] text-slate-600 leading-relaxed">{alertState.advanceBrief}</p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1.5 border-b border-slate-200/80 xl:border-b-0 xl:border-r">
          <div className="text-[11px] font-medium text-slate-500">{alertState.entryActionTitle}</div>
          <div
            className={`text-sm font-mono font-bold tabular-nums ${
              analysis.setupDirection === 'SHORT'
                ? 'text-rose-700'
                : analysis.setupDirection === 'LONG'
                ? 'text-sky-700'
                : 'text-slate-800'
            }`}
          >
            {alertState.entryPriceLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500 leading-relaxed break-words">
            Entry {analysis.fibonacci ? `$${formatPrice(analysis.fibonacci.fib2361)}` : '—'}
            {analysis.formingFibonacci
              ? ` · Form $${formatPrice(analysis.formingFibonacci.fib2361)}`
              : ''}
            {analysis.blackmoney.counterTargetPrice !== null
              ? ` · Band $${formatPrice(analysis.blackmoney.counterTargetPrice)}`
              : ''}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1.5 border-b border-slate-200/80 md:border-b-0 md:border-r">
          <div className="text-[11px] font-medium text-slate-500">Invalidation &amp; Stop-Loss</div>
          <div className="text-sm font-mono font-semibold tabular-nums text-amber-700">
            {alertState.invalidationLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-rose-700">
            {alertState.stopRowLabel}: {alertState.stopLabel}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[11px] font-medium text-slate-500">
              {alertState.targetColumnTitle}
            </span>
            {expectedTargetMovePct !== null && Number.isFinite(expectedTargetMovePct) && (
              <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-700">
                {expectedTargetMovePct >= 0 ? '+' : ''}
                {expectedTargetMovePct.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="text-sm font-mono font-bold tabular-nums text-emerald-700">
            {alertState.targetLabel}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            Golden {gBuy}▲ · {gSell}▼ · {formatSignalStatus(analysis.xxx.status)}
          </div>
        </div>
      </div>

      {/* 4. Action Playbook (3-Column Guideline Grid) */}
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80 bg-white text-xs">
        {alertState.guidelines.map((step, idx) => (
          <div key={step.title} className="px-4 sm:px-5 py-3.5 space-y-1">
            <div className="text-xs font-semibold text-slate-900 flex items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-sky-700">0{idx + 1}</span>
              <span>{step.title}</span>
            </div>
            <p className="text-[11px] text-slate-600 leading-relaxed">{step.detail}</p>
          </div>
        ))}
      </div>

      {/* 5. Side-by-Side Volume Pool Health Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 bg-slate-50/45 text-xs">
        {/* Main Baseline Pool */}
        <div className="px-4 sm:px-5 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-900">
              {isBearishMain
                ? 'Main Supply Pool'
                : isBullishMain
                ? 'Main Demand Pool'
                : 'Main Pool Baseline'}
            </span>
            <span
              className={`font-mono font-bold tabular-nums ${
                isBearishMain
                  ? 'text-rose-700'
                  : isBullishMain
                  ? 'text-emerald-700'
                  : 'text-slate-900'
              }`}
            >
              {mainPool
                ? `${formatCompactNumber(pool.targetBaseVolume)} ${baseAsset}`
                : 'No Baseline'}
            </span>
          </div>

          {mainPool ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600">
                <span>
                  Buy{' '}
                  <strong className="text-emerald-700">
                    {formatCompactNumber(mainPool.buyVolume)}
                  </strong>{' '}
                  ({mainPool.buySharePct.toFixed(1)}%) · Sell{' '}
                  <strong className="text-rose-700">
                    {formatCompactNumber(mainPool.sellVolume)}
                  </strong>{' '}
                  ({mainPool.sellSharePct.toFixed(1)}%)
                </span>
                <span className="text-slate-500">
                  {mainPool.candleCount} bars ({mainPool.greenCandleCount}G/{mainPool.redCandleCount}R)
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-rose-100 overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, mainPool.buySharePct))}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${Math.max(0, Math.min(100, mainPool.sellSharePct))}%` }}
                />
              </div>
            </>
          ) : (
            <p className="text-[11px] text-slate-500">{pool.summary}</p>
          )}
        </div>

        {/* Forming Live Pool */}
        <div className="px-4 sm:px-5 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
              <span className="font-semibold text-slate-900 whitespace-nowrap">
                Forming Pool Health
              </span>
              <span className={`font-mono font-bold tabular-nums ${healthColor}`}>
                {pool.absorptionPct.toFixed(1)}%
              </span>
              <span className="text-[11px] text-slate-500 leading-tight">{pool.healthLabel}</span>
            </div>

            {onCountLive && (
              <button
                type="button"
                onClick={onCountLive}
                disabled={isCountingLive}
                className={`tactile-key h-7 px-2.5 text-[11px] font-semibold rounded-md cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-all ${
                  hasPendingLiveDelta
                    ? 'border-sky-500/50 bg-sky-50/80 text-sky-700'
                    : 'text-slate-800 hover:text-slate-950'
                }`}
              >
                <RefreshCw
                  className={`w-3 h-3 text-sky-600 ${isCountingLive ? 'animate-spin' : ''}`}
                />
                <span>{isCountingLive ? 'Counting...' : 'Count Live'}</span>
              </button>
            )}
          </div>

          {formingPool ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-600">
                <span>
                  Buy{' '}
                  <strong className="text-emerald-700">
                    {formatCompactNumber(formingPool.buyVolume)}
                  </strong>{' '}
                  · Sell{' '}
                  <strong className="text-rose-700">
                    {formatCompactNumber(formingPool.sellVolume)}
                  </strong>{' '}
                  · Net{' '}
                  <strong
                    className={
                      formingHasNetBuy
                        ? 'text-emerald-700'
                        : formingHasNetSell
                        ? 'text-rose-700'
                        : 'text-slate-700'
                    }
                  >
                    {formatCompactNumber(Math.abs(formingNetSigned))}
                  </strong>
                </span>
                <span className="text-slate-500">
                  {pool.meets70PctThreshold
                    ? '70% Threshold Met'
                    : pool.targetBaseVolume > 0
                    ? `Needs ${formatCompactNumber(remainingVolumeFor70Pct)} ${baseAsset}`
                    : `${formingPool.candleCount} bars`}
                  {lastCountedAt ? ` · ${formatTimestampUTC(lastCountedAt)}` : ''}
                </span>
              </div>
              <div className="relative h-1.5 w-full rounded-full bg-slate-200/80 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${barFillColor}`}
                  style={{ width: `${clampedFillPct}%` }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-amber-600/80"
                  style={{ left: '30%' }}
                  title="30% Pool Drain Gate"
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-slate-900/80"
                  style={{ left: '70%' }}
                  title="70% Pool Confirmation Threshold"
                />
              </div>
            </>
          ) : (
            <p className="text-[11px] text-slate-500">{pool.summary}</p>
          )}
        </div>
      </div>
    </section>
  );
}
