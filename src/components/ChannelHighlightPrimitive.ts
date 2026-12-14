import type {
  IPrimitivePaneRenderer,
  IPrimitivePaneView,
  ISeriesPrimitive,
  PrimitivePaneViewZOrder,
  SeriesAttachedParameter,
  Time,
  UTCTimestamp,
} from 'lightweight-charts';
import type { CanvasRenderingTarget2D } from 'fancy-canvas';
import type { DetectedChannel, FibonacciResult } from '../types/market';
import { formatPrice } from '../utils/formatters';

export interface HighlightOverlayData {
  mainChannel: DetectedChannel | null;
  showMainHighlight: boolean;
  fibonacci: FibonacciResult | null;
  showFibZone: boolean;
  formingChannel: DetectedChannel | null;
  formingFibonacci: FibonacciResult | null;
  showFormingFib: boolean;
  formingActionTag?: string | null;
  formingActionTone?: 'SHORT' | 'LONG' | 'NEUTRAL';
  candlesCount: number;
  lastCandleTime: number | null;
}

class ChannelHighlightRenderer implements IPrimitivePaneRenderer {
  private param: SeriesAttachedParameter<Time> | null = null;
  private data: HighlightOverlayData | null = null;
  private textWidthCache = new Map<string, number>();

  private measureCached(ctx: CanvasRenderingContext2D, font: string, text: string): number {
    const key = `${font}|${text}`;
    const hit = this.textWidthCache.get(key);
    if (hit !== undefined) return hit;
    const width = ctx.measureText(text).width;
    if (this.textWidthCache.size > 120) this.textWidthCache.clear();
    this.textWidthCache.set(key, width);
    return width;
  }

  update(param: SeriesAttachedParameter<Time> | null, data: HighlightOverlayData | null) {
    this.param = param;
    this.data = data;
  }

