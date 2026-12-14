import type {
  Candle,
  ChannelDirection,
  ChannelQuality,
  ChannelTier,
  ChannelTouchPoint,
  DetectedChannel,
} from '../types/market';

interface SwingPivot {
  idx: number;
  price: number;
  type: 'H' | 'L';
}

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
 * Finds structural ZigZag swing pivots strictly on candle closes.
 */
function findClosePivots(candles: Candle[], pctThreshold: number): SwingPivot[] {
  if (candles.length < 10) return [];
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
    if (dir === 0) {
      if (p > extHigh) {
        extHigh = p;
        extHighIdx = i;
      }
      if (p < extLow) {
        extLow = p;
        extLowIdx = i;
      }
      if (p >= extLow * (1 + pctThreshold) && extLowIdx < i) {
        pivots.push({ idx: extLowIdx, price: extLow, type: 'L' });
        dir = 1;
        extIdx = i;
        extPrice = p;
      } else if (p <= extHigh * (1 - pctThreshold) && extHighIdx < i) {
        pivots.push({ idx: extHighIdx, price: extHigh, type: 'H' });
        dir = -1;
        extIdx = i;
        extPrice = p;
      }
    } else if (dir === 1) {
      if (p > extPrice) {
        extIdx = i;
        extPrice = p;
      } else if (p <= extPrice * (1 - pctThreshold)) {
        pivots.push({ idx: extIdx, price: extPrice, type: 'H' });
        dir = -1;
        extIdx = i;
        extPrice = p;
      }
    } else {
      if (p < extPrice) {
        extIdx = i;
        extPrice = p;
      } else if (p >= extPrice * (1 + pctThreshold)) {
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

    const endToEndSlope = (closes[closes.length - 1] - closes[0]) / Math.max(1, closes.length - 1);
    const qSpan = Math.max(4, Math.floor(closes.length * 0.12));
    const earlyMean = closes.slice(0, qSpan).reduce((a, b) => a + b, 0) / qSpan;
    const lateMean = closes.slice(-qSpan).reduce((a, b) => a + b, 0) / qSpan;
    const quartileSlope = (lateMean - earlyMean) / Math.max(1, closes.length - qSpan);

    const candidateSlopes = Array.from(
      new Set([
        linearRegressionSlope(closes),
        theilSenSlope(closes),
        endToEndSlope,
        quartileSlope,
      ])
    ).filter((s) => Number.isFinite(s));

    let bestResult: {
      slope: number;
      bUpper: number;
      bLower: number;
      upperTouches: ChannelTouchPoint[];
      lowerTouches: ChannelTouchPoint[];
      containmentRatio: number;
      score: number;
    } | null = null;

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
        if (width <= meanClose * 0.0004) continue;

        const tol = Math.max(width * 0.1, meanClose * 0.0008);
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
                index: clampedStart + i,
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
                index: clampedStart + i,
              });
              lastLowerIdx = i;
            }
          }
        }

        const containmentRatio = contained / closes.length;
        const totalTouches = upperTouches.length + lowerTouches.length;
        const balanceBonus = upperTouches.length >= 1 && lowerTouches.length >= 1 ? 3 : -3;
        const widthPct = (width / meanClose) * 100;
        const widthEfficiency = widthPct > 0 ? Math.min(4.5, 9 / Math.max(widthPct, 0.4)) : 0;

        const upperAtEnd = slope * (closes.length - 1) + bUpper;
        const lowerAtEnd = slope * (closes.length - 1) + bLower;
        const topExcess = Math.max(0, Math.max(bUpper, upperAtEnd) - sliceHigh);
        const botExcess = Math.max(0, sliceLow - Math.min(bLower, lowerAtEnd));
        const overshootPenalty = ((topExcess + botExcess) / Math.max(width, meanClose * 0.001)) * 12;

        const score =
          Math.min(18, totalTouches * 1.1) +
          containmentRatio * 14 +
          balanceBonus +
          widthEfficiency -
          overshootPenalty;

        if (!bestResult || score > bestResult.score) {
          bestResult = {
            slope,
            bUpper,
            bLower,
            upperTouches,
            lowerTouches,
            containmentRatio,
            score,
          };
        }
      }
    }

    if (!bestResult && forcedDirection) {
      return this.fitChannelOnRange(source, allCandles, clampedStart, clampedEnd, tier, undefined, fibBounds);
    }
    if (!bestResult) return null;

    const { slope, bUpper, bLower, upperTouches, lowerTouches, containmentRatio } = bestResult;
    const projectedEndIndex = allCandles.length - 1;
    const projectedSpan = Math.max(1, projectedEndIndex - clampedStart);

    const upperStartPrice = bUpper;
    const lowerStartPrice = bLower;
    const upperEndPrice = slope * projectedSpan + bUpper;
    const lowerEndPrice = slope * projectedSpan + bLower;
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
    const slopeVsWidth = netSlopeMove / Math.max(widthPrice, meanClose * 0.0005);
    let direction: ChannelDirection = forcedDirection ?? 'SIDEWAYS';
    if (!forcedDirection) {
      if (slopeVsWidth > 0.35) direction = 'BULLISH';
      else if (slopeVsWidth < -0.35) direction = 'BEARISH';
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
      startIndex: clampedStart,
      endIndex: clampedEnd,
      projectedEndIndex,
      startTime: slice[0].time,
      endTime: slice[slice.length - 1].time,
      projectedEndTime: allCandles[projectedEndIndex].time,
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
   *    the largest Peak-to-Bottom leg AND begins turning back (>= 10% counter-move).
   * 3. Everything after the Old Main Channel is exposed separately in `secondaryChannel`
   *    (Forming / Broken counter-channel) and `minorChannel`.
   */
  static detectAllChannels(candles: Candle[]): {
    mainChannel: DetectedChannel | null; // Old Main Channel (Peak -> Bottom anchor)
    secondaryChannel: DetectedChannel | null; // Current Forming / Counter Channel
    minorChannel: DetectedChannel | null;
  } {
    const closed = candles.filter((c) => c.isClosed);
    const source = closed.length >= 20 ? closed : candles;
    const count = source.length;
    if (count < 20) {
      return { mainChannel: null, secondaryChannel: null, minorChannel: null };
    }

    const closes = source.map((c) => c.close);
    const minC = Math.min(...closes);
    const maxC = Math.max(...closes);
    const rangePct = minC > 0 ? (maxC - minC) / minC : 0.02;

    // Locate global Peak and Bottom on candle closes + true high/low extremes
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

    // Find structural pivots favoring major Peak-to-Bottom directional legs
    let pivots: SwingPivot[] = [];
    for (const mult of [0.22, 0.16, 0.1, 0.05]) {
      const thresh = Math.max(0.003, rangePct * mult);
      const found = findClosePivots(source, thresh);
      if (found.length >= 3 || (found.length >= 2 && found[1].idx - found[0].idx >= 15)) {
        pivots = found;
        break;
      }
    }

    let prevStart = 0;
    let prevEnd = count - 1;
    let prevDir: ChannelDirection | undefined;
    let formingStart = Math.max(0, count - 30);
    let formingDir: ChannelDirection | undefined;

    if (pivots.length >= 2) {
      interface PivotLeg {
        startIdx: number;
        endIdx: number;
        move: number;
        bars: number;
        dir: ChannelDirection;
      }

      const candidateLegs: PivotLeg[] = [];
      for (let i = 0; i < pivots.length - 1; i++) {
        const a = pivots[i];
        const b = pivots[i + 1];
        const move = Math.abs(b.price - a.price);
        const bars = Math.max(1, b.idx - a.idx);
        const dir: ChannelDirection = a.type === 'H' && b.type === 'L' ? 'BEARISH' : 'BULLISH';

        const isLastLeg = i === pivots.length - 2;
        if (!isLastLeg) {
          candidateLegs.push({ startIdx: a.idx, endIdx: b.idx, move, bars, dir });
        } else {
          // Only treat the most recent pivot leg as completed if price already counter-bounced cleanly
          const barsAfter = count - 1 - b.idx;
          const bounceAfter =
            b.type === 'L' ? closes[count - 1] - b.price : b.price - closes[count - 1];
          const bounceRatio = move > 0 ? bounceAfter / move : 0;
          const priorMax = candidateLegs.reduce((m, l) => Math.max(m, l.move), 0);
          const eclipsesPrior = priorMax > 0 && move / priorMax >= 0.72;

          if (
            pivots.length === 2 ||
            (barsAfter >= 8 && bounceRatio >= 0.12) ||
            (eclipsesPrior && barsAfter >= 3 && bounceRatio >= 0.1)
          ) {
            candidateLegs.push({ startIdx: a.idx, endIdx: b.idx, move, bars, dir });
          }
        }
      }

      if (candidateLegs.length > 0) {
        const maxMove = Math.max(...candidateLegs.map((l) => l.move));
        // Always keep the most recent major Peak-to-Bottom leg (>= 72% of the largest leg in history)
        // so smaller broken recovery bounces never erase the Old Main Channel!
        const majorLegs = candidateLegs.filter((l) => l.move >= maxMove * 0.72 && l.bars >= 10);
        let chosen =
          majorLegs[majorLegs.length - 1] ??
          candidateLegs.reduce((best, cur) => (cur.move > best.move ? cur : best), candidateLegs[0]);

        // Also check if the full global [Bottom -> Peak] or [Peak -> Bottom] span forms a clean unified
        // macro channel (e.g. 15m Bottom->Peak across intermediate pauses) larger than a single sub-leg.
        const macroStart = Math.min(globalMaxIdx, globalMinIdx);
        let macroEnd = Math.max(globalMaxIdx, globalMinIdx);
        let macroMove = Math.abs(closes[macroEnd] - closes[macroStart]);
        const macroDir: ChannelDirection = globalMaxIdx < globalMinIdx ? 'BEARISH' : 'BULLISH';

        // For Bullish Main channels, prevent post-peak sideways chop from dragging macroEnd past the true peak high
        if (
          macroDir === 'BULLISH' &&
          globalMaxHighIdx >= macroStart + 20 &&
          ((globalMaxHighIdx < macroEnd - 15 &&
            source[globalMaxHighIdx].high > source[macroEnd].high * 1.02) ||
            (globalMaxHighIdx > macroEnd &&
              source[globalMaxHighIdx].high > source[macroEnd].high * 1.01))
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
            climaxFit.widthPrice <= macroMove * 0.85 &&
            climaxFit.containmentRatio >= 0.72
          ) {
            macroEnd = globalMaxHighIdx;
            macroMove = Math.abs(closes[macroEnd] - closes[macroStart]);
          }
        }

        if (
          macroEnd - macroStart >= 24 &&
          (macroMove >= chosen.move * 1.05 ||
            (macroEnd > chosen.endIdx && macroMove >= chosen.move * 0.92)) &&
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
            macroFit.widthPrice <= macroMove * 0.85 &&
            macroFit.containmentRatio >= 0.76
          ) {
            chosen = {
              startIdx: macroStart,
              endIdx: macroEnd,
              move: macroMove,
              bars: macroEnd - macroStart,
              dir: macroDir,
            };
          }
        }

        if (
          chosen.dir === 'BULLISH' &&
          globalMaxHighIdx >= chosen.startIdx + 20 &&
          globalMaxHighIdx < chosen.endIdx - 15 &&
          source[globalMaxHighIdx].high > source[chosen.endIdx].high * 1.02
        ) {
          const trimFit = this.fitChannelOnRange(
            source,
            candles,
            chosen.startIdx,
            globalMaxHighIdx,
            'PREVIOUS',
            'BULLISH'
          );
          if (
            trimFit &&
            trimFit.quality !== 'REJECTED' &&
            trimFit.widthPrice <= chosen.move * 0.85 &&
            trimFit.containmentRatio >= 0.72
          ) {
            chosen = {
              startIdx: chosen.startIdx,
              endIdx: globalMaxHighIdx,
              move: Math.abs(closes[globalMaxHighIdx] - closes[chosen.startIdx]),
              bars: globalMaxHighIdx - chosen.startIdx,
              dir: 'BULLISH',
            };
          }
        }

        prevStart = chosen.startIdx;
        prevEnd = chosen.endIdx;
        prevDir = chosen.dir;
        formingStart = chosen.endIdx;
        formingDir =
          closes[count - 1] > closes[formingStart]
            ? 'BULLISH'
            : closes[count - 1] < closes[formingStart]
            ? 'BEARISH'
            : 'SIDEWAYS';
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
