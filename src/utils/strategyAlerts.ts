import type {
  SingleTimeframeAnalysis,
  Candle,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';
import { formatPrice } from './formatters.ts';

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
  | 'WAIT'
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
  | 'WAIT'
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

  // 2. AVOID SHORT — Forming Bullish Pool Healthy (> 30%) & Forming Lower Band intact -> WAIT
  if (bm.phase === 'AVOID_SHORT_POOL_HEALTHY') {
    return {
      code: 'AVOID_SHORT_POOL_HEALTHY',
      severity: 'WAIT',
      stateKey: `AVOID_SHORT_POOL_HEALTHY:${fLowerStr}:${pool.meets70PctThreshold ? '70' : '30'}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      chartVerdictTitle: 'WAIT · Support Holds (Stay Patient)',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Trigger >',
      chartTargetLabel: 'Form Low',
      badgeHint: `Wait · Pool ${poolPctStr}`,
      advanceHeadline: `Buying pool holds at ${poolPctStr} (> 30%) — stay patient and wait for Key Zone + Pool or band breakdown.`,
      publicHeadline: `Buying support holds (${poolPctStr}) — stay patient and wait for confirmation.`,
      advanceBrief: `Buyers defend ${fLowerStr} with ${poolPctStr} absorption. Wait for confirmed close above ${resumeTriggerStr} + 70% Pool or breakdown below ${fLowerStr}.`,
      publicBrief: `Buying demand remains above 30% on ${tfLabel}. Stay patient for a confirmed entry.`,
      entryActionTitle: 'Confirmed Entry Trigger',
      entryPriceLabel: `Reclaim > ${resumeTriggerStr}`,
      invalidationLabel: `Break < ${fLowerStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Support Floor',
      stopLabel: fLowerStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Wait for confirmed close above ${resumeTriggerStr} with 70%+ Pool, or breakdown below ${fLowerStr} on Net Sell.`,
        },
        {
          title: 'Short Gate',
          detail: `Shorts remain locked while pool stays > 30% above ${fLowerStr}.`,
        },
        {
          title: 'Main Zone',
          detail: `Main Zone (${triggerStr}) & Forming Zone (${formTriggerStr}) are your Entry/Exit gates.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Pool holds ${poolPctStr} (> 30%). Stay patient above ${fLowerStr}.`,
    };
  }

  // 3. MIRROR: AVOID LONG — Bearish Forming Pool Healthy (> 30%) & Forming Upper Band intact -> WAIT
  if (bm.phase === 'AVOID_LONG_POOL_HEALTHY') {
    return {
      code: 'AVOID_LONG_POOL_HEALTHY',
      severity: 'WAIT',
      stateKey: `AVOID_LONG_POOL_HEALTHY:${fUpperStr}:${pool.meets70PctThreshold ? '70' : '30'}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      chartVerdictTitle: 'WAIT · Supply Holds (Stay Patient)',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Trigger <',
      chartTargetLabel: 'Form High',
      badgeHint: `Wait · Pool ${poolPctStr}`,
      advanceHeadline: `Selling pool holds at ${poolPctStr} (> 30%) — stay patient and wait for Key Zone + Pool or band breakout.`,
      publicHeadline: `Overhead supply holds (${poolPctStr}) — stay patient and wait for confirmation.`,
      advanceBrief: `Sellers defend ${fUpperStr} with ${poolPctStr} distribution. Wait for confirmed close below ${resumeTriggerStr} + 70% Pool or breakout above ${fUpperStr}.`,
      publicBrief: `Selling pressure remains above 30% on ${tfLabel}. Stay patient for a confirmed entry.`,
      entryActionTitle: 'Confirmed Entry Trigger',
      entryPriceLabel: `Break < ${resumeTriggerStr}`,
      invalidationLabel: `Break > ${fUpperStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Supply Ceiling',
      stopLabel: fUpperStr,
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Wait for confirmed close below ${resumeTriggerStr} with 70%+ Pool, or breakout above ${fUpperStr} on Net Buy.`,
        },
        {
          title: 'Long Gate',
          detail: `Longs remain locked while supply pool stays > 30% under ${fUpperStr}.`,
        },
        {
          title: 'Main Zone',
          detail: `Main Zone (${triggerStr}) & Forming Zone (${formTriggerStr}) are your Entry/Exit gates.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Pool holds ${poolPctStr} (> 30%). Stay patient under ${fUpperStr}.`,
    };
  }

  // 4. UNCONFIRMED COUNTER PULLBACK -> WAIT & STAY PATIENT
  if (bm.phase === 'COUNTER_SHORT_RISKY') {
    const isMissed = bm.missedEntry;
    return {
      code: isMissed ? 'MISSED_ENTRY' : 'COUNTER_SHORT_RISKY',
      severity: 'WAIT',
      stateKey: `COUNTER_SHORT_RISKY:${fLowerStr}:${isMissed ? 'MISSED' : 'WAIT'}`,
      chartDirection: 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'WAIT',
      chartVerdictTitle: 'WAIT · Stay Patient (Unconfirmed)',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Wait Band',
      chartTargetLabel: 'Form Low',
      badgeHint: 'Stay Patient',
      advanceHeadline: `Unconfirmed pullback (${poolPctStr} pool) — stay patient and wait for Forming Lower Band (${fLowerStr}) breakdown or Key Zone + 70% Pool reclaim.`,
      publicHeadline: 'No confirmed entry yet — stay patient and wait for confirmation.',
      advanceBrief: `Between Main (${triggerStr}) and Forming support (${fLowerStr}). Wait for closed breakdown < ${fLowerStr} with Net Sell + Volume or reclaim > ${triggerStr} with 70% Pool.`,
      publicBrief: `Waiting for full confirmation on ${tfLabel}. Stay patient before entering.`,
      entryActionTitle: 'Wait for Confirmation',
      entryPriceLabel: `Break < ${fLowerStr} or > ${resumeTriggerStr}`,
      invalidationLabel: `Key Zone ${resumeTriggerStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: fLowerStr,
      stopRowLabel: 'Status',
      stopLabel: 'Wait · Unconfirmed',
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Do not chase unconfirmed pullbacks inside Forming structure. Wait for a confirmed breakout or Key Zone + 70% Pool reclaim.`,
        },
        {
          title: 'Pool & Close Gate',
          detail: `Pool at ${poolPctStr}; full confirmation requires closed candle beyond ${fLowerStr} with Net Sell + Volume or ${triggerStr} with 70%+ Pool.`,
        },
        {
          title: 'Key Zones',
          detail: `Use Main (${triggerStr}) & Forming (${formTriggerStr}) Zones strictly as Entry/Exit/Invalid/Revive gates.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Unconfirmed pullback — waiting for close and pool confirmation.`,
    };
  }

  // 5. MIRROR: UNCONFIRMED COUNTER BOUNCE -> WAIT & STAY PATIENT
  if (bm.phase === 'COUNTER_LONG_RISKY') {
    const isMissed = bm.missedEntry;
    return {
      code: isMissed ? 'MISSED_ENTRY' : 'COUNTER_LONG_RISKY',
      severity: 'WAIT',
      stateKey: `COUNTER_LONG_RISKY:${fUpperStr}:${isMissed ? 'MISSED' : 'WAIT'}`,
      chartDirection: 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'WAIT',
      chartVerdictTitle: 'WAIT · Stay Patient (Unconfirmed)',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Wait Band',
      chartTargetLabel: 'Form High',
      badgeHint: 'Stay Patient',
      advanceHeadline: `Unconfirmed bounce (${poolPctStr} pool) — stay patient and wait for Forming Upper Band (${fUpperStr}) breakout or Key Zone + 70% Pool break.`,
      publicHeadline: 'No confirmed entry yet — stay patient and wait for confirmation.',
      advanceBrief: `Between Main (${triggerStr}) and Forming resistance (${fUpperStr}). Wait for closed breakout > ${fUpperStr} with Net Buy + Volume or break < ${triggerStr} with 70% Pool.`,
      publicBrief: `Waiting for full confirmation on ${tfLabel}. Stay patient before entering.`,
      entryActionTitle: 'Wait for Confirmation',
      entryPriceLabel: `Break > ${fUpperStr} or < ${resumeTriggerStr}`,
      invalidationLabel: `Key Zone ${resumeTriggerStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: fUpperStr,
      stopRowLabel: 'Status',
      stopLabel: 'Wait · Unconfirmed',
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Do not chase unconfirmed bounces inside Forming structure. Wait for a confirmed breakout or Key Zone + 70% Pool breakdown.`,
        },
        {
          title: 'Pool & Close Gate',
          detail: `Pool at ${poolPctStr}; full confirmation requires closed candle beyond ${fUpperStr} with Net Buy + Volume or ${triggerStr} with 70%+ Pool.`,
        },
        {
          title: 'Key Zones',
          detail: `Use Main (${triggerStr}) & Forming (${formTriggerStr}) Zones strictly as Entry/Exit/Invalid/Revive gates.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Unconfirmed bounce — waiting for close and pool confirmation.`,
    };
  }

  // 6. COUNTER-TRADE COMPLETED AT FORMING LOWER BAND -> WAIT & STAY PATIENT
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
        severity: 'WAIT',
        stateKey: `HTF_LOWER_REACHED_BULL_WATCH:${fLowerStr}:${xTriggerStr}`,
        chartDirection: 'WAIT',
        decisionLabel: 'WAIT',
        publicDecisionLabel: 'WAIT',
        chartVerdictTitle: 'WAIT · Lower Band Reached',
        chartMarkerLabel: 'WAIT',
        chartEntryLabel: 'Reclaim >',
        chartTargetLabel: 'Form High',
        badgeHint: 'Support Zone · Wait',
        advanceHeadline: `Lower band (${fLowerStr}) reached — stay patient and wait for confirmed reclaim > ${xTriggerStr} (+ 70% Pool) or breakdown < ${fLowerStr}.`,
        publicHeadline: 'Support zone reached — stay patient for confirmed direction.',
        advanceBrief: `Do not enter at ${fLowerStr} without confirmation. Wait for reclaim > ${xTriggerStr} with 70% Pool or breakdown < ${fLowerStr} with Net Sell + Volume.`,
        publicBrief: `Lower support reached on ${tfLabel}. Waiting for confirmed reversal or breakdown.`,
        entryActionTitle: 'Wait for Confirmation',
        entryPriceLabel: `Reclaim > ${xTriggerStr}`,
        invalidationLabel: `Break < ${fLowerStr}`,
        targetColumnTitle: 'Reference Zone',
        targetLabel: watchBullTargetStr,
        stopRowLabel: 'Breakdown Gate',
        stopLabel: `Break < ${fLowerStr}`,
        resolvedEntryPrice: xFib.fib2361,
        resolvedTargetPrice: null,
        resolvedStopPrice: null,
        closedBeyondEntry: false,
        poolMet70: poolMet70ForLong,
        hasGoldenBoost,
        missedEntry: true,
        moveProgressPct: bm.moveProgressPct,
        isRiskyCounterTrade: false,
        guidelines: [
          {
            title: 'Stay Patient',
            detail: `Wait for closed reclaim above ${xTriggerStr} with 70% Pool, or confirmed breakdown below ${fLowerStr}.`,
          },
          {
            title: 'Breakout Path',
            detail: `Crossing ${watchBullTargetStr} with buying volume opens Main Zone (${triggerStr}).`,
          },
          {
            title: 'Breakdown Gate',
            detail: `Bearish continuation unlocks only on closed candle below ${fLowerStr} with selling volume.`,
          },
        ],
        toastTitle: `Wait · ${tfLabel}`,
        toastMessage: `${fLowerStr} reached — waiting for confirmed signal.`,
      };
    }

    return {
      code: 'COUNTER_TARGET_HIT_BULL_WATCH',
      severity: 'WAIT',
      stateKey: `COUNTER_TARGET_HIT_BULL:${fLowerStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      chartVerdictTitle: 'WAIT · Support Reached',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Reclaim >',
      chartTargetLabel: 'Main Zone',
      badgeHint: 'Support Zone · Wait',
      advanceHeadline: `Support (${fLowerStr}) reached — stay patient and wait for reclaim > ${triggerStr} (+ 70% Pool) or breakdown < ${fLowerStr}.`,
      publicHeadline: 'Support reached — stay patient for confirmed direction.',
      advanceBrief: `Price reached ${fLowerStr} (Pool ${poolPctStr}). Wait for buyer reclaim > ${triggerStr} with 70% Pool or breakdown < ${fLowerStr}.`,
      publicBrief: `Support reached on ${tfLabel}. Waiting for confirmed buying or breakdown.`,
      entryActionTitle: 'Wait for Confirmation',
      entryPriceLabel: `Reclaim > ${triggerStr}`,
      invalidationLabel: `Break < ${fLowerStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Breakdown Gate',
      stopLabel: `Break < ${fLowerStr}`,
      resolvedEntryPrice: mainEntry ?? null,
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Wait for confirmed reclaim above ${triggerStr} with 70% Pool before entering.`,
        },
        {
          title: 'Pool Shift',
          detail: `Forming Pool at ${poolPctStr}; wait for decisive directional volume.`,
        },
        {
          title: 'Breakdown Gate',
          detail: `Confirmed close below ${fLowerStr} with Net Sell opens ${mainExtremeStr}.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Hit ${fLowerStr}. Waiting for confirmed signal.`,
    };
  }

  // 7. MIRROR: COUNTER-TRADE COMPLETED AT FORMING UPPER BAND -> WAIT & STAY PATIENT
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
        severity: 'WAIT',
        stateKey: `HTF_UPPER_REACHED_BEAR_WATCH:${fUpperStr}:${xTriggerStr}`,
        chartDirection: 'WAIT',
        decisionLabel: 'WAIT',
        publicDecisionLabel: 'WAIT',
        chartVerdictTitle: 'WAIT · Upper Band Reached',
        chartMarkerLabel: 'WAIT',
        chartEntryLabel: 'Break <',
        chartTargetLabel: 'Form Low',
        badgeHint: 'Resistance Zone · Wait',
        advanceHeadline: `Upper band (${fUpperStr}) reached — stay patient and wait for confirmed break < ${xTriggerStr} (+ 70% Pool) or breakout > ${fUpperStr}.`,
        publicHeadline: 'Resistance zone reached — stay patient for confirmed direction.',
        advanceBrief: `Do not enter at ${fUpperStr} without confirmation. Wait for close < ${xTriggerStr} with 70% Pool or breakout > ${fUpperStr} with Net Buy + Volume.`,
        publicBrief: `Upper resistance reached on ${tfLabel}. Waiting for confirmed rejection or breakout.`,
        entryActionTitle: 'Wait for Confirmation',
        entryPriceLabel: `Break < ${xTriggerStr}`,
        invalidationLabel: `Break > ${fUpperStr}`,
        targetColumnTitle: 'Reference Zone',
        targetLabel: watchBearTargetStr,
        stopRowLabel: 'Breakout Gate',
        stopLabel: `Break > ${fUpperStr}`,
        resolvedEntryPrice: xFib.fib2361,
        resolvedTargetPrice: null,
        resolvedStopPrice: null,
        closedBeyondEntry: false,
        poolMet70: poolMet70ForShort,
        hasGoldenBoost,
        missedEntry: true,
        moveProgressPct: bm.moveProgressPct,
        isRiskyCounterTrade: false,
        guidelines: [
          {
            title: 'Stay Patient',
            detail: `Wait for closed break below ${xTriggerStr} with 70% Pool, or confirmed breakout above ${fUpperStr}.`,
          },
          {
            title: 'Breakdown Path',
            detail: `Breaking ${watchBearTargetStr} with selling volume opens Main Zone (${triggerStr}).`,
          },
          {
            title: 'Breakout Gate',
            detail: `Bullish continuation unlocks only on closed candle above ${fUpperStr} with buying volume.`,
          },
        ],
        toastTitle: `Wait · ${tfLabel}`,
        toastMessage: `${fUpperStr} reached — waiting for confirmed signal.`,
      };
    }

    return {
      code: 'COUNTER_TARGET_HIT_BEAR_WATCH',
      severity: 'WAIT',
      stateKey: `COUNTER_TARGET_HIT_BEAR:${fUpperStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      chartVerdictTitle: 'WAIT · Resistance Reached',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Break <',
      chartTargetLabel: 'Main Zone',
      badgeHint: 'Resistance Zone · Wait',
      advanceHeadline: `Resistance (${fUpperStr}) reached — stay patient and wait for break < ${triggerStr} (+ 70% Pool) or breakout > ${fUpperStr}.`,
      publicHeadline: 'Resistance reached — stay patient for confirmed direction.',
      advanceBrief: `Price reached ${fUpperStr} (Pool ${poolPctStr}). Wait for seller break < ${triggerStr} with 70% Pool or breakout > ${fUpperStr}.`,
      publicBrief: `Resistance reached on ${tfLabel}. Waiting for confirmed selling or breakout.`,
      entryActionTitle: 'Wait for Confirmation',
      entryPriceLabel: `Break < ${triggerStr}`,
      invalidationLabel: `Break > ${fUpperStr}`,
      targetColumnTitle: 'Reference Zone',
      targetLabel: mainOriginTargetStr,
      stopRowLabel: 'Breakout Gate',
      stopLabel: `Break > ${fUpperStr}`,
      resolvedEntryPrice: mainEntry ?? null,
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Stay Patient',
          detail: `Wait for confirmed close below ${triggerStr} with 70% Pool before entering.`,
        },
        {
          title: 'Pool Shift',
          detail: `Forming Pool at ${poolPctStr}; wait for decisive directional volume.`,
        },
        {
          title: 'Breakout Gate',
          detail: `Confirmed close above ${fUpperStr} with Net Buy opens ${mainExtremeStr}.`,
        },
      ],
      toastTitle: `Wait · ${tfLabel}`,
      toastMessage: `Hit ${fUpperStr}. Waiting for confirmed signal.`,
    };
  }

  // 8. FORMING LOWER BAND BROKEN + NET SELL LEADING -> CONFIRMED ONLY WHEN CLOSED + VOLUME + POOL PASS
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
      severity: isConfirmedBreak ? 'CONFIRMED' : 'WAIT',
      stateKey: `FORMING_BREAK_BEARISH:${fLowerStr}:${breakTargetLabel}:${isMissed ? 'MISSED' : isConfirmedBreak ? 'CONF' : 'WAIT'}`,
      chartDirection: isConfirmedBreak ? 'DOWN' : 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'SHORT' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'SHORT' : 'WAIT',
      chartVerdictTitle: isMissed
        ? 'WAIT · Breakdown Extended'
        : isConfirmedBreak
        ? 'SHORT SELL · Bearish Revived'
        : 'WAIT · Awaiting Close & Pool',
      chartMarkerLabel: isConfirmedBreak ? 'SHORT SELL' : 'WAIT',
      chartEntryLabel: isConfirmedBreak ? 'Short From' : 'Short <',
      chartTargetLabel: 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved · Wait`
        : isConfirmedBreak
        ? 'Bearish Revived'
        : 'Await Close & Pool',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${breakTargetLabel} — stay patient and wait for retest of ${fLowerStr}.`
        : isConfirmedBreak
        ? `Support (${fLowerStr}) broke with closed candle, Net Sell & Pool — targeting ${breakTargetLabel}.`
        : `Testing support (${fLowerStr}) — stay patient until closed candle + Net Sell + Pool confirm.`,
      publicHeadline: isMissed
        ? 'Breakdown extended — stay patient and avoid chasing lows.'
        : isConfirmedBreak
        ? 'Selling momentum confirmed — downtrend active.'
        : 'Testing support — waiting for confirmed close and volume.',
      advanceBrief: `Forming support (${fLowerStr}) breakdown watch. Active Short only when closed candle, Net Sell & Pool confirm.`,
      publicBrief: isMissed
        ? `Downtrend is extended on ${tfLabel}. Stay patient for a retest.`
        : isConfirmedBreak
        ? `Support broke cleanly on ${tfLabel}. Sellers control downward momentum.`
        : `Testing support on ${tfLabel}. Stay patient until volume confirmation finishes.`,
      entryActionTitle: isMissed ? 'Wait Retest' : isConfirmedBreak ? 'Short Entry' : 'Short Trigger',
      entryPriceLabel: `Short < ${fLowerStr}`,
      invalidationLabel: xFib ? `Reclaim > ${fUpperStr}` : `Reclaim > ${fLowerStr}`,
      targetColumnTitle: isConfirmedBreak ? 'Target' : 'Reference Target',
      targetLabel: isConfirmedBreak ? breakTargetLabel : '—',
      stopRowLabel: isConfirmedBreak ? 'Stop-Loss' : 'Gate',
      stopLabel: isConfirmedBreak ? stopPriceStr : 'Need Close + Vol',
      resolvedEntryPrice: fLowerPrice,
      resolvedTargetPrice: isConfirmedBreak ? (xFib ? targetPriceNum : fib ? fib.fib0 : targetPriceNum) : null,
      resolvedStopPrice: isConfirmedBreak ? resolvedStopNum : null,
      closedBeyondEntry: closedLowerBreak,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakdown Gate',
          detail: isMissed
            ? `Move reached ${progressInt}% to ${breakTargetLabel}. Wait for a clean retest of ${fLowerStr}.`
            : isConfirmedBreak
            ? `Short continuation below ${fLowerStr} targeting ${breakTargetLabel}.`
            : `Wait for closed candle below ${fLowerStr} with selling volume + Net Sell before entering.`,
        },
        {
          title: 'Control',
          detail: 'Sellers lead Forming Pool — Long setups remain invalid.',
        },
        {
          title: 'Risk',
          detail: isConfirmedBreak
            ? `Stop above ${stopPriceStr}; exit if price reclaims ${fLowerStr}.`
            : `Stay patient until all breakdown requirements pass.`,
        },
      ],
      toastTitle: `Bearish Revived · ${tfLabel}`,
      toastMessage: `Support ${fLowerStr} broke with Net Sell + Volume. Target ${breakTargetLabel}.`,
    };
  }

  // 9. MIRROR: FORMING UPPER BAND BROKEN + NET BUY LEADING -> CONFIRMED ONLY WHEN CLOSED + VOLUME + POOL PASS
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
      severity: isConfirmedBreak ? 'CONFIRMED' : 'WAIT',
      stateKey: `FORMING_BREAK_BULLISH:${fUpperStr}:${breakTargetLabel}:${isMissed ? 'MISSED' : isConfirmedBreak ? 'CONF' : 'WAIT'}`,
      chartDirection: isConfirmedBreak ? 'UP' : 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'LONG' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmedBreak ? 'LONG' : 'WAIT',
      chartVerdictTitle: isMissed
        ? 'WAIT · Breakout Extended'
        : isConfirmedBreak
        ? 'LONG BUY · Bullish Revived'
        : 'WAIT · Awaiting Close & Pool',
      chartMarkerLabel: isConfirmedBreak ? 'LONG BUY' : 'WAIT',
      chartEntryLabel: isConfirmedBreak ? 'Long From' : 'Long >',
      chartTargetLabel: isTargetingMainZone ? 'Main Zone' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved · Wait`
        : isConfirmedBreak
        ? 'Bullish Revived'
        : 'Await Close & Pool',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${breakTargetLabel} — stay patient and wait for retest of ${fUpperStr}.`
        : isConfirmedBreak
        ? `Resistance (${fUpperStr}) cleared with closed candle, Net Buy & Pool — targeting ${breakTargetLabel}.`
        : `Testing resistance (${fUpperStr}) — stay patient until closed candle + Net Buy + Pool confirm.`,
      publicHeadline: isMissed
        ? 'Breakout extended — stay patient and avoid chasing highs.'
        : isConfirmedBreak
        ? 'Buying momentum confirmed — uptrend active.'
        : 'Testing resistance — waiting for confirmed close and volume.',
      advanceBrief: `Forming resistance (${fUpperStr}) breakout watch. Active Long only when closed candle, Net Buy & Pool confirm.`,
      publicBrief: isMissed
        ? `Uptrend is extended on ${tfLabel}. Stay patient for a retest.`
        : isConfirmedBreak
        ? `Resistance cleared cleanly on ${tfLabel}. Buyers control upward momentum.`
        : `Testing resistance on ${tfLabel}. Stay patient until volume confirmation finishes.`,
      entryActionTitle: isMissed ? 'Wait Retest' : isConfirmedBreak ? 'Long Entry' : 'Long Trigger',
      entryPriceLabel: `Long > ${fUpperStr}`,
      invalidationLabel: xFib ? `Lose < ${fUpperStr}` : 'Needs Net Sell Vol',
      targetColumnTitle: isConfirmedBreak ? (isTargetingMainZone ? 'Main Zone Target' : 'Target') : 'Reference Target',
      targetLabel: isConfirmedBreak ? breakTargetLabel : '—',
      stopRowLabel: isConfirmedBreak ? 'Stop-Loss' : 'Gate',
      stopLabel: isConfirmedBreak ? stopPriceStr : 'Need Close + Vol',
      resolvedEntryPrice: fUpperPrice,
      resolvedTargetPrice: isConfirmedBreak ? (xFib ? targetPriceNum : fib ? fib.fib0 : targetPriceNum) : null,
      resolvedStopPrice: isConfirmedBreak ? resolvedStopNum : null,
      closedBeyondEntry: closedUpperBreak,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakout Gate',
          detail: isMissed
            ? `Move reached ${progressInt}% to ${breakTargetLabel}. Wait for a clean retest of ${fUpperStr}.`
            : isConfirmedBreak
            ? isTargetingMainZone
              ? `Above ${fUpperStr}, target Main Zone (${breakTargetLabel}) first, then Peak (${mainPeakStr}).`
              : `Long continuation above ${fUpperStr} targeting ${breakTargetLabel}.`
            : `Wait for closed candle above ${fUpperStr} with buying volume + Net Buy before entering.`,
        },
        {
          title: 'Control',
          detail: 'Buyers lead Forming Pool — Short setups remain invalid.',
        },
        {
          title: 'Risk',
          detail: isConfirmedBreak
            ? `Stop below ${stopPriceStr}; exit if price falls back beneath ${fUpperStr}.`
            : `Stay patient until all breakout requirements pass.`,
        },
      ],
      toastTitle: `Bullish Revived · ${tfLabel}`,
      toastMessage: `Resistance ${fUpperStr} cleared with Net Buy + Volume. Target ${breakTargetLabel}.`,
    };
  }

  // 10. BETWEEN MAIN & FORMING 23.61% ZONES / CONSOLIDATING -> STRICTLY WAIT & STAY PATIENT
  if (bm.phase === 'CONSOLIDATING_FORMING') {
    const isLongBias = analysis.trend === 'BEARISH';
    const consolTriggerStr = resumeTriggerStr;
    return {
      code: 'CONSOLIDATING_FORMING',
      severity: 'WAIT',
      stateKey: `CONSOLIDATING_FORMING:${analysis.trend}:${consolTriggerStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WAIT',
      publicDecisionLabel: 'WAIT',
      chartVerdictTitle: 'WAIT · Between Key Zones',
      chartMarkerLabel: 'WAIT',
      chartEntryLabel: 'Key Zones',
      chartTargetLabel: 'Wait Setup',
      badgeHint: 'Between Zones · Wait',
      advanceHeadline: `Between Main Zone (${triggerStr}) & Forming Zone (${formTriggerStr}) — stay patient and wait for confirmed zone crossing + Pool.`,
      publicHeadline: 'Between key zones — stay patient and wait for confirmed entry.',
      advanceBrief: `Main Zone (${triggerStr}) and Forming Zone (${formTriggerStr}) act as Entry/Exit/Invalid/Revive gates. No trade between the zones.`,
      publicBrief: `Price is between key zones on ${tfLabel}. Wait for confirmed crossing and pool backing.`,
      entryActionTitle: 'Entry / Revive Zones',
      entryPriceLabel: `Main ${triggerStr} · Form ${formTriggerStr}`,
      invalidationLabel: isLongBias ? `Bands ${fLowerStr} – ${fUpperStr}` : `Bands ${fLowerStr} – ${fUpperStr}`,
      targetColumnTitle: 'Decision',
      targetLabel: 'Wait · Stay Patient',
      stopRowLabel: 'Confirmation Gate',
      stopLabel: '70% Pool + Close',
      resolvedEntryPrice: analysis.potentialEntry ?? (formFib ? formFib.fib2361 : mainEntry ?? null),
      resolvedTargetPrice: null,
      resolvedStopPrice: null,
      closedBeyondEntry: false,
      poolMet70,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Between Zones Rule',
          detail: `Never force trades between Main Zone (${triggerStr}) and Forming Zone (${formTriggerStr}). Stay patient.`,
        },
        {
          title: 'Pool & Close Gate',
          detail: `Pool at ${poolPctStr}. Require 70%+ aligned Pool + closed candle crossing/breakdown before entry.`,
        },
        {
          title: 'Revive / Exit Bands',
          detail: `Watch Forming Bands (${fLowerStr} – ${fUpperStr}) with Volume + Net Flow for continuation or revive.`,
        },
      ],
      toastTitle: `Between Zones · ${tfLabel}`,
      toastMessage: `Price between Main (${triggerStr}) & Forming (${formTriggerStr}) zones — wait.`,
    };
  }

  // 11. MAIN TREND LONG (CONFIRMED ONLY WHEN ALL POOL + CLOSING RULES PASS)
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
      severity: isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_LONG:${activeLongTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'WAIT'}`,
      chartDirection: isConfirmed ? 'UP' : 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'LONG' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'LONG' : 'WAIT',
      chartVerdictTitle: isMissed
        ? 'WAIT · Move Extended'
        : isConfirmed
        ? isTargetingFormHigh
          ? 'LONG BUY · Trigger Reclaimed'
          : 'LONG BUY · Confirmed'
        : 'WAIT · Awaiting Pool & Close',
      chartMarkerLabel: isConfirmed ? 'LONG BUY' : 'WAIT',
      chartEntryLabel: isConfirmed ? 'Long From' : 'Long >',
      chartTargetLabel: isTargetingFormHigh ? 'Form High' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved · Wait`
        : isConfirmed
        ? 'Long Confirmed'
        : 'Wait · Stay Patient',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${targetPriceStr} — stay patient and wait for pullback near ${activeLongTrigger}.`
        : isConfirmed
        ? isTargetingFormHigh
          ? `Key Trigger (${activeLongTrigger}) reclaimed with Pool (${poolPctStr}) — targeting ${targetPriceStr}.`
          : `All gates filled: closed above ${activeLongTrigger} + buying pool (${poolPctStr}) — targeting ${targetPriceStr}.`
        : `Stay patient — waiting for closed candle above ${activeLongTrigger} AND 70% buying pool (currently ${poolPctStr}).`,
      publicHeadline: isMissed
        ? `Move ${progressInt}% extended — stay patient and avoid chasing.`
        : isConfirmed
        ? 'Trend, candle close, and buying pool confirmed.'
        : 'Not confirmed yet — stay patient and wait for volume + close.',
      advanceBrief: isMissed
        ? `Move is ${progressInt}% toward ${targetPriceStr}. Wait for pullback to Key Zone.`
        : isConfirmed
        ? `Confirmed above ${activeLongTrigger} (${poolPctStr} pool${
            hasGoldenBoost ? ' + Golden' : ''
          }) targeting ${targetPriceStr}.`
        : `Requires closed candle above ${activeLongTrigger} + 70% Pool (${poolPctStr} now) before LONG confirmation.`,
      publicBrief: isMissed
        ? `Move on ${tfLabel} is ${progressInt}% complete. Wait for a calmer entry.`
        : isConfirmed
        ? `Confirmed bullish entry on ${tfLabel}. Key support holds.`
        : `Waiting for full confirmation on ${tfLabel}. Stay patient.`,
      entryActionTitle: isMissed ? 'Wait Pullback' : isConfirmed ? 'Long Entry' : 'Long Gate',
      entryPriceLabel: `Long > ${activeLongTrigger}`,
      invalidationLabel,
      targetColumnTitle: isConfirmed ? (isTargetingFormHigh ? 'Form High Target' : 'Target') : 'Reference Zone',
      targetLabel: isConfirmed ? targetPriceStr : '—',
      stopRowLabel: isConfirmed ? 'Stop-Loss' : 'Gate',
      stopLabel: isConfirmed ? stopPriceStr : 'Need 70% Pool + Close',
      resolvedEntryPrice: activeLongTriggerNum,
      resolvedTargetPrice: isConfirmed ? targetPriceNum : null,
      resolvedStopPrice: isConfirmed
        ? activeLongTriggerNum !== null &&
          resolvedStopNum !== null &&
          resolvedStopNum >= activeLongTriggerNum
          ? Math.max(activeLongTriggerNum * 0.1, activeLongTriggerNum * 0.992)
          : resolvedStopNum
        : null,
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
            : isConfirmed
            ? `Confirmed above ${activeLongTrigger} targeting ${targetPriceStr}.`
            : `Stay patient until candle closes above ${activeLongTrigger} AND 70%+ buying pool fills.`,
        },
        {
          title: 'Pool Check',
          detail: poolMet70ForLong
            ? `Buying pool confirmed (${poolPctStr} ≥ 70%).`
            : `Buying pool at ${poolPctStr} — requires ≥ 70% with aligned net flow.`,
        },
        {
          title: 'Risk',
          detail: isConfirmed
            ? `Exit if candle closes ${invalidationLabel} or hits ${stopPriceStr}.`
            : `No active position until both key zone close and Pool pass.`,
        },
      ],
      toastTitle: isMissed ? `Missed Long · ${tfLabel}` : `Long Confirmed · ${tfLabel}`,
      toastMessage: isMissed
        ? `${progressInt}% toward ${targetPriceStr}.`
        : `Above ${activeLongTrigger} (${poolPctStr} pool) · Target ${targetPriceStr}.`,
    };
  }

  // 12. MAIN TREND SHORT (CONFIRMED ONLY WHEN ALL POOL + CLOSING RULES PASS)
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
      severity: isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_SHORT:${activeShortTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'WAIT'}`,
      chartDirection: isConfirmed ? 'DOWN' : 'WAIT',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'SHORT' : 'WAIT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'SHORT' : 'WAIT',
      chartVerdictTitle: isMissed
        ? 'WAIT · Move Extended'
        : isConfirmed
        ? 'SHORT SELL · Confirmed'
        : 'WAIT · Awaiting Pool & Close',
      chartMarkerLabel: isConfirmed ? 'SHORT SELL' : 'WAIT',
      chartEntryLabel: isConfirmed ? 'Short From' : 'Short <',
      chartTargetLabel: isTargetingFormLow ? 'Form Low' : 'Target',
      badgeHint: isMissed
        ? `${progressInt}% Moved · Wait`
        : isConfirmed
        ? 'Short Confirmed'
        : 'Wait · Stay Patient',
      advanceHeadline: isMissed
        ? `${progressInt}% moved toward ${targetPriceStr} — stay patient and wait for bounce near ${activeShortTrigger}.`
        : isConfirmed
        ? `All gates filled: closed below ${activeShortTrigger} + selling pool (${poolPctStr}) — targeting ${targetPriceStr}.`
        : `Stay patient — waiting for closed candle below ${activeShortTrigger} AND 70% selling pool (currently ${poolPctStr}).`,
      publicHeadline: isMissed
        ? `Move ${progressInt}% extended — stay patient and avoid chasing.`
        : isConfirmed
        ? 'Trend, candle close, and selling pool confirmed.'
        : 'Not confirmed yet — stay patient and wait for volume + close.',
      advanceBrief: isMissed
        ? `Move is ${progressInt}% toward ${targetPriceStr}. Wait for bounce to Key Zone.`
        : isConfirmed
        ? `Confirmed below ${activeShortTrigger} (${poolPctStr} pool) targeting ${targetPriceStr}.`
        : `Requires closed candle below ${activeShortTrigger} + 70% Pool (${poolPctStr} now) before SHORT confirmation.`,
      publicBrief: isMissed
        ? `Move on ${tfLabel} is ${progressInt}% complete. Wait for a calmer entry.`
        : isConfirmed
        ? `Confirmed bearish entry on ${tfLabel}. Key resistance holds.`
        : `Waiting for full confirmation on ${tfLabel}. Stay patient.`,
      entryActionTitle: isMissed ? 'Wait Bounce' : isConfirmed ? 'Short Entry' : 'Short Gate',
      entryPriceLabel: `Short < ${activeShortTrigger}`,
      invalidationLabel,
      targetColumnTitle: isConfirmed ? (isTargetingFormLow ? 'Form Low Target' : 'Target') : 'Reference Zone',
      targetLabel: isConfirmed ? targetPriceStr : '—',
      stopRowLabel: isConfirmed ? 'Stop-Loss' : 'Gate',
      stopLabel: isConfirmed ? stopPriceStr : 'Need 70% Pool + Close',
      resolvedEntryPrice: activeShortTriggerNum,
      resolvedTargetPrice: isConfirmed ? targetPriceNum : null,
      resolvedStopPrice: isConfirmed ? resolvedStopNum : null,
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
            : `Stay patient until candle closes below ${activeShortTrigger} AND 70%+ selling pool fills.`,
        },
        {
          title: 'Pool Check',
          detail: poolMet70ForShort
            ? `Selling pool confirmed (${poolPctStr} ≥ 70%).`
            : `Selling pool at ${poolPctStr} — requires ≥ 70% with aligned net flow.`,
        },
        {
          title: 'Risk',
          detail: isConfirmed
            ? `Exit if candle closes ${invalidationLabel} or hits ${stopPriceStr}.`
            : `No active position until both key zone close and Pool pass.`,
        },
      ],
      toastTitle: isMissed ? `Missed Short · ${tfLabel}` : `Short Confirmed · ${tfLabel}`,
      toastMessage: isMissed
        ? `${progressInt}% toward ${targetPriceStr}.`
        : `Below ${activeShortTrigger} (${poolPctStr} pool) · Target ${targetPriceStr}.`,
    };
  }

  // 13. NEUTRAL RANGE (No directional channel anchored yet) -> WAIT
  return {
    code: 'NEUTRAL',
    severity: 'WAIT',
    stateKey: 'NEUTRAL',
    chartDirection: 'WAIT',
    decisionLabel: 'WAIT',
    publicDecisionLabel: 'WAIT',
    chartVerdictTitle: 'WAIT · No Active Channel',
    chartMarkerLabel: 'WAIT',
    chartEntryLabel: 'Trigger',
    chartTargetLabel: 'Target',
    badgeHint: 'No Channel · Wait',
    advanceHeadline: `No active channel on ${tfLabel} — stay patient and check 15M, 1H, 4H, or 1D.`,
    publicHeadline: `Waiting for structure on ${tfLabel}.`,
    advanceBrief: `No directional channel anchored on ${tfLabel}. Stay patient until Main & Forming zones form.`,
    publicBrief: `Direction on ${tfLabel} is waiting. Check other timeframes.`,
    entryActionTitle: 'Entry Trigger',
    entryPriceLabel: '—',
    invalidationLabel: '—',
    targetColumnTitle: 'Target',
    targetLabel: '—',
    stopRowLabel: 'Status',
    stopLabel: 'Wait · No Channel',
    resolvedEntryPrice: null,
    resolvedTargetPrice: null,
    resolvedStopPrice: null,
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
        detail: 'Wait for a completed swing channel and 70%+ Pool confirmation.',
      },
    ],
    toastTitle: `Wait · ${tfLabel}`,
    toastMessage: `No directional channel anchored on ${tfLabel}.`,
  };
}
