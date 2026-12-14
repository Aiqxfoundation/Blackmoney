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
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      icon: 'text-[#F6465D]',
      decisionColor: 'text-[#F6465D]',
    };
  }
  if (decision === 'RISKY LONG') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      icon: 'text-[#0ECB81]',
      decisionColor: 'text-[#0ECB81]',
    };
  }
  if (decision === 'MISSED ENTRY') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      icon: 'text-[#F0B90B]',
      decisionColor: 'text-[#F0B90B]',
    };
  }
  if (decision === 'WATCH REVERSAL') {
    return {
      bg: 'bg-[#F7931A]/10',
      text: 'text-[#FFB347]',
      icon: 'text-[#F7931A]',
      decisionColor: 'text-[#F7931A]',
    };
  }
  if (severity === 'CONFIRMED') {
    if (decision === 'SHORT') {
      return {
        bg: 'bg-[#F6465D]/10',
        text: 'text-[#FF8A9B]',
        icon: 'text-[#F6465D]',
        decisionColor: 'text-[#F6465D]',
      };
    }
    return {
      bg: 'bg-[#0ECB81]/10',
      text: 'text-[#6EE7B7]',
      icon: 'text-[#0ECB81]',
      decisionColor: 'text-[#0ECB81]',
    };
  }
  if (severity === 'INVALIDATED') {
    return {
      bg: 'bg-[#F6465D]/10',
      text: 'text-[#FF8A9B]',
      icon: 'text-[#F6465D]',
      decisionColor: 'text-[#F6465D]',
    };
  }
  if (severity === 'TRAP') {
    return {
      bg: 'bg-[#F0B90B]/10',
      text: 'text-[#FCD535]',
      icon: 'text-[#F0B90B]',
      decisionColor: 'text-[#F0B90B]',
    };
  }
  return {
    bg: 'bg-[#10141B]',
    text: 'text-[#EAECEF]',
    icon: 'text-[#F0B90B]',
    decisionColor: 'text-[#F0B90B]',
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
        <div className="flex items-center gap-2 text-xs font-display font-semibold text-[#EAECEF]">
          <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <span>Final Decision · {baseAsset}/USDT · {tfLabel}</span>
        </div>
        <p className="text-xs text-[#848E9C]">Checking live confirmation...</p>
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
    ? 'text-[#848E9C]'
    : pool.meets70PctThreshold
    ? 'text-[#0ECB81]'
    : isSellersControl
    ? 'text-[#F6465D]'
    : isBuyersControl
    ? 'text-[#0ECB81]'
    : pool.healthStatus === 'BUILDING'
    ? 'text-[#F0B90B]'
    : 'text-[#EAECEF]';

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
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139]"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3 bg-[#181D25] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <span className="text-xs sm:text-sm font-display font-semibold text-[#EAECEF]">
            Final Decision
          </span>
          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span className="text-[11px] font-mono text-[#B7BDC6]">
            {baseAsset}/USDT · {tfLabel}
          </span>
          {lastUpdatedAt ? (
            <span className="hidden sm:inline text-[11px] font-mono tabular-nums text-[#848E9C]">
              · {formatTimestampUTC(lastUpdatedAt)}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2 shrink-0">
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

      {/* Clean Decision Summary Grid */}
      <div className="grid grid-cols-1 divide-y divide-[#2B3139]">
        <div className="px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-[#848E9C]">Trade Decision</div>
          <div className={`flex items-center gap-1.5 text-lg font-display font-bold tracking-tight ${tone.decisionColor}`}>
            {renderSignalDirectionIcon(alertState.chartDirection, 'w-4 h-4 shrink-0')}
            <span>{alertState.publicDecisionLabel}</span>
          </div>
          <p className="text-xs text-[#B7BDC6] leading-relaxed">{alertState.publicBrief}</p>
        </div>

        <div className="px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-[#848E9C]">Pool Health</div>
          <div className={`text-lg font-display font-bold tracking-tight ${poolTone}`}>
            {poolLabel}
          </div>
          <p className="text-xs text-[#B7BDC6] leading-relaxed">{poolSub}</p>
        </div>

        <div className="px-4 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-[#848E9C]">Action Plan</div>
          <div className="text-sm font-display font-bold tracking-tight text-[#EAECEF]">
            {primaryGuideline.title}
          </div>
          <p className="text-xs text-[#B7BDC6] leading-relaxed">{primaryGuideline.detail}</p>
        </div>
      </div>
    </section>
  );
}
