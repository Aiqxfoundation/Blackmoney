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
} from 'lucide-react';
import type {
  Candle,
  SingleTimeframeAnalysis,
  Timeframe,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatTimestampUTC } from '../utils/formatters';
import {
  evaluateLiveStrategyAlert,
  type ChartSignalDirection,
  type PublicDecisionLabel,
  type StrategyAlertSeverity,
} from '../utils/strategyAlerts';

interface PublicDecisionCardProps {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
  lastUpdatedAt?: number | null;
  activeRecord?: TrackedAnalysisRecord | null;
  onReAnalyze?: () => void;
  onPauseTracking?: () => void;
}

function renderSignalDirectionIcon(direction: ChartSignalDirection, className: string) {
  if (direction === 'UP') return <ArrowUp className={className} />;
  if (direction === 'DOWN') return <ArrowDown className={className} />;
  if (direction === 'CONSOLIDATE') return <ArrowLeftRight className={className} />;
  return <Pause className={className} />;
}

function alertBarClasses(severity: StrategyAlertSeverity, decision: PublicDecisionLabel): {
  bg: string;
  text: string;
  icon: string;
  decisionColor: string;
} {
  if (decision === 'RISKY SHORT') {
    return {
      bg: 'bg-amber-50/85',
      text: 'text-amber-950',
      icon: 'text-rose-700',
      decisionColor: 'text-rose-700',
    };
  }
  if (decision === 'RISKY LONG') {
    return {
      bg: 'bg-amber-50/85',
      text: 'text-amber-950',
      icon: 'text-emerald-700',
      decisionColor: 'text-emerald-700',
    };
  }
  if (decision === 'MISSED ENTRY') {
    return {
      bg: 'bg-amber-50/90',
      text: 'text-amber-950',
      icon: 'text-amber-700',
      decisionColor: 'text-amber-700',
    };
  }
  if (decision === 'WATCH REVERSAL') {
    return {
      bg: 'bg-sky-50/80',
      text: 'text-sky-950',
      icon: 'text-sky-700',
      decisionColor: 'text-sky-700',
    };
  }
  if (severity === 'CONFIRMED') {
    if (decision === 'SHORT') {
      return {
        bg: 'bg-rose-50/75',
        text: 'text-rose-900',
        icon: 'text-rose-700',
        decisionColor: 'text-rose-700',
      };
    }
    return {
      bg: 'bg-emerald-50/75',
      text: 'text-emerald-950',
      icon: 'text-emerald-700',
      decisionColor: 'text-emerald-700',
    };
  }
  if (severity === 'INVALIDATED') {
    return {
      bg: 'bg-rose-50/75',
      text: 'text-rose-900',
      icon: 'text-rose-700',
      decisionColor: 'text-rose-700',
    };
  }
  if (severity === 'TRAP') {
    return {
      bg: 'bg-amber-50/80',
      text: 'text-amber-950',
      icon: 'text-amber-700',
      decisionColor: 'text-amber-700',
    };
  }
  return {
    bg: 'bg-slate-50/85',
    text: 'text-slate-800',
    icon: 'text-slate-600',
    decisionColor: 'text-amber-700',
  };
}

