import type {
  ChannelDirection,
  SingleTimeframeAnalysis,
  Timeframe,
} from '../types/market';
import { formatCompactNumber, formatPrice, formatTimestampUTC } from '../utils/formatters';

export const ALL_TIMEFRAMES: Timeframe[] = ['1d', '4h', '1h', '15m', '5m', '1m'];
export const HTF_TIMEFRAMES: Timeframe[] = ['1d', '4h', '1h'];
export const LTF_TIMEFRAMES: Timeframe[] = ['15m', '5m', '1m'];

export interface TimeframeConditionSummary {
  timeframe: Timeframe;
  tierLabel: 'HTF Anchor' | 'LTF Execution';
  analysis: SingleTimeframeAnalysis | null;
  isLoaded: boolean;
  headline: string;
  channelsSummary: string;
  fibSummary: string;
  volumeSummary: string;
  goldenAndXxxSummary: string;
  fullConditionNarrative: string;
}

export type ConsensusBias = ChannelDirection | 'MIXED';

export interface GlobalMarketSummary {
  symbol: string;
  baseAsset: string;
  currentPrice: number;
  loadedCount: number;
  totalTimeframes: number;
  actionBias: 'LONG' | 'SHORT' | 'WAIT';
  overallVerdict: string;
  htfBias: ConsensusBias;
  ltfBias: ConsensusBias;
  htfBiasSummary: string;
  ltfBiasSummary: string;
  channelsOverview: string;
  fibOverview: string;
  volumeOverview: string;
  goldenAndXxxOverview: string;
  finalThinkingNarrative: string;
  keyDecisionLevel: string;
  upsideFocusLevel: string;
  downsideRiskLevel: string;
  totals: {
    confirmedLongs: number;
    confirmedShorts: number;
    formingLongs: number;
    formingShorts: number;
    bullishMainCount: number;
    bearishMainCount: number;
    sidewaysMainCount: number;
    met70PctCount: number;
    building70PctCount: number;
    totalGoldenBuy: number;
    totalGoldenSell: number;
    xxxBullishTfs: Timeframe[];
    xxxBearishTfs: Timeframe[];
    in2361Tfs: Timeframe[];
    crossedUp2361Tfs: Timeframe[];
    crossedDown2361Tfs: Timeframe[];
  };
  conditionsByTimeframe: Record<Timeframe, TimeframeConditionSummary>;
}

function summarizeDirectionConsensus(
  analyses: Array<SingleTimeframeAnalysis | null>
): ConsensusBias {
  let score = 0;
  let hasBull = false;
  let hasBear = false;
  for (const a of analyses) {
    if (!a) continue;
    if (a.setupDirection === 'LONG') {
      score += a.signalStatus === 'CONFIRMED' ? 2 : 1;
      hasBull = true;
    } else if (a.setupDirection === 'SHORT') {
      score -= a.signalStatus === 'CONFIRMED' ? 2 : 1;
      hasBear = true;
    } else if (a.trend === 'BULLISH') {
      score += 1;
      hasBull = true;
    } else if (a.trend === 'BEARISH') {
      score -= 1;
      hasBear = true;
    }
  }
  if (score >= 2) return 'BULLISH';
  if (score <= -2) return 'BEARISH';
  if (hasBull && hasBear) return 'MIXED';
  if (score > 0) return 'BULLISH';
  if (score < 0) return 'BEARISH';
  return 'SIDEWAYS';
}

