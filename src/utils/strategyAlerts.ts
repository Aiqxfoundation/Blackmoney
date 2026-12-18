import type {
  SingleTimeframeAnalysis,
  Candle,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatPrice } from './formatters';

export type StrategyAlertSeverity = 'CONFIRMED' | 'WAIT' | 'TRAP' | 'INVALIDATED';

export type StrategyAlertCode =
  | 'CONFIRMED_LONG'
  | 'CONFIRMED_SHORT'
  | 'COUNTER_SHORT_RISKY'
  | 'COUNTER_LONG_RISKY'
  | 'COUNTER_TARGET_HIT_BULL_WATCH'
  | 'COUNTER_TARGET_HIT_BEAR_WATCH'
  | 'FORMING_BREAK_BEARISH_REVIVED'
  | 'FORMING_BREAK_BULLISH_REVIVED'
  | 'AVOID_SHORT_POOL_HEALTHY'
  | 'AVOID_LONG_POOL_HEALTHY'
  | 'CONSOLIDATING_FORMING'
  | 'MISSED_ENTRY'
  | 'INVALIDATED'
  | 'WATCH_LONG'
  | 'WATCH_SHORT'
  | 'NEUTRAL';

export type StrategyDecisionLabel =
  | 'LONG'
  | 'SHORT'
  | 'RISKY SHORT'
  | 'RISKY LONG'
  | 'AVOID SHORT'
  | 'AVOID LONG'
  | 'MISSED ENTRY'
  | 'WATCH REVERSAL'
  | 'CONSOLIDATE'
  | 'WATCH LONG'
  | 'WATCH SHORT'
  | 'NEUTRAL';

export type PublicDecisionLabel =
  | 'LONG'
  | 'SHORT'
  | 'RISKY SHORT'
  | 'RISKY LONG'
  | 'AVOID SHORT'
  | 'AVOID LONG'
  | 'MISSED ENTRY'
  | 'WATCH REVERSAL'
  | 'CONSOLIDATE'
  | 'NEUTRAL';

export type ChartSignalDirection = 'UP' | 'DOWN' | 'CONSOLIDATE' | 'WAIT';

export interface StrategyGuidelineItem {
  title: string;
  detail: string;
}

export interface StrategyAlertState {
  code: StrategyAlertCode;
  severity: StrategyAlertSeverity;
  stateKey: string;
  chartDirection: ChartSignalDirection;
  decisionLabel: StrategyDecisionLabel;
  publicDecisionLabel: PublicDecisionLabel;
  chartVerdictTitle: string;
  chartMarkerLabel: string;
  chartEntryLabel: string;
  chartTargetLabel: string;
  badgeHint: string;
  advanceHeadline: string;
  publicHeadline: string;
  advanceBrief: string;
  publicBrief: string;
  entryActionTitle: string;
  entryPriceLabel: string;
  invalidationLabel: string;
  targetColumnTitle: string;
  targetLabel: string;
  stopRowLabel: string;
  stopLabel: string;
  resolvedEntryPrice: number | null;
  resolvedTargetPrice: number | null;
  resolvedStopPrice: number | null;
  closedBeyondEntry: boolean;
  poolMet70: boolean;
  hasGoldenBoost: boolean;
  missedEntry: boolean;
  moveProgressPct: number;
  isRiskyCounterTrade: boolean;
  guidelines: [StrategyGuidelineItem, StrategyGuidelineItem, StrategyGuidelineItem];
  toastTitle: string;
  toastMessage: string;
}

/**
 * Clean, jargon-free description of where current price sits relative to Main & Forming key levels.
 */