  draw(target: CanvasRenderingTarget2D): void {
    const param = this.param;
    const data = this.data;
    if (!param || !data) return;

    const { chart, series } = param;
    const timeScale = chart.timeScale();

    target.useBitmapCoordinateSpace(({ context: ctx, horizontalPixelRatio: hRatio, verticalPixelRatio: vRatio, bitmapSize }) => {
      // 1. Highlight Main 23.61% Decision Zone band subtly across chart
      if (data.showFibZone && data.fibonacci) {
        const yHigh = series.priceToCoordinate(data.fibonacci.fib2361ZoneHigh);
        const yLow = series.priceToCoordinate(data.fibonacci.fib2361ZoneLow);
        if (yHigh !== null && yLow !== null && Number.isFinite(yHigh) && Number.isFinite(yLow)) {
          const topY = Math.min(yHigh, yLow) * vRatio;
          const height = Math.max(2 * vRatio, Math.abs(yLow - yHigh) * vRatio);
          ctx.fillStyle = 'rgba(217, 119, 6, 0.09)';
          ctx.fillRect(0, topY, bitmapSize.width, height);
        }
      }

      // 2. Highlight the Main Channel (Peak -> Bottom) corridor prominently
      if (data.showMainHighlight && data.mainChannel) {
        const ch = data.mainChannel;
        const startXRaw = timeScale.timeToCoordinate(ch.startTime as UTCTimestamp);
        const endImpulseXRaw = timeScale.timeToCoordinate(ch.endTime as UTCTimestamp);
        const projXRaw = timeScale.timeToCoordinate(ch.projectedEndTime as UTCTimestamp);

        if (
          startXRaw !== null &&
          endImpulseXRaw !== null &&
          Number.isFinite(startXRaw) &&
          Number.isFinite(endImpulseXRaw)
        ) {
          const impulseBars = Math.max(1, ch.endIndex - ch.startIndex);
          const upperImpulseEnd = ch.upperStartPrice + ch.slopePerBar * impulseBars;
          const lowerImpulseEnd = ch.lowerStartPrice + ch.slopePerBar * impulseBars;

          const yUS = series.priceToCoordinate(ch.upperStartPrice);
          const yLS = series.priceToCoordinate(ch.lowerStartPrice);
          const yUI = series.priceToCoordinate(upperImpulseEnd);
          const yLI = series.priceToCoordinate(lowerImpulseEnd);

          if (
            yUS !== null &&
            yLS !== null &&
            yUI !== null &&
            yLI !== null &&
            Number.isFinite(yUS) &&
            Number.isFinite(yLS) &&
            Number.isFinite(yUI) &&
            Number.isFinite(yLI)
          ) {
            const isBearish = ch.direction === 'BEARISH';
            const isBullish = ch.direction === 'BULLISH';
            const fillMain = isBearish
              ? 'rgba(225, 29, 72, 0.08)'
              : isBullish
              ? 'rgba(5, 150, 105, 0.08)'
              : 'rgba(100, 116, 139, 0.07)';
            const fillProj = isBearish
              ? 'rgba(225, 29, 72, 0.035)'
              : isBullish
              ? 'rgba(5, 150, 105, 0.035)'
              : 'rgba(100, 116, 139, 0.03)';
            const strokeAccent = isBearish
              ? 'rgba(225, 29, 72, 0.55)'
              : isBullish
              ? 'rgba(5, 150, 105, 0.55)'
              : 'rgba(100, 116, 139, 0.5)';
            const tagTextColor = isBearish ? '#BE123C' : isBullish ? '#047857' : '#334155';

            const sx = startXRaw * hRatio;
            const ex = endImpulseXRaw * hRatio;
            const uyS = yUS * vRatio;
            const lyS = yLS * vRatio;
            const uyI = yUI * vRatio;
            const lyI = yLI * vRatio;

            ctx.save();

            // Main Peak -> Bottom shaded corridor
            ctx.beginPath();
            ctx.moveTo(sx, uyS);
            ctx.lineTo(ex, uyI);
            ctx.lineTo(ex, lyI);
            ctx.lineTo(sx, lyS);
            ctx.closePath();
            ctx.fillStyle = fillMain;
            ctx.fill();

            // Projected forward extension corridor (where price broke / continues)
            if (projXRaw !== null && Number.isFinite(projXRaw) && projXRaw > endImpulseXRaw) {
              const yUP = series.priceToCoordinate(ch.upperEndPrice);
              const yLP = series.priceToCoordinate(ch.lowerEndPrice);
              if (yUP !== null && yLP !== null && Number.isFinite(yUP) && Number.isFinite(yLP)) {
                const px = projXRaw * hRatio;
                const uyP = yUP * vRatio;
                const lyP = yLP * vRatio;
                ctx.beginPath();
                ctx.moveTo(ex, uyI);
                ctx.lineTo(px, uyP);
                ctx.lineTo(px, lyP);
                ctx.lineTo(ex, lyI);
                ctx.closePath();
                ctx.fillStyle = fillProj;
                ctx.fill();
              }
            }

            // Crisp highlighted origin marker tag at channel start
            const label = `MAIN · ${ch.direction}`;
            const mainFont = `600 ${Math.round(10 * vRatio)}px "JetBrains Mono", monospace`;
            ctx.font = mainFont;
            const textWidth = this.measureCached(ctx, mainFont, label);
            const padX = 6 * hRatio;
            const boxH = 16 * vRatio;
            const boxW = textWidth + padX * 2;
            const labelX = Math.max(
              4 * hRatio,
              Math.min(bitmapSize.width - boxW - 4 * hRatio, sx + 4 * hRatio)
            );
            const labelY = Math.max(
              6 * vRatio,
              Math.min(bitmapSize.height - boxH - 4 * vRatio, uyS - boxH - 5 * vRatio)
            );

            ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
            ctx.strokeStyle = strokeAccent;
            ctx.lineWidth = Math.max(1, vRatio);
            ctx.beginPath();
            ctx.roundRect(labelX, labelY, boxW, boxH, 4 * vRatio);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = tagTextColor;
            ctx.textBaseline = 'middle';
            ctx.fillText(label, labelX + padX, labelY + boxH / 2);

            ctx.restore();
          }
        }
      }

      // 3. Single clean Forming Entry trigger line (keeps Forming chart uncluttered, hides Fib ratios)
      if (data.showFormingFib && data.formingFibonacci && data.formingChannel) {
        const fFib = data.formingFibonacci;
        const fCh = data.formingChannel;
        const fStartXRaw = timeScale.timeToCoordinate(fCh.startTime as UTCTimestamp);
        const startX =
          fStartXRaw !== null && Number.isFinite(fStartXRaw)
            ? Math.max(0, Math.min(bitmapSize.width * 0.82, fStartXRaw * hRatio))
            : bitmapSize.width * 0.55;
        const endX = bitmapSize.width;
        const fTone = data.formingActionTone ?? 'NEUTRAL';
        const bandFill =
          fTone === 'SHORT'
            ? 'rgba(225, 29, 72, 0.065)'
            : fTone === 'LONG'
            ? 'rgba(5, 150, 105, 0.065)'
            : 'rgba(8, 145, 178, 0.065)';
        const lineStroke =
          fTone === 'SHORT'
            ? 'rgba(225, 29, 72, 0.85)'
            : fTone === 'LONG'
            ? 'rgba(5, 150, 105, 0.85)'
            : 'rgba(8, 145, 178, 0.85)';
        const tagBorder =
          fTone === 'SHORT'
            ? 'rgba(225, 29, 72, 0.42)'
            : fTone === 'LONG'
            ? 'rgba(5, 150, 105, 0.42)'
            : 'rgba(8, 145, 178, 0.35)';
        const tagText =
          fTone === 'SHORT' ? '#BE123C' : fTone === 'LONG' ? '#047857' : '#0E7490';

        // Subtle band around the Forming Trigger inside Forming span
        const fyH = series.priceToCoordinate(fFib.fib2361ZoneHigh);
        const fyL = series.priceToCoordinate(fFib.fib2361ZoneLow);
        if (fyH !== null && fyL !== null && Number.isFinite(fyH) && Number.isFinite(fyL)) {
          const topY = Math.min(fyH, fyL) * vRatio;
          const height = Math.max(2 * vRatio, Math.abs(fyL - fyH) * vRatio);
          ctx.fillStyle = bandFill;
          ctx.fillRect(startX, topY, endX - startX, height);
        }

        const yRaw = series.priceToCoordinate(fFib.fib2361);
        if (yRaw !== null && Number.isFinite(yRaw)) {
          const y = yRaw * vRatio;
          if (y >= 8 * vRatio && y <= bitmapSize.height - 8 * vRatio) {
            ctx.save();
            const formFont = `600 ${Math.round(9.5 * vRatio)}px "JetBrains Mono", monospace`;
            ctx.font = formFont;
            ctx.textBaseline = 'middle';

            ctx.strokeStyle = lineStroke;
            ctx.lineWidth = Math.max(1.25, 1.25 * vRatio);
            ctx.setLineDash([5 * hRatio, 4 * hRatio]);

            ctx.beginPath();
            ctx.moveTo(startX, y);
            ctx.lineTo(endX, y);
            ctx.stroke();

            const tag = `${data.formingActionTag || 'Form Trigger'} · $${formatPrice(fFib.fib2361)}`;
            const textW = this.measureCached(ctx, formFont, tag);
            const padX = 6 * hRatio;
            const boxH = 15 * vRatio;
            const boxW = textW + padX * 2;
            const tagX = Math.max(4 * hRatio, endX - boxW - 8 * hRatio);
            const preferredY = y - boxH - 3 * vRatio;
            const tagY =
              preferredY >= 4 * vRatio
                ? preferredY
                : Math.min(bitmapSize.height - boxH - 4 * vRatio, y + 3 * vRatio);

            ctx.setLineDash([]);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
            ctx.strokeStyle = tagBorder;
            ctx.lineWidth = Math.max(1, vRatio);
            ctx.beginPath();
            ctx.roundRect(tagX, tagY, boxW, boxH, 3 * vRatio);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = tagText;
            ctx.fillText(tag, tagX + padX, tagY + boxH / 2);
            ctx.restore();
          }
        }
      }
    });
  }
}

