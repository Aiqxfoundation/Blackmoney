import { Compass } from 'lucide-react';
import type { SingleTimeframeAnalysis, Timeframe, VolumePoolComparison } from '../types/market';
import { formatPrice, formatTimestampUTC } from '../utils/formatters';

interface MarketSummaryBoxProps {
  symbol: string;
  timeframe: Timeframe;
  currentPrice: number | null;
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
  lastUpdatedAt?: number | null;
}

function directionColor(dir?: string): string {
  if (dir === 'BULLISH' || dir === 'LONG') return 'text-emerald-700';
  if (dir === 'BEARISH' || dir === 'SHORT') return 'text-rose-700';
  return 'text-slate-700';
}

function formatPriceZone(zone: SingleTimeframeAnalysis['priceZone']): string {
  switch (zone) {
    case 'OUTSIDE_ABOVE':
      return 'Above Main channel';
    case 'OUTSIDE_BELOW':
      return 'Below Main channel';
    case 'UPPER_CHANNEL':
      return 'Upper Main channel';
    case 'LOWER_CHANNEL':
      return 'Lower Main channel';
    case 'MIDDLE_CHANNEL':
      return 'Mid Main channel';
    default:
      return 'No locked channel';
  }
}

function formatXxxShort(status: SingleTimeframeAnalysis['xxx']['status']): string {
  switch (status) {
    case 'XXX_BULLISH_REVERSAL':
      return 'Bullish XXX Reversal';
    case 'XXX_BEARISH_REVERSAL':
      return 'Bearish XXX Reversal';
    case 'WICK_ONLY_PENETRATION':
      return 'Wick Sweep Only';
    case 'SUSTAINED_BREAKOUT':
      return 'Sustained Breakout';
    default:
      return 'No XXX Trap';
  }
}

