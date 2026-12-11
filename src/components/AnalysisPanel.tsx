import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type {
  MultiTimeframeResult,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
} from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';
import { formatTruePricePosition } from '../utils/strategyAlerts';

interface AnalysisPanelProps {
  symbol: string;
  analysis: SingleTimeframeAnalysis | null;
  mtf: MultiTimeframeResult | null;
  validationRecord: SignalValidationRecord | null;
  showFormingFib: boolean;
  onToggleFormingFib: () => void;
  tradeFlow: {
    takerBuyRatio: number;
    sampleTradeCount: number;
  } | null;
}

export function AnalysisPanel({
  analysis,
  mtf,
  validationRecord,
  showFormingFib,
  onToggleFormingFib,
  tradeFlow,
}: AnalysisPanelProps) {
  const [showValidationJson, setShowValidationJson] = useState(false);

  if (!analysis || !validationRecord) {
    return (
      <aside className="w-full xl:w-[344px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 p-4 bg-slate-50/70">
        <div className="space-y-3">
          <div className="h-5 w-32 bg-slate-200/70 rounded animate-pulse" />
          <div className="h-24 bg-slate-200/70 rounded-lg animate-pulse" />
          <div className="h-44 bg-slate-200/70 rounded-lg animate-pulse" />
        </div>
      </aside>
    );
  }

  const trendColor =
    analysis.trend === 'BULLISH'
      ? 'text-emerald-600'
      : analysis.trend === 'BEARISH'
      ? 'text-rose-600'
      : 'text-slate-600';

  const formingColor =
    analysis.formingTrend === 'BULLISH'
      ? 'text-emerald-600'
      : analysis.formingTrend === 'BEARISH'
      ? 'text-rose-600'
      : 'text-slate-600';

  const activeCh = analysis.mainChannel ?? analysis.secondaryChannel;

  return (
    <aside className="w-full xl:w-[344px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-200/80 bg-slate-50/50 flex flex-col xl:h-[560px] xl:overflow-y-auto divide-y divide-slate-200/80">
      {/* 1. Chart Structure & True Position */}
      <section className="p-3.5 space-y-1.5">
        <div className="flex items-center justify-between text-[11px] text-slate-500">
          <span className="font-semibold text-slate-800">Chart Structure</span>
          <span className="font-mono tabular-nums">
            {analysis.timeframe.toUpperCase()} · {analysis.candleCloseConfirmed ? 'Closed' : 'Live'}
          </span>
        </div>

        <div className="text-xs font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-600">
          <span>
            Main <strong className={trendColor}>{analysis.trend}</strong>
          </span>
          <span aria-hidden="true">→</span>
          <span>
            Forming <strong className={formingColor}>{analysis.formingTrend}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-slate-500 font-sans truncate">
            {mtf?.alignmentLabel ?? 'MTF Pending'}
          </span>
        </div>

        <div className="text-[11px] font-mono text-slate-700 truncate">
          {formatTruePricePosition(analysis)}
        </div>
      </section>

      {/* 2. Main Channel & Fibonacci Ladder */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-800">Main Channel &amp; Fib</h2>
          <span className="text-[11px] font-mono text-slate-500">
            {activeCh ? `${activeCh.direction} · ${activeCh.quality}` : 'No Channel'}
          </span>
        </div>

        {activeCh && (
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
            <div className="text-slate-500">Peak / Bottom</div>
            <div className="text-right font-mono text-slate-900">
              ${formatPrice(activeCh.channelSwingHigh)} / ${formatPrice(activeCh.channelSwingLow)}
            </div>
            <div className="text-slate-500">Touches</div>
            <div className="text-right font-mono text-slate-900">
              {activeCh.totalTouches} ({activeCh.upperTouches.length}U / {activeCh.lowerTouches.length}L) ·{' '}
              {Math.round(activeCh.containmentRatio * 100)}%
            </div>
          </div>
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
                    {isTrigger && (
                      <span className="ml-1.5 text-[10px] font-sans font-normal text-amber-600">
                        Zone
                      </span>
                    )}
                    {isZero && (
                      <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-400">
                        {isBearishPrev ? 'Bottom' : 'Peak'}
                      </span>
                    )}
                    {isHundred && (
                      <span className="ml-1.5 text-[10px] font-sans font-normal text-slate-400">
                        {isBearishPrev ? 'Peak' : 'Bottom'}
                      </span>
                    )}
                  </span>
                  <span>${formatPrice(lvl.price)}</span>
                </div>
              );
            })}
          </div>
        )}

        {/* Forming Channel Fib */}
        {analysis.formingFibonacci && analysis.secondaryChannel && (
          <div className="pt-2 border-t border-slate-200/80 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-cyan-700">
                Forming Fib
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
                        {isTrigger && (
                          <span className="ml-1 text-[10px] font-sans font-normal text-cyan-600">
                            Break
                          </span>
                        )}
                        {isZero && (
                          <span className="ml-1 text-[10px] font-sans font-normal text-slate-400">
                            {isBearishForming ? 'Bot' : 'Peak'}
                          </span>
                        )}
                        {isHundred && (
                          <span className="ml-1 text-[10px] font-sans font-normal text-slate-400">
                            {isBearishForming ? 'Peak' : 'Bot'}
                          </span>
                        )}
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

      {/* 3. Live Volume & Order Flow */}
      <section className="p-3.5 space-y-1.5">
        <h2 className="text-xs font-semibold text-slate-800">Volume &amp; XXX</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
          <div className="text-slate-500">Candle Volume</div>
          <div className="text-right font-mono text-slate-900">
            {analysis.volume.buyingConfirmed
              ? 'Buy Confirmed'
              : analysis.volume.sellingConfirmed
              ? 'Sell Confirmed'
              : `${analysis.volume.volumeRatioVsAvg.toFixed(1)}x Avg`}
          </div>
          <div className="text-slate-500">XXX Status</div>
          <div className="text-right font-mono text-slate-900">
            {analysis.xxx.status.replace(/_/g, ' ')}
          </div>
          {tradeFlow && (
            <>
              <div className="text-slate-500">Order Flow</div>
              <div className="text-right font-mono text-slate-900">
                <span className="text-emerald-600">
                  {Math.round(tradeFlow.takerBuyRatio * 100)}%B
                </span>
                {' / '}
                <span className="text-rose-600">
                  {Math.round((1 - tradeFlow.takerBuyRatio) * 100)}%S
                </span>
              </div>
            </>
          )}
        </div>
      </section>

      {/* 4. Validation Record */}
      <section className="p-3.5">
        <button
          type="button"
          onClick={() => setShowValidationJson((v) => !v)}
          className="w-full flex items-center justify-between text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <span>Validation Record</span>
          {showValidationJson ? (
            <ChevronDown className="w-4 h-4" />
          ) : (
            <ChevronRight className="w-4 h-4" />
          )}
        </button>

        {showValidationJson && (
          <div className="mt-2.5 space-y-1 text-[11px] font-mono tabular-nums recessed-well rounded-lg p-2.5 text-slate-700">
            <div>
              {validationRecord.coin} ({validationRecord.exchange}) ·{' '}
              {validationRecord.timeframe.toUpperCase()}
            </div>
            <div>
              Bounds: {formatPrice(validationRecord.detectedChannelBoundaries.upperCurrent)} /{' '}
              {formatPrice(validationRecord.detectedChannelBoundaries.lowerCurrent)}
            </div>
            <div>
              Touches: {validationRecord.touchCount} · {validationRecord.channelQuality}
            </div>
            <div>
              Fib 0 / 23.61 / 100: {formatPrice(validationRecord.fib0)} /{' '}
              {formatPrice(validationRecord.fib2361)} / {formatPrice(validationRecord.fib100)}
            </div>
            <div>
              {validationRecord.signalStatus} · {formatTimestampUTC(validationRecord.dataTimestamp)}
            </div>
          </div>
        )}
      </section>
    </aside>
  );
}
