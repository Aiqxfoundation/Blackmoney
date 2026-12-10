import type {
  AIExplanationResponse,
  FibonacciResult,
  MultiTimeframeResult,
  SignalValidationRecord,
  VolumeAnalysisResult,
  XXXDetectionResult,
} from '../types/market';

async function safeReadJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed || trimmed.startsWith('<')) {
    throw new Error(
      'AI explanation endpoint returned HTML instead of JSON. Ensure the full-stack Node server is running.'
    );
  }
  return JSON.parse(trimmed) as T;
}

export class AnalysisExplanationEngine {
  static async generateExplanation(payload: {
    validationRecord: SignalValidationRecord;
    fibonacci: FibonacciResult | null;
    volume: VolumeAnalysisResult;
    xxx: XXXDetectionResult;
    multiTimeframe: MultiTimeframeResult;
  }): Promise<AIExplanationResponse> {
    const res = await fetch('/api/analysis/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        validationRecord: payload.validationRecord,
        fibonacci: payload.fibonacci
          ? {
              sourceChannelTier: payload.fibonacci.sourceChannelTier,
              channelDirection: payload.fibonacci.channelDirection,
              orientationUsed: payload.fibonacci.orientationUsed,
              previousChannelPeak: payload.fibonacci.topPrice,
              previousChannelBottom: payload.fibonacci.bottomPrice,
              fib0: payload.fibonacci.fib0,
              fib2361: payload.fibonacci.fib2361,
              fib2361ZoneLow: payload.fibonacci.fib2361ZoneLow,
              fib2361ZoneHigh: payload.fibonacci.fib2361ZoneHigh,
              in2361Zone: payload.fibonacci.in2361Zone,
              fib382: payload.fibonacci.fib382,
              fib500: payload.fibonacci.fib500,
              fib618: payload.fibonacci.fib618,
              fib100: payload.fibonacci.fib100,
              crossed2361Upward: payload.fibonacci.crossed2361Upward,
              crossed2361Downward: payload.fibonacci.crossed2361Downward,
            }
          : null,
        volume: {
          dataSourceType: payload.volume.dataSourceType,
          volumeRatioVsAvg: payload.volume.volumeRatioVsAvg,
          buyVolumeRatio: payload.volume.buyVolumeRatio,
          buyingConfirmed: payload.volume.buyingConfirmed,
          sellingConfirmed: payload.volume.sellingConfirmed,
          summary: payload.volume.summary,
        },
        xxx: {
          status: payload.xxx.status,
          has2361Confirmation: payload.xxx.has2361Confirmation,
          hasVolumeConfirmation: payload.xxx.hasVolumeConfirmation,
          summary: payload.xxx.summary,
        },
        multiTimeframe: {
          mode: payload.multiTimeframe.mode,
          alignment: payload.multiTimeframe.alignment,
          alignmentLabel: payload.multiTimeframe.alignmentLabel,
        },
      }),
    });

    if (!res.ok) {
      const errBody = await safeReadJson<{ error?: string }>(res).catch((e) => ({
        error: e instanceof Error ? e.message : `AI explanation service returned HTTP ${res.status}`,
      }));
      throw new Error(errBody.error || `AI explanation service returned HTTP ${res.status}`);
    }

    return await safeReadJson<AIExplanationResponse>(res);
  }
}