export function PublicDecisionCard({
  symbol,
  timeframe,
  candles,
  analysis,
  volumePoolOverride,
  lastUpdatedAt,
  activeRecord,
  onReAnalyze,
  onPauseTracking,
}: PublicDecisionCardProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label="Public Final Decision"
        className="slab-surface rounded-xl p-4 sm:p-5 space-y-1.5"
      >
        <div className="flex items-center gap-2 text-xs font-display font-semibold text-slate-950">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <span>Final Decision · {baseAsset}/USDT · {tfLabel}</span>
        </div>
        <p className="text-xs text-slate-500">Checking live confirmation...</p>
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

  const tone = alertBarClasses(alertState.severity, alertState.publicDecisionLabel);

  const isZeroBalanced = pool.mainPool && pool.absorptionPct === 0 && pool.healthStatus === 'NO_DATA';
  const isSellersControl =
    pool.mainPool && pool.absorptionPct === 0 && pool.healthLabel.startsWith('Sellers Lead');
  const isBuyersControl =
    pool.mainPool && pool.absorptionPct === 0 && pool.healthLabel.startsWith('Buyers Lead');

  const poolLabel = !pool.mainPool
    ? 'Waiting'
    : pool.meets70PctThreshold
    ? 'Confirmed'
    : isZeroBalanced
    ? 'Neutral'
    : isSellersControl
    ? 'Sellers Lead'
    : isBuyersControl
    ? 'Buyers Lead'
    : pool.healthStatus === 'BUILDING'
    ? 'Building'
    : 'Waiting';

  const poolTone = !pool.mainPool
    ? 'text-slate-600'
    : pool.meets70PctThreshold
    ? 'text-emerald-700'
    : isSellersControl
    ? 'text-rose-700'
    : isBuyersControl
    ? 'text-emerald-700'
    : pool.healthStatus === 'BUILDING'
    ? 'text-amber-700'
    : 'text-slate-700';

  const poolSub = !pool.mainPool
    ? 'Awaiting baseline activity'
    : pool.meets70PctThreshold
    ? 'Volume confirmation met'
    : isZeroBalanced
    ? 'Balanced pool — avoid pair or inspect higher timeframes'
    : isSellersControl
    ? 'Sellers lead wave — await buyer control'
    : isBuyersControl
    ? 'Buyers lead wave — await seller control'
    : pool.healthStatus === 'BUILDING'
    ? 'Volume building toward confirmation'
    : 'Awaiting volume confirmation';

  const primaryGuideline = alertState.guidelines[0];

  return (
    <section
      aria-label="Public Final Decision"
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/80"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <span className="text-xs sm:text-sm font-display font-semibold text-slate-950">
            Final Decision
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span className="text-[11px] font-mono text-slate-600">
            {baseAsset}/USDT · {tfLabel}
          </span>
          {lastUpdatedAt ? (
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-slate-400">
              · {formatTimestampUTC(lastUpdatedAt)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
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

      {/* Live Public Alert Strip */}
      <div className={`px-4 sm:px-5 py-2.5 flex items-center gap-2 ${tone.bg}`}>
        {alertState.severity === 'CONFIRMED' ? (
          <CheckCircle2 className={`w-4 h-4 shrink-0 ${tone.icon}`} />
        ) : alertState.severity === 'INVALIDATED' ? (
          <ShieldAlert className={`w-4 h-4 shrink-0 ${tone.icon}`} />
        ) : alertState.severity === 'TRAP' ? (
          <AlertTriangle className={`w-4 h-4 shrink-0 ${tone.icon}`} />
        ) : (
          <Clock className={`w-4 h-4 shrink-0 ${tone.icon}`} />
        )}
        <span className={`text-xs font-semibold leading-snug ${tone.text}`}>
          {alertState.publicHeadline}
        </span>
      </div>

      {/* Clean 3-Column Decision Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
        <div className="px-4 sm:px-5 py-4 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">Directional Bias</div>
          <div className={`flex items-center gap-1.5 text-lg font-display font-bold tracking-tight ${tone.decisionColor}`}>
            {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
            <span>{alertState.publicDecisionLabel}</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{alertState.publicBrief}</p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">Pool Health</div>
          <div className={`text-lg font-display font-bold tracking-tight ${poolTone}`}>
            {poolLabel}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{poolSub}</p>
        </div>

        <div className="px-4 sm:px-5 py-4 space-y-1.5">
          <div className="text-[11px] font-medium text-slate-500">Action Plan</div>
          <div className="text-sm font-display font-bold tracking-tight text-slate-950">
            {primaryGuideline.title}
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">{primaryGuideline.detail}</p>
        </div>
      </div>
    </section>
  );
}
