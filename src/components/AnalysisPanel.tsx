import { ArrowRight } from 'lucide-react';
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
  animateReveal?: boolean;
}

export function AnalysisPanel({
  analysis,
  mtf,
  animateReveal = false,
}: AnalysisPanelProps) {
  if (!analysis) {
    return (
      <div className="w-full border-t border-[#2B3139] px-4 py-3 bg-[#14181F] space-y-2">
        <div className="h-3.5 w-36 bg-[#1C2129] rounded" />
        <div className="h-4 w-64 bg-[#181D25] rounded" />
      </div>
    );
  }

  const trendColor =
    analysis.trend === 'BULLISH'
      ? 'text-[#0ECB81]'
      : analysis.trend === 'BEARISH'
      ? 'text-[#F6465D]'
      : 'text-[#EAECEF]';

  const formingColor =
    analysis.formingTrend === 'BULLISH'
      ? 'text-[#0ECB81]'
      : analysis.formingTrend === 'BEARISH'
      ? 'text-[#F6465D]'
      : 'text-[#EAECEF]';

  const positionParts = formatTruePricePosition(analysis).split(' · ');

  return (
    <aside
      aria-label="Structure Summary"
      className="w-full border-t border-[#2B3139] bg-[#14181F] divide-y divide-[#2B3139]"
    >
      {/* Top Header Strip */}
      <div
        className={`px-4 py-2 bg-[#181D25] flex items-center justify-between gap-3 ${
          animateReveal ? 'bm-reveal-row bm-d-0' : ''
        }`}
      >
        <span className="font-display text-xs font-semibold tracking-tight text-[#EAECEF]">
          Structure
        </span>
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-[#848E9C]">
          <span className="font-semibold text-[#F0B90B]">
            {analysis.timeframe.toUpperCase()}
          </span>
          <span aria-hidden="true" className="text-[#363D47]">·</span>
          <span className="inline-flex items-center gap-1.5 text-[#B7BDC6]">
            <span
              aria-hidden="true"
              className={`w-1.5 h-1.5 rounded-full ${
                analysis.candleCloseConfirmed ? 'bg-[#848E9C]' : 'bg-[#0ECB81]'
              }`}
            />
            {analysis.candleCloseConfirmed ? 'Closed Candle' : 'Live Candle'}
          </span>
        </div>
      </div>

      {/* 2-Column Channel Flow & MTF Alignment */}
      <div className="grid grid-cols-2 divide-x divide-[#2B3139]">
        <div
          className={`px-4 py-2.5 space-y-1 ${
            animateReveal ? 'bm-reveal-line bm-d-2' : ''
          }`}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
            Channel Flow
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums whitespace-nowrap">
            <span className="text-[#848E9C]">Main</span>
            <strong className={`font-semibold ${trendColor}`}>{analysis.trend}</strong>
            <ArrowRight className="w-3 h-3 text-[#5E6673] shrink-0" aria-hidden="true" />
            <span className="text-[#848E9C]">Forming</span>
            <strong className={`font-semibold ${formingColor}`}>{analysis.formingTrend}</strong>
          </div>
        </div>

        <div
          className={`px-4 py-2.5 space-y-1 ${
            animateReveal ? 'bm-reveal-line bm-d-4' : ''
          }`}
        >
          <div className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
            Timeframe Alignment
          </div>
          <div className="text-xs font-medium text-[#EAECEF] leading-snug">
            {mtf?.alignmentLabel ?? 'Multi-Timeframe Pending'}
          </div>
        </div>
      </div>

      {/* Bottom Price Position Row */}
      <div
        className={`px-4 py-2 bg-[#10141B] flex items-center justify-between gap-3 ${
          animateReveal ? 'bm-reveal-row bm-d-6' : ''
        }`}
      >
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#848E9C] shrink-0">
          Price Position
        </span>
        <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums font-medium text-[#EAECEF]">
          <span>{positionParts[0]}</span>
          {positionParts[1] && (
            <>
              <span aria-hidden="true" className="text-[#363D47]">|</span>
              <span className="text-[#B7BDC6]">{positionParts[1]}</span>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