function buildShortSummary(
  tfLabel: string,
  analysis: SingleTimeframeAnalysis,
  pool: VolumePoolComparison
): {
  decisionLabel: string;
  decisionTone: string;
  decisionSub: string;
  fibStateLabel: string;
  shortNarrative: string;
} {
  const { signalStatus, setupDirection, setupType, trend, formingTrend, fibonacci, xxx } = analysis;

  let decisionLabel = 'WAIT';
  let decisionTone = 'text-amber-700';
  let decisionSub = 'Awaiting clear confirmation';

  if (signalStatus === 'CONFIRMED' && setupDirection === 'LONG') {
    decisionLabel = 'LONG';
    decisionTone = 'text-emerald-700';
    decisionSub = `Confirmed ${setupType.toLowerCase()}`;
  } else if (signalStatus === 'CONFIRMED' && setupDirection === 'SHORT') {
    decisionLabel = 'SHORT';
    decisionTone = 'text-rose-700';
    decisionSub = `Confirmed ${setupType.toLowerCase()}`;
  } else if (signalStatus === 'INVALIDATED') {
    decisionLabel = 'WAIT';
    decisionTone = 'text-rose-700';
    decisionSub = 'Setup invalidated — wait for fresh close';
  } else if (setupDirection === 'LONG') {
    decisionLabel = 'WATCH LONG';
    decisionTone = 'text-amber-700';
    decisionSub = `Forming ${setupType.toLowerCase()} — awaiting confirm`;
  } else if (setupDirection === 'SHORT') {
    decisionLabel = 'WATCH SHORT';
    decisionTone = 'text-amber-700';
    decisionSub = `Forming ${setupType.toLowerCase()} — awaiting confirm`;
  }

  let fibStateLabel = 'No Fib range yet';
  if (fibonacci) {
    fibStateLabel = fibonacci.in2361Zone
      ? 'Inside 23.61% zone'
      : fibonacci.crossed2361Upward
      ? 'Crossed above 23.61%'
      : fibonacci.crossed2361Downward
      ? 'Crossed below 23.61%'
      : analysis.currentPrice >= fibonacci.fib2361
      ? 'Trading above 23.61%'
      : 'Trading below 23.61%';
  }

  const structureSentence = `On ${tfLabel}, the Main channel is ${trend} while the Forming wave is ${formingTrend}, with price ${formatPriceZone(
    analysis.priceZone
  ).toLowerCase()}${fibonacci ? ` (${fibStateLabel.toLowerCase()} at $${formatPrice(fibonacci.fib2361)})` : ''}.`;

  const poolSentence = pool.mainPool
    ? pool.meets70PctThreshold
      ? `Forming counter-volume has absorbed ${pool.absorptionPct.toFixed(1)}% of the Main pool (70%+ strong health)${
          xxx.status === 'XXX_BULLISH_REVERSAL' || xxx.status === 'XXX_BEARISH_REVERSAL'
            ? ` alongside a ${formatXxxShort(xxx.status)}.`
            : '.'
        }`
      : `Forming volume absorption stands at ${pool.absorptionPct.toFixed(1)}% (below the 70% confirmation threshold)${
          xxx.status === 'XXX_BULLISH_REVERSAL' || xxx.status === 'XXX_BEARISH_REVERSAL'
            ? `, with a ${formatXxxShort(xxx.status)} active.`
            : '.'
        }`
    : 'Volume pool is still building baseline candles.';

  let actionSentence = `Final Decision: Wait for a confirmed ${tfLabel} candle close around the 23.61% zone backed by 70%+ volume before entering.`;
  if (signalStatus === 'INVALIDATED') {
    actionSentence =
      analysis.invalidationWarning ??
      `Final Decision: Wait on the sidelines — recent close invalidated the setup; wait for a clean reclaim on ${tfLabel}.`;
  } else if (signalStatus === 'CONFIRMED' && setupDirection === 'LONG') {
    actionSentence = `Final Decision: Favor LONG entries${
      analysis.potentialEntry !== null ? ` near $${formatPrice(analysis.potentialEntry)}` : ''
    }${analysis.primaryTarget !== null ? ` targeting $${formatPrice(analysis.primaryTarget)}` : ''}${
      analysis.suggestedStopLoss !== null ? ` with stop below $${formatPrice(analysis.suggestedStopLoss)}` : ''
    }.`;
  } else if (signalStatus === 'CONFIRMED' && setupDirection === 'SHORT') {
    actionSentence = `Final Decision: Favor SHORT entries${
      analysis.potentialEntry !== null ? ` near $${formatPrice(analysis.potentialEntry)}` : ''
    }${analysis.primaryTarget !== null ? ` targeting $${formatPrice(analysis.primaryTarget)}` : ''}${
      analysis.suggestedStopLoss !== null ? ` with stop above $${formatPrice(analysis.suggestedStopLoss)}` : ''
    }.`;
  } else if (setupDirection !== 'NONE' && fibonacci) {
    actionSentence = `Final Decision: Watch ${setupDirection} — wait for a confirmed ${tfLabel} close ${
      setupDirection === 'LONG' ? 'holding above' : 'holding below'
    } $${formatPrice(fibonacci.fib2361)}${
      !pool.meets70PctThreshold ? ' and 70%+ volume absorption' : ''
    } before committing.`;
  }

  return {
    decisionLabel,
    decisionTone,
    decisionSub,
    fibStateLabel,
    shortNarrative: `${structureSentence} ${poolSentence} ${actionSentence}`,
  };
}

