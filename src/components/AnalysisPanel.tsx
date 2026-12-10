import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  AIExplanationResponse,
  FibOrientationMode,
  MultiTimeframeResult,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
} from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface AnalysisPanelProps {
  symbol: string;
  analysis: SingleTimeframeAnalysis | null;
  mtf: MultiTimeframeResult | null;
  validationRecord: SignalValidationRecord | null;
  aiExplanation: AIExplanationResponse | null;
  aiError: string | null;
  isGeneratingAI: boolean;
  onRetryAI: () => void;
  fibOrientation: FibOrientationMode;
  onChangeFibOrientation: (mode: FibOrientationMode) => void;
  showFormingFib: boolean;
  onToggleFormingFib: () => void;
  tradeFlow: {
    takerBuyRatio: number;
    sampleTradeCount: number;
  } | null;
}

export function AnalysisPanel({
  symbol,
  analysis,
  mtf,
  validationRecord,
  aiExplanation,
  aiError,
  isGeneratingAI,
  onRetryAI,
  fibOrientation,
  onChangeFibOrientation,
  showFormingFib,
  onToggleFormingFib,
  tradeFlow,
}: AnalysisPanelProps) {
  const [showValidationJson, setShowValidationJson] = useState(false);

  if (!analysis || !validationRecord) {
    return (
      <aside className="w-full xl:w-[376px] shrink-0 border-t xl:border-t-0 xl:border-l border-white/[0.06] p-4 bg-[#0B0F18]/50">
        <div className="space-y-3">
          <div className="h-6 w-36 bg-white/[0.04] rounded-lg animate-pulse" />
          <div className="h-24 bg-white/[0.04] rounded-lg animate-pulse" />
          <div className="h-44 bg-white/[0.04] rounded-lg animate-pulse" />
        </div>
      </aside>
    );
  }

  const statusColor =
    validationRecord.signalStatus === 'CONFIRMED'
      ? 'text-emerald-400'
      : validationRecord.signalStatus === 'FORMING'
      ? 'text-amber-300'
      : validationRecord.signalStatus === 'INVALIDATED'
      ? 'text-rose-400'
      : 'text-slate-400';

  const trendColor =
    analysis.trend === 'BULLISH'
      ? 'text-emerald-400'
      : analysis.trend === 'BEARISH'
      ? 'text-rose-400'
      : 'text-slate-300';

  const activeCh = analysis.mainChannel ?? analysis.secondaryChannel;

  return (
    <aside className="w-full xl:w-[376px] shrink-0 border-t xl:border-t-0 xl:border-l border-white/[0.06] bg-[#0B0F18]/60 flex flex-col xl:h-[560px] xl:overflow-y-auto divide-y divide-white/[0.06]">
      {/* 1. Verdict */}
      <section className="p-4 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-400">
          <span className="font-medium text-slate-300">Signal Verdict</span>
          <span className="font-mono tabular-nums">
            {analysis.candleCloseConfirmed ? 'Confirmed Close' : 'Live Forming'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <div className={`text-lg font-display font-bold tracking-tight ${statusColor}`}>
            {validationRecord.signalStatus}
            {validationRecord.setupDirection !== 'NONE' && (
              <span className="ml-2 text-xs font-mono font-semibold text-slate-200">
                {validationRecord.setupDirection} · {validationRecord.setupType}
              </span>
            )}
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-slate-400">
            {analysis.timeframe.toUpperCase()}
          </div>
        </div>

        <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Prev <strong className={trendColor}>{analysis.trend}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>Forming {analysis.formingTrend}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{mtf?.alignmentLabel ?? 'Pending MTF'}</span>
        </div>

        {validationRecord.invalidationWarning && (
          <div className="mt-2 p-2.5 bg-rose-950/35 border border-rose-500/30 rounded-lg text-xs text-rose-200 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{validationRecord.invalidationWarning}</span>
          </div>
        )}
      </section>

      {/* 2. 23.61% Zone & AI Summary */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-300">Strategy Brief</h2>
          <button
            type="button"
            onClick={onRetryAI}
            disabled={isGeneratingAI}
            className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${isGeneratingAI ? 'animate-spin' : ''}`} />
            {isGeneratingAI ? 'Updating...' : 'Refresh AI'}
          </button>
        </div>

        {analysis.fibonacci && (
          <div className="recessed-well rounded-lg p-3 space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-amber-300 font-semibold">23.61% Zone</span>
              <span className="text-amber-200 font-medium">
                ${formatPrice(analysis.fibonacci.fib2361ZoneLow)} – ${formatPrice(analysis.fibonacci.fib2361ZoneHigh)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span>Center Trigger</span>
              <span className="text-slate-200">
                ${formatPrice(analysis.fibonacci.fib2361)} ·{' '}
                {analysis.fibonacci.in2361Zone
                  ? 'In Zone'
                  : analysis.fibonacci.crossed2361Upward
                  ? 'Crossed Up'
                  : analysis.fibonacci.crossed2361Downward
                  ? 'Crossed Down'
                  : 'Watching'}
              </span>
            </div>
          </div>
        )}

        {isGeneratingAI && !aiExplanation ? (
          <div className="space-y-1.5 pt-0.5">
            <div className="h-3.5 bg-white/[0.04] rounded animate-pulse w-full" />
            <div className="h-3.5 bg-white/[0.04] rounded animate-pulse w-5/6" />
          </div>
        ) : aiError ? (
          <div className="text-xs text-amber-300/90 bg-amber-950/20 border border-amber-500/25 rounded-lg p-2.5">
            {aiError}
          </div>
        ) : aiExplanation ? (
          <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
            <p>{aiExplanation.narrative}</p>
            {aiExplanation.conditionsToWatch.length > 0 && (
              <ul className="space-y-1 text-[11px] text-slate-400 list-disc pl-4">
                {aiExplanation.conditionsToWatch.map((cond, idx) => (
                  <li key={idx}>{cond}</li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <p className="text-xs text-slate-500">Click Analyze for AI narrative.</p>
        )}
      </section>

      {/* 3. Old Main Channel & Fibonacci */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-300">Old Main Channel & Fib</h2>
          <select
            value={fibOrientation}
            onChange={(e) => onChangeFibOrientation(e.target.value as FibOrientationMode)}
            aria-label="Fibonacci orientation"
            className="recessed-well text-[11px] text-slate-300 rounded-md px-2 py-1 focus:outline-none focus:border-sky-500/60 cursor-pointer"
          >
            <option value="USER_SPEC_6C">BLACKMONEY</option>
            <option value="CONTINUATION_SWING">Inverted</option>
          </select>
        </div>

        {activeCh ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
            <div className="text-slate-400">Channel</div>
            <div className="text-right font-mono text-slate-200">
              {activeCh.direction} · {activeCh.quality}
            </div>
            <div className="text-slate-400">Peak / Bottom</div>
            <div className="text-right font-mono text-slate-200">
              ${formatPrice(activeCh.channelSwingHigh)} / ${formatPrice(activeCh.channelSwingLow)}
            </div>
            <div className="text-slate-400">Touches</div>
            <div className="text-right font-mono text-slate-200">
              {activeCh.totalTouches} ({activeCh.upperTouches.length}U / {activeCh.lowerTouches.length}L) · {Math.round(activeCh.containmentRatio * 100)}%
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">No previous channel found.</p>
        )}

        {analysis.fibonacci && (
          <div className="pt-2 border-t border-white/[0.05] space-y-1 text-xs font-mono tabular-nums">
            {analysis.fibonacci.levels.map((lvl) => {
              const isTrigger = lvl.label === '23.61%';
              const isZero = lvl.label === '0%';
              const isHundred = lvl.label === '100%';
              const isBearishPrev = analysis.fibonacci?.channelDirection === 'BEARISH';
              return (
                <div
                  key={lvl.label}
                  className={`flex items-center justify-between py-0.5 ${
                    isTrigger
                      ? 'text-amber-300 font-semibold'
                      : isZero
                      ? 'text-sky-400 font-semibold'
                      : isHundred
                      ? 'text-purple-400 font-semibold'
                      : 'text-slate-400'
                  }`}
                >
                  <span>
                    {lvl.label}
                    {isTrigger && <span className="ml-1.5 text-[10px] font-sans font-normal text-amber-400/80">Zone</span>}
                    {isZero && <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-500">{isBearishPrev ? 'Bottom' : 'Peak'}</span>}
                    {isHundred && <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-500">{isBearishPrev ? 'Peak' : 'Bottom'}</span>}
                  </span>
                  <span>${formatPrice(lvl.price)}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Double Fib: Optional Forming Channel Fib for Multi-Targets on Breakdown/Breakout */}
        {analysis.formingFibonacci && analysis.secondaryChannel && (
          <div className="pt-2.5 mt-1 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-cyan-300">
                Forming Channel Fib
                <span className="ml-1.5 text-[10px] font-mono font-normal text-slate-400">
                  {analysis.secondaryChannel.direction}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleFormingFib}
                className={`px-2 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-all ${
                  showFormingFib
                    ? 'tactile-key text-cyan-200 border border-cyan-400/35'
                    : 'recessed-well text-slate-500 hover:text-slate-300'
                }`}
              >
                {showFormingFib ? 'On Chart' : 'Hidden'}
              </button>
            </div>

            {showFormingFib && (
              <div className="recessed-well rounded-lg p-2.5 space-y-1 text-[11px] font-mono tabular-nums">
                {analysis.formingFibonacci.levels.map((lvl) => {
                  const isTrigger = lvl.label === '23.61%';
                  const isZero = lvl.label === '0%';
                  const isHundred = lvl.label === '100%';
                  const isBearishForming = analysis.formingFibonacci?.channelDirection === 'BEARISH';
                  return (
                    <div
                      key={lvl.label}
                      className={`flex items-center justify-between ${
                        isTrigger
                          ? 'text-cyan-300 font-semibold'
                          : isZero || isHundred
                          ? 'text-sky-300'
                          : 'text-slate-400'
                      }`}
                    >
                      <span>
                        F {lvl.label}
                        {isTrigger && <span className="ml-1 text-[10px] font-sans font-normal text-cyan-400/80">Break</span>}
                        {isZero && <span className="ml-1 text-[10px] font-sans font-normal text-slate-500">{isBearishForming ? 'Bot' : 'Peak'}</span>}
                        {isHundred && <span className="ml-1 text-[10px] font-sans font-normal text-slate-500">{isBearishForming ? 'Peak' : 'Bot'}</span>}
                      </span>
                      <span>${formatPrice(lvl.price)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 4. Execution Reference Levels (Analysis Only) */}
      <section className="p-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <h2 className="font-semibold text-slate-300">Reference Levels</h2>
          <span className="text-[11px] text-slate-500">Analysis Only</span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
          <div className="text-slate-400">Setup</div>
          <div className="text-right font-mono text-slate-200">
            {analysis.setupDirection !== 'NONE'
              ? `${analysis.setupDirection} ${analysis.setupType}`
              : 'None'}
          </div>
          <div className="text-slate-400">23.61% Reference</div>
          <div className="text-right font-mono text-sky-400">
            {analysis.potentialEntry ? `$${formatPrice(analysis.potentialEntry)}` : '—'}
          </div>
          <div className="text-slate-400">Target</div>
          <div className="text-right font-mono text-emerald-400">
            {analysis.primaryTarget ? `$${formatPrice(analysis.primaryTarget)}` : '—'}
          </div>
          <div className="text-slate-400">Stop-Loss</div>
          <div className="text-right font-mono text-rose-400">
            {analysis.suggestedStopLoss ? `$${formatPrice(analysis.suggestedStopLoss)}` : '—'}
          </div>
          <div className="text-slate-400">Volume</div>
          <div className="text-right font-mono text-slate-300">
            {analysis.volume.buyingConfirmed
              ? 'Buy Confirmed'
              : analysis.volume.sellingConfirmed
              ? 'Sell Confirmed'
              : `${analysis.volume.volumeRatioVsAvg.toFixed(1)}x Avg`}
          </div>
          <div className="text-slate-400">XXX Status</div>
          <div className="text-right font-mono text-slate-300">
            {analysis.xxx.status.replace(/_/g, ' ')}
          </div>
          {tradeFlow && (
            <>
              <div className="text-slate-400">Order Flow</div>
              <div className="text-right font-mono text-slate-300">
                <span className="text-emerald-400">{Math.round(tradeFlow.takerBuyRatio * 100)}%B</span>
                {' / '}
                <span className="text-rose-400">{Math.round((1 - tradeFlow.takerBuyRatio) * 100)}%S</span>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 5. Validation Record Disclosure */}
      <section className="p-4">
        <button
          type="button"
          onClick={() => setShowValidationJson((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          <span>Validation Record</span>
          {showValidationJson ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {showValidationJson && (
          <div className="mt-3 space-y-1 text-[11px] font-mono tabular-nums recessed-well rounded-lg p-3 text-slate-300">
            <div>Coin: {validationRecord.coin} ({validationRecord.exchange})</div>
            <div>TF: {validationRecord.timeframe.toUpperCase()} · {validationRecord.trendDirection}</div>
            <div>
              Bounds: {formatPrice(validationRecord.detectedChannelBoundaries.upperCurrent)} /{' '}
              {formatPrice(validationRecord.detectedChannelBoundaries.lowerCurrent)}
            </div>
            <div>Touches: {validationRecord.touchCount} · {validationRecord.channelQuality}</div>
            <div>Fib 0 / 23.61 / 100: {formatPrice(validationRecord.fib0)} / {formatPrice(validationRecord.fib2361)} / {formatPrice(validationRecord.fib100)}</div>
            <div>Status: {validationRecord.signalStatus} · {formatTimestampUTC(validationRecord.dataTimestamp)}</div>
          </div>
        )}
      </section>
    </aside>
  );
}
