import { Compass } from 'lucide-react';
import type { SingleTimeframeAnalysis, Timeframe, VolumePoolComparison } from '../types/market';
import { formatTimestampUTC } from '../utils/formatters';

interface PublicDecisionCardProps {
  symbol: string;
  timeframe: Timeframe;
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
  lastUpdatedAt?: number | null;
}

interface PublicDecisionView {
  decisionLabel: 'LONG' | 'SHORT' | 'WAIT';
  decisionTone: string;
  decisionSub: string;
  poolLabel: 'Confirmed' | 'Building' | 'Waiting';
  poolTone: string;
  poolSub: string;
  summaryText: string;
}

function buildPublicDecision(
  tfLabel: string,
  analysis: SingleTimeframeAnalysis,
  pool: VolumePoolComparison
): PublicDecisionView {
  const { signalStatus, setupDirection } = analysis;

  let decisionLabel: 'LONG' | 'SHORT' | 'WAIT' = 'WAIT';
  let decisionTone = 'text-amber-700';
  let decisionSub = 'No clear direction yet — waiting for confirmation';

  if (signalStatus === 'CONFIRMED' && setupDirection === 'LONG') {
    decisionLabel = 'LONG';
    decisionTone = 'text-emerald-700';
    decisionSub = 'Long setup confirmed';
  } else if (signalStatus === 'CONFIRMED' && setupDirection === 'SHORT') {
    decisionLabel = 'SHORT';
    decisionTone = 'text-rose-700';
    decisionSub = 'Short setup confirmed';
  } else if (signalStatus === 'INVALIDATED') {
    decisionLabel = 'WAIT';
    decisionTone = 'text-rose-700';
    decisionSub = 'Setup invalidated — waiting for clean reset';
  } else if (setupDirection === 'LONG') {
    decisionLabel = 'WAIT';
    decisionTone = 'text-amber-700';
    decisionSub = 'Potential Long forming — waiting for confirmation';
  } else if (setupDirection === 'SHORT') {
    decisionLabel = 'WAIT';
    decisionTone = 'text-amber-700';
    decisionSub = 'Potential Short forming — waiting for confirmation';
  }

  let poolLabel: 'Confirmed' | 'Building' | 'Waiting' = 'Waiting';
  let poolTone = 'text-slate-700';
  let poolSub = 'Awaiting volume confirmation';

  if (!pool.mainPool) {
    poolLabel = 'Waiting';
    poolTone = 'text-slate-600';
    poolSub = 'Building baseline market activity';
  } else if (pool.meets70PctThreshold) {
    poolLabel = 'Confirmed';
    poolTone = 'text-emerald-700';
    poolSub = 'Volume confirmation met';
  } else if (pool.healthStatus === 'BUILDING') {
    poolLabel = 'Building';
    poolTone = 'text-amber-700';
    poolSub = 'Volume is still building';
  }

  let summaryText = `Market structure on ${tfLabel} is neutral or transitioning. WAIT for a clear signal — favor LONG when bullish confirmation and pool health align together, or SHORT when bearish confirmation and pool health align.`;

  if (signalStatus === 'CONFIRMED' && setupDirection === 'LONG') {
    summaryText = `Bullish structure and pool health are aligned on ${tfLabel}, favoring a LONG bias while buyers maintain control. Wait cleanly for pullbacks rather than chasing sharp spikes, and step aside if momentum weakens.`;
  } else if (signalStatus === 'CONFIRMED' && setupDirection === 'SHORT') {
    summaryText = `Bearish structure and pool health are aligned on ${tfLabel}, favoring a SHORT bias while sellers maintain control. Avoid chasing sharp drops, and step aside if momentum shifts back upward.`;
  } else if (signalStatus === 'INVALIDATED') {
    summaryText = `The prior setup on ${tfLabel} lost confirmation. Stay patient and WAIT until price action and pool health rebuild a clean LONG or SHORT direction.`;
  } else if (setupDirection === 'LONG') {
    summaryText = `A potential LONG setup is forming on ${tfLabel}, but confirmation is still incomplete. WAIT for a confirmed candle close alongside pool health confirmation before favoring LONG.`;
  } else if (setupDirection === 'SHORT') {
    summaryText = `A potential SHORT setup is forming on ${tfLabel}, but confirmation is still incomplete. WAIT for a confirmed candle close alongside pool health confirmation before favoring SHORT.`;
  }

  return {
    decisionLabel,
    decisionTone,
    decisionSub,
    poolLabel,
    poolTone,
    poolSub,
    summaryText,
  };
}

export function PublicDecisionCard({
  symbol,
  timeframe,
  analysis,
  volumePoolOverride,
  lastUpdatedAt,
}: PublicDecisionCardProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label="Public Final Decision"
        className="slab-surface rounded-xl p-4 sm:p-5 space-y-2"
      >
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900">
            Final Decision
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Checking {baseAsset}/USDT · {tfLabel} confirmation...
        </p>
      </section>
    );
  }

  const pool = volumePoolOverride ?? analysis.volumePool;
  const view = buildPublicDecision(tfLabel, analysis, pool);

  return (
    <section
      aria-label="Public Final Decision"
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/80"
    >
      <div className="px-4 sm:px-5 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 truncate">
            Final Decision
          </h2>
        </div>

        <div className="text-[11px] font-mono tabular-nums text-slate-500 flex items-center gap-2">
          <span className="font-semibold text-slate-800">
            {baseAsset}/USDT · {tfLabel}
          </span>
          {lastUpdatedAt ? (
            <span className="hidden sm:inline text-slate-400">
              · {formatTimestampUTC(lastUpdatedAt)}
            </span>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
        <div className="px-4 sm:px-5 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Direction Decision</div>
          <div className={`text-lg sm:text-xl font-display font-bold tracking-tight ${view.decisionTone}`}>
            {view.decisionLabel}
          </div>
          <div className="text-xs text-slate-600">{view.decisionSub}</div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Pool Health Confirmation</div>
          <div className={`text-lg sm:text-xl font-display font-bold tracking-tight ${view.poolTone}`}>
            {view.poolLabel}
          </div>
          <div className="text-xs text-slate-600">{view.poolSub}</div>
        </div>
      </div>

      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/40">
        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
          {view.summaryText}
        </p>
      </div>
    </section>
  );
}