function describeFibState(a: SingleTimeframeAnalysis): string {
  const fib = a.fibonacci;
  if (!fib) return 'No Fibonacci range yet (awaiting main channel).';

  const statusText = fib.in2361Zone
    ? 'inside the key entry zone'
    : fib.crossed2361Upward
    ? 'crossed upward above the key entry level'
    : fib.crossed2361Downward
    ? 'crossed downward below the key entry level'
    : a.currentPrice >= fib.fib2361
    ? 'trading above key entry support'
    : 'trading below key entry resistance';

  const formingFibNote = a.extraFibonacci
    ? ` Active Forming Trigger ($${formatPrice(a.extraFibonacci.fib2361)}, swing $${formatPrice(
        a.extraFibonacci.bottomPrice
      )}–$${formatPrice(a.extraFibonacci.topPrice)}).`
    : a.formingFibonacci
    ? ` Forming Trigger sits at $${formatPrice(a.formingFibonacci.fib2361)}.`
    : '';

  return (
    `Main Range (${fib.channelDirection === 'BEARISH' ? 'Peak → Bottom' : 'Bottom → Peak'}): ` +
    `Key Entry at $${formatPrice(fib.fib2361)} (zone $${formatPrice(fib.fib2361ZoneLow)}–$${formatPrice(
      fib.fib2361ZoneHigh
    )}), currently ${statusText}. ` +
    `Retracement steps: Mid-Low $${formatPrice(fib.fib382)} · Equilibrium $${formatPrice(fib.fib500)} · Deep $${formatPrice(
      fib.fib618
    )} · Anchor High $${formatPrice(fib.fib100)} · Anchor Low $${formatPrice(fib.fib0)}.${formingFibNote}`
  );
}

function describeChannels(a: SingleTimeframeAnalysis): string {
  const main = a.mainChannel;
  const forming = a.secondaryChannel && a.secondaryChannel !== main ? a.secondaryChannel : null;

  const mainText = main
    ? `Main ${main.direction} (${main.quality}, ${main.totalTouches} touches, ${(
        main.containmentRatio * 100
      ).toFixed(0)}% inside, ${formatTimestampUTC(main.startTime)} → ${formatTimestampUTC(
        main.endTime
      )}, range $${formatPrice(main.channelSwingLow)}–$${formatPrice(main.channelSwingHigh)}).`
    : `No locked Main channel yet (trend ${a.trend}).`;

  const formingText = forming
    ? ` Forming ${forming.direction} (${forming.quality}, ${forming.totalTouches} touches, from ${formatTimestampUTC(
        forming.startTime
      )}, range $${formatPrice(forming.channelSwingLow)}–$${formatPrice(
        forming.channelSwingHigh
      )}).`
    : ` Forming trend is ${a.formingTrend}.`;

  const zoneLabel =
    a.priceZone === 'OUTSIDE_ABOVE'
      ? 'Price is above Main channel.'
      : a.priceZone === 'OUTSIDE_BELOW'
      ? 'Price is below Main channel.'
      : a.priceZone === 'UPPER_CHANNEL'
      ? 'Price is in upper Main channel.'
      : a.priceZone === 'LOWER_CHANNEL'
      ? 'Price is in lower Main channel.'
      : a.priceZone === 'MIDDLE_CHANNEL'
      ? 'Price is in mid Main channel.'
      : '';

  return `${mainText}${formingText} ${zoneLabel}`.trim();
}

function describeVolumePool(a: SingleTimeframeAnalysis, baseAsset: string): string {
  const vp = a.volumePool;
  const mp = vp.mainPool;
  const fp = vp.formingPool;

  if (!mp) {
    return vp.summary;
  }

  const mainNetSigned = mp.netSignedVolume;
  const mainNetLabel =
    mainNetSigned >= 0
      ? `Net Buy +${formatCompactNumber(mainNetSigned)} ${baseAsset}`
      : `Net Sell ${formatCompactNumber(Math.abs(mainNetSigned))} ${baseAsset}`;

  const mainPart =
    `Main ${mp.candleCount} bars (${mp.greenCandleCount} Green ${formatCompactNumber(
      mp.buyVolume
    )} / ${mp.redCandleCount} Red ${formatCompactNumber(
      mp.sellVolume
    )} ${baseAsset}, ${mainNetLabel}; baseline ${formatCompactNumber(vp.targetBaseVolume)} ${baseAsset}).`;

  if (!fp) {
    return `${mainPart} Forming phase has 0 post-climax bars so far.`;
  }

  const fNet = fp.netSignedVolume;
  const fLead =
    fNet > 0
      ? `Final Net Buy +${formatCompactNumber(fNet)} ${baseAsset}`
      : fNet < 0
      ? `Final Net Sell ${formatCompactNumber(Math.abs(fNet))} ${baseAsset}`
      : `Even Net 0 ${baseAsset}`;

  const formingPart =
    ` Forming ${fp.candleCount} bars (${fp.greenCandleCount} Green ${formatCompactNumber(
      fp.buyVolume
    )} / ${fp.redCandleCount} Red ${formatCompactNumber(
      fp.sellVolume
    )} ${baseAsset}, ${fLead}) = ${vp.absorptionPct.toFixed(1)}% vs 70% target (${vp.healthLabel}).`;

  return `${mainPart}${formingPart}`;
}

