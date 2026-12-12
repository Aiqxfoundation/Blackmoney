import type {
  Candle,
  SingleTimeframeAnalysis,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatPrice } from './formatters';

export type StrategyAlertSeverity = 'CONFIRMED' | 'WAIT' | 'TRAP' | 'INVALIDATED';

export type StrategyAlertCode =
  | 'CONFIRMED_LONG'
  | 'CONFIRMED_SHORT'
  | 'INVALIDATED'
  | 'SELLERS_CONTROL_BELOW_FORMING'
  | 'BUYERS_CONTROL_ABOVE_FORMING'
  | 'FORMING_FIB_REVERSAL'
  | 'RISKY_SHORT_BULL_POOL_HOLDS'
  | 'RISKY_LONG_BEAR_POOL_HOLDS'
  | 'TRAP_INSIDE_FORMING'
  | 'WAIT_POOL_70'
  | 'WAIT_2361_CLOSE'
  | 'WAIT_NEUTRAL';

export interface StrategyAlertState {
  code: StrategyAlertCode;
  severity: StrategyAlertSeverity;
  stateKey: string;
  decisionLabel: 'LONG' | 'SHORT' | 'WATCH LONG' | 'WATCH SHORT' | 'WAIT';
  publicDecisionLabel: 'LONG' | 'SHORT' | 'WAIT';
  advanceHeadline: string;
  publicHeadline: string;
  advanceBrief: string;
  publicBrief: string;
  entryActionTitle: string;
  entryPriceLabel: string;
  invalidationLabel: string;
  targetLabel: string;
  stopLabel: string;
  closedBeyond2361: boolean;
  poolMet70: boolean;
  hasGoldenBoost: boolean;
  toastTitle: string;
  toastMessage: string;
}

/**
 * Returns an accurate, Fib-anchored description of where current price sits relative to Main & Forming levels.
 */
export function formatTruePricePosition(analysis: SingleTimeframeAnalysis): string {
  const fib = analysis.fibonacci;
  const formFib = analysis.formingFibonacci;
  const price = analysis.currentPrice;

  if (!fib) return 'No locked Main channel';

  const span = Math.max(fib.topPrice - fib.bottomPrice, price * 0.001);
  let mainPos: string;

  if (analysis.trend === 'BEARISH') {
    if (price < fib.fib0) {
      mainPos = 'Below Main Low';
    } else if (price <= fib.fib0 + span * 0.06) {
      mainPos = 'At Main Low';
    } else if (fib.in2361Zone) {
      mainPos = 'Inside Main 23.61% Zone';
    } else if (price < fib.fib2361) {
      mainPos = 'Below Main 23.61%';
    } else if (price >= fib.fib100) {
      mainPos = 'Above Main Peak';
    } else {
      mainPos = 'Above Main 23.61%';
    }
  } else if (analysis.trend === 'BULLISH') {
    if (price > fib.fib0) {
      mainPos = 'Above Main Peak';
    } else if (price >= fib.fib0 - span * 0.06) {
      mainPos = 'At Main Peak';
    } else if (fib.in2361Zone) {
      mainPos = 'Inside Main 23.61% Zone';
    } else if (price > fib.fib2361) {
      mainPos = 'Above Main 23.61%';
    } else if (price <= fib.fib100) {
      mainPos = 'Below Main Bottom';
    } else {
      mainPos = 'Below Main 23.61%';
    }
  } else {
    mainPos = 'Neutral Range';
  }

  if (formFib) {
    if (formFib.channelDirection === 'BEARISH') {
      return price < formFib.fib2361 ? `${mainPos} · Below F 23.61%` : `${mainPos} · Above F 23.61%`;
    }
    if (formFib.channelDirection === 'BULLISH') {
      return price < formFib.fib2361 ? `${mainPos} · Below F 23.61%` : `${mainPos} · Above F 23.61%`;
    }
  }

  return mainPos;
}

