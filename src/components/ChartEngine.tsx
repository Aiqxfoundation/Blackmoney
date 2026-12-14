import { useEffect, useMemo, useRef } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Pause,
} from 'lucide-react';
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
  VolumePoolComparison,
} from '../types/market';
import {
  SculptedCandlestickSeries,
  type SculptedCandleData,
  type SculptedCandlestickOptions,
} from './SculptedCandlestickSeries';
import { ChannelHighlightPrimitive } from './ChannelHighlightPrimitive';
import { VolumePoolEngine } from '../engines/VolumePoolEngine';
import { formatPrice, getPricePrecision } from '../utils/formatters';
import {
  evaluateLiveStrategyAlert,
  type ChartSignalDirection,
  type StrategyAlertSeverity,
} from '../utils/strategyAlerts';

export interface OverlayVisibility {
  mainChannel: boolean;
  secondaryChannel: boolean;
  fibonacci: boolean;
  formingFibonacci: boolean;
  markers: boolean;
  volume: boolean;
}

interface PublicChartSignal {
  label: string;
  direction: ChartSignalDirection;
  severity: StrategyAlertSeverity;
}

interface ChartEngineProps {
  symbol: string;
  timeframe: Timeframe;
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  volumePool?: VolumePoolComparison | null;
  publicSignal?: PublicChartSignal | null;
  overlays: OverlayVisibility;
  manualChannel: ManualChannelInput | null;
  testingMode: boolean;
  onLoadMoreHistory: () => void;
  isLoadingHistory: boolean;
  isFullScreen?: boolean;
  cleanMode?: boolean;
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

  const rawPoints: Array<{ time: UTCTimestamp; value: number }> = [];
  for (let i = effectiveStart; i < candles.length; i++) {
    const val = startPrice + channel.slopePerBar * (i - effectiveStart);
    if (!Number.isFinite(val) || val <= 0) break;
    if (i > impulseEnd && (val < priceBounds.min || val > priceBounds.max)) {
      break;
    }
    rawPoints.push({
      time: candles[i].time as UTCTimestamp,
      value: val,
    });
  }
  if (rawPoints.length <= 24) return rawPoints;
  const step = Math.max(1, Math.floor((rawPoints.length - 1) / 22));
  const sampled: Array<{ time: UTCTimestamp; value: number }> = [];
  for (let i = 0; i < rawPoints.length - 1; i += step) {
    sampled.push(rawPoints[i]);
  }
  sampled.push(rawPoints[rawPoints.length - 1]);
  return sampled;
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
  volumePool = null,
  publicSignal = null,
  overlays,
  manualChannel,
  testingMode,
  onLoadMoreHistory,
  isLoadingHistory,
  isFullScreen = false,
  cleanMode = false,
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
  const framedKeyRef = useRef<string>('');
  const lastViewChangeAtRef = useRef<number>(Date.now());
  const historyRequestedAtRef = useRef<number>(0);
  const userAdjustedViewRef = useRef<boolean>(false);
  const isProgrammaticRangeRef = useRef<boolean>(false);
  const targetLogicalRangeRef = useRef<{ from: number; to: number } | null>(null);
  const containerWidthRef = useRef<number>(800);
  const containerHeightRef = useRef<number>(480);
  const prevFullScreenRef = useRef<boolean>(isFullScreen);
  const candlesRef = useRef<Candle[]>(candles);
  candlesRef.current = candles;
  const isLoadingHistoryRef = useRef<boolean>(isLoadingHistory);
  isLoadingHistoryRef.current = isLoadingHistory;
  const onLoadMoreHistoryRef = useRef<() => void>(onLoadMoreHistory);
  onLoadMoreHistoryRef.current = onLoadMoreHistory;
  const prevSeriesStateRef = useRef<{
    key: string;
    count: number;
    firstTime: number;
    lastTime: number;
    goldenKey: string;
    overlaysVolume: boolean;
  } | null>(null);
  const prevOverlaySigRef = useRef<string>('');

