import { CheckCircle2, Clock, RefreshCw, Search, ShieldCheck } from 'lucide-react';
import type {
  SingleTimeframeAnalysis,
  Timeframe,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';
import { computeDirectionalGainPct } from '../utils/targetLifecycle';

interface TargetLifecycleBannerProps {
  symbol: string;
  timeframe: Timeframe;
  currentPrice: number | null;
  effectiveAdvanceMode: boolean;
  isAnalyzing: boolean;
  activeRecord: TrackedAnalysisRecord | null;
  liveAnalysis: SingleTimeframeAnalysis | null;
  livePool: VolumePoolComparison | null;
  reversalOpportunityReady: boolean;
  onContinueFromLevel: () => void;
  onFindNextReversal: () => void;
  onLockNewReversal: () => void;
  onResetToIdle: () => void;
  onSwitchTimeframe: (tf: Timeframe) => void;
}

export function TargetLifecycleBanner({
  symbol,
  timeframe,
  currentPrice,
  effectiveAdvanceMode,
  isAnalyzing,
  activeRecord,
  liveAnalysis,
  livePool,
  reversalOpportunityReady,
  onContinueFromLevel,
  onFindNextReversal,
  onLockNewReversal,
  onResetToIdle,
  onSwitchTimeframe,
}: TargetLifecycleBannerProps) {
  // Idle & Tracking states live directly in the chart toolbar and unified Decision card
  if (!activeRecord || activeRecord.status === 'TRACKING') {
    return null;
  }

  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  // Target Reached — Paused until user chooses Continue or Find Next Reversal
  if (activeRecord.status === 'TARGET_REACHED') {
    const entry = activeRecord.entryPrice ?? activeRecord.fib2361 ?? activeRecord.lockedPrice;
    const target = activeRecord.targetPrice;
    const finalGain =
      activeRecord.lockedGainPct ??
      computeDirectionalGainPct(activeRecord.setupDirection, entry, target);
    const peakGain =
      activeRecord.peakGainPct ??
      computeDirectionalGainPct(
        activeRecord.setupDirection,
        entry,
        activeRecord.peakPriceReached ?? currentPrice
      );

    const higherTimeframes: Timeframe[] =
      timeframe === '15m' || timeframe === '5m' || timeframe === '1m'
        ? ['1h', '4h', '1d']
        : timeframe === '1h'
        ? ['4h', '1d']
        : ['1d'];

    return (
      <section
        aria-label="Target Reached Paused"
        className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
      >
        <div className="px-4 sm:px-5 py-3 bg-emerald-50/70 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="text-xs sm:text-sm font-display font-bold text-slate-950">
              Target Reached · {baseAsset}/USDT · {tfLabel} Paused
            </span>
          </div>

          <div className="text-[11px] font-mono tabular-nums text-slate-600">
            {activeRecord.setupDirection}
            {activeRecord.targetHitAt ? ` · ${formatTimestampUTC(activeRecord.targetHitAt)}` : ''}
          </div>
        </div>

        {effectiveAdvanceMode ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="px-4 sm:px-5 py-3 space-y-1 border-b border-r border-slate-200/80 lg:border-b-0">
              <div className="text-[11px] font-medium text-slate-500">Locked Entry</div>
              <div className="font-mono tabular-nums font-semibold text-slate-950">
                ${formatPrice(entry)}
              </div>
            </div>
            <div className="px-4 sm:px-5 py-3 space-y-1 border-b border-slate-200/80 lg:border-b-0 lg:border-r">
              <div className="text-[11px] font-medium text-slate-500">Locked Target</div>
              <div className="font-mono tabular-nums font-semibold text-emerald-700">
                {target !== null ? `$${formatPrice(target)}` : '—'}
              </div>
            </div>
            <div className="px-4 sm:px-5 py-3 space-y-1 border-r border-slate-200/80">
              <div className="text-[11px] font-medium text-slate-500">Target Return</div>
              <div className="font-mono tabular-nums font-bold text-emerald-700">
                {finalGain !== null ? `${finalGain >= 0 ? '+' : ''}${finalGain.toFixed(2)}%` : '—'}
              </div>
            </div>
            <div className="px-4 sm:px-5 py-3 space-y-1">
              <div className="text-[11px] font-medium text-slate-500">Peak Move · Pool</div>
              <div className="font-mono tabular-nums font-semibold text-slate-950">
                {peakGain !== null ? `${peakGain >= 0 ? '+' : ''}${peakGain.toFixed(2)}%` : '—'}
                {' · '}
                {activeRecord.poolHealthPct.toFixed(1)}%
              </div>
            </div>
          </div>
        ) : (
          <div className="px-4 sm:px-5 py-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium text-slate-500">Status</div>
              <div className="font-display font-bold text-amber-700">Wait · Target Hit</div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium text-slate-500">Completed Move</div>
              <div className="font-semibold font-mono tabular-nums text-emerald-700">
                {activeRecord.setupDirection} ·{' '}
                {finalGain !== null ? `${finalGain >= 0 ? '+' : ''}${finalGain.toFixed(2)}%` : 'Hit'}
              </div>
            </div>
            <div className="space-y-0.5">
              <div className="text-[11px] font-medium text-slate-500">Pool Status</div>
              <div className="font-semibold text-slate-900">
                {activeRecord.poolMeets70Pct ? 'Confirmed' : 'Completed'}
              </div>
            </div>
          </div>
        )}

        <div className="px-4 sm:px-5 py-3 bg-slate-50/55 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-slate-500 font-medium">Higher Timeframes</span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            {higherTimeframes.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onSwitchTimeframe(tf)}
                className="font-mono font-semibold text-sky-700 hover:text-sky-900 underline underline-offset-2 cursor-pointer"
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onContinueFromLevel}
              className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isAnalyzing ? 'animate-spin' : ''}`} />
              <span>Continue from Level</span>
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onFindNextReversal}
              className="tactile-key h-8 px-3.5 rounded-lg text-xs font-semibold text-slate-800 hover:text-slate-950 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-sky-600" />
              <span>Find Next Reversal</span>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Waiting for Next Reversal
  const reversalReady = reversalOpportunityReady;

  return (
    <section
      aria-label="Waiting for Next Reversal"
      className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80"
    >
      <div className="px-4 sm:px-5 py-3 bg-amber-50/55 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-amber-700 shrink-0" />
          <div className="text-xs sm:text-sm font-display font-bold text-slate-950">
            {reversalReady
              ? `New Reversal Ready · ${baseAsset}/USDT · ${tfLabel}`
              : `Awaiting Next Reversal · ${baseAsset}/USDT · ${tfLabel}`}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {reversalReady && (
            <button
              type="button"
              onClick={onLockNewReversal}
              className="h-8 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Lock Reversal</span>
            </button>
          )}
          <button
            type="button"
            onClick={onContinueFromLevel}
            className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-slate-800 hover:text-slate-950 whitespace-nowrap cursor-pointer"
          >
            Continue Instead
          </button>
          <button
            type="button"
            onClick={onResetToIdle}
            className="h-8 px-2.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-900 hover:bg-slate-200/50 transition-colors whitespace-nowrap cursor-pointer"
          >
            Clear
          </button>
        </div>
      </div>

      {effectiveAdvanceMode && liveAnalysis && (
        <div className="grid grid-cols-2 sm:grid-cols-4 text-xs font-mono tabular-nums">
          <div className="px-4 sm:px-5 py-3 border-b border-r border-slate-200/80 sm:border-b-0">
            <span className="text-[11px] font-sans font-medium text-slate-500 block mb-0.5">
              Structure
            </span>
            <span className="font-semibold text-slate-950">
              {liveAnalysis.trend} → {liveAnalysis.formingTrend}
            </span>
          </div>
          <div className="px-4 sm:px-5 py-3 border-b border-slate-200/80 sm:border-b-0 sm:border-r">
            <span className="text-[11px] font-sans font-medium text-slate-500 block mb-0.5">
              Candidate Setup
            </span>
            <span className="font-semibold text-slate-950">
              {liveAnalysis.setupDirection} · {liveAnalysis.setupType}
            </span>
          </div>
          <div className="px-4 sm:px-5 py-3 border-r border-slate-200/80">
            <span className="text-[11px] font-sans font-medium text-slate-500 block mb-0.5">
              Pool Health
            </span>
            <span
              className={`font-semibold ${
                (livePool?.meets70PctThreshold ?? false) ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {(livePool?.absorptionPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className="px-4 sm:px-5 py-3">
            <span className="text-[11px] font-sans font-medium text-slate-500 block mb-0.5">
              Entry Level
            </span>
            <span className="font-semibold text-slate-950">
              {liveAnalysis.fibonacci ? `$${formatPrice(liveAnalysis.fibonacci.fib2361)}` : '—'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
