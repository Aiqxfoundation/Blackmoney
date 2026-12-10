import { useState } from 'react';
import { AlertTriangle, ChevronDown, ChevronRight, RefreshCw } from 'lucide-react';
import type {
  AIExplanationResponse,
  FibOrientationMode,
  MultiTimeframeResult,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
  VolumePoolComparison,
} from '../types/market';
import { formatCompactNumber, formatPrice, formatTimestampUTC } from '../utils/formatters';

interface AnalysisPanelProps {
  symbol: string;
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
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
  volumePoolOverride,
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
      <aside className="w-full xl:w-[376px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 p-4 bg-slate-50/70">
        <div className="space-y-3">
          <div className="h-6 w-36 bg-slate-200/70 rounded-lg animate-pulse" />
          <div className="h-24 bg-slate-200/70 rounded-lg animate-pulse" />
          <div className="h-44 bg-slate-200/70 rounded-lg animate-pulse" />
        </div>
      </aside>
    );
  }

  const statusColor =
    validationRecord.signalStatus === 'CONFIRMED'
      ? 'text-emerald-600'
      : validationRecord.signalStatus === 'FORMING'
      ? 'text-amber-600'
      : validationRecord.signalStatus === 'INVALIDATED'
      ? 'text-rose-600'
      : 'text-slate-500';

  const trendColor =
    analysis.trend === 'BULLISH'
      ? 'text-emerald-600'
      : analysis.trend === 'BEARISH'
      ? 'text-rose-600'
      : 'text-slate-600';

  const activeCh = analysis.mainChannel ?? analysis.secondaryChannel;
  const pool = volumePoolOverride ?? analysis.volumePool;

  return (
    <aside className="w-full xl:w-[376px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 bg-slate-50/60 flex flex-col xl:h-[560px] xl:overflow-y-auto divide-y divide-slate-200/80">
      {/* 1. Verdict */}
      <section className="p-4 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-medium text-slate-700">Signal Verdict</span>
          <span className="font-mono tabular-nums">
            {analysis.candleCloseConfirmed ? 'Confirmed Close' : 'Live Forming'}
          </span>
        </div>

        <div className="flex items-baseline justify-between gap-3">
          <div className={`text-lg font-display font-bold tracking-tight ${statusColor}`}>
            {validationRecord.signalStatus}
            {validationRecord.setupDirection !== 'NONE' && (
              <span className="ml-2 text-xs font-mono font-semibold text-slate-800">
                {validationRecord.setupDirection} · {validationRecord.setupType}
              </span>
            )}
          </div>
          <div className="text-right font-mono tabular-nums text-xs text-slate-500">
            {analysis.timeframe.toUpperCase()}
          </div>
        </div>

        <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span>
            Prev <strong className={trendColor}>{analysis.trend}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>Forming {analysis.formingTrend}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{mtf?.alignmentLabel ?? 'Pending MTF'}</span>
        </div>

        {validationRecord.invalidationWarning && (
          <div className="mt-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{validationRecord.invalidationWarning}</span>
          </div>
        )}
      </section>

      {/* 2. 23.61% Zone & AI Summary */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-800">Strategy Brief</h2>
          <button
            type="button"
            onClick={onRetryAI}
            disabled={isGeneratingAI}
            className="text-[11px] text-sky-600 hover:text-sky-700 font-medium flex items-center gap-1 cursor-pointer disabled:opacity-40 whitespace-nowrap"
          >
            <RefreshCw className={`w-3 h-3 ${isGeneratingAI ? 'animate-spin' : ''}`} />
            {isGeneratingAI ? 'Updating...' : 'Refresh AI'}
          </button>
        </div>

        {analysis.fibonacci && (
          <div className="recessed-well rounded-lg p-3 space-y-1.5 text-xs font-mono tabular-nums">
            <div className="flex items-center justify-between">
              <span className="text-amber-700 font-semibold">23.61% Zone</span>
              <span className="text-amber-800 font-medium">
                ${formatPrice(analysis.fibonacci.fib2361ZoneLow)} – ${formatPrice(analysis.fibonacci.fib2361ZoneHigh)}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Center Trigger</span>
              <span className="text-slate-800 font-medium">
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
            <div className="h-3.5 bg-slate-200/80 rounded animate-pulse w-full" />
            <div className="h-3.5 bg-slate-200/80 rounded animate-pulse w-5/6" />
          </div>
        ) : aiError ? (
          <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
            {aiError}
          </div>
        ) : aiExplanation ? (
          <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <p>{aiExplanation.narrative}</p>
            {aiExplanation.conditionsToWatch.length > 0 && (
              <ul className="space-y-1 text-[11px] text-slate-600 list-disc pl-4">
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

      {/* 2b. Supply & Liquidity Pool Math */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-800">Supply & Liquidity Pool</h2>
          <span
            className={`text-[11px] font-mono font-semibold tabular-nums ${
              pool.healthStatus === 'STRONG_HEALTH'
                ? 'text-emerald-600'
                : pool.healthStatus === 'BUILDING'
                ? 'text-amber-600'
                : pool.healthStatus === 'EARLY'
                ? 'text-sky-600'
                : 'text-slate-500'
            }`}
          >
            {pool.absorptionPct.toFixed(1)}% ·{' '}
            {pool.meets70PctThreshold ? '≥ 70% Met' : '70% Target'}
          </span>
        </div>

        <div className="recessed-well rounded-lg p-3 space-y-2">
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
            <div className="text-slate-500">Candles (Main / Form)</div>
            <div className="text-right font-mono font-medium text-slate-900">
              {pool.mainPool
                ? `${pool.mainPool.candleCount} (${pool.mainPool.greenCandleCount}G/${pool.mainPool.redCandleCount}R)`
                : '—'}{' '}
              /{' '}
              {pool.formingPool
                ? `${pool.formingPool.candleCount} (${pool.formingPool.greenCandleCount}G/${pool.formingPool.redCandleCount}R)`
                : '—'}
            </div>

            <div className="text-slate-500">
              {pool.usedRawFallback
                ? pool.mainPool?.channelDirection === 'BEARISH'
                  ? 'Main Supply (Sell)'
                  : 'Main Demand (Buy)'
                : pool.mainPool?.channelDirection === 'BEARISH'
                ? 'Main Final Net Sell'
                : pool.mainPool?.channelDirection === 'BULLISH'
                ? 'Main Final Net Buy'
                : 'Main Final Net'}
            </div>
            <div className="text-right font-mono font-semibold text-slate-900">
              {pool.mainPool ? formatCompactNumber(pool.targetBaseVolume) : '—'}
            </div>

            <div className="text-slate-500">
              {pool.formingPool
                ? pool.formingPool.netSignedVolume > 0
                  ? 'Forming Net Buy'
                  : pool.formingPool.netSignedVolume < 0
                  ? 'Forming Net Sell'
                  : 'Forming Net'
                : 'Forming Net'}
            </div>
            <div className="text-right font-mono font-semibold text-slate-900">
              {pool.formingPool
                ? formatCompactNumber(Math.abs(pool.formingPool.netSignedVolume))
                : '—'}
            </div>

            <div className="text-slate-500">
              {pool.mainPool?.channelDirection === 'BEARISH'
                ? 'vs Main (Net Buy)'
                : pool.mainPool?.channelDirection === 'BULLISH'
                ? 'vs Main (Net Sell)'
                : 'vs Main'}
            </div>
            <div className="text-right font-mono font-semibold text-slate-900">
              {pool.formingPool
                ? `${formatCompactNumber(pool.formingNetCounterVolume)} (${pool.absorptionPct.toFixed(1)}%)`
                : '—'}
            </div>

            <div className="text-slate-500">Pool Health</div>
            <div
              className={`text-right font-mono font-medium ${
                pool.meets70PctThreshold ? 'text-emerald-700' : 'text-slate-800'
              }`}
            >
              {pool.healthLabel}
            </div>
          </div>

          <div className="relative h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 ${
                pool.meets70PctThreshold
                  ? 'bg-emerald-500'
                  : pool.healthStatus === 'BUILDING'
                  ? 'bg-amber-500'
                  : 'bg-sky-500'
              }`}
              style={{ width: `${Math.max(0, Math.min(100, pool.absorptionPct))}%` }}
            />
            <div
              className="absolute top-0 bottom-0 w-0.5 bg-slate-900/75"
              style={{ left: '70%' }}
              title="70% Threshold"
            />
          </div>
        </div>
      </section>

      {/* 3. Old Main Channel & Fibonacci */}
      <section className="p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-800">Old Main Channel & Fib</h2>
          <select
            value={fibOrientation}
            onChange={(e) => onChangeFibOrientation(e.target.value as FibOrientationMode)}
            aria-label="Fibonacci orientation"
            className="recessed-well text-[11px] text-slate-800 rounded-md px-2 py-1 focus:outline-none focus:border-sky-500 cursor-pointer"
          >
            <option value="USER_SPEC_6C">BLACKMONEY</option>
            <option value="CONTINUATION_SWING">Inverted</option>
          </select>
        </div>

        {activeCh ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
            <div className="text-slate-500">Channel</div>
            <div className="text-right font-mono text-slate-900">
              {activeCh.direction} · {activeCh.quality}
            </div>
            <div className="text-slate-500">Peak / Bottom</div>
            <div className="text-right font-mono text-slate-900">
              ${formatPrice(activeCh.channelSwingHigh)} / ${formatPrice(activeCh.channelSwingLow)}
            </div>
            <div className="text-slate-500">Touches</div>
            <div className="text-right font-mono text-slate-900">
              {activeCh.totalTouches} ({activeCh.upperTouches.length}U / {activeCh.lowerTouches.length}L) · {Math.round(activeCh.containmentRatio * 100)}%
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">No previous channel found.</p>
        )}

        {analysis.fibonacci && (
          <div className="pt-2 border-t border-slate-200/80 space-y-1 text-xs font-mono tabular-nums">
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
                      ? 'text-amber-700 font-semibold'
                      : isZero
                      ? 'text-sky-600 font-semibold'
                      : isHundred
                      ? 'text-purple-600 font-semibold'
                      : 'text-slate-500'
                  }`}
                >
                  <span>
                    {lvl.label}
                    {isTrigger && <span className="ml-1.5 text-[10px] font-sans font-normal text-amber-600">Zone</span>}
                    {isZero && <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-400">{isBearishPrev ? 'Bottom' : 'Peak'}</span>}
                    {isHundred && <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-400">{isBearishPrev ? 'Peak' : 'Bottom'}</span>}
                  </span>
                  <span>${formatPrice(lvl.price)}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Double Fib: Optional Forming Channel Fib for Multi-Targets on Breakdown/Breakout */}
        {analysis.formingFibonacci && analysis.secondaryChannel && (
          <div className="pt-2.5 mt-1 border-t border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-cyan-700">
                Forming Channel Fib
                <span className="ml-1.5 text-[10px] font-mono font-normal text-slate-500">
                  {analysis.secondaryChannel.direction}
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleFormingFib}
                className={`px-2 py-0.5 text-[10px] font-mono rounded cursor-pointer transition-all ${
                  showFormingFib
                    ? 'tactile-key text-cyan-700 border-cyan-500/40 bg-cyan-50/70'
                    : 'recessed-well text-slate-500 hover:text-slate-800'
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
                          ? 'text-cyan-700 font-semibold'
                          : isZero || isHundred
                          ? 'text-sky-700 font-medium'
                          : 'text-slate-500'
                      }`}
                    >
                      <span>
                        F {lvl.label}
                        {isTrigger && <span className="ml-1 text-[10px] font-sans font-normal text-cyan-600">Break</span>}
                        {isZero && <span className="ml-1 text-[10px] font-sans font-normal text-slate-400">{isBearishForming ? 'Bot' : 'Peak'}</span>}
                        {isHundred && <span className="ml-1 text-[10px] font-sans font-normal text-slate-400">{isBearishForming ? 'Peak' : 'Bot'}</span>}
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
          <h2 className="font-semibold text-slate-800">Reference Levels</h2>
          <span className="text-[11px] text-slate-400">Analysis Only</span>
        </div>

        <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs tabular-nums">
          <div className="text-slate-500">Setup</div>
          <div className="text-right font-mono text-slate-900">
            {analysis.setupDirection !== 'NONE'
              ? `${analysis.setupDirection} ${analysis.setupType}`
              : 'None'}
          </div>
          <div className="text-slate-500">23.61% Reference</div>
          <div className="text-right font-mono text-sky-600 font-medium">
            {analysis.potentialEntry ? `$${formatPrice(analysis.potentialEntry)}` : '—'}
          </div>
          <div className="text-slate-500">Target</div>
          <div className="text-right font-mono text-emerald-600 font-medium">
            {analysis.primaryTarget ? `$${formatPrice(analysis.primaryTarget)}` : '—'}
          </div>
          <div className="text-slate-500">Stop-Loss</div>
          <div className="text-right font-mono text-rose-600 font-medium">
            {analysis.suggestedStopLoss ? `$${formatPrice(analysis.suggestedStopLoss)}` : '—'}
          </div>
          <div className="text-slate-500">Volume</div>
          <div className="text-right font-mono text-slate-800">
            {analysis.volume.buyingConfirmed
              ? 'Buy Confirmed'
              : analysis.volume.sellingConfirmed
              ? 'Sell Confirmed'
              : `${analysis.volume.volumeRatioVsAvg.toFixed(1)}x Avg`}
          </div>
          <div className="text-slate-500">XXX Status</div>
          <div className="text-right font-mono text-slate-800">
            {analysis.xxx.status.replace(/_/g, ' ')}
          </div>
          {tradeFlow && (
            <>
              <div className="text-slate-500">Order Flow</div>
              <div className="text-right font-mono text-slate-800">
                <span className="text-emerald-600">{Math.round(tradeFlow.takerBuyRatio * 100)}%B</span>
                {' / '}
                <span className="text-rose-600">{Math.round((1 - tradeFlow.takerBuyRatio) * 100)}%S</span>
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
          className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <span>Validation Record</span>
          {showValidationJson ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </button>

        {showValidationJson && (
          <div className="mt-3 space-y-1 text-[11px] font-mono tabular-nums recessed-well rounded-lg p-3 text-slate-700">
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