  useEffect(() => {
    prevSeriesStateRef.current = null;
    prevOverlaySigRef.current = '';
    framedKeyRef.current = '';
    userAdjustedViewRef.current = false;
    targetLogicalRangeRef.current = null;
  }, [symbol, timeframe]);

  const chartAlert = useMemo(() => {
    if (cleanMode || !analysis) return null;
    return evaluateLiveStrategyAlert({
      candles,
      analysis,
      volumePool: volumePool ?? analysis.volumePool,
    });
  }, [cleanMode, analysis, candles, volumePool]);

  const activeSignalHud = useMemo(() => {
    if (chartAlert) {
      return {
        label: chartAlert.decisionLabel,
        direction: chartAlert.chartDirection,
        severity: chartAlert.severity,
        entry: analysis?.potentialEntry ?? analysis?.fibonacci?.fib2361 ?? null,
        target: analysis?.primaryTarget ?? null,
        stop: analysis?.suggestedStopLoss ?? null,
      };
    }
    if (publicSignal) {
      return {
        label: publicSignal.label,
        direction: publicSignal.direction,
        severity: publicSignal.severity,
        entry: null,
        target: null,
        stop: null,
      };
    }
    return null;
  }, [chartAlert, publicSignal, analysis]);

  const goldenTimes = useMemo(
    () =>
      cleanMode
        ? new Set<number>()
        : VolumePoolEngine.getGoldenCandleTimes(
            candles,
            volumePool ?? analysis?.volumePool ?? null,
            analysis?.minorChannel ?? null
          ),
    [candles, analysis, volumePool, cleanMode]
  );

  const goldenKey = useMemo(() => {
    if (goldenTimes.size === 0) return '';
    return Array.from(goldenTimes).sort((a, b) => a - b).join(',');
  }, [goldenTimes]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const initialWidth = Math.max(280, container.clientWidth || 800);
    const initialHeight = Math.max(320, container.clientHeight || 480);
    containerWidthRef.current = initialWidth;
    containerHeightRef.current = initialHeight;
    const isNarrowInitial = initialWidth < 640;

    const chart = createChart(container, {
      width: initialWidth,
      height: initialHeight,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#475569',
        fontFamily: '"JetBrains Mono", monospace',
        fontSize: isNarrowInitial ? 10 : 11,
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
        minBarSpacing: 0.02,
        lockVisibleTimeRangeOnResize: true,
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

    const markUserInteraction = () => {
      userAdjustedViewRef.current = true;
    };
    container.addEventListener('wheel', markUserInteraction, { passive: true });
    container.addEventListener('pointerdown', markUserInteraction, { passive: true });
    container.addEventListener('touchstart', markUserInteraction, { passive: true });

    const rangeHandler = (range: { from: number; to: number } | null) => {
      if (isProgrammaticRangeRef.current) return;
      if (!range || isLoadingHistoryRef.current || candlesRef.current.length < 60) return;
      if (Date.now() - lastViewChangeAtRef.current < 2500) return;
      if (
        userAdjustedViewRef.current &&
        range.from < 4 &&
        range.to - range.from > 12 &&
        Date.now() - historyRequestedAtRef.current > 4000
      ) {
        historyRequestedAtRef.current = Date.now();
        onLoadMoreHistoryRef.current();
      }
    };

    chart.timeScale().subscribeVisibleLogicalRangeChange(rangeHandler);

    let resizeRafId = 0;
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 50 && height > 100) {
          const nextW = Math.floor(width);
          const nextH = Math.floor(height);
          const prevW = containerWidthRef.current;
          const prevH = containerHeightRef.current;
          containerWidthRef.current = nextW;
          containerHeightRef.current = nextH;
          chart.applyOptions({
            width: nextW,
            height: nextH,
            layout: { fontSize: nextW < 640 ? 10 : 11 },
          });

          if (
            !userAdjustedViewRef.current &&
            targetLogicalRangeRef.current &&
            (Math.abs(nextW - prevW) >= 2 || Math.abs(nextH - prevH) >= 2)
          ) {
            if (resizeRafId) cancelAnimationFrame(resizeRafId);
            resizeRafId = requestAnimationFrame(() => {
              const target = targetLogicalRangeRef.current;
              if (!target || userAdjustedViewRef.current) return;
              isProgrammaticRangeRef.current = true;
              lastViewChangeAtRef.current = Date.now();
              chart.priceScale('right').applyOptions({ autoScale: true });
              chart.timeScale().setVisibleLogicalRange(target);
              requestAnimationFrame(() => {
                isProgrammaticRangeRef.current = false;
              });
            });
          }
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      if (resizeRafId) cancelAnimationFrame(resizeRafId);
      container.removeEventListener('wheel', markUserInteraction);
      container.removeEventListener('pointerdown', markUserInteraction);
      container.removeEventListener('touchstart', markUserInteraction);
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(rangeHandler);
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
  }, [timeframe]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.priceScale('right').applyOptions({
      scaleMargins: {
        top: activeSignalHud && !isFullScreen ? 0.14 : 0.1,
        bottom: overlays.volume ? 0.22 : 0.08,
      },
    });
  }, [overlays.volume, activeSignalHud, isFullScreen]);

  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const volumeSeries = volumeSeriesRef.current;
    if (!chart || !candleSeries || !volumeSeries) return;