export function evaluateLiveStrategyAlert(params: {
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  volumePool: VolumePoolComparison | null;
  activeRecord?: TrackedAnalysisRecord | null;
}): StrategyAlertState | null {
  const { candles, analysis, volumePool } = params;
  if (!analysis) return null;

  const pool = volumePool ?? analysis.volumePool;
  const tfLabel = analysis.timeframe.toUpperCase();
  const fib = analysis.fibonacci;
  const formFib = analysis.formingFibonacci;

  const closed = candles.filter((c) => c.isClosed);
  const lastClosed = closed[closed.length - 1] ?? null;
  const prevClosed = closed[closed.length - 2] ?? null;

  const gBuy = (pool.mainPool?.goldenBuyCount ?? 0) + (pool.formingPool?.goldenBuyCount ?? 0);
  const gSell = (pool.mainPool?.goldenSellCount ?? 0) + (pool.formingPool?.goldenSellCount ?? 0);
  const hasGoldenBoost = gBuy + gSell > 0;

  const dir = analysis.setupDirection;
  const poolMet70ForLong =
    pool.meets70PctThreshold && pool.targetDirection === 'BULLISH_ABSORPTION';
  const poolMet70ForShort =
    pool.meets70PctThreshold && pool.targetDirection === 'BEARISH_DISTRIBUTION';
  const drainedBearPoolForLong = Boolean(
    analysis.trend === 'BULLISH' &&
      dir === 'LONG' &&
      analysis.signalStatus === 'CONFIRMED' &&
      formFib?.channelDirection === 'BEARISH' &&
      !(pool.targetDirection === 'BEARISH_DISTRIBUTION' && pool.absorptionPct > 30)
  );
  const drainedBullPoolForShort = Boolean(
    analysis.trend === 'BEARISH' &&
      dir === 'SHORT' &&
      analysis.signalStatus === 'CONFIRMED' &&
      formFib?.channelDirection === 'BULLISH' &&
      !(pool.targetDirection === 'BULLISH_ABSORPTION' && pool.absorptionPct > 30)
  );
  const poolMet70 =
    dir === 'LONG'
      ? poolMet70ForLong
      : dir === 'SHORT'
      ? poolMet70ForShort
      : pool.meets70PctThreshold;
  const poolPctStr = `${pool.absorptionPct.toFixed(1)}%`;
  const main2361 = fib?.fib2361 ?? analysis.potentialEntry;
  const zoneLow = fib?.fib2361ZoneLow ?? null;
  const zoneHigh = fib?.fib2361ZoneHigh ?? null;

  const targetPriceStr =
    analysis.primaryTarget !== null
      ? `$${formatPrice(analysis.primaryTarget)}`
      : fib && fib.sourceChannelTier === 'PREVIOUS'
      ? `$${formatPrice(fib.fib100)}`
      : '—';
  const stopPriceStr =
    analysis.suggestedStopLoss !== null
      ? `$${formatPrice(analysis.suggestedStopLoss)}`
      : fib
      ? `$${formatPrice(fib.fib0)}`
      : '—';

  const triggerStr = main2361 !== null ? `$${formatPrice(main2361)}` : '—';

  const entryActionTitle =
    dir === 'LONG'
      ? 'Long Above'
      : dir === 'SHORT'
      ? 'Short Below'
      : 'Entry Trigger';

  const invalidationLabel =
    dir === 'LONG'
      ? zoneLow !== null
        ? `Close < $${formatPrice(zoneLow)}`
        : analysis.suggestedStopLoss !== null
        ? `Below ${stopPriceStr}`
        : '—'
      : dir === 'SHORT'
      ? zoneHigh !== null
        ? `Close > $${formatPrice(zoneHigh)}`
        : analysis.suggestedStopLoss !== null
        ? `Above ${stopPriceStr}`
        : '—'
      : fib
      ? `Main 0% $${formatPrice(fib.fib0)}`
      : '—';

  // Closed candle status against Main 23.61% & Forming 23.61%
  const closedAboveMain2361 = Boolean(
    fib && (lastClosed ? lastClosed.close >= fib.fib2361 : analysis.currentPrice >= fib.fib2361)
  );
  const closedBelowMain2361 = Boolean(
    fib && (lastClosed ? lastClosed.close <= fib.fib2361 : analysis.currentPrice <= fib.fib2361)
  );
  const closedAboveForming2361 = Boolean(
    formFib &&
      (lastClosed ? lastClosed.close >= formFib.fib2361 : analysis.currentPrice >= formFib.fib2361)
  );
  const closedBelowForming2361 = Boolean(
    formFib &&
      (lastClosed ? lastClosed.close <= formFib.fib2361 : analysis.currentPrice <= formFib.fib2361)
  );
  const closedBeyond2361 =
    dir === 'LONG'
      ? closedAboveMain2361 ||
        Boolean(poolMet70ForLong && formFib?.channelDirection === 'BULLISH' && closedAboveForming2361)
      : dir === 'SHORT'
      ? closedBelowMain2361 ||
        Boolean(poolMet70ForShort && formFib?.channelDirection === 'BEARISH' && closedBelowForming2361)
      : false;

  // Did a recent candle wick across Main 23.61% and close back inside (false break / trap)?
  const wickRejectedMainLong = Boolean(
    fib &&
      lastClosed &&
      lastClosed.high >= fib.fib2361 &&
      lastClosed.close < fib.fib2361
  );
  const wickRejectedMainShort = Boolean(
    fib &&
      lastClosed &&
      lastClosed.low <= fib.fib2361 &&
      lastClosed.close > fib.fib2361
  );

  // Check if Forming Fib closed back across its own 23.61% toward opposite Forming boundary
  const formingBullClosedBackBelow2361 = Boolean(
    formFib &&
      formFib.channelDirection === 'BULLISH' &&
      lastClosed &&
      lastClosed.close < formFib.fib2361 &&
      (formFib.crossed2361Downward || (prevClosed && prevClosed.close >= formFib.fib2361))
  );
  const formingBearClosedBackAbove2361 = Boolean(
    formFib &&
      formFib.channelDirection === 'BEARISH' &&
      lastClosed &&
      lastClosed.close > formFib.fib2361 &&
      (formFib.crossed2361Upward || (prevClosed && prevClosed.close <= formFib.fib2361))
  );

  // Trap signatures inside Forming channel
  const hasXxxTrapConflict =
    analysis.xxx.status === 'WICK_ONLY_PENETRATION' ||
    (dir === 'LONG' && analysis.xxx.status === 'XXX_BEARISH_REVERSAL') ||
    (dir === 'SHORT' && analysis.xxx.status === 'XXX_BULLISH_REVERSAL');

  const isInvalidatedNow =
    analysis.signalStatus === 'INVALIDATED' ||
    Boolean(
      fib &&
        prevClosed &&
        lastClosed &&
        ((dir === 'LONG' && prevClosed.close >= fib.fib2361 && lastClosed.close < fib.fib2361ZoneLow) ||
          (dir === 'SHORT' && prevClosed.close <= fib.fib2361 && lastClosed.close > fib.fib2361ZoneHigh))
    );

  // 1. INVALIDATED — Lost Main 23.61% zone on closed candle
  if (isInvalidatedNow && dir !== 'NONE') {
    const brokenZone =
      dir === 'LONG' && zoneLow !== null
        ? `$${formatPrice(zoneLow)}`
        : dir === 'SHORT' && zoneHigh !== null
        ? `$${formatPrice(zoneHigh)}`
        : triggerStr;

    return {
      code: 'INVALIDATED',
      severity: 'INVALIDATED',
      stateKey: `INVALIDATED:${dir}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: `Invalidated · Closed Past 23.61% Zone (${brokenZone})`,
      publicHeadline: 'Setup Invalidated · Waiting Mode Active',
      advanceBrief: `${tfLabel} closed past ${brokenZone} — avoid entries until a fresh candle closes ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      } with 70%+ pool.`,
      publicBrief: `Prior ${tfLabel} setup invalidated. Avoid entry until structure and volume rebuild.`,
      entryActionTitle,
      entryPriceLabel: `Wait · ${dir === 'LONG' ? `Above ${triggerStr}` : `Below ${triggerStr}`}`,
      invalidationLabel,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: false,
      poolMet70,
      hasGoldenBoost,
      toastTitle: `${tfLabel} Setup Invalidated`,
      toastMessage: `Closed past ${brokenZone}. Waiting for fresh reclaim ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      }.`,
    };
  }

  // 1B. RISKY SHORT BLOCKED WHILE BULLISH FORMING POOL HOLDS > 30% (e.g. 97.2% not sold off)
  if (
    analysis.trend === 'BEARISH' &&
    fib &&
    formFib &&
    formFib.channelDirection === 'BULLISH' &&
    pool.targetDirection === 'BULLISH_ABSORPTION' &&
    pool.absorptionPct > 30 &&
    analysis.currentPrice < formFib.fib2361
  ) {
    const f2361Str = `$${formatPrice(formFib.fib2361)}`;
    const fPeakStr = `$${formatPrice(formFib.fib0)}`;
    const fExtremeStr = `$${formatPrice(formFib.fib100)}`;
    const mainBrokenNote = closedBelowMain2361
      ? `Dipped below Main ${triggerStr}, but `
      : `Below F 23.61% (${f2361Str}), while `;

    return {
      code: 'RISKY_SHORT_BULL_POOL_HOLDS',
      severity: 'TRAP',
      stateKey: `RISKY_SHORT_BULL_POOL:${f2361Str}:${pool.meets70PctThreshold ? 'STRONG' : 'MID'}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: poolMet70ForLong
        ? `Waiting Mode · Avoid Risky Short (Pool Holds ${poolPctStr})`
        : `Waiting Mode · Avoid Short Until Pool ≤ 30% (${poolPctStr})`,
      publicHeadline: `Waiting Mode · Risky Short Blocked (Pool Holds ${poolPctStr})`,
      advanceBrief: `${mainBrokenNote}Forming Pool still holds ${poolPctStr} (>30%) — 1) Long > ${f2361Str} continues bullish · 2) Short only if Pool drops ≤ 30% -> ${fExtremeStr}.`,
      publicBrief: `Price broke below support, but Forming buying pool still holds ${poolPctStr}. Avoid Short; wait for Long above ${f2361Str} or pool drain below 30%.`,
      entryActionTitle: '2 Scenarios',
      entryPriceLabel: `Long > ${f2361Str} · Short ≤30%`,
      invalidationLabel: `Risky Short · Holds ${poolPctStr}`,
      targetLabel: `${fPeakStr} / ${fExtremeStr}`,
      stopLabel: `F Low ${fExtremeStr}`,
      closedBeyond2361: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      toastTitle: `Avoid Risky Short · ${tfLabel}`,
      toastMessage: `Pool still holds ${poolPctStr}. Long > ${f2361Str}, or wait until pool ≤ 30% before Short.`,
    };
  }

  // 1C. MIRROR: RISKY LONG BLOCKED WHILE BEARISH FORMING POOL HOLDS > 30%
  if (
    analysis.trend === 'BULLISH' &&
    fib &&
    formFib &&
    formFib.channelDirection === 'BEARISH' &&
    pool.targetDirection === 'BEARISH_DISTRIBUTION' &&
    pool.absorptionPct > 30 &&
    analysis.currentPrice > formFib.fib2361
  ) {
    const f2361Str = `$${formatPrice(formFib.fib2361)}`;
    const fLowStr = `$${formatPrice(formFib.fib0)}`;
    const fExtremeStr = `$${formatPrice(formFib.fib100)}`;
    const mainBrokenNote = closedAboveMain2361
      ? `Bounced above Main ${triggerStr}, but `
      : `Above F 23.61% (${f2361Str}), while `;

    return {
      code: 'RISKY_LONG_BEAR_POOL_HOLDS',
      severity: 'TRAP',
      stateKey: `RISKY_LONG_BEAR_POOL:${f2361Str}:${pool.meets70PctThreshold ? 'STRONG' : 'MID'}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: poolMet70ForShort
        ? `Waiting Mode · Avoid Risky Long (Sell Pool Holds ${poolPctStr})`
        : `Waiting Mode · Avoid Long Until Pool ≤ 30% (${poolPctStr})`,
      publicHeadline: `Waiting Mode · Risky Long Blocked (Sell Pool Holds ${poolPctStr})`,
      advanceBrief: `${mainBrokenNote}Bearish Forming Pool holds ${poolPctStr} (>30%) — 1) Short < ${f2361Str} continues bearish · 2) Long only if Pool drops ≤ 30% -> ${fExtremeStr}.`,
      publicBrief: `Price bounced above resistance, but selling pool still holds ${poolPctStr}. Avoid Long until pool drops below 30%.`,
      entryActionTitle: '2 Scenarios',
      entryPriceLabel: `Short < ${f2361Str} · Long ≤30%`,
      invalidationLabel: `Risky Long · Holds ${poolPctStr}`,
      targetLabel: `${fLowStr} / ${fExtremeStr}`,
      stopLabel: `F Peak ${fExtremeStr}`,
      closedBeyond2361: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      toastTitle: `Avoid Risky Long · ${tfLabel}`,
      toastMessage: `Sell pool still holds ${poolPctStr}. Short < ${f2361Str}, or wait until pool ≤ 30% before Long.`,
    };
  }

  // 2. CONFIRMED BREAKOUT — Pure 23.61% candle close + directional 70% Pool Health (or Forming Pool drained <= 30%)
  if (
    dir === 'LONG' &&
    closedBeyond2361 &&
    (poolMet70ForLong || (drainedBearPoolForLong && closedAboveMain2361 && closedAboveForming2361)) &&
    main2361 !== null
  ) {
    const triggeredOnForming = Boolean(
      formFib &&
        formFib.channelDirection === 'BULLISH' &&
        closedAboveForming2361 &&
        !closedAboveMain2361
    );
    const activeLongTrigger = triggeredOnForming && formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr;
    const activeLongInvalidation =
      triggeredOnForming && formFib
        ? `Close < $${formatPrice(formFib.fib2361ZoneLow)}`
        : invalidationLabel;
    const confirmedPoolNote = poolMet70ForLong
      ? `${poolPctStr} bullish pool`
      : `sell pool drained ≤30% (${poolPctStr})`;
    return {
      code: 'CONFIRMED_LONG',
      severity: 'CONFIRMED',
      stateKey: `CONFIRMED_LONG:${activeLongTrigger}:${poolMet70ForLong ? '70' : 'DRAIN30'}`,
      decisionLabel: 'LONG',
      publicDecisionLabel: 'LONG',
      advanceHeadline: poolMet70ForLong
        ? `Confirmed Breakout · Long Above ${activeLongTrigger}`
        : `Confirmed Breakout · Sell Pool ≤ 30% (${poolPctStr})`,
      publicHeadline: 'Confirmed Long · Structure & Pool Aligned',
      advanceBrief: `Closed above ${activeLongTrigger} with ${confirmedPoolNote}${
        hasGoldenBoost ? ' + Golden Vol' : ''
      } — targets ${targetPriceStr}; invalidates ${activeLongInvalidation}.`,
      publicBrief: `Bullish close and pool confirmation aligned on ${tfLabel} — favor Long while structure holds.`,
      entryActionTitle: 'Long Above',
      entryPriceLabel: `Long > ${activeLongTrigger}`,
      invalidationLabel: activeLongInvalidation,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: true,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      toastTitle: `Confirmed Long · ${tfLabel}`,
      toastMessage: `Closed above ${activeLongTrigger} (${confirmedPoolNote}). Target ${targetPriceStr}.`,
    };
  }

  if (
    dir === 'SHORT' &&
    closedBeyond2361 &&
    (poolMet70ForShort || (drainedBullPoolForShort && closedBelowMain2361 && closedBelowForming2361)) &&
    main2361 !== null
  ) {
    const triggeredOnForming = Boolean(
      formFib &&
        formFib.channelDirection === 'BEARISH' &&
        closedBelowForming2361 &&
        !closedBelowMain2361
    );
    const activeShortTrigger =
      triggeredOnForming && formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr;
    const activeShortInvalidation =
      triggeredOnForming && formFib
        ? `Close > $${formatPrice(formFib.fib2361ZoneHigh)}`
        : invalidationLabel;
    const confirmedPoolNote = poolMet70ForShort
      ? `${poolPctStr} bearish pool`
      : `forming pool drained ≤30% (${poolPctStr})`;
    const drainedTargetStr =
      !poolMet70ForShort && formFib ? `$${formatPrice(formFib.fib100)}` : targetPriceStr;
    return {
      code: 'CONFIRMED_SHORT',
      severity: 'CONFIRMED',
      stateKey: `CONFIRMED_SHORT:${activeShortTrigger}:${poolMet70ForShort ? '70' : 'DRAIN30'}`,
      decisionLabel: 'SHORT',
      publicDecisionLabel: 'SHORT',
      advanceHeadline: poolMet70ForShort
        ? `Confirmed Breakdown · Short Below ${activeShortTrigger}`
        : `Confirmed Breakdown · Pool ≤ 30% (${poolPctStr}) -> ${drainedTargetStr}`,
      publicHeadline: 'Confirmed Short · Structure & Pool Aligned',
      advanceBrief: `Closed below ${activeShortTrigger} with ${confirmedPoolNote}${
        hasGoldenBoost ? ' + Golden Vol' : ''
      } — targets ${drainedTargetStr}; invalidates ${activeShortInvalidation}.`,
      publicBrief: `Bearish close and pool confirmation aligned on ${tfLabel} — favor Short while pressure holds.`,
      entryActionTitle: 'Short Below',
      entryPriceLabel: `Short < ${activeShortTrigger}`,
      invalidationLabel: activeShortInvalidation,
      targetLabel: drainedTargetStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: true,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      toastTitle: `Confirmed Short · ${tfLabel}`,
      toastMessage: `Closed below ${activeShortTrigger} (${confirmedPoolNote}). Target ${drainedTargetStr}.`,
    };
  }

  // 3. SELLERS CONTROL BELOW FORMING 23.61% (e.g. NEARUSDT 15M: Bearish Main + Bearish Forming + Weak Pool at Main Low)
  if (
    analysis.trend === 'BEARISH' &&
    fib &&
    !closedAboveMain2361 &&
    !poolMet70 &&
    analysis.formingTrend === 'BEARISH' &&
    (!formFib || analysis.currentPrice < formFib.fib2361)
  ) {
    const f2361Str = formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr;
    const isBalancedZero = pool.healthStatus === 'NO_DATA';
    return {
      code: 'SELLERS_CONTROL_BELOW_FORMING',
      severity: 'TRAP',
      stateKey: `SELLERS_CONTROL_BELOW_FORMING:${f2361Str}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: isBalancedZero
        ? `Waiting Mode · Neutral Pool (0%) — Avoid Entry`
        : `Waiting Mode · Sellers Control Below F 23.61% (${f2361Str})`,
      publicHeadline: isBalancedZero
        ? 'Waiting Mode · Neutral Pool — Avoid Pair'
        : 'Waiting Mode · Sellers Control — Avoid Long',
      advanceBrief: formFib
        ? `Below F 23.61% (${f2361Str}) with ${pool.healthLabel.toLowerCase()} — avoid Long. Hurdle 1: reclaim ${f2361Str} · Strong Long > Main ${triggerStr} + 70% pool.`
        : `Sellers lead below Main 23.61% (${triggerStr}) with ${pool.healthLabel.toLowerCase()} — avoid Long and check higher timeframes.`,
      publicBrief: isBalancedZero
        ? `Buyers and sellers are balanced at neutral on ${tfLabel}. Avoid trading this pair or check higher timeframes.`
        : `Sellers control the current wave near lows on ${tfLabel}. Avoid Long until buyers reclaim control or check higher timeframes.`,
      entryActionTitle: formFib ? 'Long Hurdles' : 'Strong Long',
      entryPriceLabel: formFib ? `F > ${f2361Str} · M > ${triggerStr}` : `Long > ${triggerStr}`,
      invalidationLabel: `Main Low $${formatPrice(fib.fib0)}`,
      targetLabel: targetPriceStr,
      stopLabel: formFib ? `F Low $${formatPrice(formFib.fib0)}` : stopPriceStr,
      closedBeyond2361: false,
      poolMet70: false,
      hasGoldenBoost,
      toastTitle: `Avoid Long · ${tfLabel}`,
      toastMessage: formFib
        ? `Sellers lead below F 23.61% (${f2361Str}). Wait for reclaim before Long.`
        : `Sellers control below ${triggerStr}. Waiting mode active.`,
    };
  }

  // 4. BUYERS CONTROL ABOVE FORMING 23.61% (Mirrored: Bullish Main + Bullish Forming + Weak Distribution Pool at Main Peak)
  if (
    analysis.trend === 'BULLISH' &&
    fib &&
    !closedBelowMain2361 &&
    !poolMet70 &&
    analysis.formingTrend === 'BULLISH' &&
    (!formFib || analysis.currentPrice > formFib.fib2361)
  ) {
    const f2361Str = formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr;
    const isBalancedZero = pool.healthStatus === 'NO_DATA';
    return {
      code: 'BUYERS_CONTROL_ABOVE_FORMING',
      severity: 'TRAP',
      stateKey: `BUYERS_CONTROL_ABOVE_FORMING:${f2361Str}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: isBalancedZero
        ? `Waiting Mode · Neutral Pool (0%) — Avoid Entry`
        : `Waiting Mode · Buyers Control Above F 23.61% (${f2361Str})`,
      publicHeadline: isBalancedZero
        ? 'Waiting Mode · Neutral Pool — Avoid Pair'
        : 'Waiting Mode · Buyers Control — Avoid Short',
      advanceBrief: formFib
        ? `Above F 23.61% (${f2361Str}) with ${pool.healthLabel.toLowerCase()} — avoid Short. Hurdle 1: break ${f2361Str} · Strong Short < Main ${triggerStr} + 70% pool.`
        : `Buyers lead above Main 23.61% (${triggerStr}) with ${pool.healthLabel.toLowerCase()} — avoid Short and check higher timeframes.`,
      publicBrief: isBalancedZero
        ? `Buyers and sellers are balanced at neutral on ${tfLabel}. Avoid trading this pair or check higher timeframes.`
        : `Buyers control the current wave near highs on ${tfLabel}. Avoid Short until sellers regain control or check higher timeframes.`,
      entryActionTitle: formFib ? 'Short Hurdles' : 'Strong Short',
      entryPriceLabel: formFib ? `F < ${f2361Str} · M < ${triggerStr}` : `Short < ${triggerStr}`,
      invalidationLabel: `Main Peak $${formatPrice(fib.fib0)}`,
      targetLabel: targetPriceStr,
      stopLabel: formFib ? `F Peak $${formatPrice(formFib.fib0)}` : stopPriceStr,
      closedBeyond2361: false,
      poolMet70: false,
      hasGoldenBoost,
      toastTitle: `Avoid Short · ${tfLabel}`,
      toastMessage: formFib
        ? `Buyers lead above F 23.61% (${f2361Str}). Wait for breakdown before Short.`
        : `Buyers control above ${triggerStr}. Waiting mode active.`,
    };
  }

  // 5. FORMING 23.61% FAILURE — Forming Fib closed back across its own 23.61% while Main 23.61% not held
  if (
    formFib &&
    ((formingBullClosedBackBelow2361 && !closedAboveMain2361) ||
      (formingBearClosedBackAbove2361 && !closedBelowMain2361))
  ) {
    const f2361Str = `$${formatPrice(formFib.fib2361)}`;
    const isBullFormFail = formingBullClosedBackBelow2361;
    return {
      code: 'FORMING_FIB_REVERSAL',
      severity: 'TRAP',
      stateKey: `FORMING_FIB_REVERSAL:${isBullFormFail ? 'DOWN' : 'UP'}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: `Waiting Mode · Forming 23.61% Lost (${f2361Str}) — Avoid Entry`,
      publicHeadline: 'Waiting Mode · Pullback Risk — Avoid Long & Short',
      advanceBrief: isBullFormFail
        ? `Closed back below Forming 23.61% (${f2361Str}) & under Main ${triggerStr} — risk of drop to lower channel; avoid both sides while watching pool (${poolPctStr}).`
        : `Closed back above Forming 23.61% (${f2361Str}) & over Main ${triggerStr} — bounce toward upper channel; avoid both sides while watching pool (${poolPctStr}).`,
      publicBrief: `Price slipped back inside the current wave on ${tfLabel}. Avoid Long and Short until pool health confirms.`,
      entryActionTitle,
      entryPriceLabel:
        dir === 'LONG'
          ? `Wait · Long > ${triggerStr}`
          : dir === 'SHORT'
          ? `Wait · Short < ${triggerStr}`
          : 'Avoid Entry',
      invalidationLabel,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: false,
      poolMet70,
      hasGoldenBoost,
      toastTitle: `Waiting Mode · Forming 23.61% Lost`,
      toastMessage: `Closed back past F 23.61% (${f2361Str}). Avoid Long & Short; watch pool (${poolPctStr}).`,
    };
  }

  // 6. TRAP INSIDE FORMING — Wick rejection at 23.61% or XXX fake breakout trap inside Forming
  if (
    dir !== 'NONE' &&
    (hasXxxTrapConflict ||
      (dir === 'LONG' && wickRejectedMainLong) ||
      (dir === 'SHORT' && wickRejectedMainShort))
  ) {
    return {
      code: 'TRAP_INSIDE_FORMING',
      severity: 'TRAP',
      stateKey: `TRAP_INSIDE_FORMING:${dir}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: 'Waiting Mode · Trap Inside Forming — Avoid Entry',
      publicHeadline: 'Waiting Mode · Trap Warning — Stay Out',
      advanceBrief: `Trap / wick sweep inside ${tfLabel} Forming wave — avoid entry until candle closes ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      } with 70%+ pool.`,
      publicBrief: `Trap risk detected inside the ${tfLabel} move. Wait for a confirmed candle close before entering.`,
      entryActionTitle,
      entryPriceLabel:
        dir === 'LONG' ? `Wait · Long > ${triggerStr}` : `Wait · Short < ${triggerStr}`,
      invalidationLabel,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361,
      poolMet70,
      hasGoldenBoost,
      toastTitle: `Trap Risk · ${tfLabel}`,
      toastMessage: `Wick/trap detected inside Forming channel. Wait for clean close ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      }.`,
    };
  }

  // 7. CLOSED BEYOND 23.61%, BUT POOL HEALTH < 70% — Wait for Volume Pool Confirmation
  if (dir !== 'NONE' && closedBeyond2361 && !poolMet70) {
    return {
      code: 'WAIT_POOL_70',
      severity: 'WAIT',
      stateKey: `WAIT_POOL_70:${dir}`,
      decisionLabel: dir === 'LONG' ? 'WATCH LONG' : 'WATCH SHORT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: `Waiting Mode · Need 70%+ Pool (${poolPctStr})`,
      publicHeadline: 'Waiting Mode · Volume Pool Building',
      advanceBrief: `Price closed ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      }, but pool health is ${poolPctStr} (<70%) — wait for volume absorption.`,
      publicBrief: `Price crossed the level on ${tfLabel}, but pool health is still building toward confirmation.`,
      entryActionTitle,
      entryPriceLabel:
        dir === 'LONG' ? `Long > ${triggerStr}` : `Short < ${triggerStr}`,
      invalidationLabel,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: true,
      poolMet70: false,
      hasGoldenBoost,
      toastTitle: `Awaiting 70% Pool · ${tfLabel}`,
      toastMessage: `Closed past ${triggerStr}, pool at ${poolPctStr}. Holding in Wait until 70%+.`,
    };
  }

  // 8. FORMING WATCH — Price has not closed beyond Main 23.61% yet
  if (dir !== 'NONE' && main2361 !== null) {
    const reclaimedFormingHint =
      formFib && dir === 'LONG' && analysis.currentPrice >= formFib.fib2361
        ? `Above F 23.61% ($${formatPrice(formFib.fib2361)}) — cautious until `
        : formFib && dir === 'SHORT' && analysis.currentPrice <= formFib.fib2361
        ? `Below F 23.61% ($${formatPrice(formFib.fib2361)}) — cautious until `
        : '';

    return {
      code: 'WAIT_2361_CLOSE',
      severity: 'WAIT',
      stateKey: `WAIT_2361_CLOSE:${dir}`,
      decisionLabel: dir === 'LONG' ? 'WATCH LONG' : 'WATCH SHORT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: `Waiting Mode · Needs Close ${
        dir === 'LONG' ? `Above ${triggerStr}` : `Below ${triggerStr}`
      }`,
      publicHeadline: `Waiting Mode · Potential ${dir === 'LONG' ? 'Long' : 'Short'} Forming`,
      advanceBrief: `${reclaimedFormingHint}Awaiting ${tfLabel} close ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      }${poolMet70 ? ' (70%+ pool ready)' : ' + 70%+ pool'} before confirming.`,
      publicBrief: `Potential ${
        dir === 'LONG' ? 'Long' : 'Short'
      } forming on ${tfLabel}. Wait for candle close and pool confirmation.`,
      entryActionTitle,
      entryPriceLabel:
        dir === 'LONG' ? `Long > ${triggerStr}` : `Short < ${triggerStr}`,
      invalidationLabel,
      targetLabel: targetPriceStr,
      stopLabel: stopPriceStr,
      closedBeyond2361: false,
      poolMet70,
      hasGoldenBoost,
      toastTitle: `Watch ${dir} · ${tfLabel}`,
      toastMessage: `Needs close ${
        dir === 'LONG' ? `above ${triggerStr}` : `below ${triggerStr}`
      }${poolMet70 ? ' (pool ready)' : ' & 70%+ pool'}.`,
    };
  }

  // 9. BEARISH FORMING VS BUYERS LEAD POOL CONFLICT (Bullish Main + Bearish Forming <= F 23.61% + Buyers Lead Pool)
  if (
    dir === 'NONE' &&
    analysis.trend === 'BULLISH' &&
    analysis.formingTrend === 'BEARISH' &&
    fib &&
    formFib &&
    !poolMet70
  ) {
    const f2361Str = `$${formatPrice(formFib.fib2361)}`;
    const isBalancedZero = pool.healthStatus === 'NO_DATA';
    return {
      code: 'WAIT_NEUTRAL',
      severity: 'TRAP',
      stateKey: `WAIT_CONFLICT_BULL_MAIN:${f2361Str}`,
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      advanceHeadline: isBalancedZero
        ? 'Waiting Mode · Balanced Pool (0%) — Avoid Entry'
        : `Waiting Mode · Bearish Forming vs Buyers Lead Pool (${poolPctStr})`,
      publicHeadline: 'Waiting Mode · Mixed Structure — Avoid Entry',
      advanceBrief: `Below F 23.61% (${f2361Str}) in Bearish Forming, while Buyers lead pool (${pool.healthLabel.toLowerCase()}) — avoid Long & Short until > ${f2361Str} or 70%+ bearish distribution.`,
      publicBrief: `Structure and volume pool conflict on ${tfLabel}. Avoid entry until a clear breakout or check higher timeframes.`,
      entryActionTitle: 'Key Hurdles',
      entryPriceLabel: `F > ${f2361Str} · M > ${triggerStr}`,
      invalidationLabel: `F Low $${formatPrice(formFib.fib0)}`,
      targetLabel: targetPriceStr,
      stopLabel: `F Low $${formatPrice(formFib.fib0)}`,
      closedBeyond2361: false,
      poolMet70: false,
      hasGoldenBoost,
      toastTitle: `Waiting Mode · ${tfLabel}`,
      toastMessage: `Bearish Forming below ${f2361Str} conflicts with Buyers Lead pool. Wait for confirmation.`,
    };
  }

  // 10. NEUTRAL WAIT
  return {
    code: 'WAIT_NEUTRAL',
    severity: 'WAIT',
    stateKey: 'WAIT_NEUTRAL',
    decisionLabel: 'WAIT',
    publicDecisionLabel: 'WAIT',
    advanceHeadline: 'Waiting Mode · No Active Channel Trigger',
    publicHeadline: 'Waiting Mode · Market Neutral',
    advanceBrief: `No clear breakout direction on ${tfLabel} — avoid entry or check higher timeframes until 23.61% & pool align.`,
    publicBrief: `Structure on ${tfLabel} is neutral. Wait or check higher timeframes for clear direction.`,
    entryActionTitle: 'Entry Trigger',
    entryPriceLabel: 'Avoid Entry',
    invalidationLabel: '—',
    targetLabel: targetPriceStr,
    stopLabel: stopPriceStr,
    closedBeyond2361: false,
    poolMet70,
    hasGoldenBoost,
    toastTitle: `Waiting Mode · ${tfLabel}`,
    toastMessage: `Market neutral on ${tfLabel}. Waiting for structure.`,
  };
}
