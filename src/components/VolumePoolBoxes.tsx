import { ArrowDownRight, ArrowUpRight, CheckCircle2, Clock, Layers, RefreshCw } from 'lucide-react';
import type { VolumePoolComparison } from '../types/market';
import { formatCompactNumber, formatTimestampUTC } from '../utils/formatters';

interface VolumePoolBoxesProps {
  symbol: string;
  volumePool: VolumePoolComparison;
  onCountLive: () => void;
  isCountingLive: boolean;
  lastCountedAt: number | null;
  hasPendingLiveDelta: boolean;
}

export function VolumePoolBoxes({
  symbol,
  volumePool,
  onCountLive,
  isCountingLive,
  lastCountedAt,
  hasPendingLiveDelta,
}: VolumePoolBoxesProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const { mainPool, formingPool } = volumePool;

  const isBearishMain = mainPool?.channelDirection === 'BEARISH';
  const isBullishMain = mainPool?.channelDirection === 'BULLISH';

  const sourceText = 'Green Buy · Red Sell Candles';

  const mainTitle = isBearishMain
    ? 'Supply Pool · Main Channel'
    : isBullishMain
    ? 'Demand Pool · Main Channel'
    : 'Main Channel Pool';

  const formingTitle = isBearishMain
    ? 'Liquidity Pool · Forming Live'
    : isBullishMain
    ? 'Distribution Pool · Forming Live'
    : 'Forming Pool · Live';

  const netLabel = volumePool.usedRawFallback
    ? isBearishMain
      ? 'Main Supply Baseline'
      : isBullishMain
      ? 'Main Demand Baseline'
      : 'Main Baseline'
    : isBearishMain
    ? 'Final Net Sell'
    : isBullishMain
    ? 'Final Net Buy'
    : 'Final Net Flow';

  const netFormula = volumePool.usedRawFallback
    ? isBearishMain
      ? 'Total Red · Green ≥ Red'
      : 'Total Green · Red ≥ Green'
    : isBearishMain
    ? 'Red − Green'
    : isBullishMain
    ? 'Green − Red'
    : 'Net Delta';

  const mainComparisonLabel = isBearishMain
    ? 'Main Supply'
    : isBullishMain
    ? 'Main Demand'
    : 'Main Baseline';

  const formingNetSigned = formingPool?.netSignedVolume ?? 0;
  const formingHasNetBuy = formingNetSigned > 0;
  const formingHasNetSell = formingNetSigned < 0;

  const formingActualNetLabel = formingHasNetBuy
    ? 'Forming Final Net Buy'
    : formingHasNetSell
    ? 'Forming Final Net Sell'
    : 'Forming Final Net';

  const formingActualNetFormula = formingHasNetBuy
    ? 'Green − Red'
    : formingHasNetSell
    ? 'Red − Green'
    : 'Green − Red';

  const formingCounterLabel = isBearishMain
    ? 'Net Buy vs Main'
    : isBullishMain
    ? 'Net Sell vs Main'
    : 'Net Flow vs Main';

  const thresholdVolumeNeeded = volumePool.targetBaseVolume * (volumePool.thresholdPct / 100);
  const remainingVolumeFor70Pct = Math.max(
    0,
    thresholdVolumeNeeded - volumePool.formingNetCounterVolume
  );

  const healthColor =
    volumePool.healthStatus === 'STRONG_HEALTH'
      ? 'text-emerald-700'
      : volumePool.healthStatus === 'BUILDING'
      ? 'text-amber-700'
      : volumePool.healthStatus === 'EARLY'
      ? 'text-sky-700'
      : 'text-slate-500';

  const barFillColor =
    volumePool.meets70PctThreshold
      ? 'bg-emerald-500'
      : volumePool.healthStatus === 'BUILDING'
      ? 'bg-amber-500'
      : 'bg-sky-500';

  const clampedFillPct = Math.max(0, Math.min(100, volumePool.absorptionPct));
  const remainingTo70Pct = Math.max(0, volumePool.thresholdPct - volumePool.absorptionPct);

  return (
    <section
      aria-label="Supply and Liquidity Volume Pools"
      className="slab-surface rounded-xl overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/90">
        {/* Grid 1: Main Channel Pool (Defined & Fixed Baseline through High-Volume Final Climax Candle) */}
        <div className="flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Layers
                  className={`w-4 h-4 shrink-0 ${
                    isBearishMain
                      ? 'text-rose-600'
                      : isBullishMain
                      ? 'text-emerald-600'
                      : 'text-slate-500'
                  }`}
                />
                <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 truncate">
                  {mainTitle}
                </h2>
              </div>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 truncate">
                {mainPool
                  ? `${mainPool.channelDirection} · ${
                      isBearishMain ? 'Top' : isBullishMain ? 'Bot' : 'Start'
                    } ${formatTimestampUTC(mainPool.startTime)} → ${
                      isBearishMain ? 'Final Sell' : isBullishMain ? 'Final Buy' : 'End'
                    } ${formatTimestampUTC(mainPool.endTime)}`
                  : `Awaiting Main Channel · ${sourceText}`}
              </p>
            </div>

            {mainPool && (
              <div className="text-right shrink-0">
                <div className="text-[11px] font-medium text-slate-500">{netLabel}</div>
                <div
                  className={`text-base font-mono font-bold tabular-nums whitespace-nowrap ${
                    isBearishMain
                      ? 'text-rose-700'
                      : isBullishMain
                      ? 'text-emerald-700'
                      : 'text-slate-900'
                  }`}
                >
                  {formatCompactNumber(volumePool.targetBaseVolume)}{' '}
                  <span className="text-[11px] font-medium text-slate-500">{baseAsset}</span>
                </div>
              </div>
            )}
          </div>

          {mainPool ? (
            <div className="px-4 sm:px-5 py-3.5 flex-1 flex flex-col justify-between gap-4">
              <div className="divide-y divide-slate-100 text-xs tabular-nums">
                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Candles Counted</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {mainPool.candleCount} candles{' '}
                    <span className="text-slate-400 font-normal">
                      ({mainPool.greenCandleCount} Green · {mainPool.redCandleCount} Red · {mainPool.gapBarsDetected} gaps)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    Main Buy Volume{' '}
                    <span className="text-slate-400">({mainPool.greenCandleCount} Green)</span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatCompactNumber(mainPool.buyVolume)} {baseAsset}{' '}
                    <span className="text-slate-400 font-normal">
                      ({mainPool.buySharePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    Main Sell Volume{' '}
                    <span className="text-slate-400">({mainPool.redCandleCount} Red)</span>
                  </span>
                  <span className="font-mono font-semibold text-rose-700">
                    {formatCompactNumber(mainPool.sellVolume)} {baseAsset}{' '}
                    <span className="text-slate-400 font-normal">
                      ({mainPool.sellSharePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Total Main Volume</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatCompactNumber(mainPool.totalVolume)} {baseAsset}
                  </span>
                </div>

                {volumePool.usedRawFallback && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-600">
                      Main Net Delta <span className="text-slate-400">(Green − Red)</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-700">
                      {mainPool.netSignedVolume >= 0 ? '+' : '−'}
                      {formatCompactNumber(Math.abs(mainPool.netSignedVolume))} {baseAsset}{' '}
                      <span className="text-slate-400 font-normal">
                        ({mainPool.netSignedVolume >= 0 ? 'Net Buy' : 'Net Sell'})
                      </span>
                    </span>
                  </div>
                )}

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    {netLabel} <span className="text-slate-400">({netFormula})</span>
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      isBearishMain
                        ? 'text-rose-700'
                        : isBullishMain
                        ? 'text-emerald-700'
                        : 'text-slate-900'
                    }`}
                  >
                    {formatCompactNumber(volumePool.targetBaseVolume)} {baseAsset}
                  </span>
                </div>

                {mainPool.highestVolumeTime !== null && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-600">
                      Golden High-Vol{' '}
                      <span className="text-slate-400">
                        ({mainPool.goldenBuyCount}▲ Buy · {mainPool.goldenSellCount}▼ Sell)
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-amber-600">
                      {mainPool.goldenCandleCount} bars · Peak{' '}
                      {formatCompactNumber(mainPool.highestVolumeValue)} {baseAsset}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-600">
                  <span>
                    Buy {mainPool.buySharePct.toFixed(1)}% · Sell {mainPool.sellSharePct.toFixed(1)}%
                  </span>
                  <span className="text-slate-500">
                    {sourceText} · Fixed Baseline
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-rose-100 overflow-hidden flex">
                  <div
                    className="h-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, mainPool.buySharePct))}%` }}
                  />
                  <div
                    className="h-full bg-rose-500 transition-all duration-300"
                    style={{ width: `${Math.max(0, Math.min(100, mainPool.sellSharePct))}%` }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="px-4 sm:px-5 py-6 text-xs text-slate-500">{volumePool.summary}</div>
          )}
        </div>

        {/* Grid 2: Forming Channel Pool (Current & Live Volume with Click-to-Count Button) */}
        <div className="flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/80 bg-slate-50/70 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {volumePool.meets70PctThreshold ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                ) : isBearishMain ? (
                  <ArrowUpRight className="w-4 h-4 shrink-0 text-sky-600" />
                ) : isBullishMain ? (
                  <ArrowDownRight className="w-4 h-4 shrink-0 text-rose-600" />
                ) : (
                  <Clock className="w-4 h-4 shrink-0 text-slate-400" />
                )}
                <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 truncate">
                  {formingTitle}
                </h2>
              </div>
              <p className="mt-0.5 text-[11px] font-mono tabular-nums text-slate-500 truncate">
                {formingPool
                  ? `Live Start ${formatTimestampUTC(formingPool.startTime)} → Live · `
                  : '0 post-channel bars · '}
                <span className={`font-semibold ${healthColor}`}>{volumePool.healthLabel}</span>
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="text-[11px] font-medium text-slate-500">vs Main (70%)</div>
                <div className={`text-base font-mono font-bold tabular-nums ${healthColor}`}>
                  {volumePool.absorptionPct.toFixed(1)}%
                </div>
              </div>

              <button
                type="button"
                onClick={onCountLive}
                disabled={isCountingLive}
                title="Fetch latest live running volume and compare against Main Pool"
                className={`px-3 py-1.5 text-[11px] font-semibold rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-all ${
                  hasPendingLiveDelta
                    ? 'tactile-key border-sky-500/50 bg-sky-50/80 text-sky-700 hover:bg-sky-100/80'
                    : 'tactile-key text-slate-800'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 text-sky-600 ${isCountingLive ? 'animate-spin' : ''}`} />
                <span>{isCountingLive ? 'Counting...' : 'Count Live'}</span>
              </button>
            </div>
          </div>

          {formingPool ? (
            <div className="px-4 sm:px-5 py-3.5 flex-1 flex flex-col justify-between gap-4">
              <div className="divide-y divide-slate-100 text-xs tabular-nums">
                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Candles Counted</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formingPool.candleCount} candles{' '}
                    <span className="text-slate-400 font-normal">
                      ({formingPool.greenCandleCount} Green · {formingPool.redCandleCount} Red · {formingPool.gapBarsDetected} gaps)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    Forming Buy Volume{' '}
                    <span className="text-slate-400">({formingPool.greenCandleCount} Green)</span>
                  </span>
                  <span className="font-mono font-semibold text-emerald-700">
                    {formatCompactNumber(formingPool.buyVolume)} {baseAsset}{' '}
                    <span className="text-slate-400 font-normal">
                      ({formingPool.buySharePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    Forming Sell Volume{' '}
                    <span className="text-slate-400">({formingPool.redCandleCount} Red)</span>
                  </span>
                  <span className="font-mono font-semibold text-rose-700">
                    {formatCompactNumber(formingPool.sellVolume)} {baseAsset}{' '}
                    <span className="text-slate-400 font-normal">
                      ({formingPool.sellSharePct.toFixed(1)}%)
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">Total Forming Volume</span>
                  <span className="font-mono font-semibold text-slate-900">
                    {formatCompactNumber(formingPool.totalVolume)} {baseAsset}
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    {formingActualNetLabel}{' '}
                    <span className="text-slate-400">({formingActualNetFormula})</span>
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      formingHasNetBuy
                        ? 'text-emerald-700'
                        : formingHasNetSell
                        ? 'text-rose-700'
                        : 'text-slate-600'
                    }`}
                  >
                    {formatCompactNumber(Math.abs(formingNetSigned))} {baseAsset}{' '}
                    <span className="text-slate-400 font-normal">
                      ({formingHasNetBuy ? 'Buy Leads' : formingHasNetSell ? 'Sell Leads' : 'Even'})
                    </span>
                  </span>
                </div>

                <div className="py-2 flex items-center justify-between gap-4">
                  <span className="text-slate-600">
                    {formingCounterLabel} vs {mainComparisonLabel}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatCompactNumber(volumePool.formingNetCounterVolume)} /{' '}
                    {formatCompactNumber(volumePool.targetBaseVolume)} {baseAsset}{' '}
                    <span className={healthColor}>({volumePool.absorptionPct.toFixed(1)}%)</span>
                  </span>
                </div>

                {formingPool.highestVolumeTime !== null && (
                  <div className="py-2 flex items-center justify-between gap-4">
                    <span className="text-slate-600">
                      Golden High-Vol{' '}
                      <span className="text-slate-400">
                        ({formingPool.goldenBuyCount}▲ Buy · {formingPool.goldenSellCount}▼ Sell)
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-amber-600">
                      {formingPool.goldenCandleCount} bars · Peak{' '}
                      {formatCompactNumber(formingPool.highestVolumeValue)} {baseAsset}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                  <span className="text-slate-600">
                    70% Target: {formatCompactNumber(thresholdVolumeNeeded)} {baseAsset}
                    {!volumePool.meets70PctThreshold && volumePool.targetBaseVolume > 0 && (
                      <span className="text-slate-500">
                        {' '}
                        · Needs {formatCompactNumber(remainingVolumeFor70Pct)} {baseAsset}
                      </span>
                    )}
                    {lastCountedAt && (
                      <span className="text-slate-400"> · {formatTimestampUTC(lastCountedAt)}</span>
                    )}
                    {hasPendingLiveDelta && (
                      <span className="text-sky-600 font-medium"> · New live volume</span>
                    )}
                  </span>
                  <span
                    className={
                      volumePool.meets70PctThreshold
                        ? 'text-emerald-700 font-semibold'
                        : 'text-slate-500'
                    }
                  >
                    {volumePool.meets70PctThreshold
                      ? '70% Threshold Met'
                      : `${remainingTo70Pct.toFixed(1)}% to 70% Target`}
                  </span>
                </div>

                <div className="relative h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${barFillColor}`}
                    style={{ width: `${clampedFillPct}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-slate-900/80"
                    style={{ left: '70%' }}
                    title="70% Absorption Threshold"
                  />
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">{volumePool.summary}</p>
              </div>
            </div>
          ) : (
            <div className="px-4 sm:px-5 py-6 text-xs text-slate-500">{volumePool.summary}</div>
          )}
        </div>
      </div>
    </section>
  );
}