    if (candles.length === 0) {
      candleSeries.setData([]);
      volumeSeries.setData([]);
      prevSeriesStateRef.current = null;
      return;
    }

    const latestCandle = candles[candles.length - 1];
    const firstCandle = candles[0];
    const key = `${symbol}:${timeframe}`;
    const prevSeries = prevSeriesStateRef.current;

    const canIncrementalUpdate =
      prevSeries !== null &&
      prevSeries.key === key &&
      prevSeries.count === candles.length &&
      prevSeries.firstTime === firstCandle.time &&
      prevSeries.lastTime === latestCandle.time &&
      prevSeries.goldenKey === goldenKey &&
      prevSeries.overlaysVolume === overlays.volume;

    if (canIncrementalUpdate) {
      const isLatestGolden = goldenTimes.has(latestCandle.time);
      candleSeries.update({
        time: latestCandle.time as UTCTimestamp,
        open: latestCandle.open,
        high: latestCandle.high,
        low: latestCandle.low,
        close: latestCandle.close,
        isGolden: isLatestGolden,
      });
      if (overlays.volume) {
        volumeSeries.update({
          time: latestCandle.time as UTCTimestamp,
          value: latestCandle.volume,
          color: isLatestGolden
            ? 'rgba(245, 158, 11, 0.85)'
            : latestCandle.close >= latestCandle.open
            ? 'rgba(16, 185, 129, 0.28)'
            : 'rgba(244, 63, 94, 0.28)',
        });
      }
      return;
    }

    const { precision, minMove } = getPricePrecision(latestCandle.close);
    candleSeries.applyOptions({
      priceFormat: { type: 'price', precision, minMove },
    });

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

