import type {
  Candle,
  DetectedChannel,
  FibonacciResult,
  VolumeAnalysisResult,
  XXXDetectionResult,
  XXXMarker,
  XXXStatus,
} from '../types/market';

export class XXXDetectionEngine {
  /**
   * Detects genuine XXX fake breakouts strictly distinguishing:
   * - Wick-only penetration (NOT XXX)
   * - Sustained breakout (NOT XXX)
   * - Candle close outside channel (or inner boundary) followed by candle close back inside (XXX Fake Breakout)
   */
  static detect(
    candles: Candle[],
    channel: DetectedChannel | null,
    fibonacci: FibonacciResult | null,
    volume: VolumeAnalysisResult
  ): XXXDetectionResult {
    if (!channel || candles.length < 10) {
      return {
        status: 'NOT_DETECTED',
        latestEvent: null,
        markers: [],
        has2361Confirmation: false,
        hasVolumeConfirmation: false,
        summary: 'No active channel structure for XXX fake breakout analysis.',
      };
    }

    const closed = candles.filter((c) => c.isClosed);
    const markers: XXXMarker[] = [];

    const startCandleIdx = candles.findIndex((c) => c.time >= channel.startTime);
    const baseIdx = startCandleIdx >= 0 ? startCandleIdx : channel.startIndex;

    const boundaryAt = (candleTime: number, idxFallback: number): { upper: number; lower: number } => {
      const candleIdx = candles.findIndex((c) => c.time === candleTime);
      const rel = (candleIdx >= 0 ? candleIdx : idxFallback) - baseIdx;
      return {
        upper: channel.upperStartPrice + channel.slopePerBar * rel,
        lower: channel.lowerStartPrice + channel.slopePerBar * rel,
      };
    };

    const scanStart = Math.max(0, closed.length - 36);
    let i = scanStart;
    while (i < closed.length) {
      const c = closed[i];
      const { upper, lower } = boundaryAt(c.time, i);

      // 1. Wick-Only Penetration (high/low breaches, close stays inside)
      if (c.high > upper && c.close <= upper) {
        markers.push({
          time: c.time,
          price: c.high,
          type: 'WICK_PENETRATION',
          boundary: 'UPPER',
          label: 'Wick',
          details: 'Upper wick penetration only; candle closed back inside channel.',
        });
        i += 1;
        continue;
      }

      if (c.low < lower && c.close >= lower) {
        markers.push({
          time: c.time,
          price: c.low,
          type: 'WICK_PENETRATION',
          boundary: 'LOWER',
          label: 'Wick',
          details: 'Lower wick penetration only; candle closed back inside channel.',
        });
        i += 1;
        continue;
      }

      // 2. Actual Candle Close Outside Upper Boundary
      if (c.close > upper) {
        let returnedInsideIdx = -1;
        for (let k = i + 1; k <= Math.min(closed.length - 1, i + 6); k++) {
          const next = closed[k];
          const bNext = boundaryAt(next.time, k);
          if (next.close <= bNext.upper && next.close >= bNext.lower) {
            returnedInsideIdx = k;
            break;
          }
        }

        if (returnedInsideIdx !== -1) {
          const retCandle = closed[returnedInsideIdx];
          markers.push({
            time: retCandle.time,
            price: retCandle.high,
            type: 'XXX_BEARISH_REVERSAL',
            boundary: 'UPPER',
            label: 'XXX',
            details: `Bearish XXX fake upside breakout: closed above upper channel then closed back inside after ${
              returnedInsideIdx - i
            } candle(s).`,
          });
          i = returnedInsideIdx + 1;
          continue;
        } else if (i <= closed.length - 3) {
          markers.push({
            time: c.time,
            price: c.close,
            type: 'SUSTAINED_BREAKOUT',
            boundary: 'UPPER',
            label: 'Breakout',
            details: 'Confirmed close above upper boundary without immediate return.',
          });
          i += 3;
          continue;
        }
      }

      // 3. Actual Candle Close Outside Lower Boundary
      if (c.close < lower) {
        let returnedInsideIdx = -1;
        for (let k = i + 1; k <= Math.min(closed.length - 1, i + 6); k++) {
          const next = closed[k];
          const bNext = boundaryAt(next.time, k);
          if (next.close >= bNext.lower && next.close <= bNext.upper) {
            returnedInsideIdx = k;
            break;
          }
        }

        if (returnedInsideIdx !== -1) {
          const retCandle = closed[returnedInsideIdx];
          markers.push({
            time: retCandle.time,
            price: retCandle.low,
            type: 'XXX_BULLISH_REVERSAL',
            boundary: 'LOWER',
            label: 'XXX',
            details: `Bullish XXX fake downside breakdown: closed below lower channel then closed back inside after ${
              returnedInsideIdx - i
            } candle(s).`,
          });
          i = returnedInsideIdx + 1;
          continue;
        } else if (i <= closed.length - 3) {
          markers.push({
            time: c.time,
            price: c.close,
            type: 'SUSTAINED_BREAKOUT',
            boundary: 'LOWER',
            label: 'Breakdown',
            details: 'Confirmed close below lower boundary without immediate return.',
          });
          i += 3;
          continue;
        }
      }

      i += 1;
    }

    const recentCutoffTime = closed[Math.max(0, closed.length - 12)]?.time ?? 0;
    const recentEvents = markers.filter((m) => m.time >= recentCutoffTime);
    const latestXXX = [...recentEvents]
      .reverse()
      .find((m) => m.type === 'XXX_BULLISH_REVERSAL' || m.type === 'XXX_BEARISH_REVERSAL');
    const latestEvent = recentEvents[recentEvents.length - 1] ?? markers[markers.length - 1] ?? null;

    let status: XXXStatus = 'NOT_DETECTED';
    let has2361Confirmation = false;
    let hasVolumeConfirmation = false;

    const lastClosed = closed[closed.length - 1];
    const lastClosedBounds = lastClosed ? boundaryAt(lastClosed.time, closed.length - 1) : null;

    if (latestXXX) {
      if (
        latestXXX.type === 'XXX_BULLISH_REVERSAL' &&
        (!lastClosedBounds || lastClosed.close >= lastClosedBounds.lower)
      ) {
        status = 'XXX_BULLISH_REVERSAL';
        has2361Confirmation = Boolean(
          fibonacci && (fibonacci.crossed2361Upward || lastClosed?.close >= fibonacci.fib2361)
        );
        hasVolumeConfirmation = volume.buyingConfirmed;
      } else if (
        latestXXX.type === 'XXX_BEARISH_REVERSAL' &&
        (!lastClosedBounds || lastClosed.close <= lastClosedBounds.upper)
      ) {
        status = 'XXX_BEARISH_REVERSAL';
        has2361Confirmation = Boolean(
          fibonacci && (fibonacci.crossed2361Downward || lastClosed?.close <= fibonacci.fib2361)
        );
        hasVolumeConfirmation = volume.sellingConfirmed;
      }
    } else if (latestEvent && latestEvent.time >= recentCutoffTime) {
      if (latestEvent.type === 'WICK_PENETRATION') {
        status = 'WICK_ONLY_PENETRATION';
      } else if (latestEvent.type === 'SUSTAINED_BREAKOUT') {
        status = 'SUSTAINED_BREAKOUT';
      }
    }

    let summary = 'No recent XXX fake breakout detected.';
    if (status === 'XXX_BULLISH_REVERSAL') {
      summary = `Bullish XXX detected (false breakdown below lower boundary followed by close back inside). Key zone confirmation: ${
        has2361Confirmation ? 'Yes' : 'Pending'
      }; Volume confirmation: ${hasVolumeConfirmation ? 'Yes' : 'Pending'}.`;
    } else if (status === 'XXX_BEARISH_REVERSAL') {
      summary = `Bearish XXX detected (false breakout above upper boundary followed by close back inside). Key zone confirmation: ${
        has2361Confirmation ? 'Yes' : 'Pending'
      }; Volume confirmation: ${hasVolumeConfirmation ? 'Yes' : 'Pending'}.`;
    } else if (status === 'WICK_ONLY_PENETRATION') {
      summary = 'Wick-only channel penetration observed; candle closed back inside (not classified as XXX).';
    } else if (status === 'SUSTAINED_BREAKOUT') {
      summary = 'Sustained close outside channel boundary observed (not classified as XXX).';
    }

    return {
      status,
      latestEvent,
      markers: markers.slice(-14),
      has2361Confirmation,
      hasVolumeConfirmation,
      summary,
    };
  }
}