export function MarketSummaryBox({
  symbol,
  timeframe,
  currentPrice,
  analysis,
  volumePoolOverride,
  lastUpdatedAt,
}: MarketSummaryBoxProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const tfLabel = timeframe.toUpperCase();

  if (!analysis) {
    return (
      <section
        aria-label="Overall Summary and Final Decision"
        className="slab-surface rounded-xl p-4 sm:p-5 space-y-2"
      >
        <div className="flex items-center gap-2">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900">
            Overall Summary &amp; Final Decision
          </h2>
        </div>
        <p className="text-xs text-slate-500">
          Loading {baseAsset}/USDT · {tfLabel} market structure...
        </p>
      </section>
    );
  }

  const pool = volumePoolOverride ?? analysis.volumePool;
  const { decisionLabel, decisionTone, decisionSub, fibStateLabel, shortNarrative } =
    buildShortSummary(tfLabel, analysis, pool);

  const gBuy = (pool.mainPool?.goldenBuyCount ?? 0) + (pool.formingPool?.goldenBuyCount ?? 0);
  const gSell = (pool.mainPool?.goldenSellCount ?? 0) + (pool.formingPool?.goldenSellCount ?? 0);

  return (
    <section
      aria-label="Overall Summary and Final Decision"
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/80"
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Compass className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-900 truncate">
            Overall Summary &amp; Final Decision
          </h2>
        </div>

        <div className="text-[11px] font-mono tabular-nums text-slate-500 flex items-center gap-2">
          <span className="font-semibold text-slate-800">
            {baseAsset}/USDT · {tfLabel}
          </span>
          {currentPrice !== null && currentPrice > 0 && (
            <>
              <span aria-hidden="true">·</span>
              <span>${formatPrice(currentPrice)}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>{analysis.candleCloseConfirmed ? 'Closed Candle' : 'Live Forming'}</span>
          {lastUpdatedAt ? (
            <span className="hidden sm:inline text-slate-400">
              · {formatTimestampUTC(lastUpdatedAt)}
            </span>
          ) : null}
        </div>
      </div>

      {/* Decision Banner & Key Levels */}
      <div className="px-4 sm:px-5 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className={`text-sm sm:text-base font-display font-bold ${decisionTone}`}>
            Final Decision: {decisionLabel}
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-xs font-medium text-slate-600">{decisionSub}</span>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs font-mono tabular-nums shrink-0">
          <div>
            <span className="text-[11px] font-sans text-slate-500 block">23.61% Trigger</span>
            <span className="font-semibold text-amber-700">
              {analysis.fibonacci ? `$${formatPrice(analysis.fibonacci.fib2361)}` : '—'}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-sans text-slate-500 block">Target</span>
            <span className="font-semibold text-emerald-700">
              {analysis.primaryTarget !== null ? `$${formatPrice(analysis.primaryTarget)}` : '—'}
            </span>
          </div>
          <div>
            <span className="text-[11px] font-sans text-slate-500 block">Stop-Loss</span>
            <span className="font-semibold text-rose-700">
              {analysis.suggestedStopLoss !== null
                ? `$${formatPrice(analysis.suggestedStopLoss)}`
                : '—'}
            </span>
          </div>
        </div>
      </div>

      {/* 4 Clean Status Tiles for Selected Timeframe */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 text-xs">
        <div className="px-4 sm:px-5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-slate-500">Structure ({tfLabel})</div>
          <div className="font-mono font-semibold text-slate-900">
            <span className={directionColor(analysis.trend)}>{analysis.trend}</span>
            <span className="text-slate-400"> → </span>
            <span className={directionColor(analysis.formingTrend)}>{analysis.formingTrend}</span>
          </div>
          <div className="text-[11px] text-slate-500">{formatPriceZone(analysis.priceZone)}</div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-slate-500">23.61% Fib Status</div>
          <div className="font-mono font-semibold text-slate-900">
            {analysis.fibonacci ? `$${formatPrice(analysis.fibonacci.fib2361)}` : '—'}
          </div>
          <div className="text-[11px] text-slate-500">{fibStateLabel}</div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-slate-500">Volume Pool (70% Goal)</div>
          <div
            className={`font-mono font-semibold ${
              pool.meets70PctThreshold ? 'text-emerald-700' : 'text-slate-900'
            }`}
          >
            {pool.mainPool ? `${pool.absorptionPct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-500">{pool.healthLabel}</div>
        </div>

        <div className="px-4 sm:px-5 py-2.5 space-y-0.5">
          <div className="text-[11px] text-slate-500">Golden &amp; XXX Signal</div>
          <div className="font-mono font-semibold text-amber-700">
            {gBuy}▲ Buy · {gSell}▼ Sell
          </div>
          <div className="text-[11px] text-slate-500">{formatXxxShort(analysis.xxx.status)}</div>
        </div>
      </div>

      {/* Short Current Situation Narrative */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/40">
        <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed tabular-nums">
          {shortNarrative}
        </p>
      </div>
    </section>
  );
}
