import { FULL_CHANNEL_CANDLE_LIMIT, HistoricalCandleService } from '../services/HistoricalCandleService';
import type {
  AlignmentVerdict,
  AnalysisMode,
  ChannelDirection,
  FibOrientationMode,
  MultiTimeframeResult,
  SingleTimeframeAnalysis,
  Timeframe,
} from '../types/market';
import { HARDCODED_STRATEGY_FIB_MODE } from './FibonacciEngine';
import { StrategyValidationEngine } from './StrategyValidationEngine';

export const LONG_TERM_TIMEFRAMES: Timeframe[] = ['1d', '4h', '1h'];
export const SHORT_TERM_TIMEFRAMES: Timeframe[] = ['15m', '5m', '1m'];

export function getModeTimeframes(mode: AnalysisMode): Timeframe[] {
  return mode === 'LONG_TERM' ? LONG_TERM_TIMEFRAMES : SHORT_TERM_TIMEFRAMES;
}

export class MultiTimeframeEngine {
  static async analyzeMode(
    symbol: string,
    mode: AnalysisMode,
    _fibOrientation: FibOrientationMode = HARDCODED_STRATEGY_FIB_MODE,
    preloaded?: Partial<Record<Timeframe, { candles: import('../types/market').Candle[]; hasOrderSideVolume: boolean }>>
  ): Promise<MultiTimeframeResult> {
    const fibOrientation = HARDCODED_STRATEGY_FIB_MODE;
    const timeframes = getModeTimeframes(mode);

    const results = await Promise.all(
      timeframes.map(async (tf) => {
        const cached = preloaded?.[tf];
        if (cached && cached.candles.length > 0) {
          return {
            tf,
            analysis: StrategyValidationEngine.analyzeSingleTimeframe(
              cached.candles,
              tf,
              cached.hasOrderSideVolume,
              fibOrientation
            ),
          };
        }
        const res = await HistoricalCandleService.fetchKlines(symbol, tf, FULL_CHANNEL_CANDLE_LIMIT);
        return {
          tf,
          analysis: StrategyValidationEngine.analyzeSingleTimeframe(
            res.candles,
            tf,
            res.hasOrderSideVolume,
            fibOrientation
          ),
        };
      })
    );

    const analyses: Record<string, SingleTimeframeAnalysis> = {};
    for (const r of results) {
      analyses[r.tf] = r.analysis;
    }

    return this.computeAlignment(mode, timeframes, analyses);
  }

  static async analyzeAllTimeframes(
    symbol: string,
    _fibOrientation: FibOrientationMode = HARDCODED_STRATEGY_FIB_MODE,
    preloaded?: Partial<Record<Timeframe, { candles: import('../types/market').Candle[]; hasOrderSideVolume: boolean }>>
  ): Promise<{ longTerm: MultiTimeframeResult; shortTerm: MultiTimeframeResult }> {
    const fibOrientation = HARDCODED_STRATEGY_FIB_MODE;
    const [longTerm, shortTerm] = await Promise.all([
      this.analyzeMode(symbol, 'LONG_TERM', fibOrientation, preloaded),
      this.analyzeMode(symbol, 'SHORT_TERM', fibOrientation, preloaded),
    ]);
    return { longTerm, shortTerm };
  }

  static computeAlignment(
    mode: AnalysisMode,
    timeframes: Timeframe[],
    analyses: Record<string, SingleTimeframeAnalysis>
  ): MultiTimeframeResult {
    const higherTf = timeframes[0]; // 1d or 15m
    const midTf = timeframes[1]; // 4h or 5m
    const lowerTf = timeframes[2]; // 1h or 1m

    const hBias: ChannelDirection = analyses[higherTf]?.trend ?? 'SIDEWAYS';
    const mBias: ChannelDirection = analyses[midTf]?.trend ?? 'SIDEWAYS';
    const lBias: ChannelDirection = analyses[lowerTf]?.trend ?? 'SIDEWAYS';

    let alignment: AlignmentVerdict = 'MIXED_TREND';
    let alignmentLabel = 'Mixed Trend — Timeframes Disagree';

    if (hBias === 'BULLISH' && mBias === 'BULLISH' && lBias === 'BULLISH') {
      alignment = 'ALL_ALIGNED_BULLISH';
      alignmentLabel = 'All Aligned Bullish';
    } else if (hBias === 'BEARISH' && mBias === 'BEARISH' && lBias === 'BEARISH') {
      alignment = 'ALL_ALIGNED_BEARISH';
      alignmentLabel = 'All Aligned Bearish';
    } else if (hBias === 'BULLISH' && lBias === 'BEARISH') {
      alignment = 'HIGHER_TF_BULLISH_LOWER_TF_BEARISH';
      alignmentLabel = 'Higher Timeframe Bullish, Lower Timeframe Bearish';
    } else if (hBias === 'BEARISH' && lBias === 'BULLISH') {
      alignment = 'HIGHER_TF_BEARISH_LOWER_TF_BULLISH';
      alignmentLabel = 'Higher Timeframe Bearish, Lower Timeframe Bullish';
    } else if (hBias === 'SIDEWAYS' && mBias === 'SIDEWAYS' && lBias === 'SIDEWAYS') {
      alignment = 'NO_CONFIRMED_SETUP';
      alignmentLabel = 'No Confirmed Setup (Sideways Across Mode)';
    }

    return {
      mode,
      timeframes,
      analyses,
      higherTimeframeBias: hBias,
      lowerTimeframeBias: lBias,
      alignment,
      alignmentLabel,
    };
  }
}
