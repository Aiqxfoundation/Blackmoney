import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type {
  AnalysisMode,
  Candle,
  DetectedChannel,
  ManualChannelInput,
  MultiTimeframeResult,
  SignalValidationRecord,
  Timeframe,
} from '../types/market';
import { ChannelComparisonEngine } from '../engines/ChannelComparisonEngine';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface BottomWorkspaceProps {
  symbol: string;
  activeMode: AnalysisMode;
  longTermMtf: MultiTimeframeResult | null;
  shortTermMtf: MultiTimeframeResult | null;
  liveHistory: SignalValidationRecord[];
  historicalHistory: SignalValidationRecord[];
  onClearHistory: (kind: 'LIVE' | 'HISTORICAL') => void;
  onSelectTimeframe: (tf: Timeframe) => void;
  candles: Candle[];
  autoChannel: DetectedChannel | null;
  testingMode: boolean;
  onToggleTestingMode: (enabled: boolean) => void;
  manualChannel: ManualChannelInput | null;
  onUpdateManualChannel: (ch: ManualChannelInput | null) => void;
}

type BottomTab = 'LONG_TERM' | 'SHORT_TERM' | 'HISTORY' | 'TESTING';

export function BottomWorkspace({
  symbol,
  longTermMtf,
  shortTermMtf,
  liveHistory,
  historicalHistory,
  onClearHistory,
  onSelectTimeframe,
  candles,
  autoChannel,
  testingMode,
  onToggleTestingMode,
  manualChannel,
  onUpdateManualChannel,
}: BottomWorkspaceProps) {
  const [tab, setTab] = useState<BottomTab>('LONG_TERM');
  const [historyFilter, setHistoryFilter] = useState<'LIVE' | 'HISTORICAL'>('LIVE');

  const defaultManual = useMemo<ManualChannelInput>(() => {
    if (manualChannel) return manualChannel;
    if (autoChannel) {
      return {
        startTime: autoChannel.startTime,
        endTime: autoChannel.endTime,
        upperStartPrice: Number(autoChannel.upperStartPrice.toFixed(4)),
        upperEndPrice: Number(autoChannel.upperEndPrice.toFixed(4)),
        lowerStartPrice: Number(autoChannel.lowerStartPrice.toFixed(4)),
        lowerEndPrice: Number(autoChannel.lowerEndPrice.toFixed(4)),
      };
    }
    const first = candles[Math.max(0, candles.length - 60)];
    const last = candles[candles.length - 1];
    const p = last?.close ?? 0;
    return {
      startTime: first?.time ?? Math.floor(Date.now() / 1000) - 3600,
      endTime: last?.time ?? Math.floor(Date.now() / 1000),
      upperStartPrice: Number((p * 1.02).toFixed(4)),
      upperEndPrice: Number((p * 1.025).toFixed(4)),
      lowerStartPrice: Number((p * 0.98).toFixed(4)),
      lowerEndPrice: Number((p * 0.985).toFixed(4)),
    };
  }, [manualChannel, autoChannel, candles]);

  const comparison = useMemo(() => {
    if (!manualChannel) return null;
    return ChannelComparisonEngine.compare(manualChannel, autoChannel);
  }, [manualChannel, autoChannel]);

  const renderMtfMatrix = (mtf: MultiTimeframeResult | null, modeLabel: string) => {
    if (!mtf) {
      return (
        <div className="p-4 text-xs text-slate-500">
          Switch to {modeLabel} or click Analyze to load multi-timeframe alignment.
        </div>
      );
    }

    return (
      <div className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="font-semibold text-slate-200">
            {symbol} · {modeLabel}:{' '}
            <span
              className={
                mtf.alignment === 'ALL_ALIGNED_BULLISH'
                  ? 'text-emerald-400'
                  : mtf.alignment === 'ALL_ALIGNED_BEARISH'
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }
            >
              {mtf.alignmentLabel}
            </span>
          </div>
          <div className="font-mono text-[11px] text-slate-400">
            HTF {mtf.higherTimeframeBias} · LTF {mtf.lowerTimeframeBias}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {mtf.timeframes.map((tf) => {
            const a = mtf.analyses[tf];
            if (!a) return null;
            const ch = a.mainChannel ?? a.secondaryChannel;
            return (
              <button
                key={tf}
                type="button"
                onClick={() => onSelectTimeframe(tf)}
                className="text-left p-3.5 slab-raised hover:brightness-110 rounded-xl transition-all cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="font-semibold text-slate-100">{tf.toUpperCase()}</span>
                  <span
                    className={
                      a.trend === 'BULLISH'
                        ? 'text-emerald-400'
                        : a.trend === 'BEARISH'
                        ? 'text-rose-400'
                        : 'text-slate-400'
                    }
                  >
                    {a.trend}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                  Prev Ch: {ch ? `${ch.quality} (${ch.totalTouches}T)` : 'None'}
                </div>
                <div className="text-[11px] text-amber-300/90 font-mono tabular-nums">
                  23.61%: {a.fibonacci ? `$${formatPrice(a.fibonacci.fib2361)}` : '—'}
                </div>
                <div className="flex items-center justify-between text-[11px] pt-1.5 border-t border-white/[0.06]">
                  <span className="text-slate-400">{a.setupDirection} {a.setupType !== 'NONE' ? a.setupType : ''}</span>
                  <span
                    className={`font-semibold ${
                      a.signalStatus === 'CONFIRMED'
                        ? 'text-emerald-400'
                        : a.signalStatus === 'FORMING'
                        ? 'text-amber-300'
                        : a.signalStatus === 'INVALIDATED'
                        ? 'text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {a.signalStatus}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  const activeRecords = historyFilter === 'LIVE' ? liveHistory : historicalHistory;

  return (
    <section className="slab-surface rounded-xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 border-b border-white/[0.06]">
        <div className="flex items-center gap-1 overflow-x-auto recessed-well p-1 rounded-lg">
          {(
            [
              ['LONG_TERM', 'Long-Term'],
              ['SHORT_TERM', 'Short-Term'],
              ['HISTORY', `History (${liveHistory.length + historicalHistory.length})`],
              ['TESTING', 'Channel Test'],
            ] as Array<[BottomTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                tab === id
                  ? 'tactile-key text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'LONG_TERM' && renderMtfMatrix(longTermMtf, 'Long-Term')}
      {tab === 'SHORT_TERM' && renderMtfMatrix(shortTermMtf, 'Short-Term')}

      {tab === 'HISTORY' && (
        <div className="p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 recessed-well p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setHistoryFilter('LIVE')}
                className={`px-3 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
                  historyFilter === 'LIVE' ? 'tactile-key text-slate-100' : 'text-slate-400'
                }`}
              >
                Live ({liveHistory.length})
              </button>
              <button
                type="button"
                onClick={() => setHistoryFilter('HISTORICAL')}
                className={`px-3 py-1 text-xs rounded-md cursor-pointer whitespace-nowrap ${
                  historyFilter === 'HISTORICAL' ? 'tactile-key text-slate-100' : 'text-slate-400'
                }`}
              >
                Historical ({historicalHistory.length})
              </button>
            </div>

            {activeRecords.length > 0 && (
              <button
                type="button"
                onClick={() => onClearHistory(historyFilter)}
                className="text-xs text-slate-400 hover:text-rose-400 flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Clear
              </button>
            )}
          </div>

          {activeRecords.length === 0 ? (
            <div className="text-xs text-slate-500 py-3">
              No records stored yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.06] text-slate-400">
                    <th className="py-2 pr-3 font-medium">Time</th>
                    <th className="py-2 pr-3 font-medium">Market</th>
                    <th className="py-2 pr-3 font-medium">TF</th>
                    <th className="py-2 pr-3 font-medium">Trend</th>
                    <th className="py-2 pr-3 font-medium">Price</th>
                    <th className="py-2 pr-3 font-medium">23.61%</th>
                    <th className="py-2 pr-3 font-medium">XXX</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {activeRecords.slice(0, 20).map((rec) => (
                    <tr key={rec.id} className="hover:bg-white/[0.02]">
                      <td className="py-2 pr-3 text-slate-400 whitespace-nowrap">
                        {formatTimestampUTC(rec.dataTimestamp)}
                      </td>
                      <td className="py-2 pr-3 text-slate-200 whitespace-nowrap">
                        {rec.coin}
                      </td>
                      <td className="py-2 pr-3 text-slate-300">{rec.timeframe.toUpperCase()}</td>
                      <td
                        className={`py-2 pr-3 ${
                          rec.trendDirection === 'BULLISH'
                            ? 'text-emerald-400'
                            : rec.trendDirection === 'BEARISH'
                            ? 'text-rose-400'
                            : 'text-slate-400'
                        }`}
                      >
                        {rec.trendDirection}
                      </td>
                      <td className="py-2 pr-3 text-slate-200">${formatPrice(rec.currentPrice)}</td>
                      <td className="py-2 pr-3 text-amber-300">${formatPrice(rec.fib2361)}</td>
                      <td className="py-2 pr-3 text-slate-400">{rec.xxxStatus.replace(/_/g, ' ')}</td>
                      <td
                        className={`py-2 text-right font-semibold ${
                          rec.signalStatus === 'CONFIRMED'
                            ? 'text-emerald-400'
                            : rec.signalStatus === 'FORMING'
                            ? 'text-amber-300'
                            : rec.signalStatus === 'INVALIDATED'
                            ? 'text-rose-400'
                            : 'text-slate-500'
                        }`}
                      >
                        {rec.signalStatus}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'TESTING' && (
        <div className="p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold text-slate-200">Manual Reference Comparison</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onUpdateManualChannel(defaultManual);
                  onToggleTestingMode(true);
                }}
                className="tactile-key px-3 py-1.5 text-xs text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                Seed Auto
              </button>
              <button
                type="button"
                onClick={() => onToggleTestingMode(!testingMode)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap ${
                  testingMode
                    ? 'bg-pink-600 text-white shadow-md'
                    : 'recessed-well text-slate-300'
                }`}
              >
                {testingMode ? 'Overlay On' : 'Overlay Off'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <label className="space-y-1">
              <span className="text-slate-400 block">Upper Start</span>
              <input
                type="number"
                step="any"
                value={defaultManual.upperStartPrice}
                onChange={(e) => {
                  onUpdateManualChannel({
                    ...defaultManual,
                    upperStartPrice: Number(e.target.value),
                  });
                  onToggleTestingMode(true);
                }}
                className="w-full recessed-well rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Upper End</span>
              <input
                type="number"
                step="any"
                value={defaultManual.upperEndPrice}
                onChange={(e) => {
                  onUpdateManualChannel({
                    ...defaultManual,
                    upperEndPrice: Number(e.target.value),
                  });
                  onToggleTestingMode(true);
                }}
                className="w-full recessed-well rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Lower Start</span>
              <input
                type="number"
                step="any"
                value={defaultManual.lowerStartPrice}
                onChange={(e) => {
                  onUpdateManualChannel({
                    ...defaultManual,
                    lowerStartPrice: Number(e.target.value),
                  });
                  onToggleTestingMode(true);
                }}
                className="w-full recessed-well rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400 block">Lower End</span>
              <input
                type="number"
                step="any"
                value={defaultManual.lowerEndPrice}
                onChange={(e) => {
                  onUpdateManualChannel({
                    ...defaultManual,
                    lowerEndPrice: Number(e.target.value),
                  });
                  onToggleTestingMode(true);
                }}
                className="w-full recessed-well rounded-lg px-2.5 py-1.5 font-mono text-slate-100"
              />
            </label>
          </div>

          {comparison && (
            <div className="recessed-well rounded-lg p-3 text-xs font-mono tabular-nums space-y-1">
              <div className="text-slate-200 font-semibold">{comparison.verdict}</div>
              {comparison.autoAvailable && (
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-slate-400">
                  <span>Upper {comparison.upperEndDeltaPct?.toFixed(2)}%</span>
                  <span>Lower {comparison.lowerEndDeltaPct?.toFixed(2)}%</span>
                  <span>Overlap {comparison.overlapPct?.toFixed(1)}%</span>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
