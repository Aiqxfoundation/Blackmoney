import { CheckCircle2, Clock, Lock, RefreshCw, Search, ShieldCheck } from 'lucide-react';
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
  isDailyLocked?: boolean;
  utcResetLabel?: string;
  activeRecord: TrackedAnalysisRecord | null;
  liveAnalysis: SingleTimeframeAnalysis | null;
  livePool: VolumePoolComparison | null;
  reversalOpportunityReady: boolean;
  onContinueFromLevel: () => void;
  onFindNextReversal: () => void;
  onLockNewReversal: () => void;
  onResetToIdle: () => void;
  onSwitchTimeframe: (tf: Timeframe) => void;
  animateReveal?: boolean;
}

export function TargetLifecycleBanner({
  symbol,
  timeframe,
  currentPrice,
  effectiveAdvanceMode,
  isAnalyzing,
  isDailyLocked = false,
  utcResetLabel,
  activeRecord,
  liveAnalysis,
  livePool,
  reversalOpportunityReady,
  onContinueFromLevel,
  onFindNextReversal,
  onLockNewReversal,
  onResetToIdle,
  onSwitchTimeframe,
  animateReveal = false,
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
        className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139] ${
          animateReveal ? 'bm-reveal-row bm-d-0' : ''
        }`}
      >
        <div
          className={`px-4 py-3 bg-[#0ECB81]/10 flex items-center justify-between gap-2 ${
            animateReveal ? 'bm-reveal-row bm-d-0' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0" />
            <span className="text-sm font-display font-bold text-[#EAECEF] truncate">
              Target Reached · {baseAsset}/USDT · {tfLabel} Paused
            </span>
          </div>

          <div className="text-[11px] font-mono tabular-nums text-[#B7BDC6] whitespace-nowrap shrink-0">
            {activeRecord.setupDirection}
            {activeRecord.targetHitAt ? ` · ${formatTimestampUTC(activeRecord.targetHitAt)}` : ''}
          </div>
        </div>

        {effectiveAdvanceMode ? (
          <div className="grid grid-cols-2 text-xs">
            <div className={`px-4 py-3 space-y-1 border-b border-r border-[#2B3139] ${animateReveal ? 'bm-reveal-row bm-d-1' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Locked Entry</div>
              <div className="font-mono tabular-nums font-semibold text-[#EAECEF]">
                ${formatPrice(entry)}
              </div>
            </div>
            <div className={`px-4 py-3 space-y-1 border-b border-[#2B3139] ${animateReveal ? 'bm-reveal-row bm-d-2' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Locked Target</div>
              <div className="font-mono tabular-nums font-semibold text-[#0ECB81]">
                {target !== null ? `$${formatPrice(target)}` : '—'}
              </div>
            </div>
            <div className={`px-4 py-3 space-y-1 border-r border-[#2B3139] ${animateReveal ? 'bm-reveal-row bm-d-3' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Target Return</div>
              <div className="font-mono tabular-nums font-bold text-[#0ECB81]">
                {finalGain !== null ? `${finalGain >= 0 ? '+' : ''}${finalGain.toFixed(2)}%` : '—'}
              </div>
            </div>
            <div className={`px-4 py-3 space-y-1 ${animateReveal ? 'bm-reveal-row bm-d-4' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Peak Move · Pool</div>
              <div className="font-mono tabular-nums font-semibold text-[#EAECEF]">
                {peakGain !== null ? `${peakGain >= 0 ? '+' : ''}${peakGain.toFixed(2)}%` : '—'}
                {' · '}
                {activeRecord.poolHealthPct.toFixed(1)}%
              </div>
            </div>
          </div>
        ) : (
          <div className="px-4 py-3 grid grid-cols-3 gap-3 text-xs">
            <div className={`space-y-0.5 ${animateReveal ? 'bm-reveal-row bm-d-1' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Status</div>
              <div className="font-display font-bold text-[#F0B90B]">Wait · Target Hit</div>
            </div>
            <div className={`space-y-0.5 ${animateReveal ? 'bm-reveal-row bm-d-2' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Completed Move</div>
              <div className="font-semibold font-mono tabular-nums text-[#0ECB81]">
                {activeRecord.setupDirection} ·{' '}
                {finalGain !== null ? `${finalGain >= 0 ? '+' : ''}${finalGain.toFixed(2)}%` : 'Hit'}
              </div>
            </div>
            <div className={`space-y-0.5 ${animateReveal ? 'bm-reveal-row bm-d-3' : ''}`}>
              <div className="text-[11px] font-medium text-[#848E9C]">Directional Bias</div>
              <div className="font-semibold text-[#EAECEF]">
                {activeRecord.setupDirection === 'LONG'
                  ? 'Bullish Bias'
                  : activeRecord.setupDirection === 'SHORT'
                    ? 'Bearish Bias'
                    : 'Neutral'}
              </div>
            </div>
          </div>
        )}

        <div className={`px-4 py-3 bg-[#10141B] flex items-center justify-between gap-2 ${animateReveal ? 'bm-reveal-row bm-d-5' : ''}`}>
          <div className="flex items-center gap-1.5 text-[11px] min-w-0">
            <span className="text-[#848E9C] font-medium whitespace-nowrap">Higher TFs</span>
            <span aria-hidden="true" className="text-[#363D47]">·</span>
            {higherTimeframes.map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onSwitchTimeframe(tf)}
                className="font-mono font-semibold text-[#F0B90B] hover:text-[#FCD535] underline underline-offset-2 cursor-pointer"
              >
                {tf.toUpperCase()}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDailyLocked ? (
              <button
                type="button"
                disabled
                title="Re-Analyze is locked until 00:00 UTC reset"
                className="h-8 px-3 rounded-lg bg-[#1E2329] border border-[#2B3139] text-[#848E9C] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-not-allowed"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Locked · {utcResetLabel ?? '00:00 UTC'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={onContinueFromLevel}
                className="h-8 px-3 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-50 text-[#0B0E11] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                <span>Continue from Level</span>
              </button>
            )}

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onFindNextReversal}
              className="tactile-key h-8 px-3.5 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#F0B90B] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 text-[#F0B90B]" />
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
      className="w-full min-w-0 slab-surface rounded-xl overflow-hidden divide-y divide-[#2B3139]"
    >
      <div className="px-4 py-3 bg-[#F0B90B]/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Clock className="w-4 h-4 text-[#F0B90B] shrink-0" />
          <div className="text-sm font-display font-bold text-[#EAECEF] truncate">
            {reversalReady
              ? `New Reversal Ready · ${baseAsset}/USDT · ${tfLabel}`
              : `Awaiting Next Reversal · ${baseAsset}/USDT · ${tfLabel}`}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isDailyLocked ? (
            <button
              type="button"
              disabled
              title="Re-Analyze is locked until 00:00 UTC reset"
              className="h-8 px-3 rounded-lg bg-[#1E2329] border border-[#2B3139] text-[#848E9C] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-not-allowed"
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Locked · {utcResetLabel ?? '00:00 UTC'}</span>
            </button>
          ) : (
            <>
              {reversalReady && (
                <button
                  type="button"
                  onClick={onLockNewReversal}
                  className="h-8 px-3.5 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] text-[#0B0E11] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Lock Reversal</span>
                </button>
              )}
              <button
                type="button"
                onClick={onContinueFromLevel}
                className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#F0B90B] whitespace-nowrap cursor-pointer"
              >
                Continue Instead
              </button>
              <button
                type="button"
                onClick={onResetToIdle}
                className="h-8 px-2.5 rounded-lg text-xs font-medium text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] transition-colors whitespace-nowrap cursor-pointer"
              >
                Clear
              </button>
            </>
          )}
        </div>
      </div>

      {effectiveAdvanceMode && liveAnalysis && (
        <div className="grid grid-cols-2 text-xs font-mono tabular-nums">
          <div className="px-4 py-3 border-b border-r border-[#2B3139]">
            <span className="text-[11px] font-sans font-medium text-[#848E9C] block mb-0.5">
              Structure
            </span>
            <span className="font-semibold text-[#EAECEF]">
              {liveAnalysis.trend} → {liveAnalysis.formingTrend}
            </span>
          </div>
          <div className="px-4 py-3 border-b border-[#2B3139]">
            <span className="text-[11px] font-sans font-medium text-[#848E9C] block mb-0.5">
              Candidate Setup
            </span>
            <span className="font-semibold text-[#EAECEF]">
              {liveAnalysis.setupDirection} · {liveAnalysis.setupType}
            </span>
          </div>
          <div className="px-4 py-3 border-r border-[#2B3139]">
            <span className="text-[11px] font-sans font-medium text-[#848E9C] block mb-0.5">
              Pool Health
            </span>
            <span
              className={`font-semibold ${
                livePool?.meets70PctThreshold
                  ? livePool.targetDirection === 'BEARISH_DISTRIBUTION'
                    ? 'text-[#F6465D]'
                    : 'text-[#0ECB81]'
                  : 'text-[#F0B90B]'
              }`}
            >
              {(livePool?.absorptionPct ?? 0).toFixed(1)}%
            </span>
          </div>
          <div className="px-4 py-3">
            <span className="text-[11px] font-sans font-medium text-[#848E9C] block mb-0.5">
              Entry Level
            </span>
            <span className="font-semibold text-[#EAECEF]">
              {liveAnalysis.fibonacci ? `$${formatPrice(liveAnalysis.fibonacci.fib2361)}` : '—'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