function describeGoldenAndXxx(a: SingleTimeframeAnalysis, baseAsset: string): string {
  const mp = a.volumePool.mainPool;
  const fp = a.volumePool.formingPool;
  const gBuy = (mp?.goldenBuyCount ?? 0) + (fp?.goldenBuyCount ?? 0);
  const gSell = (mp?.goldenSellCount ?? 0) + (fp?.goldenSellCount ?? 0);
  const gTotal = gBuy + gSell;

  const peakVol = Math.max(mp?.highestVolumeValue ?? 0, fp?.highestVolumeValue ?? 0);
  const goldenPart =
    gTotal > 0
      ? `Golden High-Vol: ${gTotal} bars (${gBuy}▲ Buy · ${gSell}▼ Sell, peak ${formatCompactNumber(
          peakVol
        )} ${baseAsset}).`
      : 'Golden High-Vol: 0 extreme spikes flagged.';

  const xxxLabel =
    a.xxx.status === 'XXX_BULLISH_REVERSAL'
      ? 'XXX Bullish Reversal active'
      : a.xxx.status === 'XXX_BEARISH_REVERSAL'
      ? 'XXX Bearish Reversal active'
      : a.xxx.status === 'WICK_ONLY_PENETRATION'
      ? 'Wick-only penetration (stop-hunt watch)'
      : a.xxx.status === 'SUSTAINED_BREAKOUT'
      ? 'Sustained breakout beyond channel'
      : 'No XXX trap detected';

  const closePart = a.candleCloseConfirmed ? 'Latest candle closed.' : 'Latest candle still forming.';
  return `${goldenPart} XXX: ${xxxLabel}. ${closePart}`;
}

