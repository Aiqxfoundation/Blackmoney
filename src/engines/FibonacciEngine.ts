import type {
  Candle,
  DetectedChannel,
  FibonacciLevel,
  FibonacciResult,
  FibOrientationMode,
} from '../types/market';
import { formatPrice } from '../utils/formatters.ts';

export const HARDCODED_STRATEGY_FIB_MODE: FibOrientationMode = 'USER_SPEC_6C';

const FIB_RATIOS: Array<{ ratio: number; label: string; role: string }> = [
  { ratio: 0, label: '0%', role: 'Previous Channel Extreme' },
  { ratio: 0.2361, label: '23.61%', role: 'Primary Decision Zone' },
  { ratio: 0.382, label: '38.2%', role: 'First Reversal Milestone' },
  { ratio: 0.5, label: '50%', role: 'Equilibrium (50%)' },
  { ratio: 0.618, label: '61.8%', role: 'Golden Zone (61.8%)' },
  { ratio: 1, label: '100%', role: 'Previous Channel Origin' },
];

export class FibonacciEngine {
  /**
   * Fits Fibonacci levels strictly from the PREVIOUS CHANNEL's Peak to Bottom:
   * - If Previous Channel is BEARISH: 100% at Peak (Top), 0% at Bottom, 23.61% = Bottom + 23.61% * (Peak - Bottom)
   * - If Previous Channel is BULLISH: 0% at Peak (Top), 100% at Bottom, 23.61% = Peak - 23.61% * (Peak - Bottom)
   * Also computes the clean 23.61% zone band (+/- 2.5% of channel range around 23.61%).
   */
  static calculate(
    previousChannel: DetectedChannel | null,
    candles: Candle[],
    _orientationMode: FibOrientationMode = HARDCODED_STRATEGY_FIB_MODE,
    forceZeroAtTop?: boolean
  ): FibonacciResult | null {
    if (!previousChannel) return null;

    const orientationMode = HARDCODED_STRATEGY_FIB_MODE;
    const topPrice = previousChannel.channelSwingHigh;
    const bottomPrice = previousChannel.channelSwingLow;
    const span = topPrice - bottomPrice;
    if (span <= 0) return null;

    const isBearish = previousChannel.direction === 'BEARISH';

    // Hardcoded BLACKMONEY Section 6.C & ProRealTime rule:
    // Bearish Channel: 100% at Peak (Top), 0% at Bottom.
    // Bullish Channel: 0% at Peak (Top), 100% at Bottom.
    // Optional forceZeroAtTop ensures Forming Fib inside Bullish-to-Bearish markets
    // always anchors 100% at Top and 0% at Final Bottom (reversed from Bearish-to-Bullish).
    const zeroAtTop = forceZeroAtTop !== undefined ? forceZeroAtTop : !isBearish;

    const levels: FibonacciLevel[] = FIB_RATIOS.map((spec) => {
      const price = zeroAtTop ? topPrice - spec.ratio * span : bottomPrice + spec.ratio * span;
      return {
        ratio: spec.ratio,
        label: spec.label,
        price,
        role: spec.role,
      };
    });

    const fib0 = levels[0].price;
    const fib2361 = levels[1].price;
    const fib382 = levels[2].price;
    const fib500 = levels[3].price;
    const fib618 = levels[4].price;
    const fib100 = levels[5].price;

    // 23.61% decision zone band (clean tolerance band around 23.61% proportional to swing range)
    const zoneHalfBand = span * 0.025;
    const fib2361ZoneLow = fib2361 - zoneHalfBand;
    const fib2361ZoneHigh = fib2361 + zoneHalfBand;

    const closed = candles.filter((c) => c.isClosed);
    const latestPrice = candles[candles.length - 1]?.close ?? 0;
    const in2361Zone = latestPrice >= fib2361ZoneLow && latestPrice <= fib2361ZoneHigh;

    let crossed2361Upward = false;
    let crossed2361Downward = false;
    let crossCandleTime: number | null = null;

    // Scan from the end of the previous channel up to latest closed candle to see active 23.61% cross
    const closedEndIdx = closed.findIndex((c) => c.time >= previousChannel.endTime);
    const scanStart = Math.max(1, closedEndIdx >= 0 ? closedEndIdx : previousChannel.endIndex);
    for (let i = scanStart; i < closed.length; i++) {
      const prevClose = closed[i - 1].close;
      const currClose = closed[i].close;
      if (prevClose < fib2361 && currClose >= fib2361) {
        crossed2361Upward = true;
        crossed2361Downward = false;
        crossCandleTime = closed[i].time;
      } else if (prevClose > fib2361 && currClose <= fib2361) {
        crossed2361Downward = true;
        crossed2361Upward = false;
        crossCandleTime = closed[i].time;
      }
    }

    const conventionDiscrepancyNote = !zeroAtTop
      ? `Channel is ${previousChannel.direction} (Peak $${formatPrice(topPrice)} -> Bottom $${formatPrice(
          bottomPrice
        )}). Fibonacci spans Peak (100%) to Bottom (0%), placing the 23.61% decision zone at $${formatPrice(
          fib2361
        )}.`
      : `Channel is ${previousChannel.direction} (Bottom $${formatPrice(bottomPrice)} -> Peak $${formatPrice(
          topPrice
        )}). Fibonacci spans Peak (0%) to Bottom (100%), placing the 23.61% decision zone at $${formatPrice(
          fib2361
        )}.`;

    return {
      sourceChannelTier: previousChannel.tier,
      channelDirection: previousChannel.direction,
      orientationUsed: orientationMode,
      topPrice,
      bottomPrice,
      levels,
      fib2361,
      fib2361ZoneLow,
      fib2361ZoneHigh,
      fib382,
      fib500,
      fib618,
      fib100,
      fib0,
      crossed2361Upward,
      crossed2361Downward,
      in2361Zone,
      crossCandleTime,
      conventionDiscrepancyNote,
    };
  }

