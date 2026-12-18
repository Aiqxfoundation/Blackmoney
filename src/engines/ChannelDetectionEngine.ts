import type {
  Candle,
  ChannelDirection,
  ChannelQuality,
  ChannelTier,
  ChannelTouchPoint,
  DetectedChannel,
  Timeframe,
} from '../types/market';

interface SwingPivot {
  idx: number;
  price: number;
  type: 'H' | 'L';
}

const TIMEFRAME_LOOKBACK_BARS: Record<Timeframe, number> = {
  '1d': 800,
  '4h': 3500,
  '1h': 960,
  '15m': 960,
  '5m': 1500,
  '1m': 1800,
};

function linearRegressionSlope(values: number[]): number {
  const n = values.length;
  if (n < 2) return 0;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i++) {
    sumX += i;
    sumY += values[i];
    sumXY += i * values[i];
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

function theilSenSlope(values: number[]): number {
  const n = values.length;
  if (n < 4) return linearRegressionSlope(values);
  const step = Math.max(1, Math.floor(n / 32));
  const indices: number[] = [];
  for (let i = 0; i < n; i += step) indices.push(i);
  if (indices[indices.length - 1] !== n - 1) indices.push(n - 1);

  const slopes: number[] = [];
  for (let a = 0; a < indices.length; a++) {
    for (let b = a + 1; b < indices.length; b++) {
      const i = indices[a];
      const j = indices[b];
      if (j > i) slopes.push((values[j] - values[i]) / (j - i));
    }
  }
  if (slopes.length === 0) return 0;
  slopes.sort((a, b) => a - b);
  return slopes[Math.floor(slopes.length / 2)];
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

/**
 * Finds structural ZigZag swing pivots strictly on candle closes using symmetric
 * logarithmic return thresholds so extreme multi-cycle assets and ultra-low-vol pairs
 * both form clean up/down structural legs.
 */
function findClosePivots(candles: Candle[], logThreshold: number): SwingPivot[] {
  if (candles.length < 10) return [];
  const upFactor = Math.exp(logThreshold);
  const downFactor = Math.exp(-logThreshold);
  const pivots: SwingPivot[] = [];
  let dir: 0 | 1 | -1 = 0;
  let extHighIdx = 0;
  let extHigh = candles[0].close;
  let extLowIdx = 0;
  let extLow = candles[0].close;
  let extIdx = 0;
  let extPrice = candles[0].close;

  for (let i = 1; i < candles.length; i++) {
    const p = candles[i].close;
    if (!Number.isFinite(p) || p <= 0) continue;

    if (dir === 0) {
      if (p > extHigh) {
        extHigh = p;
        extHighIdx = i;
      }
      if (p < extLow) {
        extLow = p;
        extLowIdx = i;
      }
      if (p >= extLow * upFactor && extLowIdx < i) {
        pivots.push({ idx: extLowIdx, price: extLow, type: 'L' });
        dir = 1;
        extIdx = i;
        extPrice = p;
      } else if (p <= extHigh * downFactor && extHighIdx < i) {
        pivots.push({ idx: extHighIdx, price: extHigh, type: 'H' });
        dir = -1;
        extIdx = i;
        extPrice = p;
      }
    } else if (dir === 1) {
      if (p > extPrice) {
        extIdx = i;
        extPrice = p;
      } else if (p <= extPrice * downFactor) {
        pivots.push({ idx: extIdx, price: extPrice, type: 'H' });
        dir = -1;
        extIdx = i;
        extPrice = p;
      }
    } else {
      if (p < extPrice) {
        extIdx = i;
        extPrice = p;
      } else if (p >= extPrice * upFactor) {
        pivots.push({ idx: extIdx, price: extPrice, type: 'L' });
        dir = 1;
        extIdx = i;
        extPrice = p;
      }
    }
  }

  if (dir !== 0) {
    pivots.push({ idx: extIdx, price: extPrice, type: dir === 1 ? 'H' : 'L' });
  }
  return pivots;
}

function resolveIndexInCandles(candles: Candle[], targetTime: number, fallback: number): number {
  if (candles.length === 0) return fallback;
  const idx = candles.findIndex((c) => c.time >= targetTime);
  return idx >= 0 ? idx : Math.max(0, Math.min(candles.length - 1, fallback));
}

export class ChannelDetectionEngine {
  /**
   * Fits a parallel channel strictly to candle CLOSES over [startIdx .. endIdx],
   * anchoring directly from Peak to Bottom (no prefix trimming) so the full
   * Old Main Channel from Peak to Bottom is never cut short.
   */
  static fitChannelOnRange(
    source: Candle[],
    allCandles: Candle[],
    startIdx: number,
    endIdx: number,
    tier: ChannelTier,
    forcedDirection?: ChannelDirection,
    fibBounds?: { startIdx: number; endIdx: number; strictStart?: boolean; strictEnd?: boolean }
  ): DetectedChannel | null {
    const clampedStart = Math.max(0, startIdx);
    const clampedEnd = Math.min(source.length - 1, endIdx);
    if (clampedEnd - clampedStart < 8) return null;

    // True Peak and Bottom for Fibonacci fitting (with ±6 candle margin around leg ends unless strict)
    const fibStart = Math.max(
      0,
      (fibBounds?.startIdx ?? clampedStart) - (fibBounds?.strictStart ? 0 : 6)
    );
    const fibEnd = Math.min(
      source.length - 1,
      (fibBounds?.endIdx ?? clampedEnd) + (fibBounds?.strictEnd ? 0 : 6)
    );
    const fibSlice = source.slice(fibStart, fibEnd + 1);
    const channelSwingHigh = Math.max(...fibSlice.map((c) => c.high));
    const channelSwingLow = Math.min(...fibSlice.map((c) => c.low));

    const slice = source.slice(clampedStart, clampedEnd + 1);
    const closes = slice.map((c) => c.close);
    const meanClose = closes.reduce((a, b) => a + b, 0) / closes.length;
    if (!Number.isFinite(meanClose) || meanClose <= 0) return null;

    const sliceHigh = Math.max(...slice.map((c) => c.high));
    const sliceLow = Math.min(...slice.map((c) => c.low));

    const globalStartIdx = resolveIndexInCandles(allCandles, slice[0].time, clampedStart);
    const globalEndIdx = resolveIndexInCandles(allCandles, slice[slice.length - 1].time, clampedEnd);
    const maxProjectedEndIndex = Math.max(globalEndIdx, allCandles.length - 1);
    const maxProjectedSpan = Math.max(1, maxProjectedEndIndex - globalStartIdx);

    const endToEndSlope = (closes[closes.length - 1] - closes[0]) / Math.max(1, closes.length - 1);
    const qSpan = Math.max(4, Math.floor(closes.length * 0.12));
    const earlyMean = closes.slice(0, qSpan).reduce((a, b) => a + b, 0) / qSpan;
    const lateMean = closes.slice(-qSpan).reduce((a, b) => a + b, 0) / qSpan;
    const quartileSlope = (lateMean - earlyMean) / Math.max(1, closes.length - qSpan);

    const sliceSpanCheck = Math.max(sliceHigh - sliceLow, meanClose * 0.001);
    const isFlatForZeroSlope =
      Math.abs(closes[closes.length - 1] - closes[0]) / sliceSpanCheck < 0.2;

    const rawSlopes = [
      linearRegressionSlope(closes),
      theilSenSlope(closes),
      endToEndSlope,
      quartileSlope,
    ];
    if (forcedDirection === 'SIDEWAYS' || (!forcedDirection && isFlatForZeroSlope)) {
      rawSlopes.push(0);
    }

    const candidateSlopes = Array.from(new Set(rawSlopes)).filter((s) => Number.isFinite(s));

    interface FitCandidate {
      slope: number;
      bUpper: number;
      bLower: number;
      upperTouches: ChannelTouchPoint[];
      lowerTouches: ChannelTouchPoint[];
      containmentRatio: number;
      score: number;
    }

    let bestPositive: FitCandidate | null = null;
    let bestFallback: FitCandidate | null = null;

    for (const slope of candidateSlopes) {
      if (forcedDirection === 'BEARISH' && slope > 0) continue;
      if (forcedDirection === 'BULLISH' && slope < 0) continue;

      const residuals = closes.map((c, idx) => c - slope * idx);
      const sortedRes = [...residuals].sort((a, b) => a - b);

      const envelopes: Array<[number, number]> = [
        [quantile(sortedRes, 0.92), quantile(sortedRes, 0.08)],
        [quantile(sortedRes, 0.95), quantile(sortedRes, 0.05)],
        [quantile(sortedRes, 0.975), quantile(sortedRes, 0.025)],
      ];

      for (const [bUpper, bLower] of envelopes) {
        const width = bUpper - bLower;
        if (width <= meanClose * 0.00012) continue;

        const tol = Math.max(width * 0.1, meanClose * 0.00025);
        let contained = 0;
        const upperTouches: ChannelTouchPoint[] = [];
        const lowerTouches: ChannelTouchPoint[] = [];
        let lastUpperIdx = -10;
        let lastLowerIdx = -10;

        for (let i = 0; i < closes.length; i++) {
          const u = slope * i + bUpper;
          const l = slope * i + bLower;
          const close = closes[i];

          if (close <= u + tol && close >= l - tol) contained += 1;

          if (Math.abs(close - u) <= tol && close >= u - tol * 1.1) {
            if (i - lastUpperIdx >= 3) {
              upperTouches.push({
                time: slice[i].time,
                price: close,
                boundary: 'UPPER',
                index: globalStartIdx + i,
              });
              lastUpperIdx = i;
            }
          }

          if (Math.abs(close - l) <= tol && close <= l + tol * 1.1) {
            if (i - lastLowerIdx >= 3) {
              lowerTouches.push({
                time: slice[i].time,
                price: close,
                boundary: 'LOWER',
                index: globalStartIdx + i,
              });
              lastLowerIdx = i;
            }
          }
        }

        const containmentRatio = contained / closes.length;
        const totalTouches = upperTouches.length + lowerTouches.length;
        const balanceBonus = upperTouches.length >= 1 && lowerTouches.length >= 1 ? 3 : -3;
        const widthPct = (width / meanClose) * 100;
        const widthEfficiency = widthPct > 0 ? Math.min(4.5, 9 / Math.max(widthPct, 0.25)) : 0;

        const upperAtEnd = slope * (closes.length - 1) + bUpper;
        const lowerAtEnd = slope * (closes.length - 1) + bLower;
        const lowerAtProjectedEnd = slope * maxProjectedSpan + bLower;
        const sliceSpan = Math.max(sliceHigh - sliceLow, meanClose * 0.001);
        const topExcess = Math.max(0, Math.max(bUpper, upperAtEnd) - sliceHigh);
        const botExcess = Math.max(0, sliceLow - Math.min(bLower, lowerAtEnd));
        const overshootVsWidth = (topExcess + botExcess) / Math.max(width, meanClose * 0.0005);
        const overshootVsSpan = (topExcess + botExcess) / sliceSpan;
        const overshootPenalty = Math.max(overshootVsWidth * 12, overshootVsSpan * 24);
        const wideCorridorPenalty = Math.max(0, width / sliceSpan - 0.58) * 18;
        const floorUndershoot =
          lowerAtEnd < sliceLow * 0.85 ? ((sliceLow * 0.85 - lowerAtEnd) / sliceSpan) * 26 : 0;
        const ceilOvershoot =
          upperAtEnd > sliceHigh * 1.15 ? ((upperAtEnd - sliceHigh * 1.15) / sliceSpan) * 26 : 0;
        const negativeProjPenalty = lowerAtProjectedEnd <= 0 ? 12 : 0;

        const score =
          Math.min(18, totalTouches * 1.1) +
          containmentRatio * 14 +
          balanceBonus +
          widthEfficiency -
          overshootPenalty -
          wideCorridorPenalty -
          floorUndershoot -
          ceilOvershoot -
          negativeProjPenalty;

        const candidate: FitCandidate = {
          slope,
          bUpper,
          bLower,
          upperTouches,
          lowerTouches,
          containmentRatio,
          score,
        };

        const strictlyPositiveInImpulse =
          bLower > 0 &&
          lowerAtEnd > sliceLow * 0.65 &&
          upperAtEnd < sliceHigh * 1.35 &&
          bUpper > bLower;
        if (strictlyPositiveInImpulse) {
          if (!bestPositive || score > bestPositive.score) {
            bestPositive = candidate;
          }
        } else if (!bestFallback || score > bestFallback.score) {
          bestFallback = candidate;
        }
      }
    }

    const bestResult = bestPositive ?? bestFallback;
    if (!bestResult && forcedDirection) {
      return this.fitChannelOnRange(source, allCandles, clampedStart, clampedEnd, tier, undefined, fibBounds);
    }
    if (!bestResult) return null;

    const { slope, bUpper, bLower, upperTouches, lowerTouches, containmentRatio } = bestResult;

    const minPositivePrice = Math.max(1e-12, sliceLow * 0.05);
    const minProjectedLowerFloor = Math.max(minPositivePrice, sliceLow * 0.78);
    const maxProjectedUpperCeil = Math.max(sliceHigh * 1.35, bUpper * 1.25);
    let projectedSpan = maxProjectedSpan;
    if (slope < 0 && slope * projectedSpan + bLower < minProjectedLowerFloor) {
      const safeSpan = Math.floor((minProjectedLowerFloor - bLower) / slope);
      projectedSpan = Math.max(globalEndIdx - globalStartIdx, Math.min(maxProjectedSpan, safeSpan));
    } else if (slope > 0 && slope * projectedSpan + bUpper > maxProjectedUpperCeil) {
      const safeSpan = Math.floor((maxProjectedUpperCeil - bUpper) / slope);
      projectedSpan = Math.max(globalEndIdx - globalStartIdx, Math.min(maxProjectedSpan, safeSpan));
    }
    const projectedEndIndex = Math.min(maxProjectedEndIndex, globalStartIdx + projectedSpan);

    const upperStartPrice = bUpper;
    const lowerStartPrice = Math.max(minPositivePrice, bLower);
    const upperEndPrice = Math.max(minPositivePrice, slope * projectedSpan + bUpper);
    const lowerEndPrice = Math.max(minPositivePrice, slope * projectedSpan + bLower);
    const widthPrice = upperStartPrice - lowerStartPrice;
    const widthPct = (widthPrice / meanClose) * 100;
    const slopePctPerBar = (slope / meanClose) * 100;

    const inset = widthPrice * 0.16;
    const innerUpperStartPrice = upperStartPrice - inset;
    const innerUpperEndPrice = upperEndPrice - inset;
    const innerLowerStartPrice = lowerStartPrice + inset;
    const innerLowerEndPrice = lowerEndPrice + inset;

    const impulseSpan = Math.max(1, clampedEnd - clampedStart);
    const netSlopeMove = slope * impulseSpan;
    const slopeVsWidth = netSlopeMove / Math.max(widthPrice, meanClose * 0.00025);
    let direction: ChannelDirection = forcedDirection ?? 'SIDEWAYS';
    if (!forcedDirection) {
      if (slopeVsWidth > 0.22) direction = 'BULLISH';
      else if (slopeVsWidth < -0.22) direction = 'BEARISH';
    }

    const totalTouches = upperTouches.length + lowerTouches.length;
    let quality: ChannelQuality = 'VALID';
    let rejectionReason: string | undefined;

    if (upperTouches.length === 0 || lowerTouches.length === 0) {
      quality = 'REJECTED';
      rejectionReason = 'Missing meaningful candle-close touches on one boundary';
    } else if (totalTouches < 2 || containmentRatio < 0.7) {
      quality = 'REJECTED';
      rejectionReason =
        totalTouches < 2
          ? 'Fewer than 2 meaningful touches'
          : `Low close containment (${Math.round(containmentRatio * 100)}%)`;
    } else if (totalTouches === 2 || containmentRatio < 0.78) {
      quality = 'DEVELOPING';
    }

    return {
      id: `${tier}-${slice[0].time}-${slice[slice.length - 1].time}`,
      tier,
      direction,
      quality,
      startIndex: globalStartIdx,
      endIndex: globalEndIdx,
      projectedEndIndex,
      startTime: slice[0].time,
      endTime: slice[slice.length - 1].time,
      projectedEndTime: allCandles[projectedEndIndex]?.time ?? slice[slice.length - 1].time,
      slopePerBar: slope,
      slopePctPerBar,
      upperStartPrice,
      upperEndPrice,
      lowerStartPrice,
      lowerEndPrice,
      innerUpperStartPrice,
      innerUpperEndPrice,
      innerLowerStartPrice,
      innerLowerEndPrice,
      channelSwingHigh,
      channelSwingLow,
      widthPrice,
      widthPct,
      upperTouches,
      lowerTouches,
      totalTouches,
      containmentRatio,
      rejectionReason,
    };
  }

  /**
   * BLACKMONEY Core Rule:
   * 1. Always identify and keep the OLD MAIN CHANNEL from Peak to Bottom (`mainChannel`),
   *    even after price breaks out of it into a newer recovery/forming channel.
   * 2. A newer leg only replaces the Old Main Channel once it completes a move >= 72% of
   *    the largest Peak-to-Bottom leg AND begins turning back (>= 4-10% counter-move).
   * 3. Everything after the Old Main Channel is exposed separately in `secondaryChannel`
   *    (Forming / Broken counter-channel) and `minorChannel`.
   */
  static detectAllChannels(
    candles: Candle[],
    timeframe?: Timeframe
  ): {
    mainChannel: DetectedChannel | null; // Old Main Channel (Peak -> Bottom anchor)
    secondaryChannel: DetectedChannel | null; // Current Forming / Counter Channel
    minorChannel: DetectedChannel | null;
  } {
    const closed = candles.filter((c) => c.isClosed);
    const baseSource = closed.length >= 20 ? closed : candles;
    if (baseSource.length < 20) {
      return { mainChannel: null, secondaryChannel: null, minorChannel: null };
    }

    // Apply timeframe-appropriate cycle window so ancient years (1d) or multi-day opening noise (5m/1m)
    // do not skew structural channel anchoring while keeping full-cycle visibility.
    const maxLookback = timeframe ? TIMEFRAME_LOOKBACK_BARS[timeframe] : baseSource.length;
    const windowOffset = Math.max(0, baseSource.length - maxLookback);
    const source = windowOffset > 0 ? baseSource.slice(windowOffset) : baseSource;
    const count = source.length;
    if (count < 20) {
      return { mainChannel: null, secondaryChannel: null, minorChannel: null };
    }

    const closes = source.map((c) => c.close);
    const minC = Math.min(...closes);
    const maxC = Math.max(...closes);
    const logRange = minC > 0 && maxC > minC ? Math.log(maxC / minC) : 0.02;

    // Locate global Peak and Bottom on candle closes + true high/low extremes inside active window
    let globalMaxIdx = 0;
    let globalMinIdx = 0;
    let globalMaxHighIdx = 0;
    let globalMinLowIdx = 0;
    for (let i = 1; i < count; i++) {
      if (closes[i] > closes[globalMaxIdx]) globalMaxIdx = i;
      if (closes[i] < closes[globalMinIdx]) globalMinIdx = i;
      if (source[i].high >= source[globalMaxHighIdx].high) globalMaxHighIdx = i;
      if (source[i].low <= source[globalMinLowIdx].low) globalMinLowIdx = i;
    }

    // Find structural pivots favoring major Peak-to-Bottom directional legs via symmetric log thresholds
    let pivots: SwingPivot[] = [];
    for (const mult of [0.22, 0.16, 0.1, 0.055, 0.03]) {
      const logThresh = Math.max(0.0002, Math.min(0.32, logRange * mult));
      const found = findClosePivots(source, logThresh);
      if (found.length >= 3 || (found.length >= 2 && found[1].idx - found[0].idx >= 12)) {
        pivots = found;
        break;
      }
    }
    if (pivots.length < 2) {
      pivots = findClosePivots(source, Math.max(0.00015, logRange * 0.02));
    }

    interface PivotLeg {
      startIdx: number;
      endIdx: number;
      move: number;
      logMove: number;
      bars: number;
      dir: ChannelDirection;
    }

    const candidateLegs: PivotLeg[] = [];
    let prevStart = 0;
    let prevEnd = count - 1;
    let prevDir: ChannelDirection | undefined;
    let formingStart = Math.max(0, count - 30);
    let formingDir: ChannelDirection | undefined;
    let chosen: PivotLeg | null = null;

    if (pivots.length >= 2) {
      for (let i = 0; i < pivots.length - 1; i++) {
        const a = pivots[i];
        const b = pivots[i + 1];
        const move = Math.abs(b.price - a.price);
        const logMove = a.price > 0 && b.price > 0 ? Math.abs(Math.log(b.price / a.price)) : 0;
        const bars = Math.max(1, b.idx - a.idx);
        const dir: ChannelDirection = a.type === 'H' && b.type === 'L' ? 'BEARISH' : 'BULLISH';

        const isLastLeg = i === pivots.length - 2;
        if (!isLastLeg) {
          candidateLegs.push({ startIdx: a.idx, endIdx: b.idx, move, logMove, bars, dir });
        } else {
          // Accept the most recent pivot leg if price counter-bounced OR enough bars elapsed since pivot end
          const barsAfter = count - 1 - b.idx;
          const bounceAfter =
            b.type === 'L' ? closes[count - 1] - b.price : b.price - closes[count - 1];
          const bounceRatio = move > 0 ? bounceAfter / move : 0;
          const logBounce =
            b.price > 0 && closes[count - 1] > 0
              ? b.type === 'L'
                ? Math.log(closes[count - 1] / b.price)
                : Math.log(b.price / closes[count - 1])
              : 0;
          const logBounceRatio = logMove > 0 ? logBounce / logMove : 0;
          const effBounceRatio = Math.max(bounceRatio, logBounceRatio);

          const priorMaxLog = candidateLegs.reduce((m, l) => Math.max(m, l.logMove), 0);
          const eclipsesPrior = priorMaxLog > 0 && logMove / priorMaxLog >= 0.72;

          if (
            pivots.length === 2 ||
            (barsAfter >= 8 && effBounceRatio >= 0.12) ||
            (eclipsesPrior && barsAfter >= 3 && effBounceRatio >= 0.04) ||
            (bars >= 10 && barsAfter >= 10)
          ) {
            candidateLegs.push({ startIdx: a.idx, endIdx: b.idx, move, logMove, bars, dir });
          }
        }
      }

      if (candidateLegs.length > 0) {
        const maxLogMove = Math.max(...candidateLegs.map((l) => l.logMove));
        // Always keep the most recent major Peak-to-Bottom leg (>= 72% of the largest leg in log space)
        // so smaller broken recovery bounces never erase the Old Main Channel!
        const majorLegs = candidateLegs.filter((l) => l.logMove >= maxLogMove * 0.72 && l.bars >= 10);
        const fallbackMajor =
          majorLegs.length > 0
            ? majorLegs
            : candidateLegs.filter((l) => l.logMove >= maxLogMove * 0.55 && l.bars >= 6);
        chosen =
          fallbackMajor[fallbackMajor.length - 1] ??
          candidateLegs.reduce(
            (best, cur) => (cur.logMove > best.logMove ? cur : best),
            candidateLegs[0]
          );

        // If the selected major leg ended far back in history (> 65% of bars ago) while a fresher
        // structural cycle finished recently, prefer the recent cycle so rails stay cycle-relevant.
        if (count - 1 - chosen.endIdx > count * 0.65) {
          const recentLegs = candidateLegs.filter(
            (l) =>
              l.bars >= 10 &&
              count - 1 - l.endIdx <= count * 0.55 &&
              l.logMove >= maxLogMove * 0.45
          );
          if (recentLegs.length > 0) {
            chosen = recentLegs[recentLegs.length - 1];
          }
        }

        // Also check if the full global [Bottom -> Peak] or [Peak -> Bottom] span forms a clean unified
        // macro channel larger than a single sub-leg, without regressing to an older completed peak.
        const macroStart = Math.min(globalMaxIdx, globalMinIdx);
        let macroEnd = Math.max(globalMaxIdx, globalMinIdx);
        let macroMove = Math.abs(closes[macroEnd] - closes[macroStart]);
        let macroLogMove =
          closes[macroEnd] > 0 && closes[macroStart] > 0
            ? Math.abs(Math.log(closes[macroEnd] / closes[macroStart]))
            : 0;
        const macroDir: ChannelDirection = globalMaxIdx < globalMinIdx ? 'BEARISH' : 'BULLISH';

        // Scale-invariant climax trim on Bullish/Bearish macro spans so post-climax chop doesn't dilute the Peak/Bottom
        if (
          macroDir === 'BULLISH' &&
          globalMaxHighIdx >= macroStart + 20 &&
          ((globalMaxHighIdx < macroEnd - 15 &&
            source[globalMaxHighIdx].high >
              source[macroEnd].high + Math.max(macroMove * 0.02, source[macroEnd].high * 0.0005)) ||
            (globalMaxHighIdx > macroEnd &&
              source[globalMaxHighIdx].high >
                source[macroEnd].high + Math.max(macroMove * 0.01, source[macroEnd].high * 0.0003)))
        ) {
          const climaxFit = this.fitChannelOnRange(
            source,
            candles,
            macroStart,
            globalMaxHighIdx,
            'PREVIOUS',
            'BULLISH'
          );
          if (
            climaxFit &&
            climaxFit.quality !== 'REJECTED' &&
            climaxFit.lowerEndPrice > 0 &&
            climaxFit.widthPrice <= macroMove * 0.85 &&
            climaxFit.containmentRatio >= 0.72
          ) {
            macroEnd = globalMaxHighIdx;
            macroMove = Math.abs(closes[macroEnd] - closes[macroStart]);
            macroLogMove =
              closes[macroEnd] > 0 && closes[macroStart] > 0
                ? Math.abs(Math.log(closes[macroEnd] / closes[macroStart]))
                : 0;
          }
        } else if (
          macroDir === 'BEARISH' &&
          globalMinLowIdx >= macroStart + 20 &&
          ((globalMinLowIdx < macroEnd - 15 &&
            source[globalMinLowIdx].low <
              source[macroEnd].low - Math.max(macroMove * 0.02, source[macroEnd].low * 0.0005)) ||
            (globalMinLowIdx > macroEnd &&
              source[globalMinLowIdx].low <
                source[macroEnd].low - Math.max(macroMove * 0.01, source[macroEnd].low * 0.0003)))
        ) {
          const climaxFit = this.fitChannelOnRange(
            source,
            candles,
            macroStart,
            globalMinLowIdx,
            'PREVIOUS',
            'BEARISH'
          );
          if (
            climaxFit &&
            climaxFit.quality !== 'REJECTED' &&
            climaxFit.lowerEndPrice > 0 &&
            climaxFit.widthPrice <= macroMove * 0.85 &&
            climaxFit.containmentRatio >= 0.72
          ) {
            macroEnd = globalMinLowIdx;
            macroMove = Math.abs(closes[macroEnd] - closes[macroStart]);
            macroLogMove =
              closes[macroEnd] > 0 && closes[macroStart] > 0
                ? Math.abs(Math.log(closes[macroEnd] / closes[macroStart]))
                : 0;
          }
        }

        if (
          macroEnd - macroStart >= 24 &&
          macroEnd >= chosen.endIdx &&
          count - 1 - macroEnd <= count * 0.6 &&
          (macroLogMove >= chosen.logMove * 1.05 ||
            (macroEnd > chosen.endIdx && macroLogMove >= chosen.logMove * 0.92)) &&
          (chosen.startIdx !== macroStart || chosen.endIdx !== macroEnd)
        ) {
          const macroFit = this.fitChannelOnRange(
            source,
            candles,
            macroStart,
            macroEnd,
            'PREVIOUS',
            macroDir
          );
          if (
            macroFit &&
            macroFit.quality !== 'REJECTED' &&
            macroFit.lowerEndPrice > 0 &&
            macroFit.upperEndPrice > 0 &&
            macroFit.widthPrice <= macroMove * 0.85 &&
            macroFit.containmentRatio >= 0.76
          ) {
            chosen = {
              startIdx: macroStart,
              endIdx: macroEnd,
              move: macroMove,
              logMove: macroLogMove,
              bars: macroEnd - macroStart,
              dir: macroDir,
            };
          }
        }

        if (chosen.dir === 'BULLISH') {
          let legMaxHighIdx = chosen.endIdx;
          for (let i = chosen.startIdx; i <= chosen.endIdx; i++) {
            if (source[i].high >= source[legMaxHighIdx].high) legMaxHighIdx = i;
          }
          const trimTargetIdx =
            globalMaxHighIdx >= chosen.startIdx + 20 && globalMaxHighIdx < chosen.endIdx - 15
              ? globalMaxHighIdx
              : legMaxHighIdx;
          if (
            trimTargetIdx >= chosen.startIdx + 20 &&
            trimTargetIdx < chosen.endIdx - 15 &&
            source[trimTargetIdx].high >
              source[chosen.endIdx].high +
                Math.max(chosen.move * 0.02, source[chosen.endIdx].high * 0.0005)
          ) {
            const trimFit = this.fitChannelOnRange(
              source,
              candles,
              chosen.startIdx,
              trimTargetIdx,
              'PREVIOUS',
              'BULLISH'
            );
            if (
              trimFit &&
              trimFit.quality !== 'REJECTED' &&
              trimFit.lowerEndPrice > 0 &&
              trimFit.widthPrice <= chosen.move * 0.85 &&
              trimFit.containmentRatio >= 0.72
            ) {
              chosen = {
                startIdx: chosen.startIdx,
                endIdx: trimTargetIdx,
                move: Math.abs(closes[trimTargetIdx] - closes[chosen.startIdx]),
                logMove:
                  closes[trimTargetIdx] > 0 && closes[chosen.startIdx] > 0
                    ? Math.abs(Math.log(closes[trimTargetIdx] / closes[chosen.startIdx]))
                    : chosen.logMove,
                bars: trimTargetIdx - chosen.startIdx,
                dir: 'BULLISH',
              };
            }
          }
        } else if (chosen.dir === 'BEARISH') {
          let legMinLowIdx = chosen.endIdx;
          for (let i = chosen.startIdx; i <= chosen.endIdx; i++) {
            if (source[i].low <= source[legMinLowIdx].low) legMinLowIdx = i;
          }
          const trimTargetIdx =
            globalMinLowIdx >= chosen.startIdx + 20 && globalMinLowIdx < chosen.endIdx - 15
              ? globalMinLowIdx
              : legMinLowIdx;
          if (
            trimTargetIdx >= chosen.startIdx + 20 &&
            trimTargetIdx < chosen.endIdx - 15 &&
            source[trimTargetIdx].low <
              source[chosen.endIdx].low -
                Math.max(chosen.move * 0.02, source[chosen.endIdx].low * 0.0005)
          ) {
            const trimFit = this.fitChannelOnRange(
              source,
              candles,
              chosen.startIdx,
              trimTargetIdx,
              'PREVIOUS',
              'BEARISH'
            );
            if (
              trimFit &&
              trimFit.quality !== 'REJECTED' &&
              trimFit.lowerEndPrice > 0 &&
              trimFit.widthPrice <= chosen.move * 0.85 &&
              trimFit.containmentRatio >= 0.72
            ) {
              chosen = {
                startIdx: chosen.startIdx,
                endIdx: trimTargetIdx,
                move: Math.abs(closes[trimTargetIdx] - closes[chosen.startIdx]),
                logMove:
                  closes[trimTargetIdx] > 0 && closes[chosen.startIdx] > 0
                    ? Math.abs(Math.log(closes[trimTargetIdx] / closes[chosen.startIdx]))
                    : chosen.logMove,
                bars: trimTargetIdx - chosen.startIdx,
                dir: 'BEARISH',
              };
            }
          }
        }

        // For parabolic vertical pumps/crashes after a long flat sideways top/base where pre-launch
        // consolidation prevents any clean channel fit, trim only the flat prefix up to inflection
        // while keeping full Fibonacci bounds across [chosen.startIdx .. chosen.endIdx].
        if (
          (chosen.dir === 'BULLISH' || chosen.dir === 'BEARISH') &&
          chosen.bars >= 40 &&
          chosen.logMove >= 0.7
        ) {
          const isBullChosen = chosen.dir === 'BULLISH';
          const baseFit = this.fitChannelOnRange(
            source,
            candles,
            chosen.startIdx,
            chosen.endIdx,
            'PREVIOUS',
            chosen.dir
          );
          if (!baseFit || baseFit.quality === 'REJECTED' || baseFit.containmentRatio < 0.7 || baseFit.lowerEndPrice <= 0) {
            const startClose = closes[chosen.startIdx];
            const launchCutoff = isBullChosen
              ? startClose * Math.exp(chosen.logMove * 0.14)
              : startClose * Math.exp(-chosen.logMove * 0.14);
            let launchIdx = chosen.startIdx;
            for (let i = chosen.startIdx + 1; i <= chosen.endIdx - 14; i++) {
              if (isBullChosen ? closes[i] >= launchCutoff : closes[i] <= launchCutoff) {
                launchIdx = Math.max(chosen.startIdx, i - 4);
                break;
              }
            }
            if (launchIdx - chosen.startIdx >= Math.floor(chosen.bars * 0.25) && chosen.endIdx - launchIdx >= 14) {
              const trimmedLaunchFit = this.fitChannelOnRange(
                source,
                candles,
                launchIdx,
                chosen.endIdx,
                'PREVIOUS',
                chosen.dir,
                { startIdx: chosen.startIdx, endIdx: chosen.endIdx }
              );
              if (
                trimmedLaunchFit &&
                trimmedLaunchFit.lowerEndPrice > 0 &&
                trimmedLaunchFit.containmentRatio >= (baseFit?.containmentRatio ?? 0) + 0.08
              ) {
                chosen = {
                  startIdx: launchIdx,
                  endIdx: chosen.endIdx,
                  move: Math.abs(closes[chosen.endIdx] - closes[launchIdx]),
                  logMove: chosen.logMove,
                  bars: chosen.endIdx - launchIdx,
                  dir: chosen.dir,
                };
              }
            }
          }
        }

        prevStart = chosen.startIdx;
        prevEnd = chosen.endIdx;
        prevDir = chosen.dir;
        formingStart = chosen.endIdx;
        if (count - 1 - formingStart >= 9) {
          let fHigh = -Infinity;
          let fLow = Infinity;
          for (let i = formingStart; i < count; i++) {
            if (source[i].high > fHigh) fHigh = source[i].high;
            if (source[i].low < fLow) fLow = source[i].low;
          }
          const fSpan = Math.max(fHigh - fLow, Math.abs(closes[formingStart]) * 0.001);
          const netFormMove = closes[count - 1] - closes[formingStart];
          const moveVsSpan = Math.abs(netFormMove) / fSpan;
          if (moveVsSpan >= 0.16) {
            formingDir = netFormMove >= 0 ? 'BULLISH' : 'BEARISH';
          } else if (prevDir === 'BULLISH' && closes[count - 1] < closes[formingStart] - chosen.move * 0.08) {
            formingDir = 'BEARISH';
          } else if (prevDir === 'BEARISH' && closes[count - 1] > closes[formingStart] + chosen.move * 0.08) {
            formingDir = 'BULLISH';
          } else {
            formingDir = undefined;
          }
        } else {
          formingDir = undefined;
        }
      }
    } else {
      if (globalMaxIdx < globalMinIdx) {
        prevStart = globalMaxIdx;
        prevEnd = globalMinIdx;
        prevDir = 'BEARISH';
        formingStart = globalMinIdx;
      } else {
        prevStart = globalMinIdx;
        prevEnd = globalMaxIdx;
        prevDir = 'BULLISH';
        formingStart = globalMaxIdx;
      }
    }

    if (prevEnd - prevStart < 10) {
      prevStart = Math.max(0, prevEnd - Math.min(60, Math.floor(count * 0.45)));
    }

    const previousChannel = this.fitChannelOnRange(
      source,
      candles,
      prevStart,
      prevEnd,
      'PREVIOUS',
      prevDir,
      { startIdx: prevStart, endIdx: prevEnd }
    );

    // If price ranged/chopped after Main climax and then suddenly broke past Main 23.61% in a steep impulse,
    // lock Forming Fib to the pre-break choppy consolidation box (including the climax/golden origin)
    // so sudden vertical drops/spikes never drag Forming 23.61% away from the true entry trigger.
    let formingEnd = count - 1;
    let formingFibBounds:
      | { startIdx: number; endIdx: number; strictStart?: boolean; strictEnd?: boolean }
      | undefined;

    if (previousChannel && count - 1 - formingStart >= 15) {
      const prevSpan = previousChannel.channelSwingHigh - previousChannel.channelSwingLow;
      if (prevSpan > 0) {
        const isBullPrev = previousChannel.direction === 'BULLISH';
        const isBearPrev = previousChannel.direction === 'BEARISH';
        if (isBullPrev || isBearPrev) {
          const main2361 = isBullPrev
            ? previousChannel.channelSwingHigh - 0.2361 * prevSpan
            : previousChannel.channelSwingLow + 0.2361 * prevSpan;

          const brokeBeyondMain =
            (isBullPrev && closes[count - 1] < main2361) ||
            (isBearPrev && closes[count - 1] > main2361);

          if (brokeBeyondMain) {
            let breakStart = count - 1;
            while (
              breakStart > formingStart &&
              (isBullPrev ? closes[breakStart - 1] < main2361 : closes[breakStart - 1] > main2361)
            ) {
              breakStart--;
            }

            const preBreakEnd = breakStart - 1;
            const preBreakBars = preBreakEnd - formingStart + 1;
            const postBreakBars = count - breakStart;

            if (
              preBreakBars >= 18 &&
              postBreakBars >= 1 &&
              postBreakBars <= Math.min(48, Math.floor(preBreakBars * 0.4))
            ) {
              const lookbackStart = Math.max(prevStart + 5, formingStart - 6);
              let preHigh = -Infinity;
              let preLow = Infinity;
              for (let i = lookbackStart; i <= preBreakEnd; i++) {
                if (source[i].high > preHigh) preHigh = source[i].high;
                if (source[i].low < preLow) preLow = source[i].low;
              }
              const preSpan = preHigh - preLow;

              let postExtreme = isBullPrev ? Infinity : -Infinity;
              for (let i = breakStart; i < count; i++) {
                if (isBullPrev && source[i].low < postExtreme) postExtreme = source[i].low;
                if (isBearPrev && source[i].high > postExtreme) postExtreme = source[i].high;
              }

              const preBreakFit = this.fitChannelOnRange(
                source,
                candles,
                formingStart,
                preBreakEnd,
                'FORMING',
                undefined,
                { startIdx: formingStart, endIdx: preBreakEnd, strictEnd: true }
              );

              const suddenImpulseExtended = isBullPrev
                ? postExtreme < preLow - preSpan * 0.15 ||
                  (preBreakFit?.direction === 'SIDEWAYS' && postExtreme < preLow)
                : postExtreme > preHigh + preSpan * 0.15 ||
                  (preBreakFit?.direction === 'SIDEWAYS' && postExtreme > preHigh);

              if (preSpan > 0 && preBreakFit && suddenImpulseExtended) {
                formingEnd = preBreakEnd;
                formingDir = preBreakFit.direction;
                formingFibBounds = {
                  startIdx: formingStart,
                  endIdx: preBreakEnd,
                  strictEnd: true,
                };
              }
            }
          }
        }
      }
    }

    const formingChannel =
      formingEnd - formingStart >= 9
        ? this.fitChannelOnRange(
            source,
            candles,
            formingStart,
            formingEnd,
            'FORMING',
            formingDir,
            formingFibBounds
          )
        : null;

    const lastPivotIdx = pivots.length >= 2 ? pivots[pivots.length - 2].idx : formingStart;
    const minorStart = Math.max(
      formingStart,
      Math.min(lastPivotIdx, count - Math.min(28, Math.max(12, Math.floor(count * 0.12))))
    );
    const minorChannel =
      count - 1 - minorStart >= 10
        ? this.fitChannelOnRange(source, candles, minorStart, count - 1, 'MINOR')
        : null;

    return {
      mainChannel: previousChannel,
      secondaryChannel: formingChannel,
      minorChannel,
    };
  }
}