function buildConditionSummary(
  tf: Timeframe,
  analysis: SingleTimeframeAnalysis | null,
  baseAsset: string
): TimeframeConditionSummary {
  const tierLabel = HTF_TIMEFRAMES.includes(tf) ? 'HTF Anchor' : 'LTF Execution';
  if (!analysis) {
    return {
      timeframe: tf,
      tierLabel,
      analysis: null,
      isLoaded: false,
      headline: `Awaiting ${tf.toUpperCase()} candle data`,
      channelsSummary: 'Not loaded yet.',
      fibSummary: 'Not loaded yet.',
      volumeSummary: 'Not loaded yet.',
      goldenAndXxxSummary: 'Not loaded yet.',
      fullConditionNarrative: `${tf.toUpperCase()} data is loading or not yet scanned.`,
    };
  }

  const channelsSummary = describeChannels(analysis);
  const fibSummary = describeFibState(analysis);
  const volumeSummary = describeVolumePool(analysis, baseAsset);
  const goldenAndXxxSummary = describeGoldenAndXxx(analysis, baseAsset);

  const bm = analysis.blackmoney;
  const dirText =
    bm.phase === 'AVOID_SHORT_POOL_HEALTHY'
      ? 'Wait · Pool >30% (Avoid Short)'
      : bm.phase === 'AVOID_LONG_POOL_HEALTHY'
      ? 'Wait · Sell Pool >30% (Avoid Long)'
      : bm.phase === 'COUNTER_SHORT_RISKY'
      ? bm.missedEntry
        ? 'Wait · Missed Pullback'
        : 'Wait · Unconfirmed Pullback (Stay Patient)'
      : bm.phase === 'COUNTER_LONG_RISKY'
      ? bm.missedEntry
        ? 'Wait · Missed Bounce'
        : 'Wait · Unconfirmed Bounce (Stay Patient)'
      : bm.phase === 'COUNTER_TARGET_HIT_BULL_WATCH'
      ? 'Form Lower Hit · Wait Reversal or Breakdown'
      : bm.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH'
      ? 'Form Upper Hit · Wait Reversal or Breakout'
      : bm.phase === 'FORMING_BREAK_BEARISH_REVIVED'
      ? analysis.signalStatus === 'CONFIRMED'
        ? 'Confirmed Short · Bearish Revived'
        : 'Wait · Bearish Continuation Forming'
      : bm.phase === 'FORMING_BREAK_BULLISH_REVIVED'
      ? analysis.signalStatus === 'CONFIRMED'
        ? 'Confirmed Long · Bullish Revived'
        : 'Wait · Bullish Continuation Forming'
      : bm.phase === 'CONSOLIDATING_FORMING'
      ? 'Between Key Zones · Wait & Stay Patient'
      : analysis.setupDirection === 'NONE'
      ? 'Wait · Stay Patient'
      : bm.missedEntry
      ? `Wait · Missed ${analysis.setupDirection} (${Math.round(bm.moveProgressPct)}%)`
      : `${analysis.setupDirection} ${analysis.setupType}`;
  const headline = `${analysis.signalStatus} · ${dirText} (Main ${analysis.trend} / Forming ${analysis.formingTrend})`;

  const entryTargetNote =
    analysis.signalStatus === 'CONFIRMED' &&
    analysis.potentialEntry !== null &&
    analysis.primaryTarget !== null
      ? ` Confirmed entry near $${formatPrice(analysis.potentialEntry)} targeting $${formatPrice(
          analysis.primaryTarget
        )}${
          analysis.suggestedStopLoss !== null
            ? ` with invalidation around $${formatPrice(analysis.suggestedStopLoss)}`
            : ''
        }.`
      : analysis.potentialEntry !== null
      ? ` Watching key entry zone around $${formatPrice(analysis.potentialEntry)} — stay patient for Pool & close confirmation.`
      : '';

  const blackmoneyNote =
    bm.phase === 'COUNTER_TARGET_HIT_BULL_WATCH' && bm.formingLowerBand !== null
      ? ` Counter-short hit Forming Lower Band ($${formatPrice(
          bm.formingLowerBand
        )}) — avoid late shorting and watch bullish reversal or breakdown with Net Sell.`
      : bm.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH' && bm.formingUpperBand !== null
      ? ` Counter-long hit Forming Upper Band ($${formatPrice(
          bm.formingUpperBand
        )}) — avoid late longing and watch bearish reversal or breakout with Net Buy.`
      : bm.missedEntry
      ? ` Missed entry alert: ${Math.round(bm.moveProgressPct)}% of the move is already completed; avoid chasing.`
      : '';

  const invalidNote = analysis.invalidationWarning
    ? ` Warning: ${analysis.invalidationWarning}`
    : '';

  const fullConditionNarrative = `${channelsSummary} ${fibSummary} ${volumeSummary} ${goldenAndXxxSummary}${entryTargetNote}${blackmoneyNote}${invalidNote}`;

  return {
    timeframe: tf,
    tierLabel,
    analysis,
    isLoaded: true,
    headline,
    channelsSummary,
    fibSummary,
    volumeSummary,
    goldenAndXxxSummary,
    fullConditionNarrative,
  };
}

