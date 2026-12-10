import { useState } from 'react';
import { ArrowUpRight, Compass, RefreshCw } from 'lucide-react';
import {
  ALL_TIMEFRAMES,
  type GlobalMarketSummary,
  type TimeframeConditionSummary,
} from '../engines/MarketSummaryEngine';
import type { Timeframe } from '../types/market';
import { formatCompactNumber, formatPrice, formatTimestampUTC } from '../utils/formatters';

interface MarketSummaryBoxProps {
  summary: GlobalMarketSummary;
  activeChartTimeframe: Timeframe;
  onSelectChartTimeframe: (tf: Timeframe) => void;
  onRefreshAllTimeframes: () => void;
  isRefreshingAll: boolean;
  lastSyncedAt: number | null;
}

type InspectorTab = Timeframe | 'ALL';

function statusTextColor(status?: string): string {
  if (status === 'CONFIRMED') return 'text-emerald-700';
  if (status === 'FORMING') return 'text-amber-700';
  if (status === 'INVALIDATED') return 'text-rose-700';
  return 'text-slate-500';
}

function directionTextColor(dir?: string): string {
  if (dir === 'BULLISH' || dir === 'LONG') return 'text-emerald-700';
  if (dir === 'BEARISH' || dir === 'SHORT') return 'text-rose-700';
  if (dir === 'MIXED') return 'text-amber-700';
  return 'text-slate-600';
}

