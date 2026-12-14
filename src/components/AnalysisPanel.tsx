import type {
  MultiTimeframeResult,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
} from '../types/market';
import { formatTruePricePosition } from '../utils/strategyAlerts';

interface AnalysisPanelProps {
  symbol: string;
  analysis: SingleTimeframeAnalysis | null;
  mtf: MultiTimeframeResult | null;
  validationRecord?: SignalValidationRecord | null;
  tradeFlow?: {
    takerBuyRatio: number;
    sampleTradeCount: number;
  } | null;
}

export function AnalysisPanel({
  analysis,
  mtf,
}: AnalysisPanelProps) {
  if (!analysis) {
    return (
      <div className="w-full border-t border-slate-200/80 px-4 py-2.5 bg-slate-50/70">
        <div className="h-4 w-48 bg-slate-200/70 rounded animate-pulse" />
      </div>
    );
  }

  const trendColor =
    analysis.trend === 'BULLISH'
      ? 'text-emerald-700'
      : analysis.trend === 'BEARISH'
      ? 'text-rose-700'
      : 'text-slate-700';

  const formingColor =
    analysis.formingTrend === 'BULLISH'
      ? 'text-emerald-700'
      : analysis.formingTrend === 'BEARISH'
      ? 'text-rose-700'
      : 'text-slate-700';

  return (
    <aside
      aria-label="Structure Summary"
      className="w-full border-t border-slate-200/80 bg-slate-50/65 px-4 py-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5"
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono tabular-nums text-slate-600">
        <span className="font-sans text-[11px] font-semibold text-slate-900">
          Structure
        </span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span className="text-[11px] text-slate-500">
          {analysis.timeframe.toUpperCase()} · {analysis.candleCloseConfirmed ? 'Closed Candle' : 'Live Candle'}
        </span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span>
          Main <strong className={trendColor}>{analysis.trend}</strong>
        </span>
        <span aria-hidden="true" className="text-slate-400">→</span>
        <span>
          Forming <strong className={formingColor}>{analysis.formingTrend}</strong>
        </span>
        <span aria-hidden="true" className="text-slate-300">·</span>
        <span className="text-slate-600 font-sans font-medium">
          {mtf?.alignmentLabel ?? 'Multi-Timeframe Pending'}
        </span>
      </div>

      <div className="text-[11px] font-mono tabular-nums font-medium text-slate-700 leading-snug">
        {formatTruePricePosition(analysis)}
      </div>
    </aside>
  );
}
