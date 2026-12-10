import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart2,
  ChevronDown,
  Eye,
  EyeOff,
  GitBranch,
  Layers,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  Percent,
  RefreshCw,
  Split,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AIExplanationResponse,
  AnalysisMode,
  Candle,
  ConnectionStatus,
  FibOrientationMode,
  ManualChannelInput,
  MarketProvider,
  MarketSymbol,
  MultiTimeframeResult,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
  Timeframe,
  VolumePoolComparison,
} from './types/market';
import { MarketDataService } from './services/MarketDataService';
import { HistoricalCandleService } from './services/HistoricalCandleService';
import { LiveWebSocketService } from './services/LiveWebSocketService';
import { SignalHistoryService } from './services/SignalHistoryService';
import { StrategyValidationEngine } from './engines/StrategyValidationEngine';
import {
  LONG_TERM_TIMEFRAMES,
  MultiTimeframeEngine,
  SHORT_TERM_TIMEFRAMES,
  getModeTimeframes,
} from './engines/MultiTimeframeEngine';
import { AnalysisExplanationEngine } from './engines/AnalysisExplanationEngine';
import { MarketSummaryEngine } from './engines/MarketSummaryEngine';
import { ChartEngine, type OverlayVisibility } from './components/ChartEngine';
import {
  CoinSelectorSidebar,
  type BackgroundFavSummary,
} from './components/CoinSelectorSidebar';
import { AnalysisPanel } from './components/AnalysisPanel';
import { BottomWorkspace } from './components/BottomWorkspace';
import { MarketSummaryBox } from './components/MarketSummaryBox';
import { VolumePoolBoxes } from './components/VolumePoolBoxes';
import { formatPrice, formatTimestampUTC } from './utils/formatters';