export function MarketSummaryBox({
  summary,
  activeChartTimeframe,
  onSelectChartTimeframe,
  onRefreshAllTimeframes,
  isRefreshingAll,
  lastSyncedAt,
}: MarketSummaryBoxProps) {
  const [selectedTab, setSelectedTab] = useState<InspectorTab>('ALL');

  const decisionColor =
    summary.actionBias === 'LONG'
      ? 'text-emerald-700'
      : summary.actionBias === 'SHORT'
      ? 'text-rose-700'
      : 'text-amber-700';

  const selectedCondition: TimeframeConditionSummary | null =
    selectedTab === 'ALL' ? null : summary.conditionsByTimeframe[selectedTab];

  return (
    <section
      aria-label="Overall Market Summary and Timeframe Conditions"
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/90"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-sky-600 shrink-0" />
            <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 truncate">
              Overall Summary &amp; Final Decision
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 truncate">
            {summary.baseAsset}/USDT · {summary.loadedCount}/{summary.totalTimeframes} Timeframes
            Analyzed
            {summary.currentPrice > 0 ? ` · Price $${formatPrice(summary.currentPrice)}` : ''}
            {lastSyncedAt ? ` · Updated ${formatTimestampUTC(lastSyncedAt)}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onRefreshAllTimeframes}
          disabled={isRefreshingAll}
          title="Re-scan all 6 timeframes (1D, 4H, 1H, 15M, 5M, 1M)"
          className="tactile-key px-3 py-1.5 text-[11px] font-semibold text-slate-800 rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 flex items-center gap-1.5"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-sky-600 ${isRefreshingAll ? 'animate-spin' : ''}`}
          />
          <span>{isRefreshingAll ? 'Scanning 6 TFs...' : 'Refresh All 6 TFs'}</span>
        </button>
      </div>

      {/* Part 1: Total Summary & Final Decision */}
      <div className="divide-y divide-slate-200/80">
        {/* Decision Banner Row */}
        <div className="px-4 sm:px-5 py-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1 max-w-3xl">
            <div className="flex flex-wrap items-baseline gap-2.5">
              <span className={`text-sm sm:text-base font-display font-bold ${decisionColor}`}>
                Final Decision: {summary.actionBias}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-900">
                {summary.overallVerdict}
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                HTF <strong className={directionTextColor(summary.htfBias)}>{summary.htfBias}</strong>{' '}
                ({summary.htfBiasSummary})
              </span>
              <span aria-hidden="true">/</span>
              <span>
                LTF <strong className={directionTextColor(summary.ltfBias)}>{summary.ltfBias}</strong>{' '}
                ({summary.ltfBiasSummary})
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-2 text-xs font-mono tabular-nums shrink-0">
            <div>
              <div className="text-[11px] font-sans text-slate-500">Decision Level</div>
              <div className="font-semibold text-slate-900">{summary.keyDecisionLevel}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">Upside Focus</div>
              <div className="font-semibold text-emerald-700">{summary.upsideFocusLevel}</div>
            </div>
            <div>
              <div className="text-[11px] font-sans text-slate-500">Risk / Stop</div>
              <div className="font-semibold text-rose-700">{summary.downsideRiskLevel}</div>
            </div>
          </div>
        </div>

        {/* 4-Pillar Data Summary Strip (Channels, Fibs, Volume Pools, Golden & XXX) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-slate-200/80">
          <div className="px-4 sm:px-5 py-3 space-y-1">
            <div className="text-[11px] font-semibold text-slate-700">Channels Structure</div>
            <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
              {summary.channelsOverview}
            </p>
          </div>
          <div className="px-4 sm:px-5 py-3 space-y-1">
            <div className="text-[11px] font-semibold text-slate-700">Fibonacci &amp; 23.61%</div>
            <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
              {summary.fibOverview}
            </p>
          </div>
          <div className="px-4 sm:px-5 py-3 space-y-1">
            <div className="text-[11px] font-semibold text-slate-700">Volume Pools (70% Rule)</div>
            <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
              {summary.volumeOverview}
            </p>
          </div>
          <div className="px-4 sm:px-5 py-3 space-y-1">
            <div className="text-[11px] font-semibold text-slate-700">Golden High-Vol &amp; XXX</div>
            <p className="text-xs text-slate-600 leading-relaxed tabular-nums">
              {summary.goldenAndXxxOverview}
            </p>
          </div>
        </div>

        {/* Final Thinking Narrative */}
        <div className="px-4 sm:px-5 py-3.5 bg-slate-50/40">
          <div className="text-[11px] font-semibold text-slate-700 mb-1">
            Final Thinking (Based on All Gathered Live Data)
          </div>
          <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed tabular-nums">
            {summary.finalThinkingNarrative}
          </p>
        </div>
      </div>

      {/* Part 2: Click-to-Read Every Timeframe Condition */}
      <div className="divide-y divide-slate-200/80">
        {/* Timeframe Selector Strip */}
        <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-slate-800">
            Click Any Timeframe to Read Full Condition
          </div>

          <div className="flex flex-wrap items-center gap-1 recessed-well p-1 rounded-lg">
            {ALL_TIMEFRAMES.map((tf) => {
              const cond = summary.conditionsByTimeframe[tf];
              const a = cond.analysis;
              const isSelected = selectedTab === tf;
              return (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setSelectedTab(tf)}
                  className={`px-2.5 py-1 text-[11px] font-mono rounded-md cursor-pointer transition-all whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    isSelected
                      ? 'tactile-key text-slate-900 font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>{tf.toUpperCase()}</span>
                  {a && (
                    <span className={directionTextColor(a.trend)}>
                      {a.trend === 'BULLISH' ? '↑' : a.trend === 'BEARISH' ? '↓' : '→'}
                    </span>
                  )}
                  {a && (
                    <span className={`text-[10px] ${statusTextColor(a.signalStatus)}`}>
                      {a.signalStatus === 'CONFIRMED'
                        ? 'OK'
                        : a.signalStatus === 'FORMING'
                        ? 'FRM'
                        : a.signalStatus === 'INVALIDATED'
                        ? 'INV'
                        : '—'}
                    </span>
                  )}
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedTab('ALL')}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                selectedTab === 'ALL'
                  ? 'tactile-key text-sky-700 font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All 6 Table
            </button>
          </div>
        </div>

        {/* Selected Timeframe Full Condition OR All-6 Comparison Table */}
        {selectedTab === 'ALL' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/50 text-[11px] text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">TF</th>
                  <th className="py-2.5 px-3 font-semibold">Channels (Main → Forming)</th>
                  <th className="py-2.5 px-3 font-semibold">23.61% Fib State</th>
                  <th className="py-2.5 px-3 font-semibold">Volume Pool (70%)</th>
                  <th className="py-2.5 px-3 font-semibold">Golden · XXX</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Status &amp; Target</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {ALL_TIMEFRAMES.map((tf) => {
                  const cond = summary.conditionsByTimeframe[tf];
                  const a = cond.analysis;
                  return (
                    <tr
                      key={tf}
                      onClick={() => setSelectedTab(tf)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        {tf.toUpperCase()}
                        <span className="block text-[10px] font-sans font-normal text-slate-400">
                          {cond.tierLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {a ? (
                          <span>
                            <strong className={directionTextColor(a.trend)}>{a.trend}</strong>
                            <span className="text-slate-400"> → </span>
                            <span className={directionTextColor(a.formingTrend)}>
                              {a.formingTrend}
                            </span>
                          </span>
                        ) : (
                          <span className="text-slate-400">Loading...</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                        {a?.fibonacci ? (
                          <span>
                            ${formatPrice(a.fibonacci.fib2361)}{' '}
                            <span className="text-slate-400">
                              {a.fibonacci.in2361Zone
                                ? 'In Zone'
                                : a.fibonacci.crossed2361Upward
                                ? 'Crossed ↑'
                                : a.fibonacci.crossed2361Downward
                                ? 'Crossed ↓'
                                : a.currentPrice >= a.fibonacci.fib2361
                                ? 'Above'
                                : 'Below'}
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                        {a?.volumePool.mainPool ? (
                          <span>
                            {a.volumePool.absorptionPct.toFixed(1)}%{' '}
                            <span className="text-slate-400">({a.volumePool.healthLabel})</span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap text-slate-700">
                        {a ? (
                          <span>
                            {(a.volumePool.mainPool?.goldenBuyCount ?? 0) +
                              (a.volumePool.formingPool?.goldenBuyCount ?? 0)}
                            ▲ /{' '}
                            {(a.volumePool.mainPool?.goldenSellCount ?? 0) +
                              (a.volumePool.formingPool?.goldenSellCount ?? 0)}
                            ▼ ·{' '}
                            <span className="text-slate-500">
                              {a.xxx.status === 'NOT_DETECTED' ? 'No XXX' : a.xxx.status.replace(/_/g, ' ')}
                            </span>
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono whitespace-nowrap">
                        {a ? (
                          <span>
                            <strong className={statusTextColor(a.signalStatus)}>
                              {a.signalStatus}
                            </strong>
                            {a.setupDirection !== 'NONE' && (
                              <span className="text-slate-600"> · {a.setupDirection}</span>
                            )}
                            {a.primaryTarget !== null && (
                              <span className="block text-[10px] text-slate-500">
                                Tgt ${formatPrice(a.primaryTarget)}
                              </span>
                            )}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : selectedCondition ? (
          <div className="divide-y divide-slate-100">
            {/* Selected TF Subheader */}
            <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="font-mono font-bold text-sm text-slate-900">
                    {selectedCondition.timeframe.toUpperCase()} Full Condition
                  </span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-slate-500">{selectedCondition.tierLabel}</span>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={`text-xs font-semibold ${statusTextColor(
                      selectedCondition.analysis?.signalStatus
                    )}`}
                  >
                    {selectedCondition.headline}
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed tabular-nums">
                  {selectedCondition.fullConditionNarrative}
                </p>
              </div>

              {selectedCondition.timeframe !== activeChartTimeframe && (
                <button
                  type="button"
                  onClick={() => onSelectChartTimeframe(selectedCondition.timeframe)}
                  className="tactile-key px-3 py-1.5 text-[11px] font-semibold text-sky-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1"
                >
                  <span>Open {selectedCondition.timeframe.toUpperCase()} Chart</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Structured Two-Column Condition Breakdown */}
            {selectedCondition.analysis && (
              <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 text-xs tabular-nums">
                {/* Left: Channels & Fibonacci */}
                <div className="px-4 sm:px-5 py-3 divide-y divide-slate-100">
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Main Channel</span>
                    <span className="font-mono font-semibold text-slate-900 text-right">
                      {selectedCondition.analysis.mainChannel
                        ? `${selectedCondition.analysis.mainChannel.direction} · ${selectedCondition.analysis.mainChannel.quality} (${selectedCondition.analysis.mainChannel.totalTouches} touches)`
                        : `Trend ${selectedCondition.analysis.trend}`}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Forming Channel</span>
                    <span className="font-mono font-semibold text-slate-900 text-right">
                      {selectedCondition.analysis.secondaryChannel &&
                      selectedCondition.analysis.secondaryChannel !==
                        selectedCondition.analysis.mainChannel
                        ? `${selectedCondition.analysis.secondaryChannel.direction} · ${selectedCondition.analysis.secondaryChannel.quality} (${selectedCondition.analysis.secondaryChannel.totalTouches} touches)`
                        : `Bias ${selectedCondition.analysis.formingTrend}`}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Main Fib 23.61% Zone</span>
                    <span className="font-mono font-semibold text-sky-700 text-right">
                      {selectedCondition.analysis.fibonacci
                        ? `$${formatPrice(
                            selectedCondition.analysis.fibonacci.fib2361ZoneLow
                          )} – $${formatPrice(
                            selectedCondition.analysis.fibonacci.fib2361ZoneHigh
                          )} (${
                            selectedCondition.analysis.fibonacci.in2361Zone
                              ? 'In Zone'
                              : selectedCondition.analysis.fibonacci.crossed2361Upward
                              ? 'Crossed ↑'
                              : selectedCondition.analysis.fibonacci.crossed2361Downward
                              ? 'Crossed ↓'
                              : 'Watching'
                          })`
                        : '—'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Fib Targets (38.2 / 50 / 61.8 / 100%)</span>
                    <span className="font-mono text-slate-800 text-right">
                      {selectedCondition.analysis.fibonacci
                        ? `$${formatPrice(selectedCondition.analysis.fibonacci.fib382)} · $${formatPrice(
                            selectedCondition.analysis.fibonacci.fib500
                          )} · $${formatPrice(
                            selectedCondition.analysis.fibonacci.fib618
                          )} · $${formatPrice(selectedCondition.analysis.fibonacci.fib100)}`
                        : '—'}
                    </span>
                  </div>
                  {selectedCondition.analysis.formingFibonacci && (
                    <div className="py-2 flex items-center justify-between gap-4">
                      <span className="text-slate-500">Double Fib (Forming 23.61%)</span>
                      <span className="font-mono text-cyan-700 text-right">
                        ${formatPrice(selectedCondition.analysis.formingFibonacci.fib2361)}
                      </span>
                    </div>
                  )}
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Setup Levels (Entry · Target · Stop)</span>
                    <span className="font-mono font-semibold text-slate-900 text-right">
                      {selectedCondition.analysis.potentialEntry !== null
                        ? `$${formatPrice(selectedCondition.analysis.potentialEntry)}`
                        : '—'}{' '}
                      /
                      {selectedCondition.analysis.primaryTarget !== null
                        ? ` $${formatPrice(selectedCondition.analysis.primaryTarget)}`
                        : ' —'}{' '}
                      /
                      {selectedCondition.analysis.suggestedStopLoss !== null
                        ? ` $${formatPrice(selectedCondition.analysis.suggestedStopLoss)}`
                        : ' —'}
                    </span>
                  </div>
                </div>

                {/* Right: Volume Pools, Golden Candles & XXX */}
                <div className="px-4 sm:px-5 py-3 divide-y divide-slate-100">
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Main Pool (Green / Red)</span>
                    <span className="font-mono text-slate-900 text-right">
                      {selectedCondition.analysis.volumePool.mainPool
                        ? `${selectedCondition.analysis.volumePool.mainPool.greenCandleCount}G ${formatCompactNumber(
                            selectedCondition.analysis.volumePool.mainPool.buyVolume
                          )} / ${
                            selectedCondition.analysis.volumePool.mainPool.redCandleCount
                          }R ${formatCompactNumber(
                            selectedCondition.analysis.volumePool.mainPool.sellVolume
                          )} ${summary.baseAsset}`
                        : '—'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Forming Pool (Green / Red)</span>
                    <span className="font-mono text-slate-900 text-right">
                      {selectedCondition.analysis.volumePool.formingPool
                        ? `${selectedCondition.analysis.volumePool.formingPool.greenCandleCount}G ${formatCompactNumber(
                            selectedCondition.analysis.volumePool.formingPool.buyVolume
                          )} / ${
                            selectedCondition.analysis.volumePool.formingPool.redCandleCount
                          }R ${formatCompactNumber(
                            selectedCondition.analysis.volumePool.formingPool.sellVolume
                          )} ${summary.baseAsset}`
                        : '0 bars'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Forming Final Net vs Main (70%)</span>
                    <span className="font-mono font-semibold text-slate-900 text-right">
                      {selectedCondition.analysis.volumePool.formingPool
                        ? `${
                            selectedCondition.analysis.volumePool.formingPool.netSignedVolume >= 0
                              ? 'Buy +'
                              : 'Sell −'
                          }${formatCompactNumber(
                            Math.abs(
                              selectedCondition.analysis.volumePool.formingPool.netSignedVolume
                            )
                          )} ${summary.baseAsset} (${selectedCondition.analysis.volumePool.absorptionPct.toFixed(
                            1
                          )}% · ${selectedCondition.analysis.volumePool.healthLabel})`
                        : '—'}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">Golden High-Vol Candles</span>
                    <span className="font-mono font-semibold text-amber-600 text-right">
                      {(() => {
                        const mp = selectedCondition.analysis.volumePool.mainPool;
                        const fp = selectedCondition.analysis.volumePool.formingPool;
                        const gBuy = (mp?.goldenBuyCount ?? 0) + (fp?.goldenBuyCount ?? 0);
                        const gSell = (mp?.goldenSellCount ?? 0) + (fp?.goldenSellCount ?? 0);
                        const peak = Math.max(
                          mp?.highestVolumeValue ?? 0,
                          fp?.highestVolumeValue ?? 0
                        );
                        return `${gBuy}▲ Buy · ${gSell}▼ Sell · Peak ${formatCompactNumber(
                          peak
                        )} ${summary.baseAsset}`;
                      })()}
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-500">XXX Reversal &amp; Candle Close</span>
                    <span className="font-mono text-slate-900 text-right">
                      {selectedCondition.analysis.xxx.status.replace(/_/g, ' ')} ·{' '}
                      {selectedCondition.analysis.candleCloseConfirmed ? 'Closed' : 'Forming'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