export function formatTruePricePosition(analysis: SingleTimeframeAnalysis): string {
  const fib = analysis.fibonacci;
  const formFib = analysis.formingFibonacci;
  const price = analysis.currentPrice;

  if (!fib) return 'No Main Channel';

  const span = Math.max(fib.topPrice - fib.bottomPrice, price * 0.001);
  let mainPos: string;

  if (analysis.trend === 'BEARISH') {
    if (price < fib.fib0) {
      mainPos = 'Below Main Low';
    } else if (price <= fib.fib0 + span * 0.06) {
      mainPos = 'Near Main Bottom';
    } else if (fib.in2361Zone) {
      mainPos = 'Inside Main Entry Zone';
    } else if (price < fib.fib2361) {
      mainPos = 'Below Main Entry';
    } else if (price >= fib.fib100) {
      mainPos = 'Above Main Peak';
    } else {
      mainPos = 'Above Main Entry';
    }
  } else if (analysis.trend === 'BULLISH') {
    if (price > fib.fib0) {
      mainPos = 'Above Main Peak';
    } else if (price >= fib.fib0 - span * 0.06) {
      mainPos = 'Near Main Peak';
    } else if (fib.in2361Zone) {
      mainPos = 'Inside Main Entry Zone';
    } else if (price > fib.fib2361) {
      mainPos = 'Above Main Entry';
    } else if (price <= fib.fib100) {
      mainPos = 'Below Main Bottom';
    } else {
      mainPos = 'Below Main Entry';
    }
  } else {
    const pos = (price - fib.bottomPrice) / span;
    if (pos > 1.01) mainPos = 'Above Range';
    else if (pos < -0.01) mainPos = 'Below Range';
    else if (pos >= 0.72) mainPos = 'Near Range High';
    else if (pos <= 0.28) mainPos = 'Near Range Low';
    else mainPos = 'Inside Range';
  }

  if (analysis.extraFibonacci) {
    const xFib = analysis.extraFibonacci;
    const bm = analysis.blackmoney;
    const fLow = bm.formingLowerBand;
    const fHigh = bm.formingUpperBand;
    if (bm.phase === 'COUNTER_TARGET_HIT_BULL_WATCH') {
      return `${mainPos} · At Form Low`;
    }
    if (bm.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
      return `${mainPos} · At Form High`;
    }
    if (fLow !== null && price < fLow) {
      return `${mainPos} · Below Form Low`;
    }
    if (fHigh !== null && price > fHigh) {
      return `${mainPos} · Above Form High`;
    }
    return price >= xFib.fib2361
      ? `${mainPos} · Above Key Trigger`
      : `${mainPos} · Below Key Trigger`;
  }

  if (formFib) {
    return price < formFib.fib2361
      ? `${mainPos} · Below Form Trigger`
      : `${mainPos} · Above Form Trigger`;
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
  const bm = analysis.blackmoney;
  const tfLabel = analysis.timeframe.toUpperCase();
  const fib = analysis.fibonacci;
  const formFib = analysis.formingFibonacci;

  const closed = candles.filter((c) => c.isClosed);
  const lastClosed = closed[closed.length - 1] ?? null;

  const gBuy = (pool.mainPool?.goldenBuyCount ?? 0) + (pool.formingPool?.goldenBuyCount ?? 0);
  const gSell = (pool.mainPool?.goldenSellCount ?? 0) + (pool.formingPool?.goldenSellCount ?? 0);
  const hasGoldenBoost = gBuy + gSell > 0;

  const dir = analysis.setupDirection;
  const poolMet70ForLong =
    pool.meets70PctThreshold && pool.targetDirection === 'BULLISH_ABSORPTION';
  const poolMet70ForShort =
    pool.meets70PctThreshold && pool.targetDirection === 'BEARISH_DISTRIBUTION';
  const poolMet70 =
    dir === 'LONG'
      ? poolMet70ForLong
      : dir === 'SHORT'
      ? poolMet70ForShort
      : pool.meets70PctThreshold;

  const poolPctStr = `${pool.absorptionPct.toFixed(1)}%`;
  const mainEntry = fib?.fib2361 ?? analysis.potentialEntry;
  const zoneLow = fib?.fib2361ZoneLow ?? null;
  const zoneHigh = fib?.fib2361ZoneHigh ?? null;

  const xFib = analysis.extraFibonacci;
  const xTriggerStr = xFib ? `$${formatPrice(xFib.fib2361)}` : null;

  const triggerStr = mainEntry !== null ? `$${formatPrice(mainEntry)}` : '—';
  const formTriggerStr = xTriggerStr ?? (formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr);
  const fLowerPrice =
    xFib && bm.formingLowerBand !== null
      ? bm.formingLowerBand
      : analysis.trend === 'BEARISH' && bm.counterTargetPrice !== null
      ? bm.counterTargetPrice
      : bm.formingLowerBand ?? (formFib ? formFib.bottomPrice : null);
  const fUpperPrice =
    xFib && bm.formingUpperBand !== null
      ? bm.formingUpperBand
      : analysis.trend === 'BULLISH' && bm.counterTargetPrice !== null
      ? bm.counterTargetPrice
      : bm.formingUpperBand ?? (formFib ? formFib.topPrice : null);
  const fLowerStr = fLowerPrice !== null ? `$${formatPrice(fLowerPrice)}` : '—';
  const fUpperStr = fUpperPrice !== null ? `$${formatPrice(fUpperPrice)}` : '—';
  const mainExtremeStr = fib ? `$${formatPrice(fib.fib0)}` : '—';
  const mainOriginTargetStr = fib ? `$${formatPrice(fib.fib100)}` : '—';
  const mainPeakStr = fib
    ? `$${formatPrice(fib.channelDirection === 'BEARISH' ? fib.fib100 : fib.fib0)}`
    : '—';
  const mainBottomStr = fib
    ? `$${formatPrice(fib.channelDirection === 'BEARISH' ? fib.fib0 : fib.fib100)}`
    : '—';
  const resumeTriggerStr =
    analysis.potentialEntry !== null ? `$${formatPrice(analysis.potentialEntry)}` : formTriggerStr;

  const targetPriceNum =
    analysis.primaryTarget !== null
      ? analysis.primaryTarget
      : fib && fib.sourceChannelTier === 'PREVIOUS'
      ? fib.fib100
      : null;
  const targetPriceStr =
    targetPriceNum !== null ? `$${formatPrice(targetPriceNum)}` : '—';
  const safeLongEntryPrice =
    analysis.setupDirection === 'LONG' && analysis.potentialEntry !== null
      ? analysis.potentialEntry
      : mainEntry;
  const effectiveStopNumber =
    analysis.suggestedStopLoss !== null &&
    analysis.setupDirection === 'LONG' &&
    safeLongEntryPrice !== null &&
    analysis.suggestedStopLoss >= safeLongEntryPrice
      ? Math.max(safeLongEntryPrice * 0.1, safeLongEntryPrice * 0.992)
      : analysis.suggestedStopLoss;
  const resolvedStopNum = effectiveStopNumber ?? (fib ? fib.fib0 : null);
  const stopPriceStr =
    resolvedStopNum !== null ? `$${formatPrice(resolvedStopNum)}` : '—';

  const closedAboveMainEntry = Boolean(
    fib && (lastClosed ? lastClosed.close >= fib.fib2361 : analysis.currentPrice >= fib.fib2361)
  );
  const closedBelowMainEntry = Boolean(
    fib && (lastClosed ? lastClosed.close <= fib.fib2361 : analysis.currentPrice <= fib.fib2361)
  );
  const closedAboveExtra2361 = Boolean(
    xFib && (lastClosed ? lastClosed.close >= xFib.fib2361 : analysis.currentPrice >= xFib.fib2361)
  );
  const closedBelowExtra2361 = Boolean(
    xFib && (lastClosed ? lastClosed.close <= xFib.fib2361 : analysis.currentPrice <= xFib.fib2361)
  );
  const closedAboveFormTrigger = Boolean(
    formFib &&
      (lastClosed ? lastClosed.close >= formFib.fib2361 : analysis.currentPrice >= formFib.fib2361)
  );
  const closedBelowFormTrigger = Boolean(
    formFib &&
      (lastClosed ? lastClosed.close <= formFib.fib2361 : analysis.currentPrice <= formFib.fib2361)
  );
  const formFibIsTopZero = Boolean(formFib && formFib.fib0 > formFib.fib100);
  const formFibIsBotZero = Boolean(formFib && formFib.fib100 > formFib.fib0);
  const closedBeyondEntry = xFib
    ? bm.phase === 'FORMING_BREAK_BULLISH_REVIVED'
      ? Boolean(
          fUpperPrice !== null &&
            (lastClosed ? lastClosed.close >= fUpperPrice : analysis.currentPrice >= fUpperPrice)
        )
      : bm.phase === 'FORMING_BREAK_BEARISH_REVIVED'
      ? Boolean(
          fLowerPrice !== null &&
            (lastClosed ? lastClosed.close <= fLowerPrice : analysis.currentPrice <= fLowerPrice)
        )
      : dir === 'LONG'
      ? closedAboveExtra2361
      : dir === 'SHORT'
      ? closedBelowExtra2361
      : false
    : dir === 'LONG'
    ? closedAboveMainEntry || Boolean(formFibIsTopZero && closedAboveFormTrigger)
    : dir === 'SHORT'
    ? closedBelowMainEntry || Boolean(formFibIsBotZero && closedBelowFormTrigger)
    : false;

  const invalidationLabel = xFib
    ? bm.phase === 'FORMING_BREAK_BULLISH_REVIVED'
      ? `Candle < ${fUpperStr}`
      : bm.phase === 'FORMING_BREAK_BEARISH_REVIVED'
      ? `Candle > ${fLowerStr}`
      : dir === 'LONG'
      ? `Candle < $${formatPrice(xFib.fib2361ZoneLow)}`
      : dir === 'SHORT'
      ? `Candle > $${formatPrice(xFib.fib2361ZoneHigh)}`
      : fib
      ? `Main Band ${mainExtremeStr}`
      : '—'
    : dir === 'LONG'
    ? zoneLow !== null
      ? `Candle < $${formatPrice(zoneLow)}`
      : `Below ${stopPriceStr}`
    : dir === 'SHORT'
    ? zoneHigh !== null
      ? `Candle > $${formatPrice(zoneHigh)}`
      : `Above ${stopPriceStr}`
    : fib
    ? `Main Band ${mainExtremeStr}`
    : '—';

  const progressInt = Math.round(bm.moveProgressPct);

  // 1. INVALIDATED
  if (analysis.signalStatus === 'INVALIDATED' && dir !== 'NONE') {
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
      chartDirection: 'WAIT',
      decisionLabel: dir === 'LONG' ? 'AVOID LONG' : 'AVOID SHORT',
      publicDecisionLabel: dir === 'LONG' ? 'AVOID LONG' : 'AVOID SHORT',
      chartVerdictTitle:
        dir === 'LONG' ? 'INVALIDATED · Avoid Long' : 'INVALIDATED · Avoid Short',
      chartMarkerLabel: dir === 'LONG' ? 'INVALID · AVOID LONG' : 'INVALID · AVOID SHORT',
      chartEntryLabel: dir === 'LONG' ? 'Reclaim >' : 'Break <',
      chartTargetLabel: 'Target',
      badgeHint: 'Await Reclaim',
      advanceHeadline: `Closed beyond ${brokenZone} — wait for reclaim above ${triggerStr}.`,
      publicHeadline: `Setup invalidated — avoid ${dir === 'LONG' ? 'Long' : 'Short'} until reclaim.`,
      advanceBrief: `${tfLabel} closed past ${brokenZone}. Wait for a close back ${dir === 'LONG' ? 'above' : 'below'} ${triggerStr} with volume.`,
      publicBrief: `Prior ${tfLabel} setup failed. Stand aside until a clean reclaim.`,
      entryActionTitle: 'Next Trigger',
      entryPriceLabel: dir === 'LONG' ? `Reclaim > ${triggerStr}` : `Break < ${triggerStr}`,
      invalidationLabel,
      targetColumnTitle: 'Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: mainEntry ?? null,
      resolvedTargetPrice: targetPriceNum,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: false,
      poolMet70,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Wait for Reclaim',
          detail: `Wait for candle close back ${dir === 'LONG' ? 'above' : 'below'} ${triggerStr} before entering.`,
        },
        {
          title: 'Volume Backing',
          detail: `Pool at ${poolPctStr}; require opposing flow to validate a new entry.`,
        },
        {
          title: 'Risk Rule',
          detail: 'Stay flat inside unconfirmed zones.',
        },
      ],
      toastTitle: `${tfLabel} Setup Invalidated`,
      toastMessage: `Closed past ${brokenZone}. Reclaim at ${triggerStr} required.`,
    };
  }

  // 2. AVOID SHORT — Forming Bullish Pool Healthy (> 30%) & Forming Lower Band intact
  if (bm.phase === 'AVOID_SHORT_POOL_HEALTHY') {
    return {
      code: 'AVOID_SHORT_POOL_HEALTHY',
      severity: 'TRAP',
      stateKey: `AVOID_SHORT_POOL_HEALTHY:${fLowerStr}:${pool.meets70PctThreshold ? '70' : '30'}`,
      chartDirection: 'WAIT',
      decisionLabel: 'AVOID SHORT',
      publicDecisionLabel: 'AVOID SHORT',
      chartVerdictTitle: 'AVOID SHORT · Support Holds',
      chartMarkerLabel: 'AVOID SHORT · BULL HOLD',
      chartEntryLabel: 'Long >',
      chartTargetLabel: 'Target',
      badgeHint: `Pool ${poolPctStr}`,
      advanceHeadline: `Buying pool holds at ${poolPctStr} (> 30%) — avoid shorting support.`,
      publicHeadline: `Buying support holds (${poolPctStr}) — avoid shorting.`,
      advanceBrief: `Buyers defend ${fLowerStr} with ${poolPctStr} absorption. Avoid shorts; Long resumes above ${resumeTriggerStr}.`,
      publicBrief: `Buying demand remains healthy (${poolPctStr}). Avoid shorting while support holds.`,
      entryActionTitle: 'Long Entry Trigger',
      entryPriceLabel: `Long > ${resumeTriggerStr}`,
      invalidationLabel: `Break < ${fLowerStr}`,
      targetColumnTitle: 'Target',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Support Floor',
      stopLabel: fLowerStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: fib ? fib.fib100 : targetPriceNum,
      resolvedStopPrice: fLowerPrice,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Why Wait',
          detail: `Wait for reclaim above ${resumeTriggerStr}, or short only if pool drops ≤ 30%.`,
        },
        {
          title: 'Short Gate',
          detail: `Shorts unlock only at pool ≤ 30% or breakdown below ${fLowerStr} on Net Sell.`,
        },
        {
          title: 'Long Path',
          detail: `Reclaim above ${resumeTriggerStr} targets ${mainOriginTargetStr}.`,
        },
      ],
      toastTitle: `Avoid Short · ${tfLabel}`,
      toastMessage: `Pool holds ${poolPctStr} (> 30%). Avoid shorting above ${fLowerStr}.`,
    };
  }

  // 3. MIRROR: AVOID LONG — Bearish Forming Pool Healthy (> 30%) & Forming Upper Band intact
  if (bm.phase === 'AVOID_LONG_POOL_HEALTHY') {
    return {
      code: 'AVOID_LONG_POOL_HEALTHY',
      severity: 'TRAP',
      stateKey: `AVOID_LONG_POOL_HEALTHY:${fUpperStr}:${pool.meets70PctThreshold ? '70' : '30'}`,
      chartDirection: 'WAIT',
      decisionLabel: 'AVOID LONG',
      publicDecisionLabel: 'AVOID LONG',
      chartVerdictTitle: 'AVOID LONG · Supply Holds',
      chartMarkerLabel: 'AVOID LONG · BEAR HOLD',
      chartEntryLabel: 'Short <',
      chartTargetLabel: 'Target',
      badgeHint: `Pool ${poolPctStr}`,
      advanceHeadline: `Selling pool holds at ${poolPctStr} (> 30%) — avoid longing resistance.`,
      publicHeadline: `Overhead supply holds (${poolPctStr}) — avoid longing.`,
      advanceBrief: `Sellers defend ${fUpperStr} with ${poolPctStr} distribution. Avoid longs; Short resumes below ${resumeTriggerStr}.`,
      publicBrief: `Selling pressure remains healthy (${poolPctStr}). Avoid longing into resistance.`,
      entryActionTitle: 'Short Entry Trigger',
      entryPriceLabel: `Short < ${resumeTriggerStr}`,
      invalidationLabel: `Break > ${fUpperStr}`,
      targetColumnTitle: 'Target',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Supply Floor',
      stopLabel: fUpperStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: fib ? fib.fib100 : targetPriceNum,
      resolvedStopPrice: fUpperPrice,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Why Wait',
          detail: `Wait for close below ${resumeTriggerStr}, or long only if pool drops ≤ 30%.`,
        },
        {
          title: 'Long Gate',
          detail: `Longs unlock only at pool ≤ 30% or breakout above ${fUpperStr} on Net Buy.`,
        },
        {
          title: 'Short Path',
          detail: `Close below ${resumeTriggerStr} targets ${mainOriginTargetStr}.`,
        },
      ],
      toastTitle: `Avoid Long · ${tfLabel}`,
      toastMessage: `Pool holds ${poolPctStr} (> 30%). Avoid longing under ${fUpperStr}.`,
    };
  }

  // 4. RISKY COUNTER-TRADE SHORT (Pool drained <= 30% -> 0%, targeting Forming Lower Band)
  if (bm.phase === 'COUNTER_SHORT_RISKY') {
    const isMissed = bm.missedEntry;
    return {
      code: isMissed ? 'MISSED_ENTRY' : 'COUNTER_SHORT_RISKY',
      severity: 'TRAP',
      stateKey: `COUNTER_SHORT_RISKY:${fLowerStr}:${isMissed ? 'MISSED' : 'ACTIVE'}`,
      chartDirection: isMissed ? 'WAIT' : 'DOWN',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'RISKY SHORT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'RISKY SHORT',
      chartVerdictTitle: isMissed
        ? 'MISSED SHORT · Near Form Support'
        : 'SHORT (RISKY) · Counter Pullback',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : 'SHORT (RISKY)',
      chartEntryLabel: 'Short',
      chartTargetLabel: 'Cover Target',
      badgeHint: isMissed ? `${progressInt}% Moved` : 'Counter Short',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${fLowerStr} — avoid chasing near support.`
        : `Counter pullback active below ${resumeTriggerStr} (Pool ${poolPctStr}) toward ${fLowerStr}.`,
      publicHeadline: isMissed
        ? 'Late move near support — avoid chasing.'
        : 'Short-term pullback only — keep size small.',
      advanceBrief: isMissed
        ? `${progressInt}% of move to ${fLowerStr} completed. Wait for reaction at support.`
        : `Pool drained to ${poolPctStr} (≤ 30%). Target ${fLowerStr}; watch reversal there.`,
      publicBrief: isMissed
        ? `Pullback on ${tfLabel} is ${progressInt}% complete. Avoid chasing.`
        : `Counter-short active on ${tfLabel}. Watch support reaction.`,
      entryActionTitle: isMissed ? 'Counter Short (Late)' : 'Counter Short Entry',
      entryPriceLabel: `Short < ${resumeTriggerStr}`,
      invalidationLabel: `Reclaim > ${resumeTriggerStr}`,
      targetColumnTitle: 'Target (Buy/Cover)',
      targetLabel: fLowerStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: fLowerPrice,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: true,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Window',
          detail: isMissed
            ? `Move ${progressInt}% complete toward ${fLowerStr}. Wait for support reaction.`
            : `Counter-trend scalp below ${resumeTriggerStr} with tight stop at ${stopPriceStr}.`,
        },
        {
          title: 'Pool Drain',
          detail: `Pool drained to ${poolPctStr} (≤ 30%), opening room to ${fLowerStr}.`,
        },
        {
          title: 'Target Plan',
          detail: `Take profit near ${fLowerStr}; watch for bullish reversal.`,
        },
      ],
      toastTitle: isMissed ? `Missed Short · ${tfLabel}` : `Risky Short · ${tfLabel}`,
      toastMessage: isMissed
        ? `Already ${progressInt}% toward ${fLowerStr}.`
        : `Pool drained to ${poolPctStr}. Target ${fLowerStr}.`,
    };
  }

  // 5. MIRROR: RISKY COUNTER-TRADE LONG (Bearish Pool drained <= 30% -> 0%, targeting Forming Upper Band)
  if (bm.phase === 'COUNTER_LONG_RISKY') {
    const isMissed = bm.missedEntry;
    return {
      code: isMissed ? 'MISSED_ENTRY' : 'COUNTER_LONG_RISKY',
      severity: 'TRAP',
      stateKey: `COUNTER_LONG_RISKY:${fUpperStr}:${isMissed ? 'MISSED' : 'ACTIVE'}`,
      chartDirection: isMissed ? 'WAIT' : 'UP',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'RISKY LONG',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'RISKY LONG',
      chartVerdictTitle: isMissed
        ? 'MISSED LONG · Near Form Resistance'
        : 'LONG (RISKY) · Counter Bounce',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : 'LONG (RISKY)',
      chartEntryLabel: 'Long',
      chartTargetLabel: 'Cover Target',
      badgeHint: isMissed ? `${progressInt}% Moved` : 'Counter Long',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${fUpperStr} — avoid chasing into resistance.`
        : `Counter bounce active above ${resumeTriggerStr} (Pool ${poolPctStr}) toward ${fUpperStr}.`,
      publicHeadline: isMissed
        ? 'Late move near resistance — avoid chasing.'
        : 'Short-term bounce only — keep size small.',
      advanceBrief: isMissed
        ? `${progressInt}% of move to ${fUpperStr} completed. Wait for reaction at resistance.`
        : `Sell pool drained to ${poolPctStr} (≤ 30%). Target ${fUpperStr}; watch rejection there.`,
      publicBrief: isMissed
        ? `Bounce on ${tfLabel} is ${progressInt}% complete. Avoid chasing.`
        : `Counter-long active on ${tfLabel}. Watch resistance reaction.`,
      entryActionTitle: isMissed ? 'Counter Long (Late)' : 'Counter Long Entry',
      entryPriceLabel: `Long > ${resumeTriggerStr}`,
      invalidationLabel: `Break < ${resumeTriggerStr}`,
      targetColumnTitle: 'Target (Sell/Cover)',
      targetLabel: fUpperStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: fUpperPrice,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: true,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Window',
          detail: isMissed
            ? `Move ${progressInt}% complete toward ${fUpperStr}. Wait for resistance reaction.`
            : `Counter-trend bounce above ${resumeTriggerStr} with tight stop at ${stopPriceStr}.`,
        },
        {
          title: 'Pool Drain',
          detail: `Sell pool drained to ${poolPctStr} (≤ 30%), opening room to ${fUpperStr}.`,
        },
        {
          title: 'Target Plan',
          detail: `Take profit near ${fUpperStr}; watch for bearish rejection.`,
        },
      ],
      toastTitle: isMissed ? `Missed Long · ${tfLabel}` : `Risky Long · ${tfLabel}`,
      toastMessage: isMissed
        ? `Already ${progressInt}% toward ${fUpperStr}.`
        : `Pool drained to ${poolPctStr}. Target ${fUpperStr}.`,
    };
  }

  // 6. COUNTER-TRADE COMPLETED AT FORMING LOWER BAND -> LOOK FOR BULLISH REVERSAL OR BREAKDOWN
  if (bm.phase === 'COUNTER_TARGET_HIT_BULL_WATCH') {
    if (xFib) {
      const watchBullTarget =
        fUpperPrice !== null && fUpperPrice > xFib.fib2361 * 1.002
          ? fUpperPrice
          : targetPriceNum !== null && targetPriceNum > xFib.fib2361 * 1.002
          ? targetPriceNum
          : xFib.topPrice > xFib.fib2361 * 1.002
          ? xFib.topPrice
          : xFib.fib2361 * 1.05;
      const watchBullTargetStr = `$${formatPrice(watchBullTarget)}`;
      return {
        code: 'COUNTER_TARGET_HIT_BULL_WATCH',
        severity: 'TRAP',
        stateKey: `HTF_LOWER_REACHED_BULL_WATCH:${fLowerStr}:${xTriggerStr}`,
        chartDirection: 'WAIT',
        decisionLabel: 'WATCH REVERSAL',
        publicDecisionLabel: 'WATCH REVERSAL',
        chartVerdictTitle: 'LOWER BAND HIT · Watch Reversal',
        chartMarkerLabel: 'WATCH REVERSAL',
        chartEntryLabel: 'Reclaim >',
        chartTargetLabel: 'Form High',
        badgeHint: 'Support Zone',
        advanceHeadline: `Lower band (${fLowerStr}) reached — avoid shorting; reclaim ${xTriggerStr} shifts bullish.`,
        publicHeadline: 'Support zone reached — watch for bullish reversal.',
        advanceBrief: `Avoid new shorts at ${fLowerStr}. Reclaiming ${xTriggerStr} targets ${watchBullTargetStr}; clearing ${watchBullTargetStr} opens ${triggerStr}.`,
        publicBrief: `Lower support reached on ${tfLabel}. Watch for reversal or confirmed breakdown.`,
        entryActionTitle: 'Bullish Reclaim',
        entryPriceLabel: `Reclaim > ${xTriggerStr}`,
        invalidationLabel: 'Needs Net Sell Vol',
        targetColumnTitle: 'Reclaim Target',
        targetLabel: watchBullTargetStr,
        stopRowLabel: 'Breakdown',
        stopLabel: `Break < ${fLowerStr}`,
        resolvedEntryPrice: xFib.fib2361,
        resolvedTargetPrice: watchBullTarget,
        resolvedStopPrice: fLowerPrice,
        closedBeyondEntry: false,
        poolMet70: poolMet70ForLong,
        hasGoldenBoost,
        missedEntry: true,
        moveProgressPct: bm.moveProgressPct,
        isRiskyCounterTrade: false,
        guidelines: [
          {
            title: 'Next Trigger',
            detail: `Reclaim above ${xTriggerStr} targets Forming High (${watchBullTargetStr}); avoid shorting into ${fLowerStr}.`,
          },
          {
            title: 'Breakout Path',
            detail: `Crossing ${watchBullTargetStr} on buying volume opens Main Entry (${triggerStr}) and ${mainPeakStr}.`,
          },
          {
            title: 'Breakdown Gate',
            detail: `Bearish trend resumes only below ${fLowerStr} with selling volume.`,
          },
        ],
        toastTitle: `Lower Band Hit · ${tfLabel}`,
        toastMessage: `${fLowerStr} reached — avoid shorting. Watch reclaim > ${xTriggerStr}.`,
      };
    }

    return {
      code: 'COUNTER_TARGET_HIT_BULL_WATCH',
      severity: 'TRAP',
      stateKey: `COUNTER_TARGET_HIT_BULL:${fLowerStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WATCH REVERSAL',
      publicDecisionLabel: 'WATCH REVERSAL',
      chartVerdictTitle: 'TARGET HIT · Watch Bull Reversal',
      chartMarkerLabel: 'WATCH BULL REVERSAL',
      chartEntryLabel: 'Reclaim >',
      chartTargetLabel: 'Target',
      badgeHint: 'Support Zone',
      advanceHeadline: `Support (${fLowerStr}) reached — close shorts; watch reclaim above ${triggerStr}.`,
      publicHeadline: 'Pullback completed — watch for bullish bounce.',
      advanceBrief: `Counter-short hit ${fLowerStr} (Pool ${poolPctStr}). Watch buyer reclaim above ${triggerStr} or break below ${fLowerStr}.`,
      publicBrief: `Pullback completed at support on ${tfLabel}. Watch for fresh buying.`,
      entryActionTitle: 'Watch Bull Reversal',
      entryPriceLabel: `Reclaim > ${triggerStr}`,
      invalidationLabel: 'Needs Net Sell Vol',
      targetColumnTitle: 'Reversal Target',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Breakdown',
      stopLabel: `Break < ${fLowerStr}`,
      resolvedEntryPrice: mainEntry ?? null,
      resolvedTargetPrice: fib ? fib.fib100 : targetPriceNum,
      resolvedStopPrice: fLowerPrice,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Next Trigger',
          detail: `Pullback to ${fLowerStr} complete — avoid shorting; wait for reclaim above ${triggerStr}.`,
        },
        {
          title: 'Pool Shift',
          detail: `Watch Forming Pool for buyers regaining control above ${triggerStr}.`,
        },
        {
          title: 'Breakdown Gate',
          detail: `Close below ${fLowerStr} on Net Sell opens ${mainExtremeStr}.`,
        },
      ],
      toastTitle: `Support Hit · ${tfLabel}`,
      toastMessage: `Hit ${fLowerStr}. Watch reclaim or volume breakdown.`,
    };
  }

  // 7. MIRROR: COUNTER-TRADE COMPLETED AT FORMING UPPER BAND -> LOOK FOR BEARISH REVERSAL OR BREAKOUT
  if (bm.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
    if (xFib) {
      const watchBearTarget =
        fLowerPrice !== null && fLowerPrice < xFib.fib2361 * 0.998
          ? fLowerPrice
          : targetPriceNum !== null && targetPriceNum < xFib.fib2361 * 0.998
          ? targetPriceNum
          : xFib.bottomPrice < xFib.fib2361 * 0.998
          ? xFib.bottomPrice
          : xFib.fib2361 * 0.95;
      const watchBearTargetStr = `$${formatPrice(watchBearTarget)}`;
      return {
        code: 'COUNTER_TARGET_HIT_BEAR_WATCH',
        severity: 'TRAP',
        stateKey: `HTF_UPPER_REACHED_BEAR_WATCH:${fUpperStr}:${xTriggerStr}`,
        chartDirection: 'WAIT',
        decisionLabel: 'WATCH REVERSAL',
        publicDecisionLabel: 'WATCH REVERSAL',
        chartVerdictTitle: 'UPPER BAND HIT · Watch Reversal',
        chartMarkerLabel: 'WATCH REVERSAL',
        chartEntryLabel: 'Reject <',
        chartTargetLabel: 'Form Low',
        badgeHint: 'Resistance Zone',
        advanceHeadline: `Upper band (${fUpperStr}) reached — avoid longing; close below ${xTriggerStr} shifts bearish.`,
        publicHeadline: 'Resistance zone reached — watch for bearish rejection.',
        advanceBrief: `Avoid new longs at ${fUpperStr}. Closing below ${xTriggerStr} targets ${watchBearTargetStr}; breaking ${watchBearTargetStr} opens ${triggerStr}.`,
        publicBrief: `Upper resistance reached on ${tfLabel}. Watch for rejection or confirmed breakout.`,
        entryActionTitle: 'Bearish Reject',
        entryPriceLabel: `Reject < ${xTriggerStr}`,
        invalidationLabel: 'Needs Net Buy Vol',
        targetColumnTitle: 'Pullback Target',
        targetLabel: watchBearTargetStr,
        stopRowLabel: 'Breakout',
        stopLabel: `Break > ${fUpperStr}`,
        resolvedEntryPrice: xFib.fib2361,
        resolvedTargetPrice: watchBearTarget,
        resolvedStopPrice: fUpperPrice,
        closedBeyondEntry: false,
        poolMet70: poolMet70ForShort,
        hasGoldenBoost,
        missedEntry: true,
        moveProgressPct: bm.moveProgressPct,
        isRiskyCounterTrade: false,
        guidelines: [
          {
            title: 'Next Trigger',
            detail: `Close below ${xTriggerStr} targets Forming Low (${watchBearTargetStr}); avoid longing into ${fUpperStr}.`,
          },
          {
            title: 'Breakdown Path',
            detail: `Breaking ${watchBearTargetStr} on selling volume opens Main Entry (${triggerStr}) and ${mainBottomStr}.`,
          },
          {
            title: 'Breakout Gate',
            detail: `Bullish trend resumes only above ${fUpperStr} with buying volume.`,
          },
        ],
        toastTitle: `Upper Band Hit · ${tfLabel}`,
        toastMessage: `${fUpperStr} reached — avoid longing. Watch reject < ${xTriggerStr}.`,
      };
    }

    return {
      code: 'COUNTER_TARGET_HIT_BEAR_WATCH',
      severity: 'TRAP',
      stateKey: `COUNTER_TARGET_HIT_BEAR:${fUpperStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WATCH REVERSAL',
      publicDecisionLabel: 'WATCH REVERSAL',
      chartVerdictTitle: 'TARGET HIT · Watch Bear Reversal',
      chartMarkerLabel: 'WATCH BEAR REVERSAL',
      chartEntryLabel: 'Reject <',
      chartTargetLabel: 'Target',
      badgeHint: 'Resistance Zone',
      advanceHeadline: `Resistance (${fUpperStr}) reached — lock longs; watch rejection below ${triggerStr}.`,
      publicHeadline: 'Bounce completed — watch for bearish rejection.',
      advanceBrief: `Counter-long hit ${fUpperStr} (Pool ${poolPctStr}). Watch seller rejection below ${triggerStr} or break above ${fUpperStr}.`,
      publicBrief: `Bounce completed at resistance on ${tfLabel}. Watch for renewed selling.`,
      entryActionTitle: 'Watch Bear Reversal',
      entryPriceLabel: `Reject < ${triggerStr}`,
      invalidationLabel: 'Needs Net Buy Vol',
      targetColumnTitle: 'Reversal Target',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Breakout',
      stopLabel: `Break > ${fUpperStr}`,
      resolvedEntryPrice: mainEntry ?? null,
      resolvedTargetPrice: fib ? fib.fib100 : targetPriceNum,
      resolvedStopPrice: fUpperPrice,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Next Trigger',
          detail: `Bounce to ${fUpperStr} complete — avoid longing; wait for close below ${triggerStr}.`,
        },
        {
          title: 'Pool Shift',
          detail: `Watch Forming Pool for sellers regaining control below ${triggerStr}.`,
        },
        {
          title: 'Breakout Gate',
          detail: `Close above ${fUpperStr} on Net Buy opens ${mainExtremeStr}.`,
        },
      ],
      toastTitle: `Resistance Hit · ${tfLabel}`,
      toastMessage: `Hit ${fUpperStr}. Watch rejection or volume breakout.`,
    };
  }

  // 8. FORMING LOWER BAND BROKEN + NET SELL LEADING -> LONG INVALID UNTIL BUYERS LEAD; BEARISH REVIVED
  if (bm.phase === 'FORMING_BREAK_BEARISH_REVIVED') {
    const isMissed = bm.missedEntry;
    const isConfirmedBreak = !isMissed && analysis.signalStatus === 'CONFIRMED';
    const closedLowerBreak = Boolean(
      fLowerPrice !== null &&
        (lastClosed ? lastClosed.close <= fLowerPrice : analysis.currentPrice <= fLowerPrice)
    );
    const breakTargetLabel = xFib ? targetPriceStr : mainExtremeStr;
    return {
      code: 'FORMING_BREAK_BEARISH_REVIVED',
      severity: isMissed ? 'TRAP' : isConfirmedBreak ? 'CONFIRMED' : 'WAIT',
      stateKey: `FORMING_BREAK_BEARISH:${fLowerStr}:${breakTargetLabel}:${isMissed ? 'MISSED' : isConfirmedBreak ? 'CONF' : 'WATCH'}`,
      chartDirection: isMissed ? 'WAIT' : 'DOWN',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'SHORT' : 'WATCH SHORT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'SHORT',
      chartVerdictTitle: isMissed
        ? 'MISSED SHORT · Breakdown Extended'
        : isConfirmedBreak
        ? 'SHORT SELL · Bearish Revived'
        : 'WATCH SHORT · Support Broken',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : isConfirmedBreak ? 'SHORT SELL' : 'WATCH SHORT',
      chartEntryLabel: isConfirmedBreak || isMissed ? 'Short From' : 'Short <',
      chartTargetLabel: 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved`
        : isConfirmedBreak
        ? 'Bearish Revived'
        : 'Await Volume Close',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${breakTargetLabel} — wait for retest of ${fLowerStr}.`
        : isConfirmedBreak
        ? `Support (${fLowerStr}) broke with sellers leading — targeting ${breakTargetLabel}.`
        : `Below support (${fLowerStr}) — wait for closed candle with selling volume.`,
      publicHeadline: isMissed
        ? 'Breakdown extended — avoid chasing near lows.'
        : isConfirmedBreak
        ? 'Selling momentum confirmed — downtrend active.'
        : 'Support broken — watching bearish close.',
      advanceBrief: `Forming support (${fLowerStr}) broke with sellers leading — Long stays invalid until buyers reclaim control.`,
      publicBrief: isMissed
        ? `Downtrend is extended on ${tfLabel}. Avoid chasing late moves.`
        : `Support broke on ${tfLabel}. Sellers control downward momentum.`,
      entryActionTitle: isMissed ? 'Short (Late)' : isConfirmedBreak ? 'Short Entry' : 'Short Trigger',
      entryPriceLabel: `Short < ${fLowerStr}`,
      invalidationLabel: xFib ? `Reclaim > ${fUpperStr}` : `Reclaim > ${fLowerStr}`,
      targetColumnTitle: 'Target',
      targetLabel: breakTargetLabel,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: fLowerPrice,
      resolvedTargetPrice: xFib ? targetPriceNum : fib ? fib.fib0 : targetPriceNum,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: closedLowerBreak,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakdown',
          detail: isMissed
            ? `Move reached ${progressInt}% to ${breakTargetLabel}. Wait for a clean retest of ${fLowerStr}.`
            : `Short continuation below ${fLowerStr} targeting ${breakTargetLabel}.`,
        },
        {
          title: 'Control',
          detail: 'Sellers lead Forming Pool — Long setups remain invalid.',
        },
        {
          title: 'Risk',
          detail: `Stop above ${stopPriceStr}; exit if price reclaims ${fLowerStr}.`,
        },
      ],
      toastTitle: `Bearish Revived · ${tfLabel}`,
      toastMessage: `Support ${fLowerStr} broke on Net Sell. Target ${breakTargetLabel}.`,
    };
  }

  // 9. MIRROR: FORMING UPPER BAND BROKEN + NET BUY LEADING -> SHORT INVALID UNTIL SELLERS LEAD; BULLISH REVIVED
  if (bm.phase === 'FORMING_BREAK_BULLISH_REVIVED') {
    const isMissed = bm.missedEntry;
    const isConfirmedBreak = !isMissed && analysis.signalStatus === 'CONFIRMED';
    const closedUpperBreak = Boolean(
      fUpperPrice !== null &&
        (lastClosed ? lastClosed.close >= fUpperPrice : analysis.currentPrice >= fUpperPrice)
    );
    const breakTargetLabel = xFib ? targetPriceStr : mainExtremeStr;
    const isTargetingMainZone = Boolean(
      xFib &&
        fib &&
        analysis.primaryTarget !== null &&
        Math.abs(analysis.primaryTarget - fib.fib2361) <= Math.max(fib.fib2361 * 0.015, 1e-12)
    );
    return {
      code: 'FORMING_BREAK_BULLISH_REVIVED',
      severity: isMissed ? 'TRAP' : isConfirmedBreak ? 'CONFIRMED' : 'WAIT',
      stateKey: `FORMING_BREAK_BULLISH:${fUpperStr}:${breakTargetLabel}:${isMissed ? 'MISSED' : isConfirmedBreak ? 'CONF' : 'WATCH'}`,
      chartDirection: isMissed ? 'WAIT' : 'UP',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'LONG' : 'WATCH LONG',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'LONG',
      chartVerdictTitle: isMissed
        ? 'MISSED LONG · Breakout Extended'
        : isConfirmedBreak
        ? 'LONG BUY · Bullish Revived'
        : 'WATCH LONG · Resistance Crossed',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : isConfirmedBreak ? 'LONG BUY' : 'WATCH LONG',
      chartEntryLabel: isConfirmedBreak || isMissed ? 'Long From' : 'Long >',
      chartTargetLabel: isTargetingMainZone ? 'Main Zone' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved`
        : isConfirmedBreak
        ? 'Bullish Revived'
        : 'Await Volume Close',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${breakTargetLabel} — wait for retest of ${fUpperStr}.`
        : isConfirmedBreak
        ? `Resistance (${fUpperStr}) cleared with buyers leading — targeting ${breakTargetLabel}.`
        : `Above resistance (${fUpperStr}) — wait for closed candle with buying volume.`,
      publicHeadline: isMissed
        ? 'Breakout extended — avoid chasing near highs.'
        : isConfirmedBreak
        ? 'Buying momentum confirmed — uptrend active.'
        : 'Resistance crossed — watching bullish close.',
      advanceBrief: `Forming resistance (${fUpperStr}) broke upward with buyers leading — targeting ${breakTargetLabel}.`,
      publicBrief: isMissed
        ? `Uptrend is extended on ${tfLabel}. Avoid chasing late moves.`
        : `Resistance cleared on ${tfLabel}. Buyers control upward momentum.`,
      entryActionTitle: isMissed ? 'Long (Late)' : isConfirmedBreak ? 'Long Entry' : 'Long Trigger',
      entryPriceLabel: `Long > ${fUpperStr}`,
      invalidationLabel: xFib ? `Lose < ${fUpperStr}` : 'Needs Net Sell Vol',
      targetColumnTitle: isTargetingMainZone ? 'Main Zone Target' : 'Target',
      targetLabel: breakTargetLabel,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: fUpperPrice,
      resolvedTargetPrice: xFib ? targetPriceNum : fib ? fib.fib0 : targetPriceNum,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: closedUpperBreak,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakout',
          detail: isMissed
            ? `Move reached ${progressInt}% to ${breakTargetLabel}. Wait for a clean retest of ${fUpperStr}.`
            : isTargetingMainZone
            ? `Above ${fUpperStr}, target Main Zone (${breakTargetLabel}) first, then Peak (${mainPeakStr}).`
            : `Long continuation above ${fUpperStr} targeting ${breakTargetLabel}.`,
        },
        {
          title: 'Control',
          detail: 'Buyers lead Forming Pool — Short setups remain invalid.',
        },
        {
          title: 'Risk',
          detail: `Stop below ${stopPriceStr}; exit if price falls back beneath ${fUpperStr}.`,
        },
      ],
      toastTitle: `Bullish Revived · ${tfLabel}`,
      toastMessage: `Resistance ${fUpperStr} cleared with volume. Target ${breakTargetLabel}.`,
    };
  }

  // 10. CONSOLIDATING INSIDE FORMING
  if (bm.phase === 'CONSOLIDATING_FORMING') {
    const isLongSide = analysis.trend === 'BEARISH';
    const consolTriggerStr = resumeTriggerStr;
    return {
      code: 'CONSOLIDATING_FORMING',
      severity: 'WAIT',
      stateKey: `CONSOLIDATING_FORMING:${analysis.trend}:${consolTriggerStr}`,
      chartDirection: 'CONSOLIDATE',
      decisionLabel: 'CONSOLIDATE',
      publicDecisionLabel: 'CONSOLIDATE',
      chartVerdictTitle: isLongSide
        ? 'CONSOLIDATING · Bullish'
        : 'CONSOLIDATING · Bearish',
      chartMarkerLabel: 'CONSOLIDATE',
      chartEntryLabel: isLongSide ? 'Long >' : 'Short <',
      chartTargetLabel: 'Target',
      badgeHint: isLongSide ? 'Long Side' : 'Short Side',
      advanceHeadline: isLongSide
        ? `Consolidating above Main Entry (${triggerStr}) — avoid shorting.`
        : `Consolidating below Main Entry (${triggerStr}) — avoid longing.`,
      publicHeadline: isLongSide
        ? 'Consolidating above support — buyers hold edge.'
        : 'Consolidating below resistance — sellers hold edge.',
      advanceBrief: isLongSide
        ? `Defending Main Entry (${triggerStr}). Long resumes above ${consolTriggerStr}.`
        : `Capped under Main Entry (${triggerStr}). Short resumes below ${consolTriggerStr}.`,
      publicBrief: isLongSide
        ? `Consolidating above support on ${tfLabel}. Avoid shorting.`
        : `Consolidating below resistance on ${tfLabel}. Avoid longing.`,
      entryActionTitle: isLongSide ? 'Resume Long Trigger' : 'Resume Short Trigger',
      entryPriceLabel: isLongSide ? `Long > ${consolTriggerStr}` : `Short < ${consolTriggerStr}`,
      invalidationLabel: isLongSide ? `Hold > ${triggerStr}` : `Hold < ${triggerStr}`,
      targetColumnTitle: 'Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: targetPriceNum,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry: isLongSide ? closedAboveMainEntry : closedBelowMainEntry,
      poolMet70,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Next Trigger',
          detail: isLongSide
            ? `Wait for close above ${consolTriggerStr} targeting ${targetPriceStr}; hold above ${triggerStr}.`
            : `Wait for close below ${consolTriggerStr} targeting ${targetPriceStr}; cap below ${triggerStr}.`,
        },
        {
          title: 'Pool State',
          detail: `Pool at ${poolPctStr}. ${isLongSide ? 'Avoid shorting' : 'Avoid longing'} while Main holds.`,
        },
        {
          title: 'Trigger Rule',
          detail: isLongSide
            ? `Enter Long on closed candle above ${consolTriggerStr}.`
            : `Enter Short on closed candle below ${consolTriggerStr}.`,
        },
      ],
      toastTitle: `Consolidating · ${tfLabel}`,
      toastMessage: isLongSide
        ? `Holding ${triggerStr}. Long resumes > ${consolTriggerStr}.`
        : `Capped under ${triggerStr}. Short resumes < ${consolTriggerStr}.`,
    };
  }

  // 11. MAIN TREND LONG (with Missed Entry highlighting)
  if (bm.phase === 'MAIN_TREND_LONG' || dir === 'LONG') {
    const isMissed = bm.missedEntry;
    const isConfirmed = !isMissed && analysis.signalStatus === 'CONFIRMED';
    const activeLongTriggerNum = xFib
      ? xFib.fib2361
      : formFib && formFibIsTopZero && formFib.fib2361 > (mainEntry ?? 0)
      ? formFib.fib2361
      : mainEntry ?? null;
    const activeLongTrigger =
      activeLongTriggerNum !== null ? `$${formatPrice(activeLongTriggerNum)}` : '—';
    const isTargetingFormHigh = Boolean(
      xFib &&
        bm.formingUpperBand !== null &&
        analysis.primaryTarget !== null &&
        Math.abs(analysis.primaryTarget - bm.formingUpperBand) <=
          Math.max(bm.formingUpperBand * 0.015, 1e-12)
    );

    return {
      code: isMissed ? 'MISSED_ENTRY' : isConfirmed ? 'CONFIRMED_LONG' : 'WATCH_LONG',
      severity: isMissed ? 'TRAP' : isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_LONG:${activeLongTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'FORM'}`,
      chartDirection: isMissed ? 'WAIT' : 'UP',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'LONG' : 'WATCH LONG',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'LONG',
      chartVerdictTitle: isMissed
        ? 'MISSED LONG · Move Extended'
        : isConfirmed
        ? isTargetingFormHigh
          ? 'LONG BUY · Trigger Reclaimed'
          : 'LONG BUY · Confirmed'
        : 'BULLISH · Watch Trigger',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : isConfirmed ? 'LONG BUY' : 'WATCH LONG',
      chartEntryLabel: isConfirmed || isMissed ? 'Long From' : 'Long >',
      chartTargetLabel: isTargetingFormHigh ? 'Form High' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved`
        : isConfirmed
        ? 'Long Confirmed'
        : 'Long Building',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${targetPriceStr} — wait for pullback near ${activeLongTrigger}.`
        : isConfirmed
        ? isTargetingFormHigh
          ? `Key Trigger (${activeLongTrigger}) reclaimed — targeting Form High (${targetPriceStr}).`
          : `Structure and buying pool (${poolPctStr}) confirmed — targeting ${targetPriceStr}.`
        : `Watch candle close above ${activeLongTrigger} with ${poolPctStr} buying pool.`,
      publicHeadline: isMissed
        ? `Move ${progressInt}% extended — avoid chasing.`
        : isConfirmed
        ? 'Trend and buying volume confirmed.'
        : 'Bullish trend active — avoid shorting.',
      advanceBrief: isMissed
        ? `Move is ${progressInt}% toward ${targetPriceStr}. Wait for pullback.`
        : isTargetingFormHigh
        ? `Above ${activeLongTrigger} targets ${targetPriceStr}; clearing ${targetPriceStr} opens ${triggerStr}.`
        : `Holding above ${activeLongTrigger} (${poolPctStr} pool${
            hasGoldenBoost ? ' + Golden' : ''
          }) targeting ${targetPriceStr}.`,
      publicBrief: isMissed
        ? `Move on ${tfLabel} is ${progressInt}% complete. Wait for a calmer entry.`
        : `Buyers hold control on ${tfLabel}. Avoid shorting while support holds.`,
      entryActionTitle: isMissed ? 'Long Entry (Late)' : isConfirmed ? 'Long Entry' : 'Long Trigger',
      entryPriceLabel: `Long > ${activeLongTrigger}`,
      invalidationLabel,
      targetColumnTitle: isTargetingFormHigh ? 'Form High Target' : 'Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: activeLongTriggerNum,
      resolvedTargetPrice: targetPriceNum,
      resolvedStopPrice:
        activeLongTriggerNum !== null &&
        resolvedStopNum !== null &&
        resolvedStopNum >= activeLongTriggerNum
          ? Math.max(activeLongTriggerNum * 0.1, activeLongTriggerNum * 0.992)
          : resolvedStopNum,
      closedBeyondEntry,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Action',
          detail: isMissed
            ? `${progressInt}% moved to ${targetPriceStr}. Wait for retest near ${activeLongTrigger}.`
            : isTargetingFormHigh
            ? `Target ${targetPriceStr} first; volume cross opens Main ${triggerStr}.`
            : isConfirmed
            ? `Confirmed above ${activeLongTrigger} targeting ${targetPriceStr}.`
            : `Wait for closed candle above ${activeLongTrigger} with 70%+ pool.`,
        },
        {
          title: 'Pool Check',
          detail: poolMet70ForLong
            ? `Buying pool confirmed (${poolPctStr} ≥ 70%).`
            : xFib && pool.targetDirection === 'BEARISH_DISTRIBUTION'
            ? `Move pool at ${poolPctStr} (${pool.healthLabel}).`
            : `Buying pool building (${poolPctStr} / 70%).`,
        },
        {
          title: 'Risk',
          detail: `Exit if candle closes ${invalidationLabel} or hits ${stopPriceStr}.`,
        },
      ],
      toastTitle: isMissed ? `Missed Long · ${tfLabel}` : `Long Active · ${tfLabel}`,
      toastMessage: isMissed
        ? `${progressInt}% toward ${targetPriceStr}.`
        : `Above ${activeLongTrigger} · Target ${targetPriceStr}.`,
    };
  }

  // 12. MAIN TREND SHORT (with Missed Entry highlighting)
  if (bm.phase === 'MAIN_TREND_SHORT' || dir === 'SHORT') {
    const isMissed = bm.missedEntry;
    const isConfirmed = !isMissed && analysis.signalStatus === 'CONFIRMED';
    const activeShortTriggerNum = xFib
      ? xFib.fib2361
      : formFib && formFibIsBotZero && formFib.fib2361 < (mainEntry ?? Infinity)
      ? formFib.fib2361
      : mainEntry ?? null;
    const activeShortTrigger =
      activeShortTriggerNum !== null ? `$${formatPrice(activeShortTriggerNum)}` : '—';
    const isTargetingFormLow = Boolean(
      xFib &&
        bm.formingLowerBand !== null &&
        analysis.primaryTarget !== null &&
        Math.abs(analysis.primaryTarget - bm.formingLowerBand) <=
          Math.max(bm.formingLowerBand * 0.015, 1e-12)
    );

    return {
      code: isMissed ? 'MISSED_ENTRY' : isConfirmed ? 'CONFIRMED_SHORT' : 'WATCH_SHORT',
      severity: isMissed ? 'TRAP' : isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_SHORT:${activeShortTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'FORM'}`,
      chartDirection: isMissed ? 'WAIT' : 'DOWN',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'SHORT' : 'WATCH SHORT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'SHORT',
      chartVerdictTitle: isMissed
        ? 'MISSED SHORT · Move Extended'
        : isConfirmed
        ? 'SHORT SELL · Confirmed'
        : 'BEARISH · Watch Trigger',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : isConfirmed ? 'SHORT SELL' : 'WATCH SHORT',
      chartEntryLabel: isConfirmed || isMissed ? 'Short From' : 'Short <',
      chartTargetLabel: isTargetingFormLow ? 'Form Low' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved`
        : isConfirmed
        ? 'Short Confirmed'
        : 'Short Building',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${targetPriceStr} — wait for bounce near ${activeShortTrigger}.`
        : isConfirmed
        ? `Structure and selling pool (${poolPctStr}) confirmed — targeting ${targetPriceStr}.`
        : `Watch candle close below ${activeShortTrigger} — targeting ${targetPriceStr}.`,
      publicHeadline: isMissed
        ? `Move ${progressInt}% extended — avoid chasing.`
        : isConfirmed
        ? 'Trend and selling volume confirmed.'
        : 'Bearish pressure active — avoid longing.',
      advanceBrief: isMissed
        ? `Move is ${progressInt}% toward ${targetPriceStr}. Wait for bounce.`
        : `Trading below ${activeShortTrigger} (${poolPctStr}) targeting ${targetPriceStr}.`,
      publicBrief: isMissed
        ? `Move on ${tfLabel} is ${progressInt}% complete. Wait for a calmer entry.`
        : `Sellers hold control on ${tfLabel}. Avoid longing until buyers reclaim.`,
      entryActionTitle: isMissed ? 'Short Entry (Late)' : isConfirmed ? 'Short Entry' : 'Short Trigger',
      entryPriceLabel: `Short < ${activeShortTrigger}`,
      invalidationLabel,
      targetColumnTitle: isTargetingFormLow ? 'Form Low Target' : 'Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      resolvedEntryPrice: activeShortTriggerNum,
      resolvedTargetPrice: targetPriceNum,
      resolvedStopPrice: resolvedStopNum,
      closedBeyondEntry,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Action',
          detail: isMissed
            ? `${progressInt}% moved to ${targetPriceStr}. Wait for bounce near ${activeShortTrigger}.`
            : isConfirmed
            ? `Confirmed below ${activeShortTrigger} targeting ${targetPriceStr}.`
            : `Bearish below ${activeShortTrigger}; require 70% sell pool for confirmation.`,
        },
        {
          title: 'Pool Check',
          detail: poolMet70ForShort
            ? `Selling pool confirmed (${poolPctStr} ≥ 70%).`
            : xFib && pool.targetDirection === 'BULLISH_ABSORPTION'
            ? `Move pool at ${poolPctStr}; sellers lead below ${activeShortTrigger}.`
            : `Selling pool at ${poolPctStr} below ${activeShortTrigger}.`,
        },
        {
          title: 'Risk',
          detail: `Exit if candle closes ${invalidationLabel} or hits ${stopPriceStr}.`,
        },
      ],
      toastTitle: isMissed ? `Missed Short · ${tfLabel}` : `Short Active · ${tfLabel}`,
      toastMessage: isMissed
        ? `${progressInt}% toward ${targetPriceStr}.`
        : `Below ${activeShortTrigger} · Target ${targetPriceStr}.`,
    };
  }

  // 13. NEUTRAL RANGE (No directional channel anchored yet)
  return {
    code: 'NEUTRAL',
    severity: 'WAIT',
    stateKey: 'NEUTRAL',
    chartDirection: 'WAIT',
    decisionLabel: 'NEUTRAL',
    publicDecisionLabel: 'NEUTRAL',
    chartVerdictTitle: 'NEUTRAL · No Active Channel',
    chartMarkerLabel: 'NEUTRAL',
    chartEntryLabel: 'Trigger',
    chartTargetLabel: 'Target',
    badgeHint: 'No Channel',
    advanceHeadline: `No active channel on ${tfLabel} — check 15M, 1H, 4H, or 1D.`,
    publicHeadline: `Neutral range on ${tfLabel}.`,
    advanceBrief: `No directional channel anchored on ${tfLabel}. Check higher or lower timeframes.`,
    publicBrief: `Direction on ${tfLabel} is neutral. Check other timeframes.`,
    entryActionTitle: 'Entry Trigger',
    entryPriceLabel: '—',
    invalidationLabel: '—',
    targetColumnTitle: 'Target',
    targetLabel: targetPriceStr,
    stopRowLabel: 'Stop-Loss',
    stopLabel: stopPriceStr,
    resolvedEntryPrice: null,
    resolvedTargetPrice: targetPriceNum,
    resolvedStopPrice: resolvedStopNum,
    closedBeyondEntry: false,
    poolMet70,
    hasGoldenBoost,
    missedEntry: false,
    moveProgressPct: 0,
    isRiskyCounterTrade: false,
    guidelines: [
      {
        title: 'Stand Aside',
        detail: `No directional channel locked on ${tfLabel}. Stay flat until structure clarifies.`,
      },
      {
        title: 'Other Frames',
        detail: 'Check 15M, 1H, 4H, or 1D for cleaner trend direction.',
      },
      {
        title: 'Wait',
        detail: 'Wait for a completed swing channel.',
      },
    ],
    toastTitle: `Neutral · ${tfLabel}`,
    toastMessage: `No directional channel anchored on ${tfLabel}.`,
  };
}
