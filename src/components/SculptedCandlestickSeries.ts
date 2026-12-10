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
  isGolden?: boolean;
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
  goldTopColor: string;
  goldMidColor: string;
  goldBottomColor: string;
  goldSideColor: string;
  goldWickColor: string;
}

const DEFAULT_OPTIONS: SculptedCandlestickOptions = {
  ...customSeriesDefaultOptions,
  bullTopColor: '#34D399',
  bullMidColor: '#10B981',
  bullBottomColor: '#059669',
  bullSideColor: '#047857',
  bullWickColor: '#059669',
  bearTopColor: '#FB7185',
  bearMidColor: '#F43F5E',
  bearBottomColor: '#E11D48',
  bearSideColor: '#BE123C',
  bearWickColor: '#E11D48',
  goldTopColor: '#FEF08A',
  goldMidColor: '#F59E0B',
  goldBottomColor: '#D97706',
  goldSideColor: '#B45309',
  goldWickColor: '#D97706',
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
      const isExtruded3D = bodyWidthPx >= Math.round(7.5 * hRatio);
      const depthPx = isExtruded3D
        ? Math.max(2, Math.min(Math.round(4 * hRatio), Math.round(bodyWidthPx * 0.24)))
        : 0;
      const topExtrudePx = isExtruded3D ? Math.max(1, Math.round(depthPx * 0.65)) : 0;
      const shadowOffX = Math.round(2 * hRatio);
      const shadowOffY = Math.round(3 * vRatio);
      const catchH = Math.max(1, Math.round(1 * vRatio));
      const catchW = Math.max(1, Math.round(1 * hRatio));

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
        const isGolden = Boolean(row.isGolden);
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

        const topCol = isGolden
          ? this.options.goldTopColor
          : isBull
          ? this.options.bullTopColor
          : this.options.bearTopColor;
        const midCol = isGolden
          ? this.options.goldMidColor
          : isBull
          ? this.options.bullMidColor
          : this.options.bearMidColor;
        const botCol = isGolden
          ? this.options.goldBottomColor
          : isBull
          ? this.options.bullBottomColor
          : this.options.bearBottomColor;
        const sideCol = isGolden
          ? this.options.goldSideColor
          : isBull
          ? this.options.bullSideColor
          : this.options.bearSideColor;
        const wickCol = isGolden
          ? this.options.goldWickColor
          : isBull
          ? this.options.bullWickColor
          : this.options.bearWickColor;

        // 1. Subtle golden aura or directional drop shadow when zoomed in
        if (isGolden) {
          const padX = Math.max(2, Math.round(3 * hRatio));
          const padY = Math.max(2, Math.round(3 * vRatio));
          ctx.fillStyle = 'rgba(245, 158, 11, 0.22)';
          ctx.fillRect(
            bodyLeft - padX,
            yHigh - padY,
            bodyWidthPx + padX * 2,
            Math.max(bodyHeight, yLow - yHigh) + padY * 2
          );
        } else if (isExtruded3D) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
          ctx.fillRect(bodyLeft + shadowOffX, bodyTop + shadowOffY, bodyWidthPx, bodyHeight);
        }

        // 2. Wick: Golden Buy uses Emerald Green wick; Golden Sell uses Crimson Red wick
        const wickX = xCenter - Math.floor(wickWidthPx / 2);
        ctx.fillStyle = isGolden
          ? isBull
            ? this.options.bullWickColor
            : this.options.bearWickColor
          : wickCol;
        if (yHigh < bodyTop) {
          ctx.fillRect(wickX, yHigh, wickWidthPx, bodyTop - yHigh);
        }
        if (yLow > bodyTop + bodyHeight) {
          ctx.fillRect(wickX, bodyTop + bodyHeight, wickWidthPx, yLow - (bodyTop + bodyHeight));
        }

        // 3. Compact mode for very zoomed-out views
        if (!isRichDetail) {
          ctx.fillStyle = midCol;
          ctx.fillRect(bodyLeft, bodyTop, bodyWidthPx, bodyHeight);
          if (isGolden) {
            ctx.fillStyle = isBull ? this.options.bullWickColor : this.options.bearWickColor;
            const capH = Math.max(1, Math.round(1.5 * vRatio));
            ctx.fillRect(bodyLeft, isBull ? bodyTop : bodyTop + bodyHeight - capH, bodyWidthPx, capH);
          }
          continue;
        }

        // 4. Right & top 3D extruded bevel faces (only when zoomed in comfortably)
        if (depthPx > 0) {
          ctx.fillStyle = sideCol;
          ctx.beginPath();
          ctx.moveTo(bodyLeft + frontWidth, bodyTop);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop + bodyHeight - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth, bodyTop + bodyHeight);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = topCol;
          ctx.beginPath();
          ctx.moveTo(bodyLeft, bodyTop);
          ctx.lineTo(bodyLeft + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth + depthPx, bodyTop - topExtrudePx);
          ctx.lineTo(bodyLeft + frontWidth, bodyTop);
          ctx.closePath();
          ctx.fill();
        }

        // 5. Front sculpted candle body using zero-allocation banded shading
        ctx.fillStyle = midCol;
        ctx.fillRect(bodyLeft, bodyTop, frontWidth, bodyHeight);
        if (bodyHeight >= 4 * vRatio) {
          const splitH = Math.max(1, Math.floor(bodyHeight * 0.32));
          ctx.fillStyle = topCol;
          ctx.fillRect(bodyLeft, bodyTop, frontWidth, splitH);
          ctx.fillStyle = botCol;
          ctx.fillRect(bodyLeft, bodyTop + bodyHeight - splitH, frontWidth, splitH);
        }

        // 6. Crisp 1px top & left specular catchlight
        ctx.fillStyle = isGolden
          ? 'rgba(255, 255, 255, 0.55)'
          : isBull
          ? 'rgba(255, 255, 255, 0.32)'
          : 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(bodyLeft, bodyTop, frontWidth, catchH);
        ctx.fillRect(bodyLeft, bodyTop, catchW, bodyHeight);

        // 7. Clear Buy/Sell visual sign directly on every Golden Candle:
        //    Emerald border + ▲ above wick for Golden BUY; Crimson border + ▼ below wick for Golden SELL
        if (isGolden) {
          const signColor = isBull ? '#059669' : '#E11D48';
          const borderPx = Math.max(1, Math.round(1.5 * hRatio));
          ctx.strokeStyle = signColor;
          ctx.lineWidth = borderPx;
          ctx.strokeRect(
            bodyLeft + borderPx * 0.5,
            bodyTop + borderPx * 0.5,
            Math.max(1, frontWidth - borderPx),
            Math.max(1, bodyHeight - borderPx)
          );

          const triHalfW = Math.max(3, Math.round(Math.min(5.5, rawBodyWidth * 0.42) * hRatio));
          const triH = Math.max(4, Math.round(triHalfW * 1.15));
          const gap = Math.max(2, Math.round(3 * vRatio));
          ctx.fillStyle = signColor;
          ctx.beginPath();
          if (isBull) {
            const tipY = Math.max(triH + 2, yHigh - gap) - triH;
            ctx.moveTo(xCenter, tipY);
            ctx.lineTo(xCenter - triHalfW, tipY + triH);
            ctx.lineTo(xCenter + triHalfW, tipY + triH);
          } else {
            const baseTopY = yLow + gap;
            ctx.moveTo(xCenter - triHalfW, baseTopY);
            ctx.lineTo(xCenter + triHalfW, baseTopY);
            ctx.lineTo(xCenter, baseTopY + triH);
          }
          ctx.closePath();
          ctx.fill();
        }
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
