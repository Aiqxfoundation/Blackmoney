import type { DetectedChannel, ManualChannelInput } from '../types/market';

export interface ChannelComparisonReport {
  autoAvailable: boolean;
  upperEndDeltaPct: number | null;
  lowerEndDeltaPct: number | null;
  widthDeltaPct: number | null;
  overlapPct: number | null;
  directionMatch: boolean | null;
  manualDirection: 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
  verdict: string;
}

export class ChannelComparisonEngine {
  static compare(manual: ManualChannelInput, auto: DetectedChannel | null): ChannelComparisonReport {
    const manualMidStart = (manual.upperStartPrice + manual.lowerStartPrice) / 2;
    const manualMidEnd = (manual.upperEndPrice + manual.lowerEndPrice) / 2;
    const manualDeltaPct = manualMidStart > 0 ? ((manualMidEnd - manualMidStart) / manualMidStart) * 100 : 0;
    const manualDirection: 'BULLISH' | 'BEARISH' | 'SIDEWAYS' =
      manualDeltaPct > 0.6 ? 'BULLISH' : manualDeltaPct < -0.6 ? 'BEARISH' : 'SIDEWAYS';

    if (!auto) {
      return {
        autoAvailable: false,
        upperEndDeltaPct: null,
        lowerEndDeltaPct: null,
        widthDeltaPct: null,
        overlapPct: null,
        directionMatch: null,
        manualDirection,
        verdict: 'No automatically detected channel available to compare against.',
      };
    }

    const upperEndDeltaPct =
      manual.upperEndPrice > 0
        ? ((auto.upperEndPrice - manual.upperEndPrice) / manual.upperEndPrice) * 100
        : 0;
    const lowerEndDeltaPct =
      manual.lowerEndPrice > 0
        ? ((auto.lowerEndPrice - manual.lowerEndPrice) / manual.lowerEndPrice) * 100
        : 0;

    const manualWidth = Math.max(0.000001, manual.upperEndPrice - manual.lowerEndPrice);
    const widthDeltaPct = ((auto.widthPrice - manualWidth) / manualWidth) * 100;

    // Vertical price interval overlap at current end bar
    const overlapLow = Math.max(auto.lowerEndPrice, manual.lowerEndPrice);
    const overlapHigh = Math.min(auto.upperEndPrice, manual.upperEndPrice);
    const unionLow = Math.min(auto.lowerEndPrice, manual.lowerEndPrice);
    const unionHigh = Math.max(auto.upperEndPrice, manual.upperEndPrice);
    const unionSpan = Math.max(0.000001, unionHigh - unionLow);
    const overlapSpan = Math.max(0, overlapHigh - overlapLow);
    const overlapPct = (overlapSpan / unionSpan) * 100;

    const directionMatch = manualDirection === auto.direction;
    const verdict =
      overlapPct >= 75 && directionMatch
        ? `High structural alignment (${overlapPct.toFixed(1)}% overlap, ${auto.direction}).`
        : overlapPct >= 45
        ? `Partial overlap (${overlapPct.toFixed(1)}%); check anchor window or candle-close boundaries.`
        : `Divergent channel boundaries (${overlapPct.toFixed(1)}% overlap); verify touch points and timeframe horizon.`;

    return {
      autoAvailable: true,
      upperEndDeltaPct,
      lowerEndDeltaPct,
      widthDeltaPct,
      overlapPct,
      directionMatch,
      manualDirection,
      verdict,
    };
  }
}
