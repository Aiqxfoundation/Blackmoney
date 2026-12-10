import {
  customSeriesDefaultOptions,
  type CustomData,
  type CustomSeriesOptions,
  type CustomSeriesPricePlotValues,
  type CustomSeriesWhitespaceData,
  type ICustomSeriesPaneRenderer,
  type ICustomSeriesPaneView,
  type PaneRendererCustomData,
  type PriceToCoordinateConverter,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { CanvasRenderingTarget2D } from 'fancy-canvas';

export interface SculptedCandleData extends CustomData<UTCTimestamp> {
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface SculptedCandlestickOptions extends CustomSeriesOptions {
  bullTopColor: string;
  bullMidColor: string;
  bullBottomColor: string;
  bullSideColor: string;
  bullWickColor: string;
  bearTopColor: string;
  bearMidColor: string;
  bearBottomColor: string;
  bearSideColor: string;
  bearWickColor: string;
}

const DEFAULT_OPTIONS: SculptedCandlestickOptions = {
  ...customSeriesDefaultOptions,
  bullTopColor: '#6EE7B7',
  bullMidColor: '#10B981',
  bullBottomColor: '#059669',
  bullSideColor: '#065F46',
  bullWickColor: '#34D399',
  bearTopColor: '#FDA4AF',
  bearMidColor: '#F43F5E',
  bearBottomColor: '#BE123C',
  bearSideColor: '#881337',
  bearWickColor: '#FB7185',
};

class SculptedCandlestickRenderer implements ICustomSeriesPaneRenderer {
  private data: PaneRendererCustomData<Time, SculptedCandleData> | null = null;
  private options: SculptedCandlestickOptions = DEFAULT_OPTIONS;

  update(
    data: PaneRendererCustomData<Time, SculptedCandleData>,
    options: SculptedCandlestickOptions
  ): void {
    this.data = data;
    this.options = options;
  }

  draw(target: CanvasRenderingTarget2D, priceConverter: PriceToCoordinateConverter): void {
    const data = this.data;
    if (!data || !data.visibleRange || data.bars.length === 0) return;

    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hRatio =
        Number.isFinite(scope.horizontalPixelRatio) && scope.horizontalPixelRatio > 0
          ? scope.horizontalPixelRatio
          : 1;
      const vRatio =
        Number.isFinite(scope.verticalPixelRatio) && scope.verticalPixelRatio > 0
          ? scope.verticalPixelRatio
          : 1;

      const barSpacing =
        Number.isFinite(data.barSpacing) && data.barSpacing > 0 ? data.barSpacing : 8;
      const conflation =
        Number.isFinite(data.conflationFactor) && data.conflationFactor > 0
          ? data.conflationFactor
          : 1;

      const spacing = barSpacing * conflation;
      const rawBodyWidth = Math.max(1, Math.min(22, spacing * 0.68));
      const bodyWidthPx = Math.max(1, Math.round(rawBodyWidth * hRatio));
      const halfWidthPx = Math.floor(bodyWidthPx / 2);
      const wickWidthPx = Math.max(1, Math.round(Math.min(1.8, rawBodyWidth * 0.16) * hRatio));

      const fromIdx = Math.max(0, Math.floor(data.visibleRange!.from));
      const toIdx = Math.min(data.bars.length - 1, Math.ceil(data.visibleRange!.to));
      if (!Number.isFinite(fromIdx) || !Number.isFinite(toIdx) || fromIdx > toIdx) return;

      const isRichDetail = bodyWidthPx >= Math.round(5 * hRatio);
      const depthPx = isRichDetail
        ? Math.max(2, Math.min(Math.round(4 * hRatio), Math.round(bodyWidthPx * 0.24)))
        : 0;
      const topExtrudePx = isRichDetail ? Math.max(1, Math.round(depthPx * 0.65)) : 0;

      for (let i = fromIdx; i <= toIdx; i++) {
        const bar = data.bars[i];
        const row = bar?.originalData;
        if (!bar || !row || !Number.isFinite(bar.x)) continue;

        const openY = priceConverter(row.open);
        const closeY = priceConverter(row.close);
        const highY = priceConverter(row.high);
        const lowY = priceConverter(row.low);
        if (
          openY === null ||
          closeY === null ||
          highY === null ||
          lowY === null ||
          !Number.isFinite(openY) ||
          !Number.isFinite(closeY) ||
          !Number.isFinite(highY) ||
          !Number.isFinite(lowY)
        ) {
          continue;
        }

        const xCenter = Math.round(bar.x * hRatio);
        const yHigh = Math.round(highY * vRatio);
        const yLow = Math.round(lowY * vRatio);
        const yOpen = Math.round(openY * vRatio);
        const yClose = Math.round(closeY * vRatio);

        const isBull = row.close >= row.open;
        const bodyTop = Math.min(yOpen, yClose);
        const bodyBottom = Math.max(yOpen, yClose);
        const bodyHeight = Math.max(Math.round(1.5 * vRatio), bodyBottom - bodyTop);

        const bodyLeft = xCenter - halfWidthPx;
        const frontWidth = Math.max(1, bodyWidthPx - depthPx);

        if (
          !Number.isFinite(bodyLeft) ||
          !Number.isFinite(bodyTop) ||
          !Number.isFinite(frontWidth) ||
          !Number.isFinite(bodyHeight)
        ) {
          continue;
        }

        // 1. Soft directional drop shadow on chart stage
        if (isRichDetail) {
          ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
          ctx.fillRect(
            bodyLeft + Math.round(2 * hRatio),
            bodyTop + Math.round(3 * vRatio),
            bodyWidthPx,
            bodyHeight
          );
        }

        // 2. Wick (metallic highlight upper / deeper lower)
        const wickX = xCenter - Math.floor(wickWidthPx / 2);
        ctx.fillStyle = isBull ? this.options.bullWickColor : this.options.bearWickColor;
        ctx.globalAlpha = 0.88;
        if (yHigh < bodyTop) {
          ctx.fillRect(wickX, yHigh, wickWidthPx, bodyTop - yHigh);
        }
        if (yLow > bodyTop + bodyHeight) {
          ctx.fillRect(wickX, bodyTop + bodyHeight, wickWidthPx, yLow - (bodyTop + bodyHeight));
        }
        ctx.globalAlpha = 1;

        // 3. Compact mode for very zoomed-out views
        if (!isRichDetail) {
          ctx.fillStyle = isBull ? this.options.bullMidColor : this.options.bearMidColor;
          ctx.fillRect(bodyLeft, bodyTop, bodyWidthPx, bodyHeight);
          continue;
        }

        // 4. Right 3D extruded bevel flank (cast shadow plane)
        if (depthPx > 0) {
          ctx.fillStyle = isBull ? this.options.bullSideColor : this.options.bearSideColor;
          ctx.beginPath();
          ctx.moveTo(bodyLeft + frontWidth, bodyTop);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop + bodyHeight - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth, bodyTop + bodyHeight);
          ctx.closePath();
          ctx.fill();

          // Top 3D extruded bevel face (lit plane)
          ctx.fillStyle = isBull ? this.options.bullTopColor : this.options.bearTopColor;
          ctx.beginPath();
          ctx.moveTo(bodyLeft, bodyTop);
          ctx.lineTo(bodyLeft + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth, bodyTop);
          ctx.closePath();
          ctx.fill();
        }

        // 5. Front sculpted candle body with directional metallic gradient
        const x1 = bodyLeft + frontWidth;
        const y1 = bodyTop + bodyHeight;
        if (!Number.isFinite(x1) || !Number.isFinite(y1)) continue;
        const grad = ctx.createLinearGradient(bodyLeft, bodyTop, x1, y1);
        if (isBull) {
          grad.addColorStop(0, this.options.bullTopColor);
          grad.addColorStop(0.35, this.options.bullMidColor);
          grad.addColorStop(1, this.options.bullBottomColor);
        } else {
          grad.addColorStop(0, this.options.bearTopColor);
          grad.addColorStop(0.35, this.options.bearMidColor);
          grad.addColorStop(1, this.options.bearBottomColor);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(bodyLeft, bodyTop, frontWidth, bodyHeight);

        // 6. Crisp 1px top & left specular catchlight
        ctx.fillStyle = isBull ? 'rgba(255, 255, 255, 0.32)' : 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(bodyLeft, bodyTop, frontWidth, Math.max(1, Math.round(1 * vRatio)));
        ctx.fillRect(bodyLeft, bodyTop, Math.max(1, Math.round(1 * hRatio)), bodyHeight);
      }
    });
  }
}

export class SculptedCandlestickSeries
  implements ICustomSeriesPaneView<Time, SculptedCandleData, SculptedCandlestickOptions>
{
  private _renderer = new SculptedCandlestickRenderer();

  renderer(): ICustomSeriesPaneRenderer {
    return this._renderer;
  }

  update(
    data: PaneRendererCustomData<Time, SculptedCandleData>,
    seriesOptions: SculptedCandlestickOptions
  ): void {
    this._renderer.update(data, seriesOptions);
  }

  priceValueBuilder(plotRow: SculptedCandleData): CustomSeriesPricePlotValues {
    return [plotRow.high, plotRow.low, plotRow.close];
  }

  isWhitespace(
    data: SculptedCandleData | CustomSeriesWhitespaceData<Time>
  ): data is CustomSeriesWhitespaceData<Time> {
    const d = data as SculptedCandleData;
    return (
      !Number.isFinite(d.open) ||
      !Number.isFinite(d.high) ||
      !Number.isFinite(d.low) ||
      !Number.isFinite(d.close)
    );
  }

  defaultOptions(): SculptedCandlestickOptions {
    return { ...DEFAULT_OPTIONS };
  }
}