  /**
   * 1D / 4H Long-Term Forming Channel Extra Fibonacci:
   * Places an extra High -> Low Fibonacci anchored from the most recent touch on the
   * forming upper channel bar (for BEARISH_LEG) down to the subsequent swing low
   * (or symmetric bottom touch -> subsequent swing high for BULLISH_LEG),
   * defining the active 23.61% reclaim/short threshold much closer to live price action.
   */
  static calculateFormingTouchLeg(
    formingChannel: DetectedChannel | null,
    candles: Candle[],
    legMode: 'BEARISH_LEG' | 'BULLISH_LEG'
  ): FibonacciResult | null {
    if (!formingChannel || candles.length < 12) return null;

    const closed = candles.filter((c) => c.isClosed);
    const source = closed.length >= 20 ? closed : candles;
    const n = source.length;
    const matchedStart = source.findIndex((c) => c.time >= formingChannel.startTime);
    const startIdx = Math.max(
      0,
      Math.min(n - 5, matchedStart >= 0 ? matchedStart : formingChannel.startIndex)
    );
    const width = Math.max(formingChannel.widthPrice, source[n - 1].close * 0.005);

    let topPrice = formingChannel.channelSwingHigh;
    let bottomPrice = formingChannel.channelSwingLow;
    let anchorHighTime = formingChannel.startTime;
    let anchorLowTime = formingChannel.projectedEndTime;

    if (legMode === 'BEARISH_LEG') {
      const upperAt = (idx: number) =>
        formingChannel.upperStartPrice + formingChannel.slopePerBar * (idx - startIdx);

      const clusterLookBack = Math.max(10, Math.min(48, Math.round((n - startIdx) * 0.025)));
      const clusterLookFwd = Math.max(4, Math.min(18, Math.round((n - startIdx) * 0.01)));

      const findTouchCluster = (tolMult: number, minIdx: number): number | null => {
        for (let i = n - 4; i >= minIdx; i--) {
          const u = upperAt(i);
          const tol = Math.max(width * tolMult, Math.abs(u) * 0.008);
          const hitUpper =
            source[i].high >= u - tol ||
            formingChannel.upperTouches.some((tp) => tp.index === i);
          if (!hitUpper) continue;

          // Expand around this touch to capture the actual local top touch high
          const winStart = Math.max(startIdx, i - clusterLookBack);
          const winEnd = Math.min(n - 3, i + clusterLookFwd);
          let peakIdx = i;
          let peakHigh = source[i].high;
          for (let k = winStart; k <= winEnd; k++) {
            const uk = upperAt(k);
            if (source[k].high >= peakHigh && source[k].high >= uk - tol * 1.35) {
              peakHigh = source[k].high;
              peakIdx = k;
            }
          }

          let subLow = Infinity;
          for (let j = peakIdx + 1; j < n; j++) {
            if (source[j].low < subLow) subLow = source[j].low;
          }
          if (candles[candles.length - 1].low < subLow) {
            subLow = candles[candles.length - 1].low;
          }

          const minBearSwing = Math.min(
            subLow * 0.04,
            Math.max(subLow * 0.006, formingChannel.widthPrice * 0.18)
          );
          if (n - 1 - peakIdx >= 3 && peakHigh - subLow >= minBearSwing) {
            return peakIdx;
          }
        }
        return null;
      };

      // Prefer a real recent upper-band touch inside the channel before widening tolerance
      const minInteriorIdx = Math.min(n - 5, startIdx + Math.max(4, Math.round((n - startIdx) * 0.02)));
      const foundTouchIdx =
        findTouchCluster(0.08, minInteriorIdx) ??
        findTouchCluster(0.15, minInteriorIdx) ??
        findTouchCluster(0.24, startIdx);

      let highIdx = foundTouchIdx ?? startIdx;
      if (foundTouchIdx === null) {
        let bestH = -Infinity;
        for (let i = startIdx; i < Math.max(startIdx + 1, n - 4); i++) {
          if (source[i].high >= bestH) {
            bestH = source[i].high;
            highIdx = i;
          }
        }
      }

      let lowIdx = Math.min(n - 1, highIdx + 1);
      let minLow = source[lowIdx].low;
      for (let j = highIdx + 1; j < n; j++) {
        if (source[j].low <= minLow) {
          minLow = source[j].low;
          lowIdx = j;
        }
      }
      const liveCandle = candles[candles.length - 1];
      const liveIsLower = liveCandle.low < minLow;

      topPrice = source[highIdx].high;
      bottomPrice = liveIsLower ? liveCandle.low : minLow;
      anchorHighTime = source[highIdx].time;
      anchorLowTime = liveIsLower ? liveCandle.time : source[lowIdx].time;
    } else {
      const lowerAt = (idx: number) =>
        formingChannel.lowerStartPrice + formingChannel.slopePerBar * (idx - startIdx);

      const clusterLookBack = Math.max(10, Math.min(48, Math.round((n - startIdx) * 0.025)));
      const clusterLookFwd = Math.max(4, Math.min(18, Math.round((n - startIdx) * 0.01)));

      const findBottomCluster = (tolMult: number, minIdx: number): number | null => {
        for (let i = n - 4; i >= minIdx; i--) {
          const l = lowerAt(i);
          const tol = Math.max(width * tolMult, Math.abs(l) * 0.008);
          const hitLower =
            source[i].low <= l + tol ||
            formingChannel.lowerTouches.some((tp) => tp.index === i);
          if (!hitLower) continue;

          const winStart = Math.max(startIdx, i - clusterLookBack);
          const winEnd = Math.min(n - 3, i + clusterLookFwd);
          let troughIdx = i;
          let troughLow = source[i].low;
          for (let k = winStart; k <= winEnd; k++) {
            const lk = lowerAt(k);
            if (source[k].low <= troughLow && source[k].low <= lk + tol * 1.35) {
              troughLow = source[k].low;
              troughIdx = k;
            }
          }

          let subHigh = -Infinity;
          for (let j = troughIdx + 1; j < n; j++) {
            if (source[j].high > subHigh) subHigh = source[j].high;
          }
          if (candles[candles.length - 1].high > subHigh) {
            subHigh = candles[candles.length - 1].high;
          }

          const minBullSwing = Math.min(
            troughLow * 0.04,
            Math.max(troughLow * 0.006, formingChannel.widthPrice * 0.18)
          );
          if (n - 1 - troughIdx >= 3 && subHigh - troughLow >= minBullSwing) {
            return troughIdx;
          }
        }
        return null;
      };

      const minInteriorIdx = Math.min(n - 5, startIdx + Math.max(4, Math.round((n - startIdx) * 0.02)));
      const foundTouchIdx =
        findBottomCluster(0.08, minInteriorIdx) ??
        findBottomCluster(0.15, minInteriorIdx) ??
        findBottomCluster(0.24, startIdx);

      let lowIdx = foundTouchIdx ?? startIdx;
      if (foundTouchIdx === null) {
        let bestL = Infinity;
        for (let i = startIdx; i < Math.max(startIdx + 1, n - 4); i++) {
          if (source[i].low <= bestL) {
            bestL = source[i].low;
            lowIdx = i;
          }
        }
      }

      let highIdx = Math.min(n - 1, lowIdx + 1);
      let maxHigh = source[highIdx].high;
      for (let j = lowIdx + 1; j < n; j++) {
        if (source[j].high >= maxHigh) {
          maxHigh = source[j].high;
          highIdx = j;
        }
      }
      const liveCandle = candles[candles.length - 1];
      const liveIsHigher = liveCandle.high > maxHigh;

      bottomPrice = source[lowIdx].low;
      topPrice = liveIsHigher ? liveCandle.high : maxHigh;
      anchorLowTime = source[lowIdx].time;
      anchorHighTime = liveIsHigher ? liveCandle.time : source[highIdx].time;
    }

    const span = topPrice - bottomPrice;
    if (!Number.isFinite(span) || span <= 0) return null;

    // BEARISH_LEG: 100% at Top Touch High, 0% at Swing Low -> 23.61% = Low + 23.61% * span
    // BULLISH_LEG: 0% at Swing High, 100% at Bottom Touch Low -> 23.61% = High - 23.61% * span
    const zeroAtTop = legMode === 'BULLISH_LEG';
    const levels: FibonacciLevel[] = FIB_RATIOS.map((spec) => {
      const price = zeroAtTop ? topPrice - spec.ratio * span : bottomPrice + spec.ratio * span;
      return {
        ratio: spec.ratio,
        label: spec.label,
        price,
        role: spec.role,
      };
    });

    const fib0 = levels[0].price;
    const fib2361 = levels[1].price;
    const fib382 = levels[2].price;
    const fib500 = levels[3].price;
    const fib618 = levels[4].price;
    const fib100 = levels[5].price;

    const zoneHalfBand = span * 0.025;
    const fib2361ZoneLow = fib2361 - zoneHalfBand;
    const fib2361ZoneHigh = fib2361 + zoneHalfBand;
    const latestPrice = candles[candles.length - 1]?.close ?? 0;
    const in2361Zone = latestPrice >= fib2361ZoneLow && latestPrice <= fib2361ZoneHigh;

    let crossed2361Upward = false;
    let crossed2361Downward = false;
    let crossCandleTime: number | null = null;
    const anchorStartTime = legMode === 'BEARISH_LEG' ? anchorHighTime : anchorLowTime;
    for (let i = 1; i < closed.length; i++) {
      if (closed[i].time < anchorStartTime) continue;
      const prevClose = closed[i - 1].close;
      const currClose = closed[i].close;
      if (prevClose < fib2361 && currClose >= fib2361) {
        crossed2361Upward = true;
        crossed2361Downward = false;
        crossCandleTime = closed[i].time;
      } else if (prevClose > fib2361 && currClose <= fib2361) {
        crossed2361Downward = true;
        crossed2361Upward = false;
        crossCandleTime = closed[i].time;
      }
    }

    return {
      sourceChannelTier: 'FORMING',
      channelDirection: legMode === 'BEARISH_LEG' ? 'BEARISH' : 'BULLISH',
      orientationUsed: HARDCODED_STRATEGY_FIB_MODE,
      topPrice,
      bottomPrice,
      levels,
      fib2361,
      fib2361ZoneLow,
      fib2361ZoneHigh,
      fib382,
      fib500,
      fib618,
      fib100,
      fib0,
      crossed2361Upward,
      crossed2361Downward,
      in2361Zone,
      crossCandleTime,
      conventionDiscrepancyNote:
        legMode === 'BEARISH_LEG'
          ? `1D/4H Forming Touch Fib: Top Touch $${formatPrice(topPrice)} -> Low $${formatPrice(
              bottomPrice
            )} puts 23.61% at $${formatPrice(fib2361)}.`
          : `1D/4H Forming Touch Fib: Bottom Touch $${formatPrice(bottomPrice)} -> High $${formatPrice(
              topPrice
            )} puts 23.61% at $${formatPrice(fib2361)}.`,
      anchorHighTime,
      anchorLowTime,
    };
  }
}
