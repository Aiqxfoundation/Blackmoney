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
    const scanStart = Math.max(1, previousChannel.endIndex);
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
}