export default function App() {
  // Market Symbols & Selector State
  const [symbols, setSymbols] = useState<MarketSymbol[]>([]);
  const [isLoadingSymbols, setIsLoadingSymbols] = useState(true);
  const [symbolError, setSymbolError] = useState<string | null>(null);
  const [selectedSymbol, setSelectedSymbol] = useState<string>('BTCUSDT');
  const [favorites, setFavorites] = useState<string[]>(() => MarketDataService.getFavorites());
  const [recentSymbols, setRecentSymbols] = useState<string[]>(() =>
    MarketDataService.getRecentlyViewed()
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [backgroundSummaries, setBackgroundSummaries] = useState<
    Record<string, BackgroundFavSummary>
  >({});

  // Mode & Timeframe State
  const [mode, setMode] = useState<AnalysisMode>('LONG_TERM');
  const [timeframe, setTimeframe] = useState<Timeframe>('4h');
  const [fibOrientation, setFibOrientation] = useState<FibOrientationMode>('USER_SPEC_6C');

  // Candle & Live Connection State
  const [candles, setCandles] = useState<Candle[]>([]);
  const [provider, setProvider] = useState<MarketProvider>('Binance');
  const [hasOrderSideVolume, setHasOrderSideVolume] = useState<boolean>(true);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('RECONNECTING');
  const [connectionDetail, setConnectionDetail] = useState<string>('Connecting to live feed...');
  const [lastUpdateMs, setLastUpdateMs] = useState<number>(Date.now());
  const [isLoadingChart, setIsLoadingChart] = useState<boolean>(true);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [chartError, setChartError] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [tradeFlow, setTradeFlow] = useState<{
    takerBuyRatio: number;
    sampleTradeCount: number;
  } | null>(null);

  // Strategy & AI Analysis State
  const [longTermMtf, setLongTermMtf] = useState<MultiTimeframeResult | null>(null);
  const [shortTermMtf, setShortTermMtf] = useState<MultiTimeframeResult | null>(null);
  const [aiExplanation, setAiExplanation] = useState<AIExplanationResponse | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState<boolean>(false);
  const [isRefreshingAllTfs, setIsRefreshingAllTfs] = useState<boolean>(false);
  const [summarySyncedAt, setSummarySyncedAt] = useState<number | null>(null);
  const lastMtfSymbolRef = useRef<string>('BTCUSDT');

  // History & Testing Mode State
  const [liveHistory, setLiveHistory] = useState<SignalValidationRecord[]>(() =>
    SignalHistoryService.getLiveRecords()
  );
  const [historicalHistory, setHistoricalHistory] = useState<SignalValidationRecord[]>(() =>
    SignalHistoryService.getHistoricalRecords()
  );
  const [testingMode, setTestingMode] = useState<boolean>(false);
  const [manualChannel, setManualChannel] = useState<ManualChannelInput | null>(null);
  const [isFullChart, setIsFullChart] = useState<boolean>(false);
  const [overlaysMenuOpen, setOverlaysMenuOpen] = useState<boolean>(false);
  const overlaysMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!overlaysMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (overlaysMenuRef.current && !overlaysMenuRef.current.contains(e.target as Node)) {
        setOverlaysMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOverlaysMenuOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [overlaysMenuOpen]);

  useEffect(() => {
    if (!isFullChart) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !overlaysMenuOpen) setIsFullChart(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullChart, overlaysMenuOpen]);

  const [overlays, setOverlays] = useState<OverlayVisibility>(() => {
    try {
      const saved = window.localStorage.getItem('blackmoney_overlays_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<OverlayVisibility>;
        return {
          mainChannel: parsed.mainChannel ?? true,
          secondaryChannel: parsed.secondaryChannel ?? true,
          minorChannel: parsed.minorChannel ?? false,
          fibonacci: parsed.fibonacci ?? true,
          formingFibonacci: parsed.formingFibonacci ?? true,
          markers: parsed.markers ?? true,
          volume: parsed.volume ?? true,
        };
      }
    } catch {
      // Ignore storage errors
    }
    return {
      mainChannel: true,
      secondaryChannel: true,
      minorChannel: false,
      fibonacci: true,
      formingFibonacci: true,
      markers: true,
      volume: true,
    };
  });

  useEffect(() => {
    try {
      window.localStorage.setItem('blackmoney_overlays_v1', JSON.stringify(overlays));
    } catch {
      // Ignore storage errors
    }
  }, [overlays]);

  const wsServiceRef = useRef<LiveWebSocketService | null>(null);
  const activeRunIdRef = useRef<number>(0);

  // Load verified markets
  const loadSymbols = useCallback(async () => {
    setIsLoadingSymbols(true);
    setSymbolError(null);
    try {
      const res = await MarketDataService.fetchVerifiedSymbols(true);
      setSymbols(res.symbols);
    } catch (err) {
      setSymbolError(err instanceof Error ? err.message : 'Unable to load markets');
    } finally {
      setIsLoadingSymbols(false);
    }
  }, []);

  useEffect(() => {
    void loadSymbols();
    const timer = window.setInterval(() => {
      void MarketDataService.fetchVerifiedSymbols(true)
        .then((res) => setSymbols(res.symbols))
        .catch(() => undefined);
    }, 45_000);
    return () => clearInterval(timer);
  }, [loadSymbols]);

  // Deterministic Single-Timeframe Analysis derived directly from live candles
  const singleAnalysis = useMemo<SingleTimeframeAnalysis | null>(() => {
    if (candles.length < 15) return null;
    return StrategyValidationEngine.analyzeSingleTimeframe(
      candles,
      timeframe,
      hasOrderSideVolume,
      fibOrientation
    );
  }, [candles, timeframe, hasOrderSideVolume, fibOrientation]);

  // Locked Main Channel Pool + Click-to-Count Live Forming Pool Snapshot
  const [countedPoolState, setCountedPoolState] = useState<{
    key: string;
    mainChannelId: string | null;
    pool: VolumePoolComparison;
    countedAt: number;
  } | null>(null);
  const [isCountingLive, setIsCountingLive] = useState(false);

  useEffect(() => {
    if (!singleAnalysis) return;
    const key = `${selectedSymbol}:${timeframe}`;
    const mainId = singleAnalysis.mainChannel?.id ?? null;
    if (
      !countedPoolState ||
      countedPoolState.key !== key ||
      countedPoolState.mainChannelId !== mainId
    ) {
      setCountedPoolState({
        key,
        mainChannelId: mainId,
        pool: singleAnalysis.volumePool,
        countedAt: Date.now(),
      });
    }
  }, [singleAnalysis, selectedSymbol, timeframe, countedPoolState]);

  const displayedVolumePool = useMemo<VolumePoolComparison | null>(() => {
    if (!singleAnalysis) return null;
    const key = `${selectedSymbol}:${timeframe}`;
    if (countedPoolState && countedPoolState.key === key) {
      return countedPoolState.pool;
    }
    return singleAnalysis.volumePool;
  }, [singleAnalysis, countedPoolState, selectedSymbol, timeframe]);

  const hasPendingLiveDelta = useMemo(() => {
    if (!singleAnalysis || !displayedVolumePool) return false;
    const liveTotal = singleAnalysis.volumePool.formingPool?.totalVolume ?? 0;
    const countedTotal = displayedVolumePool.formingPool?.totalVolume ?? 0;
    const liveBars = singleAnalysis.volumePool.formingPool?.candleCount ?? 0;
    const countedBars = displayedVolumePool.formingPool?.candleCount ?? 0;
    return liveBars !== countedBars || Math.abs(liveTotal - countedTotal) > 1e-8;
  }, [singleAnalysis, displayedVolumePool]);

  const handleCountLiveVolume = useCallback(async () => {
    if (isCountingLive) return;
    setIsCountingLive(true);
    const key = `${selectedSymbol}:${timeframe}`;
    try {
      const [freshRes, tfData] = await Promise.all([
        HistoricalCandleService.fetchKlines(selectedSymbol, timeframe, 1000, undefined, true),
        MarketDataService.fetchTradeFlow(selectedSymbol).catch(() => null),
      ]);
      if (tfData) setTradeFlow(tfData);

      const merged =
        candles.length > 0 && freshRes.candles.length > 0
          ? HistoricalCandleService.mergeHistoricalAndLive(
              candles.filter((c) => c.time < freshRes.candles[0].time),
              freshRes.candles
            )
          : freshRes.candles;

      setCandles(merged);
      setProvider(freshRes.provider);
      setHasOrderSideVolume(freshRes.hasOrderSideVolume);
      setLastUpdateMs(freshRes.fetchedAt);

      if (merged.length >= 15) {
        const freshAnalysis = StrategyValidationEngine.analyzeSingleTimeframe(
          merged,
          timeframe,
          freshRes.hasOrderSideVolume,
          fibOrientation
        );
        setCountedPoolState({
          key,
          mainChannelId: freshAnalysis.mainChannel?.id ?? null,
          pool: freshAnalysis.volumePool,
          countedAt: Date.now(),
        });
      }
    } catch {
      if (singleAnalysis) {
        setCountedPoolState({
          key,
          mainChannelId: singleAnalysis.mainChannel?.id ?? null,
          pool: singleAnalysis.volumePool,
          countedAt: Date.now(),
        });
      }
    } finally {
      setIsCountingLive(false);
    }
  }, [isCountingLive, selectedSymbol, timeframe, candles, fibOrientation, singleAnalysis]);

  const activeMtf = mode === 'LONG_TERM' ? longTermMtf : shortTermMtf;

  const validationRecord = useMemo<SignalValidationRecord | null>(() => {
    if (!singleAnalysis) return null;
    const fallbackMtf: MultiTimeframeResult = activeMtf ?? {
      mode,
      timeframes: getModeTimeframes(mode),
      analyses: { [timeframe]: singleAnalysis },
      higherTimeframeBias: singleAnalysis.trend,
      lowerTimeframeBias: singleAnalysis.trend,
      alignment: 'NO_CONFIRMED_SETUP',
      alignmentLabel: 'Pending Full MTF Scan',
    };
    return StrategyValidationEngine.buildValidationRecord({
      coin: selectedSymbol,
      exchange: provider,
      mode,
      activeTimeframe: timeframe,
      singleAnalysis,
      mtf: fallbackMtf,
      recordKind: 'LIVE',
    });
  }, [singleAnalysis, activeMtf, selectedSymbol, provider, mode, timeframe]);

  // Run Gemini explanation against deterministic validation record
  const runAIExplanation = useCallback(
    async (
      rec: SignalValidationRecord,
      sa: SingleTimeframeAnalysis,
      mtfResult: MultiTimeframeResult
    ) => {
      setIsGeneratingAI(true);
      setAiError(null);
      try {
        const res = await AnalysisExplanationEngine.generateExplanation({
          validationRecord: rec,
          fibonacci: sa.fibonacci,
          volume: sa.volume,
          volumePool: sa.volumePool,
          xxx: sa.xxx,
          multiTimeframe: mtfResult,
        });
        setAiExplanation(res);
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'AI explanation failed');
      } finally {
        setIsGeneratingAI(false);
      }
    },
    []
  );

  // Full BLACKMONEY Analysis workflow (MTF + Validation Record + Non-Repainting History + Gemini AI)
  const handleAnalyze = useCallback(
    async (
      targetSymbol = selectedSymbol,
      targetMode = mode,
      targetTimeframe = timeframe,
      preloadedCandles?: Candle[],
      preloadedOrderSide?: boolean,
      currentProvider?: MarketProvider
    ) => {
      setIsAnalyzing(true);
      try {
        const cList = preloadedCandles ?? candles;
        const hasOrd = preloadedOrderSide ?? hasOrderSideVolume;
        const prov = currentProvider ?? provider;

        const mtfResult = await MultiTimeframeEngine.analyzeMode(
          targetSymbol,
          targetMode,
          fibOrientation,
          cList.length > 0 ? { [targetTimeframe]: { candles: cList, hasOrderSideVolume: hasOrd } } : undefined
        );

        if (targetMode === 'LONG_TERM') {
          setLongTermMtf(mtfResult);
        } else {
          setShortTermMtf(mtfResult);
        }
        setSummarySyncedAt(Date.now());

        // Quietly evaluate the opposite mode as well so all 6 timeframes are populated
        const otherMode: AnalysisMode = targetMode === 'LONG_TERM' ? 'SHORT_TERM' : 'LONG_TERM';
        void MultiTimeframeEngine.analyzeMode(targetSymbol, otherMode, fibOrientation)
          .then((otherRes) => {
            if (otherMode === 'LONG_TERM') setLongTermMtf(otherRes);
            else setShortTermMtf(otherRes);
            setSummarySyncedAt(Date.now());
          })
          .catch(() => undefined);

        const tfAnalysis =
          mtfResult.analyses[targetTimeframe] ??
          (cList.length >= 15
            ? StrategyValidationEngine.analyzeSingleTimeframe(
                cList,
                targetTimeframe,
                hasOrd,
                fibOrientation
              )
            : null);

        if (tfAnalysis) {
          const rec = StrategyValidationEngine.buildValidationRecord({
            coin: targetSymbol,
            exchange: prov,
            mode: targetMode,
            activeTimeframe: targetTimeframe,
            singleAnalysis: tfAnalysis,
            mtf: mtfResult,
            recordKind: 'LIVE',
          });
          const updated = SignalHistoryService.recordSignal(rec);
          setLiveHistory(updated.live);

          // Also record a historical snapshot from closed candle anchor if confirmed or forming
          if (cList.length > 25) {
            const histCandles = cList.slice(0, -1).map((c) => ({ ...c, isClosed: true }));
            const histAnalysis = StrategyValidationEngine.analyzeSingleTimeframe(
              histCandles,
              targetTimeframe,
              hasOrd,
              fibOrientation
            );
            const histRec = StrategyValidationEngine.buildValidationRecord({
              coin: targetSymbol,
              exchange: prov,
              mode: targetMode,
              activeTimeframe: targetTimeframe,
              singleAnalysis: histAnalysis,
              mtf: mtfResult,
              recordKind: 'HISTORICAL',
            });
            const updatedHist = SignalHistoryService.recordSignal(histRec);
            setHistoricalHistory(updatedHist.historical);
          }

          await runAIExplanation(rec, tfAnalysis, mtfResult);
        }
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Analysis failed');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [selectedSymbol, mode, timeframe, candles, hasOrderSideVolume, provider, fibOrientation, runAIExplanation]
  );

  // Load chart candles & connect real-time WebSocket when symbol or timeframe changes
  const loadMarketChart = useCallback(
    async (sym: string, tf: Timeframe, triggerFullAnalyze = true) => {
      const runId = ++activeRunIdRef.current;
      setIsLoadingChart(true);
      setCandles([]);
      setTradeFlow(null);
      setChartError(null);
      setFallbackNotice(null);
      setAiExplanation(null);
      setAiError(null);
      if (lastMtfSymbolRef.current !== sym) {
        lastMtfSymbolRef.current = sym;
        setLongTermMtf(null);
        setShortTermMtf(null);
        setSummarySyncedAt(null);
      }

      if (wsServiceRef.current) {
        wsServiceRef.current.disconnect();
      }

      try {
        const res = await HistoricalCandleService.fetchKlines(sym, tf, 1000);
        if (activeRunIdRef.current !== runId) return;

        setCandles(res.candles);
        setProvider(res.provider);
        setHasOrderSideVolume(res.hasOrderSideVolume);
        setLastUpdateMs(res.fetchedAt);
        setFallbackNotice(res.fallbackReason ? `Using ${res.provider}: ${res.fallbackReason}` : null);
        setIsLoadingChart(false);

        // Fetch live order-side tradeflow from Binance
        void MarketDataService.fetchTradeFlow(sym).then((tfData) => {
          if (activeRunIdRef.current === runId) {
            setTradeFlow(tfData);
          }
        });

        // Connect live WebSocket stream
        const ws = new LiveWebSocketService();
        wsServiceRef.current = ws;
        ws.connect(sym, tf, {
          onCandleUpdate: (liveCandle, liveProv) => {
            if (activeRunIdRef.current !== runId) return;
            setLastUpdateMs(Date.now());
            setProvider(liveProv);
            setCandles((prev) => {
              if (prev.length === 0) return [liveCandle];
              const last = prev[prev.length - 1];
              if (last.time === liveCandle.time) {
                const copy = prev.slice();
                copy[copy.length - 1] = liveCandle;
                return copy;
              }
              if (liveCandle.time > last.time) {
                // Mark previous candle closed cleanly
                const updatedPrev = prev.map((c, idx) =>
                  idx === prev.length - 1 ? { ...c, isClosed: true } : c
                );
                return [...updatedPrev, liveCandle];
              }
              return prev;
            });
          },
          onStatusChange: (status, detail) => {
            if (activeRunIdRef.current !== runId) return;
            setConnectionStatus(status);
            setConnectionDetail(detail);
          },
        });

        if (triggerFullAnalyze) {
          const targetMode: AnalysisMode = LONG_TERM_TIMEFRAMES.includes(tf)
            ? 'LONG_TERM'
            : 'SHORT_TERM';
          void handleAnalyze(
            sym,
            targetMode,
            tf,
            res.candles,
            res.hasOrderSideVolume,
            res.provider
          );
        }
      } catch (err) {
        if (activeRunIdRef.current !== runId) return;
        setChartError(
          err instanceof Error
            ? err.message
            : `Unable to load real market data for ${sym} (${tf}).`
        );
        setConnectionStatus('ERROR');
        setConnectionDetail('Market data request failed');
        setIsLoadingChart(false);
      }
    },
    [handleAnalyze]
  );

  useEffect(() => {
    void loadMarketChart(selectedSymbol, timeframe, true);
    return () => {
      wsServiceRef.current?.disconnect();
    };
  }, [selectedSymbol, timeframe]);

  // Historical pagination when user scrolls left or clicks Load Earlier
  const handleLoadMoreHistory = useCallback(async () => {
    if (isLoadingHistory || candles.length === 0) return;
    setIsLoadingHistory(true);
    try {
      const oldestSec = candles[0].time;
      const endTimeMs = oldestSec * 1000 - 1;
      const olderRes = await HistoricalCandleService.fetchKlines(
        selectedSymbol,
        timeframe,
        300,
        endTimeMs
      );
      if (olderRes.candles.length > 0) {
        setCandles((prev) => HistoricalCandleService.mergeHistoricalAndLive(olderRes.candles, prev));
      }
    } catch {
      // Silently ignore pagination end if exchange has no earlier bars
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isLoadingHistory, candles, selectedSymbol, timeframe]);

  // Automatic background analysis for favorite coins
  useEffect(() => {
    if (favorites.length === 0) return;
    let index = 0;
    const runNextFav = async () => {
      const favList = favorites.filter((s) => s !== selectedSymbol);
      if (favList.length === 0) return;
      const sym = favList[index % favList.length];
      index += 1;
      try {
        const res = await HistoricalCandleService.fetchKlines(sym, timeframe, 180);
        const analysis = StrategyValidationEngine.analyzeSingleTimeframe(
          res.candles,
          timeframe,
          res.hasOrderSideVolume,
          fibOrientation
        );
        setBackgroundSummaries((prev) => ({
          ...prev,
          [sym]: {
            trend: analysis.trend,
            status: analysis.signalStatus,
            updatedAt: Date.now(),
          },
        }));
      } catch {
        // Skip failed background scan silently
      }
    };

    const initialTimer = window.setTimeout(() => void runNextFav(), 2500);
    const intervalTimer = window.setInterval(() => void runNextFav(), 18_000);
    return () => {
      clearTimeout(initialTimer);
      clearInterval(intervalTimer);
    };
  }, [favorites, selectedSymbol, timeframe, fibOrientation]);

  const handleSelectSymbol = (sym: string) => {
    setSelectedSymbol(sym);
    setRecentSymbols(MarketDataService.recordViewed(sym));
    setManualChannel(null);
  };

  const handleToggleFavorite = (sym: string) => {
    setFavorites(MarketDataService.toggleFavorite(sym));
  };

  const handleSwitchMode = (nextMode: AnalysisMode) => {
    setMode(nextMode);
    const allowed = getModeTimeframes(nextMode);
    if (!allowed.includes(timeframe)) {
      setTimeframe(nextMode === 'LONG_TERM' ? '4h' : '15m');
    } else {
      void handleAnalyze(selectedSymbol, nextMode, timeframe);
    }
  };

  const handleSelectTimeframe = (tf: Timeframe) => {
    const nextMode: AnalysisMode = LONG_TERM_TIMEFRAMES.includes(tf) ? 'LONG_TERM' : 'SHORT_TERM';
    setMode(nextMode);
    setTimeframe(tf);
  };

  const activeCoinMeta = useMemo(
    () => symbols.find((s) => s.symbol === selectedSymbol) ?? null,
    [symbols, selectedSymbol]
  );

  const latestCandle = candles[candles.length - 1];
  const displayPrice = latestCandle?.close ?? activeCoinMeta?.price ?? null;

  const handleRefreshAllTimeframes = useCallback(async () => {
    if (isRefreshingAllTfs) return;
    setIsRefreshingAllTfs(true);
    try {
      const preloaded =
        candles.length > 0
          ? { [timeframe]: { candles, hasOrderSideVolume } }
          : undefined;
      const { longTerm, shortTerm } = await MultiTimeframeEngine.analyzeAllTimeframes(
        selectedSymbol,
        fibOrientation,
        preloaded
      );
      setLongTermMtf(longTerm);
      setShortTermMtf(shortTerm);
      setSummarySyncedAt(Date.now());
    } catch {
      // Keep existing MTF snapshots on transient network failure
    } finally {
      setIsRefreshingAllTfs(false);
    }
  }, [isRefreshingAllTfs, candles, timeframe, hasOrderSideVolume, selectedSymbol, fibOrientation]);

  const globalMarketSummary = useMemo(() => {
    const merged: Partial<Record<Timeframe, SingleTimeframeAnalysis | null>> = {
      ...(longTermMtf?.analyses as Partial<Record<Timeframe, SingleTimeframeAnalysis>> | undefined),
      ...(shortTermMtf?.analyses as Partial<Record<Timeframe, SingleTimeframeAnalysis>> | undefined),
    };
    if (singleAnalysis) {
      merged[timeframe] = displayedVolumePool
        ? { ...singleAnalysis, volumePool: displayedVolumePool }
        : singleAnalysis;
    }
    return MarketSummaryEngine.summarize(selectedSymbol, merged, displayPrice);
  }, [longTermMtf, shortTermMtf, singleAnalysis, displayedVolumePool, timeframe, selectedSymbol, displayPrice]);

  const connLabel =
    connectionStatus === 'LIVE_WS'
      ? 'Live WebSocket'
      : connectionStatus === 'LIVE_POLL'
      ? 'Live REST Sync'
      : connectionStatus === 'RECONNECTING'
      ? 'Reconnecting'
      : connectionStatus === 'STALE'
      ? 'Stale Data Warning'
      : 'Connection Error';

  const connColor =
    connectionStatus === 'LIVE_WS' || connectionStatus === 'LIVE_POLL'
      ? 'text-emerald-600'
      : connectionStatus === 'RECONNECTING' || connectionStatus === 'STALE'
      ? 'text-amber-600'
      : 'text-rose-600';

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F6F9] text-slate-900 p-2 sm:p-2.5 gap-2.5">
      {/* Top Bar */}
      <header className="h-14 px-4 slab-surface rounded-xl flex items-center justify-between gap-6 shrink-0">
        {/* Zone 1: Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            aria-label="Open markets"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            BLACKMONEY <span className="text-sky-600 font-semibold">AI</span>
          </span>
        </div>

        {/* Zone 2: Minimal Live Status */}
        <div className="hidden md:flex items-center gap-2.5 text-xs font-mono tabular-nums text-slate-500 truncate">
          <span className="font-semibold text-slate-900">
            {activeCoinMeta?.baseAsset ?? selectedSymbol.replace('USDT', '')}/USDT
          </span>
          <span aria-hidden="true">·</span>
          <span>{provider}</span>
          <span aria-hidden="true">·</span>
          <span className={`flex items-center gap-1.5 ${connColor}`} title={connectionDetail}>
            {(connectionStatus === 'LIVE_WS' || connectionStatus === 'LIVE_POLL') && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            )}
            {connLabel}
          </span>
          <span className="hidden xl:inline" aria-hidden="true">·</span>
          <span className="hidden xl:inline">{formatTimestampUTC(lastUpdateMs)}</span>
        </div>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden sm:flex items-center recessed-well p-1 rounded-lg">
            <button
              type="button"
              onClick={() => handleSwitchMode('LONG_TERM')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                mode === 'LONG_TERM' ? 'tactile-key text-slate-900 font-semibold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Long-Term
            </button>
            <button
              type="button"
              onClick={() => handleSwitchMode('SHORT_TERM')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap ${
                mode === 'SHORT_TERM' ? 'tactile-key text-slate-900 font-semibold' : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Short-Term
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleAnalyze()}
            disabled={isAnalyzing || candles.length < 15}
            className="tactile-cta px-4 py-1.5 text-xs font-semibold text-white rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isAnalyzing ? 'Analyzing...' : 'Analyze'}
          </button>
        </div>
      </header>

      {/* Main Architectural Grid */}
      <div className="flex-1 flex flex-col lg:flex-row gap-2.5 min-h-0">
        <CoinSelectorSidebar
          symbols={symbols}
          selectedSymbol={selectedSymbol}
          favorites={favorites}
          recentSymbols={recentSymbols}
          backgroundSummaries={backgroundSummaries}
          onSelectSymbol={handleSelectSymbol}
          onToggleFavorite={handleToggleFavorite}
          isLoadingSymbols={isLoadingSymbols}
          symbolError={symbolError}
          onRetrySymbols={() => void loadSymbols()}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
        />

        <div className="flex-1 flex flex-col gap-2.5 min-w-0">
          {/* Chart & Inspector Primary Slab */}
          <div
            className={
              isFullChart
                ? 'fixed inset-0 z-50 bg-white flex flex-col overflow-hidden'
                : 'slab-surface rounded-xl overflow-hidden flex flex-col'
            }
          >
            {/* Toolbar */}
            <div className="px-4 py-2.5 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <h1 className="font-display font-bold text-base text-slate-900 whitespace-nowrap">
                      {activeCoinMeta?.baseAsset ?? selectedSymbol.replace('USDT', '')}/USDT
                    </h1>
                    {activeCoinMeta?.name && (
                      <span className="text-xs text-slate-500 truncate">{activeCoinMeta.name}</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 md:hidden">
                    {provider} · <span className={connColor}>{connLabel}</span>
                  </div>
                </div>

                <div className="pl-4 border-l border-slate-200 font-mono tabular-nums flex items-baseline gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {displayPrice ? `$${formatPrice(displayPrice)}` : '—'}
                  </span>
                  {activeCoinMeta && (
                    <span
                      className={`text-xs font-medium ${
                        activeCoinMeta.priceChangePercent24h >= 0
                          ? 'text-emerald-600'
                          : 'text-rose-600'
                      }`}
                    >
                      {activeCoinMeta.priceChangePercent24h >= 0 ? '+' : ''}
                      {activeCoinMeta.priceChangePercent24h.toFixed(2)}%
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Timeframes */}
                <div className="flex items-center gap-1 recessed-well p-1 rounded-lg">
                  {LONG_TERM_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => handleSelectTimeframe(tf)}
                      className={`px-2 py-1 text-xs font-mono rounded-md cursor-pointer transition-all ${
                        timeframe === tf
                          ? 'tactile-key text-sky-700 font-semibold'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                  <span className="text-slate-300 px-0.5">|</span>
                  {SHORT_TERM_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => handleSelectTimeframe(tf)}
                      className={`px-2 py-1 text-xs font-mono rounded-md cursor-pointer transition-all ${
                        timeframe === tf
                          ? 'tactile-key text-sky-700 font-semibold'
                          : 'text-slate-500 hover:text-slate-900'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                </div>

                {/* Overlays */}
                <div className="flex items-center gap-1.5 text-[11px]">
                  <div className="relative" ref={overlaysMenuRef}>
                    <button
                      type="button"
                      onClick={() => setOverlaysMenuOpen((v) => !v)}
                      aria-expanded={overlaysMenuOpen}
                      title="Show or hide chart overlays"
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                        overlaysMenuOpen
                          ? 'tactile-key text-sky-700 border border-sky-500/40 bg-sky-50/70'
                          : 'tactile-key text-slate-700 hover:text-slate-950'
                      }`}
                    >
                      <Layers className="w-3.5 h-3.5 text-sky-600" />
                      <span>Overlays</span>
                      <span className="font-mono text-[10px] text-slate-500">
                        {Object.values(overlays).filter(Boolean).length}/{Object.keys(overlays).length}
                      </span>
                      <ChevronDown
                        className={`w-3 h-3 text-slate-400 transition-transform ${
                          overlaysMenuOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {overlaysMenuOpen && (
                      <div className="absolute left-0 xl:left-auto xl:right-0 top-full mt-2 w-52 slab-raised rounded-xl p-1.5 z-40">
                        <div className="flex items-center justify-between px-2 py-1 mb-1 border-b border-slate-200/70">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                            Chart Overlays
                          </span>
                          <button
                            type="button"
                            onClick={() => setOverlaysMenuOpen(false)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 rounded cursor-pointer"
                            title="Hide menu"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-col gap-0.5">
                          {(
                            [
                              ['mainChannel', 'Old Main', TrendingUp, 'text-amber-600', 'Keep Old Main Channel (Peak to Bottom) highlighted'],
                              ['secondaryChannel', 'Forming', Activity, 'text-emerald-600', 'Show Forming / Counter Channel'],
                              ['minorChannel', 'Minor', GitBranch, 'text-violet-600', 'Show Minor Channel'],
                              ['fibonacci', 'Main Fib', Percent, 'text-sky-600', 'Show Main Fibonacci Levels & 23.61% Zone'],
                              ['formingFibonacci', 'Form Fib', Split, 'text-cyan-600', 'Double Fib: Show Forming Channel Fibonacci levels'],
                              ['markers', 'Marks', MapPin, 'text-sky-600', 'Show Touch, Wick & XXX Markers'],
                              ['volume', 'Vol', BarChart2, 'text-emerald-600', 'Show Volume Bars'],
                            ] as Array<[keyof OverlayVisibility, string, typeof TrendingUp, string, string]>
                          ).map(([key, label, Icon, iconColor, tooltip]) => {
                            const active = overlays[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                onClick={() => setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))}
                                title={tooltip}
                                className={`w-full px-2 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                  active
                                    ? 'bg-slate-100/90 text-slate-900 hover:bg-slate-100'
                                    : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? iconColor : 'text-slate-400'}`} />
                                  <span className="truncate font-medium">{label}</span>
                                </span>
                                {active ? (
                                  <Eye className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                                ) : (
                                  <EyeOff className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsFullChart((v) => !v)}
                    title={isFullChart ? 'Exit full chart (Esc)' : 'View full chart'}
                    className={`px-2.5 py-1 rounded-md transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      isFullChart
                        ? 'tactile-key text-sky-700 border border-sky-500/40 bg-sky-50/70'
                        : 'tactile-key text-slate-700 hover:text-slate-950'
                    }`}
                  >
                    {isFullChart ? (
                      <>
                        <Minimize2 className="w-3 h-3 text-sky-600" />
                        <span>Exit Full</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3 h-3 text-sky-600" />
                        <span>View Full</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {(fallbackNotice || connectionStatus === 'STALE') && (
              <div className="px-4 py-1.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-800">
                {fallbackNotice || connectionDetail}
              </div>
            )}

            {/* Chart + Right Inspector */}
            <div className="flex-1 flex flex-col xl:flex-row min-h-0">
              <main className="flex-1 min-w-0 relative flex flex-col">
                {chartError ? (
                  <div className="flex-1 min-h-[460px] flex flex-col items-center justify-center p-6 text-center space-y-3 chart-stage-lighting">
                    <AlertCircle className="w-8 h-8 text-rose-600" />
                    <div className="text-sm font-medium text-slate-800">
                      Market Data Unavailable
                    </div>
                    <p className="text-xs text-slate-500 max-w-md">{chartError}</p>
                    <button
                      type="button"
                      onClick={() => void loadMarketChart(selectedSymbol, timeframe, true)}
                      className="tactile-key px-4 py-2 text-xs font-medium text-slate-800 rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Retry
                    </button>
                  </div>
                ) : isLoadingChart && candles.length === 0 ? (
                  <div className="flex-1 min-h-[460px] flex items-center justify-center chart-stage-lighting">
                    <div className="text-xs font-mono text-slate-500">
                      Loading {selectedSymbol} · {timeframe.toUpperCase()}...
                    </div>
                  </div>
                ) : (
                  <ChartEngine
                    key={selectedSymbol}
                    symbol={selectedSymbol}
                    timeframe={timeframe}
                    candles={candles}
                    analysis={singleAnalysis}
                    overlays={overlays}
                    manualChannel={manualChannel}
                    testingMode={testingMode}
                    onLoadMoreHistory={() => void handleLoadMoreHistory()}
                    isLoadingHistory={isLoadingHistory}
                    isFullScreen={isFullChart}
                    onToggleFullScreen={() => setIsFullChart((v) => !v)}
                  />
                )}
              </main>

              {!isFullChart && (
                <AnalysisPanel
                  symbol={selectedSymbol}
                  analysis={singleAnalysis}
                  volumePoolOverride={displayedVolumePool}
                  mtf={activeMtf}
                  validationRecord={validationRecord}
                  aiExplanation={aiExplanation}
                  aiError={aiError}
                  isGeneratingAI={isGeneratingAI}
                  onRetryAI={() => {
                    if (validationRecord && singleAnalysis && activeMtf) {
                      void runAIExplanation(validationRecord, singleAnalysis, activeMtf);
                    } else {
                      void handleAnalyze();
                    }
                  }}
                  fibOrientation={fibOrientation}
                  onChangeFibOrientation={setFibOrientation}
                  showFormingFib={overlays.formingFibonacci}
                  onToggleFormingFib={() =>
                    setOverlays((prev) => ({ ...prev, formingFibonacci: !prev.formingFibonacci }))
                  }
                  tradeFlow={tradeFlow}
                />
              )}
            </div>
          </div>

          {!isFullChart && displayedVolumePool && (
            <VolumePoolBoxes
              symbol={selectedSymbol}
              volumePool={displayedVolumePool}
              onCountLive={() => void handleCountLiveVolume()}
              isCountingLive={isCountingLive}
              lastCountedAt={
                countedPoolState?.key === `${selectedSymbol}:${timeframe}`
                  ? countedPoolState.countedAt
                  : null
              }
              hasPendingLiveDelta={hasPendingLiveDelta}
            />
          )}

          {!isFullChart && (
            <MarketSummaryBox
              summary={globalMarketSummary}
              activeChartTimeframe={timeframe}
              onSelectChartTimeframe={handleSelectTimeframe}
              onRefreshAllTimeframes={() => void handleRefreshAllTimeframes()}
              isRefreshingAll={isRefreshingAllTfs}
              lastSyncedAt={summarySyncedAt}
            />
          )}

          <BottomWorkspace
            symbol={selectedSymbol}
            activeMode={mode}
            longTermMtf={longTermMtf}
            shortTermMtf={shortTermMtf}
            liveHistory={liveHistory}
            historicalHistory={historicalHistory}
            onClearHistory={(kind) => {
              SignalHistoryService.clearRecords(kind);
              if (kind === 'LIVE') setLiveHistory([]);
              else setHistoricalHistory([]);
            }}
            onSelectTimeframe={handleSelectTimeframe}
            candles={candles}
            autoChannel={singleAnalysis?.mainChannel ?? singleAnalysis?.secondaryChannel ?? null}
            testingMode={testingMode}
            onToggleTestingMode={setTestingMode}
            manualChannel={manualChannel}
            onUpdateManualChannel={setManualChannel}
          />
        </div>
      </div>

      {/* Minimal Footer */}
      <footer className="px-3 py-1.5 text-[11px] text-slate-500 flex items-center justify-between gap-2">
        <span>BLACKMONEY AI</span>
        <span>Analysis Only · No Execution</span>
      </footer>
    </div>
  );
}