    prevSeriesStateRef.current = {
      key,
      count: candles.length,
      firstTime: firstCandle.time,
      lastTime: latestCandle.time,
      goldenKey,
      overlaysVolume: overlays.volume,
    };
  }, [candles, symbol, timeframe, overlays.volume, goldenTimes, goldenKey]);

  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const markersPlugin = markersPluginRef.current;
    if (!chart || !candleSeries || !markersPlugin) return;

    const firstTime = candles[0]?.time ?? 0;
    const lastTime = candles[candles.length - 1]?.time ?? 0;
    const manualSig =
      testingMode && manualChannel
        ? `${manualChannel.startTime}:${manualChannel.endTime}:${manualChannel.upperStartPrice}:${manualChannel.upperEndPrice}:${manualChannel.lowerStartPrice}:${manualChannel.lowerEndPrice}`
        : '';
    const overlaySig = [
      symbol,
      timeframe,
      candles.length,
      firstTime,
      lastTime,
      analysis?.mainChannel?.id ?? '',
      analysis?.secondaryChannel?.id ?? '',
      analysis?.minorChannel?.id ?? '',
      analysis?.fibonacci?.fib2361 ?? '',
      analysis?.formingFibonacci?.fib2361 ?? '',
      analysis?.primaryTarget ?? '',
      analysis?.suggestedStopLoss ?? '',
      analysis?.signalStatus ?? '',
      analysis?.setupDirection ?? '',
      analysis?.blackmoney?.phase ?? '',
      analysis?.blackmoney?.counterTargetPrice ?? '',
      chartAlert?.decisionLabel ?? '',
      analysis?.volumePool?.mainPool?.startTime ?? '',
      analysis?.volumePool?.mainPool?.endTime ?? '',
      analysis?.volumePool?.mainPool?.highestVolumeTime ?? '',
      analysis?.volumePool?.formingPool?.startTime ?? '',
      analysis?.volumePool?.formingPool?.highestVolumeTime ?? '',
      analysis?.xxx?.markers?.length ?? 0,
      overlays.mainChannel ? 1 : 0,
      overlays.secondaryChannel ? 1 : 0,
      overlays.fibonacci ? 1 : 0,
      overlays.formingFibonacci ? 1 : 0,
      overlays.markers ? 1 : 0,
      overlays.volume ? 1 : 0,
      isFullScreen ? 1 : 0,
      cleanMode ? 1 : 0,
      testingMode ? 1 : 0,
      manualSig,
    ].join('|');

    if (overlaySig === prevOverlaySigRef.current) return;
    prevOverlaySigRef.current = overlaySig;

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
      mainChannel: cleanMode ? null : analysis?.mainChannel ?? null,
      showMainHighlight: !cleanMode && overlays.mainChannel,
      fibonacci: cleanMode ? null : analysis?.fibonacci ?? null,
      showFibZone: !cleanMode && overlays.fibonacci,
      formingChannel: cleanMode ? null : analysis?.secondaryChannel ?? null,
      formingFibonacci: cleanMode ? null : analysis?.formingFibonacci ?? null,
      showFormingFib: !cleanMode && overlays.formingFibonacci,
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
    const globalSpan = Math.max(globalMax * 1e-6, globalMax - globalMin);
    const priceBounds = {
      min: Math.max(globalMin * 0.01, globalMin - globalSpan * 0.25),
      max: globalMax + globalSpan * 0.25,
    };

    const drawChannel = (
      ch: DetectedChannel | null,
      solidColor: string,
      midColor: string,
      width: 1 | 2 | 3,
      outerStyle: LineStyle,
      drawMid = false
    ) => {
      if (!ch) return;
      addLineSeries(buildChannelLinePoints(ch, candles, 'UPPER', priceBounds), solidColor, width, outerStyle);
      addLineSeries(buildChannelLinePoints(ch, candles, 'LOWER', priceBounds), solidColor, width, outerStyle);
      if (drawMid) {
        addLineSeries(buildChannelLinePoints(ch, candles, 'MID', priceBounds), midColor, 1, LineStyle.Dotted);
      }
    };

    if (!cleanMode && analysis) {
      if (overlays.mainChannel && analysis.mainChannel) {
        const mainColor = channelColorFor(analysis.mainChannel.direction, 1);
        const midColor = channelColorFor(analysis.mainChannel.direction, 0.4);
        drawChannel(analysis.mainChannel, mainColor, midColor, 3, LineStyle.Solid, true);
      }

      if (overlays.secondaryChannel && analysis.secondaryChannel) {
        const secColor = channelColorFor(analysis.secondaryChannel.direction, 0.8);
        const secMid = channelColorFor(analysis.secondaryChannel.direction, 0.3);
        drawChannel(analysis.secondaryChannel, secColor, secMid, 2, LineStyle.Dashed, false);
      }

      if (overlays.fibonacci && analysis.fibonacci) {
        const isBearishPrev = analysis.fibonacci.channelDirection === 'BEARISH';
        const isNarrowChart = containerWidthRef.current < 640;
        const entryLvl = analysis.fibonacci.levels.find((l) => l.label === '23.61%');
        const extremeLvl0 = analysis.fibonacci.levels.find((l) => l.label === '0%');
        const extremeLvl100 = analysis.fibonacci.levels.find((l) => l.label === '100%');

        if (extremeLvl0) {
          priceLinesRef.current.push(
            candleSeries.createPriceLine({
              price: extremeLvl0.price,
              color: 'rgba(2, 132, 199, 0.6)',
              lineWidth: 1,
              lineStyle: LineStyle.Solid,
              axisLabelVisible: true,
              title: isBearishPrev
                ? isNarrowChart ? 'Low' : 'Main Bottom'
                : isNarrowChart ? 'Peak' : 'Main Peak',
            })
          );
        }

        if (extremeLvl100) {
          priceLinesRef.current.push(
            candleSeries.createPriceLine({
              price: extremeLvl100.price,
              color: 'rgba(147, 51, 234, 0.55)',
              lineWidth: 1,
              lineStyle: LineStyle.Solid,
              axisLabelVisible: true,
              title: isBearishPrev
                ? isNarrowChart ? 'Peak' : 'Main Peak'
                : isNarrowChart ? 'Low' : 'Main Bottom',
            })
          );
        }

        if (entryLvl) {
          priceLinesRef.current.push(
            candleSeries.createPriceLine({
              price: entryLvl.price,
              color: '#D97706',
              lineWidth: 2,
              lineStyle: LineStyle.Dashed,
              axisLabelVisible: true,
              title: 'Entry',
            })
          );
        }
      }

      const targetMatchesRenderedLine =
        overlays.fibonacci &&
        analysis.fibonacci &&
        analysis.primaryTarget !== null &&
        [analysis.fibonacci.fib0, analysis.fibonacci.fib100, analysis.fibonacci.fib2361].some(
          (p) => Math.abs(p - analysis.primaryTarget!) <= Math.max(p * 0.0005, 1e-12)
        );

      if (analysis.primaryTarget !== null && analysis.setupDirection !== 'NONE' && !targetMatchesRenderedLine) {
        const isNarrowChart = containerWidthRef.current < 640;
        const bmTargetTitle = analysis.blackmoney?.isRiskyCounterTrade
          ? isNarrowChart
            ? 'Form Tgt'
            : analysis.setupDirection === 'SHORT'
            ? 'Form Lower Tgt'
            : 'Form Upper Tgt'
          : 'Target';
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: analysis.primaryTarget,
            color: analysis.blackmoney?.isRiskyCounterTrade ? '#D97706' : '#059669',
            lineWidth: 2,
            lineStyle: LineStyle.Dashed,
            axisLabelVisible: true,
            title: bmTargetTitle,
          })
        );
      }

      const counterBandPrice = analysis.blackmoney?.counterTargetPrice ?? null;
      const counterBandMatchesTarget =
        counterBandPrice !== null &&
        analysis.primaryTarget !== null &&
        Math.abs(counterBandPrice - analysis.primaryTarget) <= Math.max(counterBandPrice * 0.0005, 1e-12);
      if (counterBandPrice !== null && !counterBandMatchesTarget) {
        const isLowerBand = analysis.trend === 'BEARISH';
        const isNarrowChart = containerWidthRef.current < 640;
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: counterBandPrice,
            color: '#0284C7',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: isNarrowChart ? 'Band' : isLowerBand ? 'Form Lower' : 'Form Upper',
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

    if (!cleanMode && overlays.markers && analysis) {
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
        let lastUpperTouchIdx = -99;
        for (const tp of activeCh.upperTouches.slice(0, 6)) {
          if (tp.index - lastUpperTouchIdx < 16) continue;
          if (milestoneSlots.has(`${tp.time}:aboveBar`)) continue;
          lastUpperTouchIdx = tp.index;
          rawMarkers.push({
            time: tp.time as UTCTimestamp,
            position: 'aboveBar',
            color: '#0284C7',
            shape: 'circle',
            text: 'T',
          });
        }
        let lastLowerTouchIdx = -99;
        for (const tp of activeCh.lowerTouches.slice(0, 6)) {
          if (tp.index - lastLowerTouchIdx < 16) continue;
          if (milestoneSlots.has(`${tp.time}:belowBar`)) continue;
          lastLowerTouchIdx = tp.index;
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

      // Always plot clear live decision arrow marker on latest bar (LONG / SHORT / CONSOLIDATE / WAIT)
      if (chartAlert) {
        const isUp = chartAlert.chartDirection === 'UP';
        const isDown = chartAlert.chartDirection === 'DOWN';
        const isConsolidate = chartAlert.chartDirection === 'CONSOLIDATE';
        rawMarkers.push({
          time: analysis.latestCandleTime as UTCTimestamp,
          position: isDown ? 'aboveBar' : 'belowBar',
          color: isUp
            ? '#059669'
            : isDown
            ? '#E11D48'
            : isConsolidate
            ? '#D97706'
            : '#475569',
          shape: isUp ? 'arrowUp' : isDown ? 'arrowDown' : isConsolidate ? 'square' : 'circle',
          text: chartAlert.decisionLabel,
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
  }, [candles, analysis, chartAlert, overlays, manualChannel, testingMode, cleanMode]);

  const computeFullChannelRange = () => {
    const mainCh = !cleanMode ? analysis?.mainChannel ?? null : null;
    if (!mainCh || candles.length === 0) {
      return {
        from: Math.max(0, candles.length - 160),
        to: candles.length + 8,
      };
    }

    const chStart = candles.findIndex((c) => c.time >= mainCh.startTime);
    let extremeIdx = chStart >= 0 ? chStart : Math.max(0, mainCh.startIndex);
    const poolStartTime = analysis?.volumePool?.mainPool?.startTime;
    if (poolStartTime) {
      const pIdx = candles.findIndex((c) => c.time >= poolStartTime);
      if (pIdx >= 0 && pIdx < extremeIdx) extremeIdx = pIdx;
    }

    const isBear = mainCh.direction === 'BEARISH';
    const targetVal = isBear ? mainCh.channelSwingHigh : mainCh.channelSwingLow;
    const searchStart = Math.max(0, extremeIdx - 10);
    const searchEnd = Math.min(candles.length - 1, extremeIdx + 12);
    for (let i = searchStart; i <= searchEnd; i++) {
      if (isBear ? candles[i].high >= targetVal * 0.9995 : candles[i].low <= targetVal * 1.0005) {
        if (i < extremeIdx) extremeIdx = i;
        break;
      }
    }

    const span = Math.max(40, candles.length - extremeIdx);
    const leftMargin = Math.max(6, Math.round(span * 0.035));
    const rightPad = Math.max(4, Math.min(10, Math.round(span * 0.025)));
    return {
      from: Math.max(0, extremeIdx - leftMargin),
      to: candles.length + rightPad,
    };
  };

  const applyRangeWithSettle = (range: { from: number; to: number }) => {
    const chart = chartRef.current;
    if (!chart) return;
    targetLogicalRangeRef.current = range;

    const applyNow = () => {
      if (userAdjustedViewRef.current) return;
      isProgrammaticRangeRef.current = true;
      lastViewChangeAtRef.current = Date.now();
      chart.priceScale('right').applyOptions({ autoScale: true });
      chart.timeScale().setVisibleLogicalRange(range);
      requestAnimationFrame(() => {
        isProgrammaticRangeRef.current = false;
      });
    };

    applyNow();
    const rafId = requestAnimationFrame(applyNow);
    const timerId = window.setTimeout(applyNow, 110);
    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
    };
  };

  // Frame the full Main Channel (Top to Bottom -> Latest) whenever analysis becomes active, channel changes, or fullscreen toggles
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || candles.length === 0) return;

    const fullScreenChanged = prevFullScreenRef.current !== isFullScreen;
    prevFullScreenRef.current = isFullScreen;

    const mainCh = !cleanMode ? analysis?.mainChannel ?? null : null;
    const targetFrameKey = mainCh
      ? `${symbol}:${timeframe}:ACTIVE:${mainCh.id}:${isFullScreen ? 'F' : 'N'}:${candles.length}`
      : `${symbol}:${timeframe}:CLEAN:${isFullScreen ? 'F' : 'N'}`;

    const sameStructure = framedKeyRef.current.includes(`:${mainCh?.id ?? 'CLEAN'}:`);
    if (!fullScreenChanged) {
      if (framedKeyRef.current === targetFrameKey) return;
      if (userAdjustedViewRef.current && sameStructure) {
        return;
      }
    }

    framedKeyRef.current = targetFrameKey;
    userAdjustedViewRef.current = false;
    const range = computeFullChannelRange();
    return applyRangeWithSettle(range);
  }, [candles, analysis, symbol, timeframe, cleanMode, isFullScreen]);

  const handleFitFullChannel = () => {
    userAdjustedViewRef.current = false;
    const range = computeFullChannelRange();
    applyRangeWithSettle(range);
  };

  return (
    <div
      className={`relative w-full chart-stage-lighting select-none overflow-hidden ${
        isFullScreen
          ? 'flex-1 h-full min-h-0'
          : 'h-[360px] sm:h-[clamp(380px,54vh,520px)] xl:h-[clamp(420px,58vh,560px)]'
      }`}
    >
      <div ref={containerRef} className="absolute inset-0" />

      {activeSignalHud && (
        <div
          className="pointer-events-none absolute top-2.5 left-2.5 z-10 max-w-[calc(100%-5.75rem)] bg-white/92 backdrop-blur-sm border border-slate-200/85 rounded-lg px-2.5 py-1.5 shadow-sm flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px]"
          aria-label="Chart Decision Signal"
        >
          <span
            className={`inline-flex items-center gap-1 font-display font-bold whitespace-nowrap ${
              activeSignalHud.direction === 'UP'
                ? 'text-emerald-700'
                : activeSignalHud.direction === 'DOWN'
                ? 'text-rose-700'
                : activeSignalHud.direction === 'CONSOLIDATE'
                ? 'text-amber-700'
                : 'text-slate-700'
            }`}
          >
            {activeSignalHud.direction === 'UP' ? (
              <ArrowUp className="w-3.5 h-3.5 shrink-0" />
            ) : activeSignalHud.direction === 'DOWN' ? (
              <ArrowDown className="w-3.5 h-3.5 shrink-0" />
            ) : activeSignalHud.direction === 'CONSOLIDATE' ? (
              <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            ) : (
              <Pause className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{activeSignalHud.label}</span>
          </span>

          {activeSignalHud.entry !== null && (
            <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">
              Entry <strong className="text-amber-700">${formatPrice(activeSignalHud.entry)}</strong>
            </span>
          )}
          {activeSignalHud.target !== null && (
            <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">
              Target <strong className="text-emerald-700">${formatPrice(activeSignalHud.target)}</strong>
            </span>
          )}
          {activeSignalHud.stop !== null && (
            <span className="font-mono tabular-nums text-slate-600 whitespace-nowrap">
              Stop <strong className="text-rose-700">${formatPrice(activeSignalHud.stop)}</strong>
            </span>
          )}
        </div>
      )}

      {!cleanMode && analysis?.mainChannel && (
        <button
          type="button"
          onClick={handleFitFullChannel}
          title="Fit full Main Channel Top-to-Bottom"
          className="absolute bottom-8 left-2.5 z-10 tactile-key px-2 py-1 rounded-md text-[10px] font-mono font-semibold text-slate-700 hover:text-slate-950 cursor-pointer shadow-xs"
        >
          Fit Channel
        </button>
      )}
    </div>
  );
}
