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

  if (!fib) return 'No Locked Main Channel';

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
    mainPos = 'Neutral Range';
  }

  if (formFib) {
    return price < formFib.fib2361
      ? `${mainPos} · Below Forming Trigger`
      : `${mainPos} · Above Forming Trigger`;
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

  const triggerStr = mainEntry !== null ? `$${formatPrice(mainEntry)}` : '—';
  const formTriggerStr = formFib ? `$${formatPrice(formFib.fib2361)}` : triggerStr;
  const fLowerPrice =
    analysis.trend === 'BEARISH' && bm.counterTargetPrice !== null
      ? bm.counterTargetPrice
      : bm.formingLowerBand ?? (formFib ? formFib.bottomPrice : null);
  const fUpperPrice =
    analysis.trend === 'BULLISH' && bm.counterTargetPrice !== null
      ? bm.counterTargetPrice
      : bm.formingUpperBand ?? (formFib ? formFib.topPrice : null);
  const fLowerStr = fLowerPrice !== null ? `$${formatPrice(fLowerPrice)}` : '—';
  const fUpperStr = fUpperPrice !== null ? `$${formatPrice(fUpperPrice)}` : '—';
  const mainExtremeStr = fib ? `$${formatPrice(fib.fib0)}` : '—';
  const mainOriginTargetStr = fib ? `$${formatPrice(fib.fib100)}` : '—';
  const resumeTriggerStr =
    analysis.potentialEntry !== null ? `$${formatPrice(analysis.potentialEntry)}` : formTriggerStr;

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

  const closedAboveMainEntry = Boolean(
    fib && (lastClosed ? lastClosed.close >= fib.fib2361 : analysis.currentPrice >= fib.fib2361)
  );
  const closedBelowMainEntry = Boolean(
    fib && (lastClosed ? lastClosed.close <= fib.fib2361 : analysis.currentPrice <= fib.fib2361)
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
  const closedBeyondEntry =
    dir === 'LONG'
      ? closedAboveMainEntry || Boolean(formFibIsTopZero && closedAboveFormTrigger)
      : dir === 'SHORT'
      ? closedBelowMainEntry || Boolean(formFibIsBotZero && closedBelowFormTrigger)
      : false;

  const invalidationLabel =
    dir === 'LONG'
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
      chartEntryLabel: dir === 'LONG' ? 'Reclaim Long >' : 'Break Short <',
      chartTargetLabel: 'Target',
      badgeHint: 'Invalidated · Awaiting Reclaim',
      advanceHeadline: `Setup Invalidated · Closed Beyond ${brokenZone} — Awaiting Reclaim`,
      publicHeadline: `Setup Invalidated · Avoid ${dir === 'LONG' ? 'Long' : 'Short'} Until Reclaim`,
      advanceBrief: `${tfLabel} candle closed past ${brokenZone}. Prior ${dir === 'LONG' ? 'Long' : 'Short'} thesis remains invalid until price reclaims ${triggerStr} with volume backing.`,
      publicBrief: `Prior ${tfLabel} setup is invalidated. Stand aside until price reclaims the key entry level.`,
      entryActionTitle: 'Reclaim Threshold',
      entryPriceLabel: dir === 'LONG' ? `Reclaim > ${triggerStr}` : `Break < ${triggerStr}`,
      invalidationLabel,
      targetColumnTitle: 'Primary Objective',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: false,
      poolMet70,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Stand Aside & Wait',
          detail: `Wait for a confirmed candle close back ${dir === 'LONG' ? 'above' : 'below'} ${triggerStr} before re-entering.`,
        },
        {
          title: 'Volume Requirement',
          detail: `Pool health is ${poolPctStr}; require opposing absorption flow before validating a new entry.`,
        },
        {
          title: 'Capital Protection',
          detail: 'Preserve capital by staying flat inside unconfirmed structural zones.',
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
      chartVerdictTitle: 'AVOID SHORT · Bullish Support Holds',
      chartMarkerLabel: 'AVOID SHORT · BULL HOLD',
      chartEntryLabel: 'Long Resumes >',
      chartTargetLabel: 'Long Target',
      badgeHint: `Pool Healthy · ${poolPctStr}`,
      advanceHeadline: `Avoid Short · Buying Pool Holds Healthy (${poolPctStr} > 30%)`,
      publicHeadline: `Avoid Short · Buying Support Holds (${poolPctStr})`,
      advanceBrief: `Price dipped below Forming Trigger (${formTriggerStr}) and Main Entry (${triggerStr}), yet buying absorption holds at ${poolPctStr}. Avoid shorting while lower band support defends.`,
      publicBrief: `Short-term pullback below key levels, but underlying buying demand remains healthy (${poolPctStr}). Avoid shorting.`,
      entryActionTitle: 'Reclaim / Short Gate',
      entryPriceLabel: `Long > ${resumeTriggerStr} · Short ≤ 30%`,
      invalidationLabel: `Break < ${fLowerStr} + Net Sell`,
      targetColumnTitle: 'Long Target · Support Floor',
      targetLabel: `${mainOriginTargetStr} · Band ${fLowerStr}`,
      stopRowLabel: 'Long Invalid Below',
      stopLabel: fLowerStr,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Why Avoid Short',
          detail: `Buying pool stands at ${poolPctStr} (> 30%), showing buyers continue to defend support.`,
        },
        {
          title: 'Short Gate Condition',
          detail: `Consider a short only if pool drains to ≤ 30% or ${fLowerStr} breaks with Net Sell leading.`,
        },
        {
          title: 'Long Continuation',
          detail: `Long bias resumes cleanly on a reclaim above ${resumeTriggerStr} targeting ${mainOriginTargetStr}.`,
        },
      ],
      toastTitle: `Avoid Short · ${tfLabel}`,
      toastMessage: `Forming pool holds ${poolPctStr} (> 30%). Avoid shorting while ${fLowerStr} holds.`,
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
      chartVerdictTitle: 'AVOID LONG · Bearish Supply Holds',
      chartMarkerLabel: 'AVOID LONG · BEAR HOLD',
      chartEntryLabel: 'Short Resumes <',
      chartTargetLabel: 'Short Target',
      badgeHint: `Selling Pool Healthy · ${poolPctStr}`,
      advanceHeadline: `Avoid Long · Selling Pool Holds Healthy (${poolPctStr} > 30%)`,
      publicHeadline: `Avoid Long · Overhead Supply Holds (${poolPctStr})`,
      advanceBrief: `Price bounced above Forming Trigger (${formTriggerStr}) and Main Entry (${triggerStr}), yet selling distribution holds at ${poolPctStr}. Avoid longing into overhead supply.`,
      publicBrief: `Short-term bounce above key levels, but selling pressure remains healthy (${poolPctStr}). Avoid longing.`,
      entryActionTitle: 'Reclaim / Long Gate',
      entryPriceLabel: `Short < ${resumeTriggerStr} · Long ≤ 30%`,
      invalidationLabel: `Break > ${fUpperStr} + Net Buy`,
      targetColumnTitle: 'Short Target · Supply Cap',
      targetLabel: `${mainOriginTargetStr} · Band ${fUpperStr}`,
      stopRowLabel: 'Short Invalid Above',
      stopLabel: fUpperStr,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: 0,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Why Avoid Long',
          detail: `Selling pool stands at ${poolPctStr} (> 30%), showing sellers still defend overhead resistance.`,
        },
        {
          title: 'Long Gate Condition',
          detail: `Consider a long only if pool drains to ≤ 30% or ${fUpperStr} breaks with Net Buy leading.`,
        },
        {
          title: 'Short Continuation',
          detail: `Short bias resumes cleanly on a close below ${resumeTriggerStr} targeting ${mainOriginTargetStr}.`,
        },
      ],
      toastTitle: `Avoid Long · ${tfLabel}`,
      toastMessage: `Selling pool holds ${poolPctStr} (> 30%). Avoid longing while ${fUpperStr} caps price.`,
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
        ? 'MISSED SHORT · Near Form Lower Support'
        : 'SHORT SELL (RISKY) · Bearish Counter Pullback',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : 'SHORT SELL (RISKY)',
      chartEntryLabel: isMissed ? 'Shorted From' : 'Shorted From',
      chartTargetLabel: 'Buy / Cover Tgt',
      badgeHint: isMissed ? `Missed Entry · ${progressInt}% Moved` : 'Short-Term Counter',
      advanceHeadline: isMissed
        ? `Missed Short Entry · ${progressInt}% to Support Band (${fLowerStr}) — Do Not Chase`
        : `Risky Short Active · Shorted From ${resumeTriggerStr} -> Buy / Cover at Form Lower (${fLowerStr})`,
      publicHeadline: isMissed
        ? 'Missed Short Entry · Approaching Forming Support'
        : 'Risky Short · Short-Term Pullback Only',
      advanceBrief: isMissed
        ? `Key triggers broke with pool at ${poolPctStr}, but ${progressInt}% of the drop to ${fLowerStr} is already complete. Avoid chasing late shorts near support.`
        : `Short sell triggered below ${resumeTriggerStr} as pool drained to ${poolPctStr} (≤ 30%). Short-term buyback target sits at Form Lower (${fLowerStr}); watch for bullish reversal there.`,
      publicBrief: isMissed
        ? `Most of the ${tfLabel} short-term pullback is already complete (${progressInt}%). Avoid chasing; watch support reaction.`
        : `Short-term counter-short active on ${tfLabel} toward Forming Lower support. Watch for bullish reversal at target.`,
      entryActionTitle: isMissed ? 'Shorted From (Missed)' : 'Shorted From (Form Entry)',
      entryPriceLabel: `Short < ${resumeTriggerStr}`,
      invalidationLabel: `Reclaim > ${resumeTriggerStr}`,
      targetColumnTitle: 'Buy / Cover Target (Form Lower)',
      targetLabel: fLowerStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: true,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Execution Window',
          detail: isMissed
            ? `Entry window passed (${progressInt}% completed). Avoid shorting directly into support.`
            : `Tactical short-term scalp below ${resumeTriggerStr} with tight stop protection at ${stopPriceStr}.`,
        },
        {
          title: 'Pool Drain Confirmation',
          detail: `Forming pool drained to ${poolPctStr} (≤ 30%), opening downside room toward ${fLowerStr}.`,
        },
        {
          title: 'Exit & Reversal Plan',
          detail: `Book profit at ${fLowerStr} and watch for a bullish reversal unless Net Sell breaks the band.`,
        },
      ],
      toastTitle: isMissed ? `Missed Short Entry · ${tfLabel}` : `Risky Short · ${tfLabel}`,
      toastMessage: isMissed
        ? `Already ${progressInt}% toward ${fLowerStr}. Do not chase late.`
        : `Pool drained to ${poolPctStr} (≤ 30%). Target: ${fLowerStr}.`,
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
        ? 'MISSED LONG · Near Form Upper Resistance'
        : 'LONG BUY (RISKY) · Bullish Counter Bounce',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : 'LONG BUY (RISKY)',
      chartEntryLabel: 'Long From',
      chartTargetLabel: 'Sell / Cover Tgt',
      badgeHint: isMissed ? `Missed Entry · ${progressInt}% Moved` : 'Short-Term Counter',
      advanceHeadline: isMissed
        ? `Missed Long Entry · ${progressInt}% to Resistance Band (${fUpperStr}) — Do Not Chase`
        : `Risky Long Active · Long From ${resumeTriggerStr} -> Sell / Cover at Form Upper (${fUpperStr})`,
      publicHeadline: isMissed
        ? 'Missed Long Entry · Approaching Forming Resistance'
        : 'Risky Long · Short-Term Bounce Only',
      advanceBrief: isMissed
        ? `Key triggers broke upward with pool at ${poolPctStr}, but ${progressInt}% of the bounce to ${fUpperStr} is already complete. Avoid chasing late longs into resistance.`
        : `Long buy triggered above ${resumeTriggerStr} as sell pool drained to ${poolPctStr} (≤ 30%). Short-term sell target sits at Form Upper (${fUpperStr}); watch for bearish rejection there.`,
      publicBrief: isMissed
        ? `Most of the ${tfLabel} short-term bounce is already complete (${progressInt}%). Avoid chasing; watch resistance reaction.`
        : `Short-term counter-long active on ${tfLabel} toward Forming Upper resistance. Watch for bearish rejection at target.`,
      entryActionTitle: isMissed ? 'Long From (Missed)' : 'Long From (Form Entry)',
      entryPriceLabel: `Long > ${resumeTriggerStr}`,
      invalidationLabel: `Lose < ${resumeTriggerStr}`,
      targetColumnTitle: 'Sell / Cover Target (Form Upper)',
      targetLabel: fUpperStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: true,
      poolMet70: false,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: true,
      guidelines: [
        {
          title: 'Execution Window',
          detail: isMissed
            ? `Entry window passed (${progressInt}% completed). Avoid buying into overhead resistance.`
            : `Tactical short-term scalp above ${resumeTriggerStr} with tight stop protection at ${stopPriceStr}.`,
        },
        {
          title: 'Pool Drain Confirmation',
          detail: `Selling pool drained to ${poolPctStr} (≤ 30%), opening upside room toward ${fUpperStr}.`,
        },
        {
          title: 'Exit & Reversal Plan',
          detail: `Book profit at ${fUpperStr} and watch for bearish rejection unless Net Buy breaks out.`,
        },
      ],
      toastTitle: isMissed ? `Missed Long Entry · ${tfLabel}` : `Risky Long · ${tfLabel}`,
      toastMessage: isMissed
        ? `Already ${progressInt}% toward ${fUpperStr}. Do not chase late.`
        : `Selling pool drained to ${poolPctStr} (≤ 30%). Target: ${fUpperStr}.`,
    };
  }

  // 6. COUNTER-TRADE COMPLETED AT FORMING LOWER BAND -> LOOK FOR BULLISH REVERSAL OR BREAKDOWN
  if (bm.phase === 'COUNTER_TARGET_HIT_BULL_WATCH') {
    return {
      code: 'COUNTER_TARGET_HIT_BULL_WATCH',
      severity: 'TRAP',
      stateKey: `COUNTER_TARGET_HIT_BULL:${fLowerStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WATCH REVERSAL',
      publicDecisionLabel: 'WATCH REVERSAL',
      chartVerdictTitle: 'SHORT TARGET HIT · Watch Bullish Reversal',
      chartMarkerLabel: 'WATCH BULL REVERSAL',
      chartEntryLabel: 'Bull Reclaim >',
      chartTargetLabel: 'Bull Target',
      badgeHint: 'Support Hit · Watch Reversal',
      advanceHeadline: `Support Band Reached (${fLowerStr}) · Target Completed — Watch Bullish Reversal`,
      publicHeadline: 'Short Pullback Completed · Watch for Bullish Accumulation',
      advanceBrief: `Counter-short reached Forming Lower Band (${fLowerStr}) with pool at ${poolPctStr}. Close short exposure and monitor for buyers reclaiming ${triggerStr}, or continuation lower if ${fLowerStr} breaks.`,
      publicBrief: `Short-term pullback completed at support on ${tfLabel}. Watch for fresh buying accumulation or a confirmed breakdown.`,
      entryActionTitle: 'Reversal / Breakdown',
      entryPriceLabel: `Long > ${triggerStr} · Break < ${fLowerStr}`,
      invalidationLabel: `Break < ${fLowerStr} + Net Sell`,
      targetColumnTitle: 'Reversal / Breakdown',
      targetLabel: `Up ${mainOriginTargetStr} · Down ${mainExtremeStr}`,
      stopRowLabel: 'Breakdown Threshold',
      stopLabel: fLowerStr,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Counter Target Met',
          detail: `Short-term pullback to ${fLowerStr} is complete — exit shorts and avoid chasing lows.`,
        },
        {
          title: 'Bullish Reversal Trigger',
          detail: `Monitor Forming Pool for buyers regaining control and price reclaiming above ${triggerStr}.`,
        },
        {
          title: 'Breakdown Risk',
          detail: `If ${fLowerStr} fails on Net Sell volume, bearish continuation toward ${mainExtremeStr} activates.`,
        },
      ],
      toastTitle: `Support Band Reached · ${tfLabel}`,
      toastMessage: `Counter-short hit ${fLowerStr}. Watch bullish reversal or breakdown with Net Sell.`,
    };
  }

  // 7. MIRROR: COUNTER-TRADE COMPLETED AT FORMING UPPER BAND -> LOOK FOR BEARISH REVERSAL OR BREAKOUT
  if (bm.phase === 'COUNTER_TARGET_HIT_BEAR_WATCH') {
    return {
      code: 'COUNTER_TARGET_HIT_BEAR_WATCH',
      severity: 'TRAP',
      stateKey: `COUNTER_TARGET_HIT_BEAR:${fUpperStr}`,
      chartDirection: 'WAIT',
      decisionLabel: 'WATCH REVERSAL',
      publicDecisionLabel: 'WATCH REVERSAL',
      chartVerdictTitle: 'LONG TARGET HIT · Watch Bearish Reversal',
      chartMarkerLabel: 'WATCH BEAR REVERSAL',
      chartEntryLabel: 'Bear Reject <',
      chartTargetLabel: 'Bear Target',
      badgeHint: 'Resistance Hit · Watch Rejection',
      advanceHeadline: `Resistance Band Reached (${fUpperStr}) · Target Completed — Watch Bearish Reversal`,
      publicHeadline: 'Short Bounce Completed · Watch for Bearish Distribution',
      advanceBrief: `Counter-long reached Forming Upper Band (${fUpperStr}) with pool at ${poolPctStr}. Lock profit and monitor for sellers pushing back below ${triggerStr}, or breakout if ${fUpperStr} clears.`,
      publicBrief: `Short-term bounce completed at resistance on ${tfLabel}. Watch for renewed selling pressure or a confirmed breakout.`,
      entryActionTitle: 'Reversal / Breakout',
      entryPriceLabel: `Short < ${triggerStr} · Break > ${fUpperStr}`,
      invalidationLabel: `Break > ${fUpperStr} + Net Buy`,
      targetColumnTitle: 'Reversal / Breakout',
      targetLabel: `Down ${mainOriginTargetStr} · Up ${mainExtremeStr}`,
      stopRowLabel: 'Breakout Threshold',
      stopLabel: fUpperStr,
      closedBeyondEntry: false,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: true,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Counter Target Met',
          detail: `Short-term bounce to ${fUpperStr} is complete — book profit and avoid chasing highs.`,
        },
        {
          title: 'Bearish Reversal Trigger',
          detail: `Monitor Forming Pool for sellers regaining control and price closing back below ${triggerStr}.`,
        },
        {
          title: 'Breakout Risk',
          detail: `If ${fUpperStr} clears on Net Buy volume, bullish continuation toward ${mainExtremeStr} activates.`,
        },
      ],
      toastTitle: `Resistance Band Reached · ${tfLabel}`,
      toastMessage: `Counter-long hit ${fUpperStr}. Watch bearish reversal or breakout with Net Buy.`,
    };
  }

  // 8. FORMING LOWER BAND BROKEN + NET SELL LEADING -> LONG INVALID UNTIL BUYERS LEAD; BEARISH REVIVED
  if (bm.phase === 'FORMING_BREAK_BEARISH_REVIVED') {
    const isMissed = bm.missedEntry;
    return {
      code: 'FORMING_BREAK_BEARISH_REVIVED',
      severity: isMissed ? 'TRAP' : 'CONFIRMED',
      stateKey: `FORMING_BREAK_BEARISH:${fLowerStr}:${isMissed ? 'MISSED' : 'ACTIVE'}`,
      chartDirection: isMissed ? 'WAIT' : 'DOWN',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'SHORT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'SHORT',
      chartVerdictTitle: isMissed
        ? 'MISSED SHORT · Bearish Breakdown Extended'
        : 'SHORT SELL · Bearish Breakdown Revived',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : 'SHORT SELL',
      chartEntryLabel: 'Shorted From',
      chartTargetLabel: 'Buy / Cover Tgt',
      badgeHint: isMissed
        ? `Bearish Revived · ${progressInt}% Moved`
        : 'Long Invalid · Bearish Revived',
      advanceHeadline: isMissed
        ? `Missed Breakdown Short · ${progressInt}% to Main Bottom (${mainExtremeStr}) · Long Invalid`
        : `Bearish Momentum Revived · Support (${fLowerStr}) Broken with Net Sell`,
      publicHeadline: isMissed
        ? 'Bearish Breakdown Extended · Avoid Chasing Near Bottom'
        : 'Bearish Momentum Revived · Prior Long Invalidated',
      advanceBrief: `Forming Lower Band (${fLowerStr}) broke down with Net Sell leading — Long remains invalid until buyers regain control. ${
        isMissed
          ? `Move is already ${progressInt}% toward Main Bottom (${mainExtremeStr}); avoid late entries.`
          : `Bearish continuation resumed targeting Main Bottom (${mainExtremeStr}).`
      }`,
      publicBrief: isMissed
        ? `Bearish breakdown is already extended on ${tfLabel}. Long stays invalid until buyers regain control.`
        : `Support broke with sellers leading on ${tfLabel}. Long is invalid; bearish continuation resumed.`,
      entryActionTitle: isMissed ? 'Shorted From (Missed)' : 'Shorted From (Breakdown)',
      entryPriceLabel: `Short < ${fLowerStr}`,
      invalidationLabel: 'Long Invalid Until Buyers Lead',
      targetColumnTitle: 'Buy / Cover Target (Main Low)',
      targetLabel: mainExtremeStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: true,
      poolMet70: true,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakdown Status',
          detail: isMissed
            ? `Move reached ${progressInt}% toward ${mainExtremeStr}. Wait for a clean retest of ${fLowerStr}.`
            : `Short continuation confirmed below ${fLowerStr} targeting ${mainExtremeStr}.`,
        },
        {
          title: 'Order Flow Control',
          detail: 'Sellers lead Forming Pool — Long setups remain invalid until Net Buy reclaims control.',
        },
        {
          title: 'Risk Stop Placement',
          detail: `Place stop above ${stopPriceStr} and exit if buyers reclaim ${fLowerStr}.`,
        },
      ],
      toastTitle: `Bearish Momentum Revived · ${tfLabel}`,
      toastMessage: `Support ${fLowerStr} broke with Net Sell leading. Long invalid until buyers lead.`,
    };
  }

  // 9. MIRROR: FORMING UPPER BAND BROKEN + NET BUY LEADING -> SHORT INVALID UNTIL SELLERS LEAD; BULLISH REVIVED
  if (bm.phase === 'FORMING_BREAK_BULLISH_REVIVED') {
    const isMissed = bm.missedEntry;
    return {
      code: 'FORMING_BREAK_BULLISH_REVIVED',
      severity: isMissed ? 'TRAP' : 'CONFIRMED',
      stateKey: `FORMING_BREAK_BULLISH:${fUpperStr}:${isMissed ? 'MISSED' : 'ACTIVE'}`,
      chartDirection: isMissed ? 'WAIT' : 'UP',
      decisionLabel: isMissed ? 'MISSED ENTRY' : 'LONG',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'LONG',
      chartVerdictTitle: isMissed
        ? 'MISSED LONG · Bullish Breakout Extended'
        : 'LONG BUY · Bullish Breakout Revived',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : 'LONG BUY',
      chartEntryLabel: 'Long From',
      chartTargetLabel: 'Sell / Peak Tgt',
      badgeHint: isMissed
        ? `Bullish Revived · ${progressInt}% Moved`
        : 'Short Invalid · Bullish Revived',
      advanceHeadline: isMissed
        ? `Missed Breakout Long · ${progressInt}% to Main Peak (${mainExtremeStr}) · Short Invalid`
        : `Bullish Momentum Revived · Resistance (${fUpperStr}) Broken with Net Buy`,
      publicHeadline: isMissed
        ? 'Bullish Breakout Extended · Avoid Chasing Near Peak'
        : 'Bullish Momentum Revived · Prior Short Invalidated',
      advanceBrief: `Forming Upper Band (${fUpperStr}) broke upward with Net Buy leading — Short remains invalid until sellers regain control. ${
        isMissed
          ? `Move is already ${progressInt}% toward Main Peak (${mainExtremeStr}); avoid late entries.`
          : `Bullish continuation resumed targeting Main Peak (${mainExtremeStr}).`
      }`,
      publicBrief: isMissed
        ? `Bullish breakout is already extended on ${tfLabel}. Short stays invalid until sellers regain control.`
        : `Resistance broke with buyers leading on ${tfLabel}. Short is invalid; bullish continuation resumed.`,
      entryActionTitle: isMissed ? 'Long From (Missed)' : 'Long From (Breakout)',
      entryPriceLabel: `Long > ${fUpperStr}`,
      invalidationLabel: 'Short Invalid Until Sellers Lead',
      targetColumnTitle: 'Sell / Peak Target (Main Peak)',
      targetLabel: mainExtremeStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: true,
      poolMet70: true,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Breakout Status',
          detail: isMissed
            ? `Move reached ${progressInt}% toward ${mainExtremeStr}. Wait for a clean retest of ${fUpperStr}.`
            : `Long continuation confirmed above ${fUpperStr} targeting ${mainExtremeStr}.`,
        },
        {
          title: 'Order Flow Control',
          detail: 'Buyers lead Forming Pool — Short setups remain invalid until Net Sell takes over.',
        },
        {
          title: 'Risk Stop Placement',
          detail: `Place stop below ${stopPriceStr} and exit if sellers push back beneath ${fUpperStr}.`,
        },
      ],
      toastTitle: `Bullish Momentum Revived · ${tfLabel}`,
      toastMessage: `Resistance ${fUpperStr} broke with Net Buy leading. Short invalid until sellers lead.`,
    };
  }

  // 10. CONSOLIDATING INSIDE FORMING
  if (bm.phase === 'CONSOLIDATING_FORMING') {
    const isLongSide = analysis.trend === 'BEARISH';
    return {
      code: 'CONSOLIDATING_FORMING',
      severity: 'WAIT',
      stateKey: `CONSOLIDATING_FORMING:${analysis.trend}:${triggerStr}`,
      chartDirection: 'CONSOLIDATE',
      decisionLabel: 'CONSOLIDATE',
      publicDecisionLabel: 'CONSOLIDATE',
      chartVerdictTitle: isLongSide
        ? 'CONSOLIDATING · Bullish Bias Intact'
        : 'CONSOLIDATING · Bearish Bias Intact',
      chartMarkerLabel: 'CONSOLIDATE',
      chartEntryLabel: isLongSide ? 'Long Resumes >' : 'Short Resumes <',
      chartTargetLabel: isLongSide ? 'Sell / Peak Tgt' : 'Buy / Cover Tgt',
      badgeHint: isLongSide ? 'Long Bias · Avoid Short' : 'Short Bias · Avoid Long',
      advanceHeadline: isLongSide
        ? `Consolidating Above Main Entry (${triggerStr}) · Avoid Short · Pool ${poolPctStr}`
        : `Consolidating Below Main Entry (${triggerStr}) · Avoid Long · Pool ${poolPctStr}`,
      publicHeadline: isLongSide
        ? 'Consolidating Above Support · Long Bias Intact'
        : 'Consolidating Below Resistance · Short Bias Intact',
      advanceBrief: isLongSide
        ? `Price pulled back below Forming Trigger (${formTriggerStr}) while defending Main Entry (${triggerStr}). Consolidation intact — avoid shorting; Long resumes above ${formTriggerStr}.`
        : `Price bounced above Forming Trigger (${formTriggerStr}) while capped under Main Entry (${triggerStr}). Consolidation intact — avoid longing; Short resumes below ${formTriggerStr}.`,
      publicBrief: isLongSide
        ? `Price is consolidating above main support on ${tfLabel}. Avoid shorting while structure holds.`
        : `Price is consolidating below main resistance on ${tfLabel}. Avoid longing while cap holds.`,
      entryActionTitle: isLongSide ? 'Resume Long Above' : 'Resume Short Below',
      entryPriceLabel: isLongSide ? `Long > ${formTriggerStr}` : `Short < ${formTriggerStr}`,
      invalidationLabel: isLongSide ? `Hold > ${triggerStr}` : `Cap < ${triggerStr}`,
      targetColumnTitle: 'Primary Objective',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry: isLongSide ? closedAboveMainEntry : closedBelowMainEntry,
      poolMet70,
      hasGoldenBoost,
      missedEntry: false,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Current Range',
          detail: isLongSide
            ? `Consolidating between ${triggerStr} and ${formTriggerStr}. Wait for breakout above ${formTriggerStr}.`
            : `Consolidating between ${formTriggerStr} and ${triggerStr}. Wait for breakdown below ${formTriggerStr}.`,
        },
        {
          title: 'Pool Monitoring',
          detail: `Pool sits at ${poolPctStr}. ${isLongSide ? 'Avoid shorting' : 'Avoid longing'} while Main Entry holds.`,
        },
        {
          title: 'Continuation Trigger',
          detail: isLongSide
            ? `Enter Long on a closed candle above ${formTriggerStr} targeting ${targetPriceStr}.`
            : `Enter Short on a closed candle below ${formTriggerStr} targeting ${targetPriceStr}.`,
        },
      ],
      toastTitle: `Consolidating · ${tfLabel}`,
      toastMessage: isLongSide
        ? `Holding Main Entry ${triggerStr}. Avoid Short; Long resumes > ${formTriggerStr}.`
        : `Capped under Main Entry ${triggerStr}. Avoid Long; Short resumes < ${formTriggerStr}.`,
    };
  }

  // 11. MAIN TREND LONG (with Missed Entry highlighting)
  if (bm.phase === 'MAIN_TREND_LONG' || dir === 'LONG') {
    const isMissed = bm.missedEntry;
    const isConfirmed =
      analysis.signalStatus === 'CONFIRMED' || (closedBeyondEntry && poolMet70ForLong);
    const activeLongTrigger =
      formFib && formFibIsTopZero && formFib.fib2361 > (mainEntry ?? 0)
        ? `$${formatPrice(formFib.fib2361)}`
        : triggerStr;

    return {
      code: isMissed ? 'MISSED_ENTRY' : isConfirmed ? 'CONFIRMED_LONG' : 'WATCH_LONG',
      severity: isMissed ? 'TRAP' : isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_LONG:${activeLongTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'FORM'}`,
      chartDirection: isMissed ? 'WAIT' : 'UP',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'LONG' : 'WATCH LONG',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'LONG',
      chartVerdictTitle: isMissed
        ? 'MISSED LONG · Bullish Move Extended'
        : isConfirmed
        ? 'LONG BUY · Bullish Continuation'
        : 'BULLISH BIAS · Watch Long Trigger',
      chartMarkerLabel: isMissed ? 'MISSED LONG' : isConfirmed ? 'LONG BUY' : 'BULLISH WATCH',
      chartEntryLabel: isConfirmed || isMissed ? 'Long From' : 'Long Trigger >',
      chartTargetLabel: 'Sell / Peak Tgt',
      badgeHint: isMissed
        ? `Missed Entry · ${progressInt}% Moved`
        : isConfirmed
        ? 'Confirmed · Avoid Short'
        : 'Long Bias · Building',
      advanceHeadline: isMissed
        ? `Missed Long Entry · ${progressInt}% to Target (${targetPriceStr}) — Avoid Chasing`
        : isConfirmed
        ? `Confirmed Long Above ${activeLongTrigger} · Target ${targetPriceStr}`
        : `Watch Long Above ${activeLongTrigger} · Building Confirmation (Pool ${poolPctStr})`,
      publicHeadline: isMissed
        ? `Missed Long Entry · Move Already ${progressInt}% Extended`
        : isConfirmed
        ? 'Confirmed Long · Structure & Buying Pool Aligned'
        : 'Bullish Bias Active · Avoid Short',
      advanceBrief: isMissed
        ? `Long move from ${activeLongTrigger} is already ${progressInt}% toward ${targetPriceStr}. Avoid chasing extended candles; wait for a pullback retest near ${activeLongTrigger}.`
        : `Holding above ${activeLongTrigger} with ${poolPctStr} buying pool${
            hasGoldenBoost ? ' and Golden Volume' : ''
          } — Long targets ${targetPriceStr}; avoid shorting while above ${triggerStr}.`,
      publicBrief: isMissed
        ? `Most of the Long move on ${tfLabel} is already complete (${progressInt}%). Avoid chasing late entries.`
        : `Bullish structure active on ${tfLabel} — favor Long setups and avoid shorting while support holds.`,
      entryActionTitle: isMissed
        ? 'Long From (Missed)'
        : isConfirmed
        ? 'Long From'
        : 'Long Trigger Above',
      entryPriceLabel: `Long > ${activeLongTrigger}`,
      invalidationLabel,
      targetColumnTitle: 'Sell / Peak Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry,
      poolMet70: poolMet70ForLong,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Entry Execution',
          detail: isMissed
            ? `Already ${progressInt}% toward ${targetPriceStr}. Wait for a pullback retest near ${activeLongTrigger}.`
            : isConfirmed
            ? `Long confirmed above ${activeLongTrigger}. Enter on confirmation targeting ${targetPriceStr}.`
            : `Bullish bias above ${activeLongTrigger}. Await candle close plus 70% pool for full confirmation.`,
        },
        {
          title: 'Pool Health Check',
          detail: poolMet70ForLong
            ? `Strong buying absorption (${poolPctStr} ≥ 70%) supports upward continuation.`
            : `Buying pool stands at ${poolPctStr}, building toward the 70% confirmation threshold.`,
        },
        {
          title: 'Stop & Invalidation',
          detail: `Exit if a candle closes past ${invalidationLabel} or triggers stop at ${stopPriceStr}.`,
        },
      ],
      toastTitle: isMissed ? `Missed Long Entry · ${tfLabel}` : `Long Active · ${tfLabel}`,
      toastMessage: isMissed
        ? `Move ${progressInt}% complete toward ${targetPriceStr}. Avoid chasing.`
        : `Above ${activeLongTrigger} (Pool ${poolPctStr}). Target ${targetPriceStr}.`,
    };
  }

  // 12. MAIN TREND SHORT (with Missed Entry highlighting)
  if (bm.phase === 'MAIN_TREND_SHORT' || dir === 'SHORT') {
    const isMissed = bm.missedEntry;
    const isConfirmed =
      analysis.signalStatus === 'CONFIRMED' || (closedBeyondEntry && poolMet70ForShort);
    const activeShortTrigger =
      formFib && formFibIsBotZero && formFib.fib2361 < (mainEntry ?? Infinity)
        ? `$${formatPrice(formFib.fib2361)}`
        : triggerStr;

    return {
      code: isMissed ? 'MISSED_ENTRY' : isConfirmed ? 'CONFIRMED_SHORT' : 'WATCH_SHORT',
      severity: isMissed ? 'TRAP' : isConfirmed ? 'CONFIRMED' : 'WAIT',
      stateKey: `MAIN_SHORT:${activeShortTrigger}:${isMissed ? 'MISSED' : isConfirmed ? 'CONF' : 'FORM'}`,
      chartDirection: isMissed ? 'WAIT' : 'DOWN',
      decisionLabel: isMissed ? 'MISSED ENTRY' : isConfirmed ? 'SHORT' : 'WATCH SHORT',
      publicDecisionLabel: isMissed ? 'MISSED ENTRY' : 'SHORT',
      chartVerdictTitle: isMissed
        ? 'MISSED SHORT · Bearish Move Extended'
        : isConfirmed
        ? 'SHORT SELL · Bearish Continuation'
        : 'BEARISH BIAS · Watch Short Trigger',
      chartMarkerLabel: isMissed ? 'MISSED SHORT' : isConfirmed ? 'SHORT SELL' : 'BEARISH WATCH',
      chartEntryLabel: isConfirmed || isMissed ? 'Shorted From' : 'Short Trigger <',
      chartTargetLabel: 'Buy / Cover Tgt',
      badgeHint: isMissed
        ? `Missed Entry · ${progressInt}% Moved`
        : isConfirmed
        ? 'Confirmed · Avoid Long'
        : 'Short Bias · Building',
      advanceHeadline: isMissed
        ? `Missed Short Entry · ${progressInt}% to Target (${targetPriceStr}) — Avoid Chasing`
        : isConfirmed
        ? `Confirmed Short Below ${activeShortTrigger} · Target ${targetPriceStr}`
        : `Watch Short Below ${activeShortTrigger} · Building Confirmation (Target ${targetPriceStr})`,
      publicHeadline: isMissed
        ? `Missed Short Entry · Move Already ${progressInt}% Extended`
        : isConfirmed
        ? 'Confirmed Short · Structure & Selling Pool Aligned'
        : 'Bearish Pressure Active · Avoid Long',
      advanceBrief: isMissed
        ? `Short move from ${activeShortTrigger} is already ${progressInt}% toward ${targetPriceStr}. Avoid chasing near lows; wait for a bounce rejection or buyer reclaim.`
        : `Trading below ${activeShortTrigger} with sellers leading (${pool.healthLabel.toLowerCase()}) — Short targets ${targetPriceStr}; avoid longing until buyers reclaim ${activeShortTrigger}.`,
      publicBrief: isMissed
        ? `Most of the Short move on ${tfLabel} is already complete (${progressInt}%). Avoid chasing late shorts.`
        : `Bearish structure active on ${tfLabel} — avoid longing until buyers reclaim control.`,
      entryActionTitle: isMissed
        ? 'Shorted From (Missed)'
        : isConfirmed
        ? 'Shorted From'
        : 'Short Trigger Below',
      entryPriceLabel: `Short < ${activeShortTrigger}`,
      invalidationLabel,
      targetColumnTitle: 'Buy / Cover Target',
      targetLabel: targetPriceStr,
      stopRowLabel: 'Stop-Loss',
      stopLabel: stopPriceStr,
      closedBeyondEntry,
      poolMet70: poolMet70ForShort,
      hasGoldenBoost,
      missedEntry: isMissed,
      moveProgressPct: bm.moveProgressPct,
      isRiskyCounterTrade: false,
      guidelines: [
        {
          title: 'Entry Execution',
          detail: isMissed
            ? `Already ${progressInt}% toward ${targetPriceStr}. Wait for a bounce retest near ${activeShortTrigger}.`
            : isConfirmed
            ? `Short confirmed below ${activeShortTrigger}. Enter on confirmation targeting ${targetPriceStr}.`
            : `Bearish bias below ${activeShortTrigger}. Watch for 70% selling pool to lock full confirmation.`,
        },
        {
          title: 'Pool Health Check',
          detail: poolMet70ForShort
            ? `Strong selling distribution (${poolPctStr} ≥ 70%) supports downside continuation.`
            : `Selling pool stands at ${poolPctStr}; sellers control while price stays below ${activeShortTrigger}.`,
        },
        {
          title: 'Stop & Invalidation',
          detail: `Exit if a candle closes past ${invalidationLabel} or triggers stop at ${stopPriceStr}.`,
        },
      ],
      toastTitle: isMissed ? `Missed Short Entry · ${tfLabel}` : `Short Active · ${tfLabel}`,
      toastMessage: isMissed
        ? `Move ${progressInt}% complete toward ${targetPriceStr}. Avoid chasing.`
        : `Below ${activeShortTrigger}. Target ${targetPriceStr}; avoid Long.`,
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
    badgeHint: 'No Directional Channel',
    advanceHeadline: `Neutral Structure on ${tfLabel} · Inspect Adjacent Timeframes`,
    publicHeadline: `Neutral Structure on ${tfLabel}`,
    advanceBrief: `No directional Main channel anchored yet on ${tfLabel}. Check higher or lower timeframes until a clear directional channel and entry zone develop.`,
    publicBrief: `Structure on ${tfLabel} is neutral. Check higher or lower timeframes for an active directional setup.`,
    entryActionTitle: 'Entry Trigger',
    entryPriceLabel: 'No Active Channel',
    invalidationLabel: '—',
    targetColumnTitle: 'Objective',
    targetLabel: targetPriceStr,
    stopRowLabel: 'Stop-Loss',
    stopLabel: stopPriceStr,
    closedBeyondEntry: false,
    poolMet70,
    hasGoldenBoost,
    missedEntry: false,
    moveProgressPct: 0,
    isRiskyCounterTrade: false,
    guidelines: [
      {
        title: 'Stand Aside',
        detail: `No directional channel is locked on ${tfLabel}. Stay flat until structure clarifies.`,
      },
      {
        title: 'Check Adjacent Frames',
        detail: 'Inspect 15M, 1H, 4H, or 1D for cleaner trend direction and pool flow.',
      },
      {
        title: 'Await Swing Anchor',
        detail: 'Wait for a completed swing channel before committing capital.',
      },
    ],
    toastTitle: `Neutral · ${tfLabel}`,
    toastMessage: `No directional channel anchored yet on ${tfLabel}.`,
  };
}
