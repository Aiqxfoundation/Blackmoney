import type {
  AnalysisMode,
  Candle,
  SetupDirection,
  SingleTimeframeAnalysis,
  Timeframe,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from '../types/market';

export function computeDirectionalGainPct(
  direction: SetupDirection,
  entryPrice: number | null,
  exitPrice: number | null
): number | null {
  if (
    entryPrice === null ||
    exitPrice === null ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(exitPrice) ||
    entryPrice <= 0
  ) {
    return null;
  }
  if (direction === 'SHORT') {
    return ((entryPrice - exitPrice) / entryPrice) * 100;
  }
  if (direction === 'LONG') {
    return ((exitPrice - entryPrice) / entryPrice) * 100;
  }
  return null;
}

export function detectTargetAlreadyHitOnCandles(
  candles: Candle[],
  analysis: SingleTimeframeAnalysis
): { hit: boolean; hitPrice: number | null; hitTimeMs: number | null; peakPrice: number | null } {
  const {
    setupDirection,
    setupType,
    primaryTarget,
    fibonacci,
    mainChannel,
    secondaryChannel,
    currentPrice,
  } = analysis;

  if (setupDirection === 'NONE' || primaryTarget === null || !fibonacci || candles.length === 0) {
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: currentPrice || null };
  }

  const anchorEndSec =
    mainChannel?.endTime ?? secondaryChannel?.endTime ?? candles[Math.max(0, candles.length - 20)].time;

  const postCandles = candles.filter((c) => c.time >= anchorEndSec);
  const scanSlice = postCandles.length > 0 ? postCandles : candles.slice(-25);

  if (setupDirection === 'LONG') {
    let triggered = false;
    let peakPrice = currentPrice;
    for (const c of scanSlice) {
      if (c.high > peakPrice) peakPrice = c.high;
      const crossedZone =
        setupType === 'REVERSAL'
          ? c.high >= fibonacci.fib2361
          : c.low <= fibonacci.fib2361ZoneHigh || c.high >= fibonacci.fib2361;
      if (crossedZone) triggered = true;
      if (triggered && c.high >= primaryTarget) {
        return {
          hit: true,
          hitPrice: primaryTarget,
          hitTimeMs: c.time * 1000,
          peakPrice: Math.max(peakPrice, c.high, currentPrice),
        };
      }
    }
    if (currentPrice >= primaryTarget * 1.015) {
      return {
        hit: true,
        hitPrice: primaryTarget,
        hitTimeMs: scanSlice[scanSlice.length - 1].time * 1000,
        peakPrice: Math.max(peakPrice, currentPrice),
      };
    }
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice };
  }

  // SHORT setup
  let triggered = false;
  let troughPrice = currentPrice;
  for (const c of scanSlice) {
    if (c.low < troughPrice) troughPrice = c.low;
    const crossedZone =
      setupType === 'REVERSAL'
        ? c.low <= fibonacci.fib2361
        : c.high >= fibonacci.fib2361ZoneLow || c.low <= fibonacci.fib2361;
    if (crossedZone) triggered = true;
    if (triggered && c.low <= primaryTarget) {
      return {
        hit: true,
        hitPrice: primaryTarget,
        hitTimeMs: c.time * 1000,
        peakPrice: Math.min(troughPrice, c.low, currentPrice),
      };
    }
  }
  if (currentPrice <= primaryTarget * 0.985) {
    return {
      hit: true,
      hitPrice: primaryTarget,
      hitTimeMs: scanSlice[scanSlice.length - 1].time * 1000,
      peakPrice: Math.min(troughPrice, currentPrice),
    };
  }
  return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: troughPrice };
}

