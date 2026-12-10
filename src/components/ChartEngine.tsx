import { useEffect, useRef, useState } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import {
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
  type WhitespaceData,
} from 'lightweight-charts';
import type {
  Candle,
  DetectedChannel,
  ManualChannelInput,
  SingleTimeframeAnalysis,
  Timeframe,
} from '../types/market';
import {
  SculptedCandlestickSeries,
  type SculptedCandleData,
  type SculptedCandlestickOptions,
} from './SculptedCandlestickSeries';
import { ChannelHighlightPrimitive } from './ChannelHighlightPrimitive';
import { VolumePoolEngine } from '../engines/VolumePoolEngine';
import { formatCompactNumber, formatPrice, formatTimestampUTC, getPricePrecision } from '../utils/formatters';

export interface OverlayVisibility {
  mainChannel: boolean;
  secondaryChannel: boolean;
  minorChannel: boolean;
  fibonacci: boolean;
  formingFibonacci: boolean;
  markers: boolean;
  volume: boolean;
}

interface ChartEngineProps {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  overlays: OverlayVisibility;
  manualChannel: ManualChannelInput | null;
  testingMode: boolean;
  onLoadMoreHistory: () => void;
  isLoadingHistory: boolean;
  isFullScreen?: boolean;
  onToggleFullScreen?: () => void;
}

function buildChannelLinePoints(
  channel: DetectedChannel,
  candles: Candle[],
  boundary: 'UPPER' | 'LOWER' | 'INNER_UPPER' | 'INNER_LOWER' | 'MID',
  priceBounds: { min: number; max: number }
): Array<{ time: UTCTimestamp; value: number }> {
  if (candles.length < 2) return [];
  const startIdx = candles.findIndex((c) => c.time >= channel.startTime);
  const effectiveStart = startIdx >= 0 ? startIdx : Math.max(0, candles.length - 60);
  if (effectiveStart >= candles.length - 1) return [];

  const endIdx = candles.findIndex((c) => c.time >= channel.endTime);
  const impulseEnd = endIdx >= effectiveStart ? endIdx : candles.length - 1;

  const startPrice =
    boundary === 'UPPER'
      ? channel.upperStartPrice
      : boundary === 'LOWER'
      ? channel.lowerStartPrice
      : boundary === 'INNER_UPPER'
      ? channel.innerUpperStartPrice
      : boundary === 'INNER_LOWER'
      ? channel.innerLowerStartPrice
      : (channel.upperStartPrice + channel.lowerStartPrice) / 2;

  const points: Array<{ time: UTCTimestamp; value: number }> = [];
  for (let i = effectiveStart; i < candles.length; i++) {
    const val = startPrice + channel.slopePerBar * (i - effectiveStart);
    if (!Number.isFinite(val) || val <= 0) break;
    if (i > impulseEnd && (val < priceBounds.min || val > priceBounds.max)) {
      break;
    }
    points.push({
      time: candles[i].time as UTCTimestamp,
      value: val,
    });
  }
  return points;
}

function buildManualLinePoints(
  candles: Candle[],
  startTime: number,
  endTime: number,
  startPrice: number,
  endPrice: number
): Array<{ time: UTCTimestamp; value: number }> {
  if (candles.length < 2 || startTime >= endTime) return [];
  const slice = candles.filter((c) => c.time >= startTime && c.time <= endTime);
  if (slice.length >= 2) {
    const span = endTime - startTime;
    return slice.map((c) => {
      const t = (c.time - startTime) / span;
      return {
        time: c.time as UTCTimestamp,
        value: startPrice + t * (endPrice - startPrice),
      };
    });
  }
  return [
    { time: startTime as UTCTimestamp, value: startPrice },
    { time: endTime as UTCTimestamp, value: endPrice },
  ];
}