export class MarketSummaryEngine {
  static summarize(
    symbol: string,
    analysesMap: Partial<Record<Timeframe, SingleTimeframeAnalysis | null>>,
    fallbackPrice?: number | null
  ): GlobalMarketSummary {
    const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;

    const conditionsByTimeframe = {} as Record<Timeframe, TimeframeConditionSummary>;
    let loadedCount = 0;
    let latestPrice = fallbackPrice ?? 0;

    let confirmedLongs = 0;
    let confirmedShorts = 0;
    let formingLongs = 0;
    let formingShorts = 0;
    let bullishMainCount = 0;
    let bearishMainCount = 0;
    let sidewaysMainCount = 0;
    let met70PctCount = 0;
    let building70PctCount = 0;
    let totalGoldenBuy = 0;
    let totalGoldenSell = 0;
    const xxxBullishTfs: Timeframe[] = [];
    const xxxBearishTfs: Timeframe[] = [];
    const in2361Tfs: Timeframe[] = [];
    const crossedUp2361Tfs: Timeframe[] = [];
    const crossedDown2361Tfs: Timeframe[] = [];

    for (const tf of ALL_TIMEFRAMES) {
      const a = analysesMap[tf] ?? null;
      conditionsByTimeframe[tf] = buildConditionSummary(tf, a, baseAsset);
      if (!a) continue;

      loadedCount += 1;
      if (a.currentPrice > 0) latestPrice = a.currentPrice;

      if (a.trend === 'BULLISH') bullishMainCount += 1;
      else if (a.trend === 'BEARISH') bearishMainCount += 1;
      else sidewaysMainCount += 1;

      if (a.setupDirection === 'LONG') {
        if (a.signalStatus === 'CONFIRMED') confirmedLongs += 1;
        else if (a.signalStatus === 'FORMING') formingLongs += 1;
      } else if (a.setupDirection === 'SHORT') {
        if (a.signalStatus === 'CONFIRMED') confirmedShorts += 1;
        else if (a.signalStatus === 'FORMING') formingShorts += 1;
      }

      if (a.volumePool.meets70PctThreshold) met70PctCount += 1;
      else if (a.volumePool.healthStatus === 'BUILDING') building70PctCount += 1;

      totalGoldenBuy +=
        (a.volumePool.mainPool?.goldenBuyCount ?? 0) +
        (a.volumePool.formingPool?.goldenBuyCount ?? 0);
      totalGoldenSell +=
        (a.volumePool.mainPool?.goldenSellCount ?? 0) +
        (a.volumePool.formingPool?.goldenSellCount ?? 0);

      if (a.xxx.status === 'XXX_BULLISH_REVERSAL') xxxBullishTfs.push(tf);
      if (a.xxx.status === 'XXX_BEARISH_REVERSAL') xxxBearishTfs.push(tf);

      if (a.fibonacci?.in2361Zone) in2361Tfs.push(tf);
      if (a.fibonacci?.crossed2361Upward) crossedUp2361Tfs.push(tf);
      if (a.fibonacci?.crossed2361Downward) crossedDown2361Tfs.push(tf);
    }

    const htfAnalyses = HTF_TIMEFRAMES.map((tf) => analysesMap[tf] ?? null);
    const ltfAnalyses = LTF_TIMEFRAMES.map((tf) => analysesMap[tf] ?? null);

    const htfBias = summarizeDirectionConsensus(htfAnalyses);
    const ltfBias = summarizeDirectionConsensus(ltfAnalyses);

    const htfTags = HTF_TIMEFRAMES.map((tf) => {
      const a = analysesMap[tf];
      if (!a) return `${tf.toUpperCase()} —`;
      return `${tf.toUpperCase()} ${
        a.signalStatus === 'CONFIRMED' && a.setupDirection !== 'NONE' ? a.setupDirection : 'WAIT'
      }`;
    }).join(' · ');

    const ltfTags = LTF_TIMEFRAMES.map((tf) => {
      const a = analysesMap[tf];
      if (!a) return `${tf.toUpperCase()} —`;
      return `${tf.toUpperCase()} ${
        a.signalStatus === 'CONFIRMED' && a.setupDirection !== 'NONE' ? a.setupDirection : 'WAIT'
      }`;
    }).join(' · ');

    // Determine Overall Decision & Action Bias strictly from gathered signals
    let actionBias: 'LONG' | 'SHORT' | 'WAIT' = 'WAIT';
    let overallVerdict = 'Scanning All Timeframes';

    const htfConfirmedLong = htfAnalyses.some(
      (a) => a && a.signalStatus === 'CONFIRMED' && a.setupDirection === 'LONG'
    );
    const htfConfirmedShort = htfAnalyses.some(
      (a) => a && a.signalStatus === 'CONFIRMED' && a.setupDirection === 'SHORT'
    );

    const hasAnyCounterShortLtf = ltfAnalyses.some(
      (a) =>
        a &&
        (a.blackmoney.phase === 'COUNTER_SHORT_RISKY' ||
          a.blackmoney.phase === 'COUNTER_TARGET_HIT_BULL_WATCH')
    );
    const hasAnyCounterLongLtf = ltfAnalyses.some(
      (a) =>
        a &&
        (a.blackmoney.phase === 'COUNTER_LONG_RISKY' ||
          a.blackmoney.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH')
    );

    if (loadedCount === 0) {
      actionBias = 'WAIT';
      overallVerdict = 'Awaiting Multi-Timeframe Data';
    } else if (
      (confirmedLongs >= 3 && confirmedShorts === 0) ||
      (htfBias === 'BULLISH' && ltfBias === 'BULLISH' && confirmedLongs >= 1)
    ) {
      actionBias = 'LONG';
      overallVerdict =
        htfConfirmedLong && ltfBias === 'BULLISH'
          ? 'Bullish Alignment Confirmed Across HTF & LTF'
          : 'Bullish Setup Confirmed — LTF & HTF Supporting Longs';
    } else if (
      (confirmedShorts >= 3 && confirmedLongs === 0) ||
      (htfBias === 'BEARISH' && ltfBias === 'BEARISH' && confirmedShorts >= 1)
    ) {
      actionBias = 'SHORT';
      overallVerdict =
        htfConfirmedShort && ltfBias === 'BEARISH'
          ? 'Bearish Alignment Confirmed Across HTF & LTF'
          : 'Bearish Setup Confirmed — LTF & HTF Supporting Shorts';
    } else if (hasAnyCounterShortLtf) {
      actionBias = 'WAIT';
      overallVerdict =
        'Wait · Counter Pullback Between Zones — Stay Patient Until Key Zone Reclaim or Breakdown';
    } else if (hasAnyCounterLongLtf) {
      actionBias = 'WAIT';
      overallVerdict =
        'Wait · Counter Bounce Between Zones — Stay Patient Until Key Zone Breakdown or Breakout';
    } else if (htfBias === 'BULLISH' && formingLongs + confirmedLongs > formingShorts + confirmedShorts) {
      actionBias = 'WAIT';
      overallVerdict =
        'Wait · Stay Patient Around Key Zones — Await Pool & Closed-Candle Confirmation';
    } else if (htfBias === 'BEARISH' && formingShorts + confirmedShorts > formingLongs + confirmedLongs) {
      actionBias = 'WAIT';
      overallVerdict =
        'Wait · Stay Patient Around Key Zones — Await Pool & Breakdown Confirmation';
    } else if (htfBias !== ltfBias && htfBias !== 'SIDEWAYS' && ltfBias !== 'SIDEWAYS') {
      actionBias = 'WAIT';
      overallVerdict = `Wait · HTF ${htfBias} vs LTF ${ltfBias} — Stay Patient Between Key Zones`;
    } else if (formingLongs > formingShorts && met70PctCount >= 1) {
      actionBias = 'WAIT';
      overallVerdict = 'Wait · Bullish Absorption Building — Await Key Zone Close Confirmation';
    } else if (formingShorts > formingLongs && met70PctCount >= 1) {
      actionBias = 'WAIT';
      overallVerdict = 'Wait · Distribution Building — Await Key Zone Breakdown Confirmation';
    } else {
      actionBias = 'WAIT';
      overallVerdict = 'Wait & Stay Patient — Between Zones or Awaiting Pool + Close Confirmation';
    }

    // Domain Pillars Overview
    const channelsOverview =
      `Main structure across ${loadedCount}/6 timeframes: ${bearishMainCount} Bearish, ` +
      `${bullishMainCount} Bullish, ${sidewaysMainCount} Sideways. ` +
      HTF_TIMEFRAMES.map((tf) => {
        const a = analysesMap[tf];
        return a ? `${tf.toUpperCase()} ${a.trend}→${a.formingTrend}` : null;
      })
        .filter(Boolean)
        .join(' · ');

    const fibParts: string[] = [];
    if (in2361Tfs.length > 0) {
      fibParts.push(`Inside key entry zone: ${in2361Tfs.map((t) => t.toUpperCase()).join(', ')}`);
    }
    if (crossedUp2361Tfs.length > 0) {
      fibParts.push(`Reclaimed entry upward: ${crossedUp2361Tfs.map((t) => t.toUpperCase()).join(', ')}`);
    }
    if (crossedDown2361Tfs.length > 0) {
      fibParts.push(`Broke entry downward: ${crossedDown2361Tfs.map((t) => t.toUpperCase()).join(', ')}`);
    }
    const anchorFib4h = analysesMap['4h']?.fibonacci ?? analysesMap['1d']?.fibonacci ?? analysesMap['1h']?.fibonacci;
    if (anchorFib4h) {
      fibParts.push(
        `HTF Anchor Trigger $${formatPrice(anchorFib4h.fib2361)} (Mid $${formatPrice(
          anchorFib4h.fib500
        )} · Deep $${formatPrice(anchorFib4h.fib618)})`
      );
    }
    const fibOverview = fibParts.length > 0 ? fibParts.join(' · ') : 'Awaiting key entry zones.';

    const poolRows = ALL_TIMEFRAMES.map((tf) => {
      const a = analysesMap[tf];
      if (!a || !a.volumePool.mainPool) return null;
      return `${tf.toUpperCase()} ${a.volumePool.absorptionPct.toFixed(0)}%`;
    })
      .filter(Boolean)
      .join(' · ');

    const volumeOverview =
      `${met70PctCount}/${loadedCount} TFs hit the 70% counter-volume threshold (${building70PctCount} building). ` +
      (poolRows ? `Absorption vs Main: ${poolRows}.` : '');

    const xxxParts: string[] = [];
    if (xxxBullishTfs.length > 0) {
      xxxParts.push(`XXX Bullish Reversal on ${xxxBullishTfs.map((t) => t.toUpperCase()).join(', ')}`);
    }
    if (xxxBearishTfs.length > 0) {
      xxxParts.push(`XXX Bearish Reversal on ${xxxBearishTfs.map((t) => t.toUpperCase()).join(', ')}`);
    }
    if (xxxParts.length === 0) {
      xxxParts.push('No active XXX reversals triggered');
    }
    const goldenLead =
      totalGoldenBuy > totalGoldenSell
        ? 'Golden Buy spikes lead'
        : totalGoldenSell > totalGoldenBuy
        ? 'Golden Sell spikes lead'
        : 'Golden spikes balanced';
    const goldenAndXxxOverview = `Golden High-Vol total: ${totalGoldenBuy}▲ Buy vs ${totalGoldenSell}▼ Sell (${goldenLead}). ${xxxParts.join(
      ' · '
    )}.`;

    // Anchor key price levels from 4h -> 1h -> 1d -> 15m
    const primaryAnchor =
      analysesMap['4h'] ?? analysesMap['1h'] ?? analysesMap['1d'] ?? analysesMap['15m'] ?? analysesMap['5m'] ?? analysesMap['1m'] ?? null;

    const keyDecisionLevel = primaryAnchor?.fibonacci
      ? `${primaryAnchor.timeframe.toUpperCase()} Key Entry Zone $${formatPrice(
          primaryAnchor.fibonacci.fib2361ZoneLow
        )}–$${formatPrice(primaryAnchor.fibonacci.fib2361ZoneHigh)}`
      : primaryAnchor?.potentialEntry
      ? `$${formatPrice(primaryAnchor.potentialEntry)}`
      : '—';

    const upsideFocusLevel = primaryAnchor?.fibonacci
      ? primaryAnchor.trend === 'BEARISH'
        ? `38.2% $${formatPrice(primaryAnchor.fibonacci.fib382)} → 100% $${formatPrice(
            primaryAnchor.fibonacci.fib100
          )}`
        : `Fib 0% Peak $${formatPrice(primaryAnchor.fibonacci.fib0)}`
      : primaryAnchor?.primaryTarget
      ? `$${formatPrice(primaryAnchor.primaryTarget)}`
      : '—';

    const downsideRiskLevel = primaryAnchor?.suggestedStopLoss
      ? `$${formatPrice(primaryAnchor.suggestedStopLoss)}`
      : primaryAnchor?.fibonacci
      ? `$${formatPrice(primaryAnchor.fibonacci.bottomPrice)}`
      : '—';

    // Cohesive Final Thinking Paragraph
    const setupTally = `${confirmedLongs} confirmed / ${formingLongs} forming Long vs ${confirmedShorts} confirmed / ${formingShorts} forming Short`;
    const volumeFinalClause =
      met70PctCount >= 2
        ? `Counter-volume absorption has already cleared the 70% threshold on ${met70PctCount} timeframes, showing real capital rotation against prior channels.`
        : building70PctCount >= 1
        ? `Forming volume is building (${building70PctCount} timeframe approaching 70%), though full 70% supply/demand absorption is not yet complete across higher timeframes.`
        : `Forming counter-volume remains early across timeframes (<40% of prior Main channel baselines), meaning the previous supply or demand pool still holds structural control.`;

    const goldenClause =
      totalGoldenBuy > totalGoldenSell
        ? `Golden high-volume climax candles lean toward buyers (${totalGoldenBuy}▲ vs ${totalGoldenSell}▼).`
        : totalGoldenSell > totalGoldenBuy
        ? `Golden high-volume climax candles lean toward sellers (${totalGoldenSell}▼ vs ${totalGoldenBuy}▲).`
        : `Golden high-volume spikes are evenly split (${totalGoldenBuy}▲ vs ${totalGoldenSell}▼).`;

    const actionClause =
      actionBias === 'LONG'
        ? `Final Decision: Favor LONG setups while price holds above ${keyDecisionLevel}, watching ${upsideFocusLevel} with invalidation below ${downsideRiskLevel}.`
        : actionBias === 'SHORT'
        ? `Final Decision: Favor SHORT setups while price stays capped below ${keyDecisionLevel}, watching downside targets with invalidation above ${downsideRiskLevel}.`
        : `Final Decision: WAIT & Stay Patient around ${keyDecisionLevel}. Only enter after Pool confirmation (70%+ reversal or drained continuation) and a closed candle cross/breakdown beyond the Key Entry/Exit/Revive zone.`;

    const xxxNarrativeClause =
      xxxBullishTfs.length || xxxBearishTfs.length ? `${xxxParts.join(' and ')}. ` : '';

    const finalThinkingNarrative =
      `Across ${loadedCount} analyzed timeframes, higher-timeframe structure (${htfTags}) is ${htfBias} while lower-timeframe execution (${ltfTags}) is ${ltfBias} (${setupTally}). ` +
      `${volumeFinalClause} ${goldenClause} ${xxxNarrativeClause}` +
      actionClause;

    return {
      symbol,
      baseAsset,
      currentPrice: latestPrice,
      loadedCount,
      totalTimeframes: ALL_TIMEFRAMES.length,
      actionBias,
      overallVerdict,
      htfBias,
      ltfBias,
      htfBiasSummary: htfTags,
      ltfBiasSummary: ltfTags,
      channelsOverview,
      fibOverview,
      volumeOverview,
      goldenAndXxxOverview,
      finalThinkingNarrative,
      keyDecisionLevel,
      upsideFocusLevel,
      downsideRiskLevel,
      totals: {
        confirmedLongs,
        confirmedShorts,
        formingLongs,
        formingShorts,
        bullishMainCount,
        bearishMainCount,
        sidewaysMainCount,
        met70PctCount,
        building70PctCount,
        totalGoldenBuy,
        totalGoldenSell,
        xxxBullishTfs,
        xxxBearishTfs,
        in2361Tfs,
        crossedUp2361Tfs,
        crossedDown2361Tfs,
      },
      conditionsByTimeframe,
    };
  }
}