class ChannelHighlightPaneView implements IPrimitivePaneView {
  private rendererImpl = new ChannelHighlightRenderer();

  update(param: SeriesAttachedParameter<Time> | null, data: HighlightOverlayData | null) {
    this.rendererImpl.update(param, data);
  }

  zOrder(): PrimitivePaneViewZOrder {
    return 'bottom';
  }

  renderer(): IPrimitivePaneRenderer {
    return this.rendererImpl;
  }
}

export class ChannelHighlightPrimitive implements ISeriesPrimitive<Time> {
  private attachedParam: SeriesAttachedParameter<Time> | null = null;
  private paneView = new ChannelHighlightPaneView();
  private paneViewsCache: readonly IPrimitivePaneView[] = [this.paneView];
  private data: HighlightOverlayData | null = null;

  attached(param: SeriesAttachedParameter<Time>): void {
    this.attachedParam = param;
    this.updateAllViews();
  }

  detached(): void {
    this.attachedParam = null;
  }

  setData(data: HighlightOverlayData): void {
    this.data = data;
    this.updateAllViews();
    this.attachedParam?.requestUpdate();
  }

  updateAllViews(): void {
    this.paneView.update(this.attachedParam, this.data);
  }

  paneViews(): readonly IPrimitivePaneView[] {
    return this.paneViewsCache;
  }
}