export function ChartEngine({
  symbol,
  timeframe,
  candles,
  analysis,
  overlays,
  manualChannel,
  testingMode,
  onLoadMoreHistory,
  isLoadingHistory,
  isFullScreen = false,
  onToggleFullScreen,
}: ChartEngineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<
    'Custom',
    Time,
    SculptedCandleData | WhitespaceData<Time>,
    SculptedCandlestickOptions
  > | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const highlightPrimitiveRef = useRef<ChannelHighlightPrimitive | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const overlaySeriesRef = useRef<ISeriesApi<'Line'>[]>([]);
  const prevSymbolTfRef = useRef<string>('');
  const lastViewChangeAtRef = useRef<number>(Date.now());
  const historyRequestedAtRef = useRef<number>(0);

  const [hoveredCandle, setHoveredCandle] = useState<Candle | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialWidth = Math.max(300, container.clientWidth || 800);
    const initialHeight = Math.max(360, container.clientHeight || 540);

    const chart = createChart(container, {
      width: initialWidth,
      height: initialHeight,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(15, 23, 42, 0.055)' },
        horzLines: { color: 'rgba(15, 23, 42, 0.055)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(71, 85, 105, 0.35)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0F172A',
        },
        horzLine: {
          color: 'rgba(71, 85, 105, 0.35)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#0F172A',
        },
      },
      rightPriceScale: {
        borderColor: 'rgba(15, 23, 42, 0.1)',
        scaleMargins: { top: 0.1, bottom: 0.22 },
      },
      timeScale: {
        borderColor: 'rgba(15, 23, 42, 0.1)',
        timeVisible: true,
        secondsVisible: timeframe === '1m',
        rightOffset: 8,
        barSpacing: 9,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const candleSeries = chart.addCustomSeries<SculptedCandleData, SculptedCandlestickOptions>(
      new SculptedCandlestickSeries(),
      {
        lastValueVisible: true,
        priceLineVisible: true,
        priceLineColor: 'rgba(15, 23, 42, 0.45)',
      }
    );

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
      lastValueVisible: false,
      priceLineVisible: false,
    });
    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.84, bottom: 0 },
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);
    const highlightPrimitive = new ChannelHighlightPrimitive();
    candleSeries.attachPrimitive(highlightPrimitive);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersPluginRef.current = markersPlugin;
    highlightPrimitiveRef.current = highlightPrimitive;

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 50 && height > 100) {
          chart.applyOptions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      priceLinesRef.current = [];
      overlaySeriesRef.current = [];
      markersPluginRef.current = null;
      highlightPrimitiveRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      chartRef.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;

    chart.timeScale().applyOptions({
      secondsVisible: timeframe === '1m',
    });

    const candleByTime = new Map<number, Candle>();
    for (const c of candles) candleByTime.set(c.time, c);

    const crosshairHandler = (param: { time?: Time }) => {
      if (typeof param.time === 'number') {
        const match = candleByTime.get(param.time);
        if (match) {
          setHoveredCandle(match);
          return;
        }
      }
      setHoveredCandle(null);
    };
    chart.subscribeCrosshairMove(crosshairHandler);

    const rangeHandler = (range: { from: number; to: number } | null) => {
      if (!range || isLoadingHistory || candles.length < 60) return;
      if (Date.now() - lastViewChangeAtRef.current < 2500) return;
      if (range.from < 4 && range.to - range.from > 12 && Date.now() - historyRequestedAtRef.current > 4000) {
        historyRequestedAtRef.current = Date.now();
        onLoadMoreHistory();
      }
    };
    chart.timeScale().subscribeVisibleLogicalRangeChange(rangeHandler);

    return () => {
      chart.unsubscribeCrosshairMove(crosshairHandler);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(rangeHandler);
    };
  }, [candles, timeframe, isLoadingHistory, onLoadMoreHistory]);

  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    if (candles.length === 0) {
      candleSeries.setData([]);
      volumeSeries.setData([]);
      return;
    }

    const latestPrice = candles[candles.length - 1].close;
    const { precision, minMove } = getPricePrecision(latestPrice);
    candleSeries.applyOptions({
      priceFormat: { type: 'price', precision, minMove },
    });

    const goldenTimes = VolumePoolEngine.getGoldenCandleTimes(
      candles,
      analysis?.volumePool ?? null,
      analysis?.minorChannel ?? null
    );

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
        isGolden: goldenTimes.has(c.time),
      }))
    );

    if (overlays.volume) {
      volumeSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: goldenTimes.has(c.time)
            ? 'rgba(245, 158, 11, 0.85)'
            : c.close >= c.open
            ? 'rgba(16, 185, 129, 0.28)'
            : 'rgba(244, 63, 94, 0.28)',
        }))
      );
    } else {
      volumeSeries.setData([]);
    }

    const key = `${symbol}:${timeframe}`;
    if (prevSymbolTfRef.current !== key) {
      prevSymbolTfRef.current = key;
      lastViewChangeAtRef.current = Date.now();
      setHoveredCandle(null);
      chart.priceScale('right').applyOptions({ autoScale: true });
      const chStart =
        analysis?.mainChannel?.startTime !== undefined
          ? candles.findIndex((c) => c.time >= analysis.mainChannel!.startTime)
          : -1;
      let extremeIdx = chStart;
      if (analysis?.mainChannel && chStart >= 0) {
        const isBear = analysis.mainChannel.direction === 'BEARISH';
        const targetVal = isBear
          ? analysis.mainChannel.channelSwingHigh
          : analysis.mainChannel.channelSwingLow;
        const searchStart = Math.max(0, chStart - 5);
        const foundRel = candles
          .slice(searchStart, chStart + 12)
          .findIndex((c) => (isBear ? c.high >= targetVal * 0.9995 : c.low <= targetVal * 1.0005));
        if (foundRel >= 0) {
          const foundExtreme = searchStart + foundRel;
          if (foundExtreme < extremeIdx) {
            extremeIdx = foundExtreme;
          }
        }
      }
      const defaultFrom = Math.max(0, candles.length - 160);
      const from =
        extremeIdx >= 0 ? Math.max(0, Math.min(defaultFrom, extremeIdx - 8)) : defaultFrom;
      chart.timeScale().setVisibleLogicalRange({
        from,
        to: candles.length + 8,
      });
    }
  }, [candles, symbol, timeframe, overlays.volume, analysis]);

  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const markersPlugin = markersPluginRef.current;
    if (!chart || !candleSeries || !markersPlugin) return;

    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // Ignore if already removed
      }
    }
    overlaySeriesRef.current = [];

    for (const pl of priceLinesRef.current) {
      try {
        candleSeries.removePriceLine(pl);
      } catch {
        // Ignore
      }
    }
    priceLinesRef.current = [];

    if (candles.length < 5) {
      markersPlugin.setMarkers([]);
      highlightPrimitiveRef.current?.setData({
        mainChannel: null,
        showMainHighlight: false,
        fibonacci: null,
        showFibZone: false,
        formingChannel: null,
        formingFibonacci: null,
        showFormingFib: false,
        candlesCount: 0,
        lastCandleTime: null,
      });
      return;
    }

    highlightPrimitiveRef.current?.setData({
      mainChannel: analysis?.mainChannel ?? null,
      showMainHighlight: overlays.mainChannel,
      fibonacci: analysis?.fibonacci ?? null,
      showFibZone: overlays.fibonacci,
      formingChannel: analysis?.secondaryChannel ?? null,
      formingFibonacci: analysis?.formingFibonacci ?? null,
      showFormingFib: overlays.formingFibonacci,
      candlesCount: candles.length,
      lastCandleTime: candles[candles.length - 1]?.time ?? null,
    });

    const addLineSeries = (
      points: Array<{ time: UTCTimestamp; value: number }>,
      color: string,
      lineWidth: 1 | 2 | 3 | 4,
      lineStyle: LineStyle
    ) => {
      if (points.length < 2) return;
      try {
        const s = chart.addSeries(LineSeries, {
          color,
          lineWidth,
          lineStyle,
          lastValueVisible: false,
          priceLineVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(points);
        overlaySeriesRef.current.push(s);
      } catch {
        // Ignore chart disposal race
      }
    };

    const channelColorFor = (dir: DetectedChannel['direction'], alpha = 1) => {
      if (dir === 'BULLISH') return alpha === 1 ? '#059669' : `rgba(5, 150, 105, ${alpha})`;
      if (dir === 'BEARISH') return alpha === 1 ? '#E11D48' : `rgba(225, 29, 72, ${alpha})`;
      return alpha === 1 ? '#64748B' : `rgba(100, 116, 139, ${alpha})`;
    };

    let globalMin = Infinity;
    let globalMax = -Infinity;
    for (const c of candles) {
      if (c.low < globalMin) globalMin = c.low;
      if (c.high > globalMax) globalMax = c.high;
    }
    const globalSpan = Math.max(0.0001, globalMax - globalMin);
    const priceBounds = {
      min: Math.max(0.000001, globalMin - globalSpan * 0.25),
      max: globalMax + globalSpan * 0.25,
    };

    const drawChannel = (
      ch: DetectedChannel | null,
      solidColor: string,
      innerColor: string,
      width: 1 | 2 | 3,
      outerStyle: LineStyle,
      drawInnerAndMid = false
    ) => {
      if (!ch) return;
      addLineSeries(buildChannelLinePoints(ch, candles, 'UPPER', priceBounds), solidColor, width, outerStyle);
      addLineSeries(buildChannelLinePoints(ch, candles, 'LOWER', priceBounds), solidColor, width, outerStyle);
      if (drawInnerAndMid) {
        addLineSeries(buildChannelLinePoints(ch, candles, 'INNER_UPPER', priceBounds), innerColor, 1, LineStyle.Dashed);
        addLineSeries(buildChannelLinePoints(ch, candles, 'INNER_LOWER', priceBounds), innerColor, 1, LineStyle.Dashed);
        addLineSeries(buildChannelLinePoints(ch, candles, 'MID', priceBounds), innerColor, 1, LineStyle.Dotted);
      }
    };

    if (analysis) {
      if (overlays.mainChannel && analysis.mainChannel) {
        const mainColor = channelColorFor(analysis.mainChannel.direction, 1);
        const innerColor = channelColorFor(analysis.mainChannel.direction, 0.55);
        drawChannel(analysis.mainChannel, mainColor, innerColor, 3, LineStyle.Solid, true);
      }

      if (overlays.secondaryChannel && analysis.secondaryChannel) {
        const secColor = channelColorFor(analysis.secondaryChannel.direction, 0.78);
        const secInner = channelColorFor(analysis.secondaryChannel.direction, 0.35);
        drawChannel(analysis.secondaryChannel, secColor, secInner, 2, LineStyle.Dashed, false);
      }

      if (overlays.minorChannel && analysis.minorChannel) {
        const minColor =
          analysis.minorChannel.direction === 'BULLISH'
            ? 'rgba(2, 132, 199, 0.78)'
            : analysis.minorChannel.direction === 'BEARISH'
            ? 'rgba(147, 51, 234, 0.78)'
            : 'rgba(100, 116, 139, 0.65)';
        drawChannel(analysis.minorChannel, minColor, minColor, 1, LineStyle.Dotted, false);
      }

      if (overlays.fibonacci && analysis.fibonacci) {
        const isBearishPrev = analysis.fibonacci.channelDirection === 'BEARISH';

        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: analysis.fibonacci.fib2361ZoneHigh,
            color: 'rgba(217, 119, 6, 0.45)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: false,
            title: '23.61% High',
          })
        );
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: analysis.fibonacci.fib2361ZoneLow,
            color: 'rgba(217, 119, 6, 0.45)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: false,
            title: '23.61% Low',
          })
        );

        for (const lvl of analysis.fibonacci.levels) {
          const is2361 = lvl.label === '23.61%';
          const is0 = lvl.label === '0%';
          const is100 = lvl.label === '100%';
          const isPrimaryTarget =
            analysis.primaryTarget !== null &&
            analysis.setupDirection !== 'NONE' &&
            Math.abs(lvl.price - analysis.primaryTarget) <= Math.max(lvl.price * 0.0005, 1e-8);
          const color = is2361
            ? '#D97706'
            : is0
            ? '#0284C7'
            : is100
            ? '#9333EA'
            : 'rgba(71, 85, 105, 0.35)';
          const baseTitle = is2361
            ? '23.61% Zone'
            : is0
            ? isBearishPrev
              ? '0% Bottom'
              : '0% Peak'
            : is100
            ? isBearishPrev
              ? '100% Peak'
              : '100% Bottom'
            : lvl.label;
          const title = isPrimaryTarget ? `${baseTitle} · Target` : baseTitle;
          const pl = candleSeries.createPriceLine({
            price: lvl.price,
            color,
            lineWidth: is2361 || is0 || is100 ? 2 : 1,
            lineStyle: is2361 ? LineStyle.Dashed : is0 || is100 ? LineStyle.Solid : LineStyle.Dotted,
            axisLabelVisible: true,
            title,
          });
          priceLinesRef.current.push(pl);
        }
      }

      const targetMatchesFib =
        overlays.fibonacci &&
        analysis.fibonacci &&
        analysis.primaryTarget !== null &&
        analysis.fibonacci.levels.some(
          (lvl) =>
            Math.abs(lvl.price - analysis.primaryTarget!) <= Math.max(lvl.price * 0.0005, 1e-8)
        );

      if (analysis.primaryTarget !== null && analysis.setupDirection !== 'NONE' && !targetMatchesFib) {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: analysis.primaryTarget,
            color: '#059669',
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: 'Target',
          })
        );
      }

      if (analysis.suggestedStopLoss !== null && analysis.setupDirection !== 'NONE') {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: analysis.suggestedStopLoss,
            color: '#E11D48',
            lineWidth: 1,
            lineStyle: LineStyle.LargeDashed,
            axisLabelVisible: true,
            title: 'Stop',
          })
        );
      }
    }

    if (testingMode && manualChannel) {
      addLineSeries(
        buildManualLinePoints(
          candles,
          manualChannel.startTime,
          manualChannel.endTime,
          manualChannel.upperStartPrice,
          manualChannel.upperEndPrice
        ),
        '#DB2777',
        2,
        LineStyle.LargeDashed
      );
      addLineSeries(
        buildManualLinePoints(
          candles,
          manualChannel.startTime,
          manualChannel.endTime,
          manualChannel.lowerStartPrice,
          manualChannel.lowerEndPrice
        ),
        '#DB2777',
        2,
        LineStyle.LargeDashed
      );
    }

    if (overlays.markers && analysis) {
      const rawMarkers: SeriesMarker<Time>[] = [];
      const milestoneSlots = new Set<string>();
      const vp = analysis.volumePool;

      if (vp.mainPool) {
        const isBearMain = vp.mainPool.channelDirection === 'BEARISH';
        const isBullMain = vp.mainPool.channelDirection === 'BULLISH';

        const startPos = isBearMain ? 'aboveBar' : 'belowBar';
        const endPos = isBearMain ? 'belowBar' : 'aboveBar';

        rawMarkers.push({
          time: vp.mainPool.startTime as UTCTimestamp,
          position: startPos,
          color: isBearMain ? '#BE123C' : isBullMain ? '#047857' : '#475569',
          shape: isBearMain ? 'arrowDown' : 'arrowUp',
          text: isBearMain ? 'Main Top' : isBullMain ? 'Main Bot' : 'Main Start',
        });
        milestoneSlots.add(`${vp.mainPool.startTime}:${startPos}`);

        rawMarkers.push({
          time: vp.mainPool.endTime as UTCTimestamp,
          position: endPos,
          color: isBearMain ? '#E11D48' : isBullMain ? '#059669' : '#475569',
          shape: isBearMain ? 'arrowUp' : 'arrowDown',
          text: isBearMain ? 'Final Sell' : isBullMain ? 'Final Buy' : 'Main End',
        });
        milestoneSlots.add(`${vp.mainPool.endTime}:${endPos}`);

        if (vp.formingPool) {
          const liveStartPos = isBearMain ? 'belowBar' : 'aboveBar';
          rawMarkers.push({
            time: vp.formingPool.startTime as UTCTimestamp,
            position: liveStartPos,
            color: '#0284C7',
            shape: isBearMain ? 'arrowUp' : 'arrowDown',
            text: 'Live Start',
          });
          milestoneSlots.add(`${vp.formingPool.startTime}:${liveStartPos}`);

          if (vp.formingPool.highestVolumeTime !== null) {
            const gTime = vp.formingPool.highestVolumeTime;
            const gPos = !milestoneSlots.has(`${gTime}:aboveBar`)
              ? 'aboveBar'
              : !milestoneSlots.has(`${gTime}:belowBar`)
              ? 'belowBar'
              : null;
            if (gPos) {
              rawMarkers.push({
                time: gTime as UTCTimestamp,
                position: gPos,
                color: '#D97706',
                shape: 'circle',
                text: 'Gold Vol',
              });
              milestoneSlots.add(`${gTime}:${gPos}`);
            }
          }
        }

        if (vp.mainPool.highestVolumeTime !== null) {
          const gTime = vp.mainPool.highestVolumeTime;
          const gPos = !milestoneSlots.has(`${gTime}:aboveBar`)
            ? 'aboveBar'
            : !milestoneSlots.has(`${gTime}:belowBar`)
            ? 'belowBar'
            : null;
          if (gPos) {
            rawMarkers.push({
              time: gTime as UTCTimestamp,
              position: gPos,
              color: '#D97706',
              shape: 'circle',
              text: 'Gold Vol',
            });
            milestoneSlots.add(`${gTime}:${gPos}`);
          }
        }
      }

      const activeCh = analysis.mainChannel ?? analysis.secondaryChannel;

      if (activeCh) {
        for (const tp of activeCh.upperTouches) {
          if (milestoneSlots.has(`${tp.time}:aboveBar`)) continue;
          rawMarkers.push({
            time: tp.time as UTCTimestamp,
            position: 'aboveBar',
            color: '#0284C7',
            shape: 'circle',
            text: 'T',
          });
        }
        for (const tp of activeCh.lowerTouches) {
          if (milestoneSlots.has(`${tp.time}:belowBar`)) continue;
          rawMarkers.push({
            time: tp.time as UTCTimestamp,
            position: 'belowBar',
            color: '#0284C7',
            shape: 'circle',
            text: 'T',
          });
        }
      }

      for (const m of analysis.xxx.markers) {
        if (m.type === 'XXX_BULLISH_REVERSAL') {
          rawMarkers.push({
            time: m.time as UTCTimestamp,
            position: 'belowBar',
            color: '#059669',
            shape: 'arrowUp',
            text: 'XXX',
          });
        } else if (m.type === 'XXX_BEARISH_REVERSAL') {
          rawMarkers.push({
            time: m.time as UTCTimestamp,
            position: 'aboveBar',
            color: '#E11D48',
            shape: 'arrowDown',
            text: 'XXX',
          });
        } else if (m.type === 'WICK_PENETRATION') {
          rawMarkers.push({
            time: m.time as UTCTimestamp,
            position: m.boundary === 'UPPER' ? 'aboveBar' : 'belowBar',
            color: '#64748B',
            shape: 'square',
            text: 'Wick',
          });
        }
      }

      if (analysis.signalStatus === 'CONFIRMED' && analysis.setupDirection !== 'NONE') {
        rawMarkers.push({
          time: analysis.latestCandleTime as UTCTimestamp,
          position: analysis.setupDirection === 'LONG' ? 'belowBar' : 'aboveBar',
          color: analysis.setupDirection === 'LONG' ? '#059669' : '#E11D48',
          shape: analysis.setupDirection === 'LONG' ? 'arrowUp' : 'arrowDown',
          text: analysis.setupDirection,
        });
      }

      const seen = new Set<string>();
      const uniqueMarkers = rawMarkers
        .filter((m) => {
          const key = `${m.time}:${m.text ?? ''}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        })
        .sort((a, b) => Number(a.time) - Number(b.time));

      markersPlugin.setMarkers(uniqueMarkers);
    } else {
      markersPlugin.setMarkers([]);
    }
  }, [candles, analysis, overlays, manualChannel, testingMode]);

  const activeCandle = hoveredCandle ?? candles[candles.length - 1] ?? null;
  const isUp = activeCandle ? activeCandle.close >= activeCandle.open : true;
  const activeGoldenTimes = activeCandle
    ? VolumePoolEngine.getGoldenCandleTimes(
        candles,
        analysis?.volumePool ?? null,
        analysis?.minorChannel ?? null
      )
    : null;
  const isActiveGolden = Boolean(activeCandle && activeGoldenTimes?.has(activeCandle.time));

  return (
    <div
      className={`relative w-full chart-stage-lighting select-none overflow-hidden ${
        isFullScreen ? 'flex-1 h-full min-h-0' : 'h-[460px] sm:h-[520px] xl:h-[560px]'
      }`}
    >
      {activeCandle && (
        <div className="pointer-events-none absolute top-3 left-3 z-10 flex flex-wrap items-center gap-x-3 gap-y-1 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-lg border border-slate-200/90 shadow-[0_6px_18px_-6px_rgba(15,23,42,0.12)] text-[11px] font-mono tabular-nums">
          <span className="text-slate-900 font-semibold">{symbol}</span>
          <span className="text-slate-500">{timeframe.toUpperCase()}</span>
          <span>
            <span className="text-slate-400 mr-1">O</span>
            <span className={isUp ? 'text-emerald-600' : 'text-rose-600'}>{formatPrice(activeCandle.open)}</span>
          </span>
          <span>
            <span className="text-slate-400 mr-1">H</span>
            <span className={isUp ? 'text-emerald-600' : 'text-rose-600'}>{formatPrice(activeCandle.high)}</span>
          </span>
          <span>
            <span className="text-slate-400 mr-1">L</span>
            <span className={isUp ? 'text-emerald-600' : 'text-rose-600'}>{formatPrice(activeCandle.low)}</span>
          </span>
          <span>
            <span className="text-slate-400 mr-1">C</span>
            <span className={isUp ? 'text-emerald-600' : 'text-rose-600'}>{formatPrice(activeCandle.close)}</span>
          </span>
          <span>
            <span className="text-slate-400 mr-1">V</span>
            <span className={isActiveGolden ? 'text-amber-600 font-bold' : 'text-slate-700'}>
              {formatCompactNumber(activeCandle.volume)}
            </span>
            {isActiveGolden && (
              <span
                className={`ml-1 font-semibold ${
                  isUp ? 'text-emerald-600' : 'text-rose-600'
                }`}
              >
                · Golden {isUp ? 'Buy' : 'Sell'}
              </span>
            )}
          </span>
          <span className="text-slate-500 hidden sm:inline">
            {formatTimestampUTC(activeCandle.time)} · {activeCandle.isClosed ? 'Closed' : 'Live'}
          </span>
        </div>
      )}

      <div className="absolute top-3 right-16 z-10 flex items-center gap-1.5">
        {onToggleFullScreen && (
          <button
            type="button"
            onClick={onToggleFullScreen}
            className="tactile-key px-3 py-1.5 text-[11px] font-medium text-slate-700 rounded-lg cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            title={isFullScreen ? 'Exit full chart (Esc)' : 'View full chart'}
          >
            {isFullScreen ? (
              <>
                <Minimize2 className="w-3.5 h-3.5 text-sky-600" />
                <span>Exit Full</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3.5 h-3.5 text-sky-600" />
                <span>View Full</span>
              </>
            )}
          </button>
        )}
      </div>

      <div ref={containerRef} className="absolute inset-0" />
    </div>
  );
}
