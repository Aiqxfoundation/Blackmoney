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

  // Target Reached MUST strictly depend on a PREVIOUS Main Channel (Top or Bottom) — never a Forming channel, Fib intermediate level, or short-term counter-trade.
  if (
    setupDirection === 'NONE' ||
    analysis.blackmoney?.isRiskyCounterTrade ||
    analysis.blackmoney?.counterTargetCompleted ||
    !mainChannel ||
    mainChannel.tier !== 'PREVIOUS' ||
    !fibonacci ||
    fibonacci.sourceChannelTier !== 'PREVIOUS' ||
    candles.length === 0
  ) {
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: currentPrice || null };
  }

  const mainTarget =
    setupDirection === 'LONG'
      ? Math.max(mainChannel.channelSwingHigh, fibonacci.topPrice)
      : Math.min(mainChannel.channelSwingLow, fibonacci.bottomPrice);

  if (!Number.isFinite(mainTarget) || mainTarget <= 0) {
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: currentPrice || null };
  }

  if (
    primaryTarget !== null &&
    Math.abs(primaryTarget - mainTarget) > Math.max(mainTarget * 0.01, 1e-12)
  ) {
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: currentPrice || null };
  }

  // When a Forming Channel + Pool is currently active on the chart, any pre-forming touch at the start of that wave
  // must NOT block live strategy analysis; only check candles strictly after the latest active Forming extreme.
  const hasActiveFormingChannel = Boolean(
    secondaryChannel &&
      secondaryChannel.tier === 'FORMING' &&
      secondaryChannel.endTime > mainChannel.endTime
  );
  const scanStartTime = hasActiveFormingChannel
    ? Math.max(mainChannel.endTime, secondaryChannel!.endTime)
    : mainChannel.endTime;

  const postCandles = candles.filter((c) => c.time > scanStartTime);
  if (postCandles.length < 2) {
    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice: currentPrice || null };
  }

  if (setupDirection === 'LONG') {
    let phase1Idx = -1;
    let heldAbove2361 = false;
    let peakPrice = currentPrice;

    for (let i = 0; i < postCandles.length; i++) {
      const c = postCandles[i];
      if (c.high > peakPrice) peakPrice = c.high;

      if (setupType === 'REVERSAL') {
        // Reversal from Bottom -> Top: must close above Main 23.61% before/on reaching Main Top.
        if (phase1Idx === -1 && c.close >= fibonacci.fib2361) {
          phase1Idx = i;
        }
        if (phase1Idx !== -1 && c.high >= mainTarget) {
          return {
            hit: true,
            hitPrice: mainTarget,
            hitTimeMs: c.time * 1000,
            peakPrice: Math.max(peakPrice, c.high, currentPrice),
          };
        }
      } else {
        // Continuation toward Main Peak: must pull back to 23.61% zone first, hold/reclaim 23.61%, then reach Main Peak without crashing back below zone.
        if (phase1Idx === -1) {
          if (c.low <= fibonacci.fib2361ZoneHigh) {
            phase1Idx = i;
            if (c.close >= fibonacci.fib2361ZoneLow) {
              heldAbove2361 = true;
            }
          }
          continue;
        }
        if (c.close >= fibonacci.fib2361ZoneLow) {
          heldAbove2361 = true;
        }
        if (
          i > phase1Idx &&
          heldAbove2361 &&
          c.high >= mainTarget &&
          c.close >= fibonacci.fib2361ZoneLow
        ) {
          return {
            hit: true,
            hitPrice: mainTarget,
            hitTimeMs: c.time * 1000,
            peakPrice: Math.max(peakPrice, c.high, currentPrice),
          };
        }
      }
    }

    return { hit: false, hitPrice: null, hitTimeMs: null, peakPrice };
  }

  // SHORT setup: target MUST be Main Channel Bottom (mainTarget)
  let phase1Idx = -1;
  let heldBelow2361 = false;
  let troughPrice = currentPrice;

  for (let i = 0; i < postCandles.length; i++) {
    const c = postCandles[i];
    if (c.low < troughPrice) troughPrice = c.low;

    if (setupType === 'REVERSAL') {
      // Reversal from Peak -> Bottom: must close below Main 23.61% before/on reaching Main Bottom.
      if (phase1Idx === -1 && c.close <= fibonacci.fib2361) {
        phase1Idx = i;
      }
      if (phase1Idx !== -1 && c.low <= mainTarget) {
        return {
          hit: true,
          hitPrice: mainTarget,
          hitTimeMs: c.time * 1000,
          peakPrice: Math.min(troughPrice, c.low, currentPrice),
        };
      }
    } else {
      // Continuation toward Main Bottom: must bounce to 23.61% zone first, hold/reject below 23.61%, then reach Main Bottom.
      if (phase1Idx === -1) {
        if (c.high >= fibonacci.fib2361ZoneLow) {
          phase1Idx = i;
          if (c.close <= fibonacci.fib2361ZoneHigh) {
            heldBelow2361 = true;
          }
        }
        continue;
      }
      if (c.close <= fibonacci.fib2361ZoneHigh) {
        heldBelow2361 = true;
      }
      if (
        i > phase1Idx &&
        heldBelow2361 &&
        c.low <= mainTarget &&
        c.close <= fibonacci.fib2361ZoneHigh
      ) {
        return {
          hit: true,
          hitPrice: mainTarget,
          hitTimeMs: c.time * 1000,
          peakPrice: Math.min(troughPrice, c.low, currentPrice),
        };
      }
    }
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
  const hasMainChannel = Boolean(analysis.mainChannel && analysis.mainChannel.tier === 'PREVIOUS');
  const mainPeak = hasMainChannel
    ? analysis.fibonacci?.sourceChannelTier === 'PREVIOUS'
      ? Math.max(analysis.mainChannel!.channelSwingHigh, analysis.fibonacci.topPrice)
      : analysis.mainChannel!.channelSwingHigh
    : null;
  const mainBottom = hasMainChannel
    ? analysis.fibonacci?.sourceChannelTier === 'PREVIOUS'
      ? Math.min(analysis.mainChannel!.channelSwingLow, analysis.fibonacci.bottomPrice)
      : analysis.mainChannel!.channelSwingLow
    : null;

  const target =
    hasMainChannel && analysis.setupDirection === 'LONG'
      ? mainPeak
      : hasMainChannel && analysis.setupDirection === 'SHORT'
      ? mainBottom
      : null;

  const entry =
    analysis.potentialEntry ??
    (analysis.fibonacci?.sourceChannelTier === 'PREVIOUS' ? analysis.fibonacci.fib2361 : null) ??
    analysis.currentPrice;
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
    mainChannelId: hasMainChannel ? analysis.mainChannel!.id : null,
    channelPeak: mainPeak,
    channelBottom: mainBottom,
    fib2361:
      hasMainChannel && analysis.fibonacci?.sourceChannelTier === 'PREVIOUS'
        ? analysis.fibonacci.fib2361
        : null,
    entryPrice: entry ?? null,
    targetPrice: target,
    stopLoss: hasMainChannel ? analysis.suggestedStopLoss ?? null : null,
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
  if (record.setupDirection !== 'LONG' && record.setupDirection !== 'SHORT') return null;

  // Reject any record without a locked PREVIOUS Main Channel target (prevents Forming or legacy invalid hits)
  if (!record.mainChannelId || !record.mainChannelId.startsWith('PREVIOUS-')) {
    return null;
  }

  const mainTarget =
    record.setupDirection === 'LONG' ? record.channelPeak : record.channelBottom;
  if (mainTarget === null || !Number.isFinite(mainTarget) || mainTarget <= 0) {
    return null;
  }
  if (
    record.targetPrice === null ||
    Math.abs(record.targetPrice - mainTarget) > Math.max(mainTarget * 0.01, 1e-12)
  ) {
    return null;
  }

  const latest = candles[candles.length - 1];
  const currentPrice = latest.close;
  const entry = record.entryPrice ?? record.fib2361 ?? record.lockedPrice;

  // Ignore wicks from candles that opened at/before record.lockedAt unless current live price reaches target.
  const postLockCandles = candles.filter((c) => c.time * 1000 > record.lockedAt);

  const postLockHigh =
    postLockCandles.length > 0
      ? Math.max(currentPrice, ...postLockCandles.map((c) => c.high))
      : currentPrice;
  const postLockLow =
    postLockCandles.length > 0
      ? Math.min(currentPrice, ...postLockCandles.map((c) => c.low))
      : currentPrice;

  const candidateExtreme =
    record.setupDirection === 'LONG'
      ? Math.max(record.peakPriceReached ?? currentPrice, postLockHigh)
      : Math.min(record.peakPriceReached ?? currentPrice, postLockLow);

  const nextPeakGain = computeDirectionalGainPct(record.setupDirection, entry, candidateExtreme);
  const nextPoolPct = pool?.absorptionPct ?? record.poolHealthPct;
  const nextPoolMet = pool?.meets70PctThreshold ?? record.poolMeets70Pct;

  let hitTargetNow = false;
  if (record.setupDirection === 'LONG') {
    const rawTargetHit = postLockHigh >= mainTarget || currentPrice >= mainTarget;
    if (rawTargetHit) {
      if (record.setupType === 'CONTINUATION' && record.fib2361 !== null) {
        const engagedAtLock =
          record.signalStatusAtLock === 'CONFIRMED' ||
          record.lockedPrice <= record.fib2361 * 1.02;
        if (engagedAtLock) {
          hitTargetNow = true;
        } else {
          const pullIdx = postLockCandles.findIndex((c) => c.low <= record.fib2361! * 1.01);
          hitTargetNow =
            pullIdx !== -1 &&
            (postLockCandles.slice(pullIdx + 1).some((c) => c.high >= mainTarget) ||
              (pullIdx < postLockCandles.length - 1 && currentPrice >= mainTarget));
        }
      } else {
        hitTargetNow = true;
      }
    }
  } else {
    const rawTargetHit = postLockLow <= mainTarget || currentPrice <= mainTarget;
    if (rawTargetHit) {
      if (record.setupType === 'CONTINUATION' && record.fib2361 !== null) {
        const engagedAtLock =
          record.signalStatusAtLock === 'CONFIRMED' ||
          record.lockedPrice >= record.fib2361 * 0.98;
        if (engagedAtLock) {
          hitTargetNow = true;
        } else {
          const bounceIdx = postLockCandles.findIndex((c) => c.high >= record.fib2361! * 0.99);
          hitTargetNow =
            bounceIdx !== -1 &&
            (postLockCandles.slice(bounceIdx + 1).some((c) => c.low <= mainTarget) ||
              (bounceIdx < postLockCandles.length - 1 && currentPrice <= mainTarget));
        }
      } else {
        hitTargetNow = true;
      }
    }
  }

  if (hitTargetNow) {
    const lockedFinalGain = computeDirectionalGainPct(record.setupDirection, entry, mainTarget);
    return {
      ...record,
      status: 'TARGET_REACHED',
      poolHealthPct: nextPoolPct,
      poolMeets70Pct: nextPoolMet,
      lockedGainPct: lockedFinalGain ?? record.lockedGainPct,
      peakPriceReached: candidateExtreme,
      peakGainPct: nextPeakGain,
      hitPrice: mainTarget,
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