export function buildLockedRecordFromAnalysis(params: {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  mode: AnalysisMode;
  analysis: SingleTimeframeAnalysis;
  pool: VolumePoolComparison;
  candles: Candle[];
  nowMs?: number;
  note?: string;
}): TrackedAnalysisRecord {
  const { id, symbol, timeframe, mode, analysis, pool, candles, nowMs = Date.now(), note } = params;
  const entry = analysis.potentialEntry ?? analysis.fibonacci?.fib2361 ?? analysis.currentPrice;
  const target = analysis.primaryTarget;
  const expectedGainPct = computeDirectionalGainPct(analysis.setupDirection, entry, target);

  const already = detectTargetAlreadyHitOnCandles(candles, analysis);
  const peakPrice = already.peakPrice ?? analysis.currentPrice;
  const peakGain = computeDirectionalGainPct(analysis.setupDirection, entry, peakPrice);

  return {
    id,
    symbol,
    timeframe,
    mode,
    status: already.hit ? 'TARGET_REACHED' : 'TRACKING',
    setupDirection: analysis.setupDirection,
    setupType: analysis.setupType,
    signalStatusAtLock: analysis.signalStatus,
    trend: analysis.trend,
    formingTrend: analysis.formingTrend,
    mainChannelId: analysis.mainChannel?.id ?? null,
    channelPeak: analysis.fibonacci?.topPrice ?? analysis.mainChannel?.channelSwingHigh ?? null,
    channelBottom:
      analysis.fibonacci?.bottomPrice ?? analysis.mainChannel?.channelSwingLow ?? null,
    fib2361: analysis.fibonacci?.fib2361 ?? null,
    entryPrice: entry ?? null,
    targetPrice: target ?? null,
    stopLoss: analysis.suggestedStopLoss ?? null,
    poolHealthPct: pool.absorptionPct,
    poolMeets70Pct: pool.meets70PctThreshold,
    xxxStatus: analysis.xxx.status,
    lockedPrice: analysis.currentPrice,
    lockedGainPct: expectedGainPct,
    peakPriceReached: peakPrice,
    peakGainPct: peakGain,
    hitPrice: already.hit ? already.hitPrice : null,
    targetHitAt: already.hit ? already.hitTimeMs ?? nowMs : null,
    lockedAt: nowMs,
    updatedAt: nowMs,
    note,
  };
}

export function evaluateLiveTrackingUpdate(
  record: TrackedAnalysisRecord,
  candles: Candle[],
  pool: VolumePoolComparison | null
): TrackedAnalysisRecord | null {
  if (record.status !== 'TRACKING' || candles.length === 0) return null;
  const latest = candles[candles.length - 1];
  const currentPrice = latest.close;
  const entry = record.entryPrice ?? record.fib2361 ?? record.lockedPrice;
  const target = record.targetPrice;

  const candidateExtreme =
    record.setupDirection === 'LONG'
      ? Math.max(record.peakPriceReached ?? currentPrice, latest.high, currentPrice)
      : record.setupDirection === 'SHORT'
      ? Math.min(record.peakPriceReached ?? currentPrice, latest.low, currentPrice)
      : currentPrice;

  const nextPeakGain = computeDirectionalGainPct(record.setupDirection, entry, candidateExtreme);
  const nextPoolPct = pool?.absorptionPct ?? record.poolHealthPct;
  const nextPoolMet = pool?.meets70PctThreshold ?? record.poolMeets70Pct;

  const hitTargetNow =
    target !== null &&
    ((record.setupDirection === 'LONG' && (latest.high >= target || currentPrice >= target)) ||
      (record.setupDirection === 'SHORT' && (latest.low <= target || currentPrice <= target)));

  if (hitTargetNow) {
    const lockedFinalGain = computeDirectionalGainPct(record.setupDirection, entry, target);
    return {
      ...record,
      status: 'TARGET_REACHED',
      poolHealthPct: nextPoolPct,
      poolMeets70Pct: nextPoolMet,
      lockedGainPct: lockedFinalGain ?? record.lockedGainPct,
      peakPriceReached: candidateExtreme,
      peakGainPct: nextPeakGain,
      hitPrice: target,
      targetHitAt: Date.now(),
      updatedAt: Date.now(),
    };
  }

  const extremeChanged = candidateExtreme !== record.peakPriceReached;
  const poolChanged = Math.abs(nextPoolPct - record.poolHealthPct) >= 1.5;

  if (!extremeChanged && !poolChanged) {
    return null;
  }

  return {
    ...record,
    poolHealthPct: nextPoolPct,
    poolMeets70Pct: nextPoolMet,
    peakPriceReached: candidateExtreme,
    peakGainPct: nextPeakGain,
    updatedAt: Date.now(),
  };
}

export function isNewReversalReady(
  lockedRecord: TrackedAnalysisRecord,
  liveAnalysis: SingleTimeframeAnalysis | null,
  pool: VolumePoolComparison | null
): boolean {
  if (!liveAnalysis || !liveAnalysis.mainChannel) return false;
  const isFreshChannel = liveAnalysis.mainChannel.id !== lockedRecord.mainChannelId;
  if (!isFreshChannel) return false;
  if (liveAnalysis.setupType !== 'REVERSAL' || liveAnalysis.setupDirection === 'NONE') {
    return false;
  }
  const hasPoolOrConfirm =
    liveAnalysis.signalStatus === 'CONFIRMED' ||
    Boolean(pool?.meets70PctThreshold) ||
    liveAnalysis.xxx.status === 'XXX_BULLISH_REVERSAL' ||
    liveAnalysis.xxx.status === 'XXX_BEARISH_REVERSAL';
  return hasPoolOrConfirm;
}
