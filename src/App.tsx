import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart2,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  Flame,
  History,
  KeyRound,
  Layers,
  LogOut,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  Percent,
  Play,
  RefreshCw,
  ShieldCheck,
  Split,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AnalysisMode,
  Candle,
  ConnectionStatus,
  MarketProvider,
  MarketSymbol,
  MultiTimeframeResult,
  PoolScannerResponse,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
  Timeframe,
  TrackedAnalysisRecord,
  VolumePoolComparison,
} from './types/market';
import { MarketDataService } from './services/MarketDataService';
import { FULL_CHANNEL_CANDLE_LIMIT, HistoricalCandleService } from './services/HistoricalCandleService';
import { LiveWebSocketService } from './services/LiveWebSocketService';
import { HARDCODED_STRATEGY_FIB_MODE } from './engines/FibonacciEngine';
import { StrategyValidationEngine } from './engines/StrategyValidationEngine';
import {
  LONG_TERM_TIMEFRAMES,
  MultiTimeframeEngine,
  SHORT_TERM_TIMEFRAMES,
  getModeTimeframes,
} from './engines/MultiTimeframeEngine';
import { ChartEngine, type OverlayVisibility } from './components/ChartEngine';
import {
  CoinSelectorSidebar,
  type BackgroundFavSummary,
} from './components/CoinSelectorSidebar';
import { AnalysisPanel } from './components/AnalysisPanel';
import { MarketSummaryBox } from './components/MarketSummaryBox';
import { PublicDecisionCard } from './components/PublicDecisionCard';
import { TradeCalculatorCard } from './components/TradeCalculatorCard';
import { TargetLifecycleBanner } from './components/TargetLifecycleBanner';
import { PoolScanner15mPanel } from './components/PoolScanner15mPanel';
import { UserHistoryPanel } from './components/UserHistoryPanel';
import { LiveAlertToasts, type LiveAlertToastItem } from './components/LiveAlertToasts';
import { AdvanceAccessModal } from './components/AdvanceAccessModal';
import { SecretAdminPanel } from './components/SecretAdminPanel';
import { StrategyBookModal } from './components/StrategyBookModal';
import {
  AuthRequestError,
  AuthService,
  type AuthSessionResponse,
  type PublicAuthUser,
} from './services/AuthService';
import { UserHistoryService } from './services/UserHistoryService';
import { PoolScannerService } from './services/PoolScannerService';
import {
  buildLockedRecordFromAnalysis,
  evaluateLiveTrackingUpdate,
  isNewReversalReady,
} from './utils/targetLifecycle';
import { evaluateLiveStrategyAlert } from './utils/strategyAlerts';
import { formatPrice, formatTimestampUTC } from './utils/formatters';

const CLEAN_PUBLIC_OVERLAYS: OverlayVisibility = {
  mainChannel: false,
  secondaryChannel: false,
  fibonacci: false,
  formingFibonacci: false,
  markers: false,
  volume: false,
};

const DESIGN_APP_WIDTH = 600;

export default function App() {
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    typeof window === 'undefined'
      ? { width: DESIGN_APP_WIDTH, height: 800 }
      : {
          width: document.documentElement.clientWidth || window.innerWidth,
          height: document.documentElement.clientHeight || window.innerHeight,
        }
  );

  useEffect(() => {
    const syncViewport = () => {
      const width = document.documentElement.clientWidth || window.innerWidth;
      const height = document.documentElement.clientHeight || window.innerHeight;
      setViewportSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
    };
  }, []);

  const uiScale =
    viewportSize.width > 0 && viewportSize.width < DESIGN_APP_WIDTH
      ? viewportSize.width / DESIGN_APP_WIDTH
      : 1;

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

  // Mode & Timeframe State (Strategy orientation is permanently hardcoded to BLACKMONEY)
  const [mode, setMode] = useState<AnalysisMode>('LONG_TERM');
  const [timeframe, setTimeframe] = useState<Timeframe>('4h');
  const fibOrientation = HARDCODED_STRATEGY_FIB_MODE;

  // Candle & Live Connection State
  const [candles, setCandles] = useState<Candle[]>([]);
  const [candlesScope, setCandlesScope] = useState<{ symbol: string; timeframe: Timeframe } | null>(null);
  const [analysisScopeAnchor, setAnalysisScopeAnchor] = useState<{
    symbol: string;
    timeframe: Timeframe;
    startTime: number;
  } | null>(null);
  const [analyzeFitNonce, setAnalyzeFitNonce] = useState<number>(0);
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

  // Strategy Analysis State
  const [longTermMtf, setLongTermMtf] = useState<MultiTimeframeResult | null>(null);
  const [shortTermMtf, setShortTermMtf] = useState<MultiTimeframeResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const lastMtfSymbolRef = useRef<string>('BTCUSDT');
  const [isFullChart, setIsFullChart] = useState<boolean>(false);
  const [overlaysMenuOpen, setOverlaysMenuOpen] = useState<boolean>(false);
  const overlaysMenuRef = useRef<HTMLDivElement | null>(null);

  // Public + Advance Auth & View Mode State (in-memory Bearer session only)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<PublicAuthUser | null>(null);
  const [accessModalOpen, setAccessModalOpen] = useState<boolean>(false);
  const [strategyBookOpen, setStrategyBookOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'PUBLIC' | 'ADVANCE'>('PUBLIC');

  // Secret Admin Console State (8-tap trigger active ONLY when hardcoded admin is signed in)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(false);
  const brandTapCountRef = useRef<number>(0);
  const brandTapTimerRef = useRef<number | null>(null);

  // Per-Timeframe Analyze-on-Demand, Target Lock History & 15M Pool Scanner State
  const [trackedHistory, setTrackedHistory] = useState<TrackedAnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [scannerData, setScannerData] = useState<PoolScannerResponse | null>(null);
  const [scannerLoading, setScannerLoading] = useState<boolean>(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const [workspaceView, setWorkspaceView] = useState<'CHART' | 'OPPORTUNITIES' | 'HISTORY'>('CHART');
  const pendingAutoAnalyzeRef = useRef<{ symbol: string; timeframe: Timeframe } | null>(null);
  const lastLiveHistorySyncRef = useRef<number>(0);
  const [liveAlertToasts, setLiveAlertToasts] = useState<LiveAlertToastItem[]>([]);
  const lastAlertSignatureByPairRef = useRef<Record<string, string>>({});

  const effectiveAdvanceMode = Boolean(authUser?.premiumActive && viewMode === 'ADVANCE');

  useEffect(() => {
    let active = true;
    void AuthService.getSession()
      .then((res) => {
        if (!active) return;
        if (res.user) {
          setAuthUser(res.user);
          if (res.user.premiumActive) {
            setViewMode('ADVANCE');
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (brandTapTimerRef.current !== null) {
        window.clearTimeout(brandTapTimerRef.current);
      }
    };
  }, []);

  const handleSessionUpdated = useCallback((res: AuthSessionResponse) => {
    if (res.token) setAuthToken(res.token);
    setAuthUser(res.user);
    if (res.user?.premiumActive) {
      setViewMode('ADVANCE');
    } else {
      setViewMode('PUBLIC');
      setWorkspaceView((prev) => (prev === 'OPPORTUNITIES' ? 'CHART' : prev));
    }
    if (!res.user?.isAdmin) {
      setAdminToken(null);
      setAdminPanelOpen(false);
    }
  }, []);

  const handleSignOut = useCallback(() => {
    setAuthToken(null);
    setAuthUser(null);
    setAdminToken(null);
    setAdminPanelOpen(false);
    brandTapCountRef.current = 0;
    setViewMode('PUBLIC');
    setWorkspaceView('CHART');
    setTrackedHistory([]);
    setScannerData(null);
    setScannerError(null);
    setOverlaysMenuOpen(false);
  }, []);

  const handleTwoFactorStatusChange = useCallback((enabled: boolean) => {
    setAuthUser((prev) => {
      if (!prev || prev.twoFactorEnabled === enabled) return prev;
      return { ...prev, twoFactorEnabled: enabled };
    });
  }, []);

  const handleBrandTap = useCallback(() => {
    if (!authUser?.isAdmin) return;
    brandTapCountRef.current += 1;
    if (brandTapTimerRef.current !== null) {
      window.clearTimeout(brandTapTimerRef.current);
    }
    if (brandTapCountRef.current >= 8) {
      brandTapCountRef.current = 0;
      brandTapTimerRef.current = null;
      setAdminPanelOpen(true);
      return;
    }
    brandTapTimerRef.current = window.setTimeout(() => {
      brandTapCountRef.current = 0;
      brandTapTimerRef.current = null;
    }, 2500);
  }, [authUser?.isAdmin]);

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
  const repairedStaleTargetsRef = useRef<Set<string>>(new Set());
  const liveTickBufferRef = useRef<{
    candle: Candle;
    provider: MarketProvider;
    runId: number;
  } | null>(null);
  const liveTickTimerRef = useRef<number | null>(null);
  const lastLiveFlushAtRef = useRef<number>(0);

  const mergeVerifiedSymbols = useCallback((incoming: MarketSymbol[]) => {
    setSymbols((prev) => {
      const incomingIds = new Set(incoming.map((s) => s.symbol));
      const customExtra = prev.filter((s) => !incomingIds.has(s.symbol));
      return [...incoming, ...customExtra];
    });
  }, []);

  // Load verified markets
  const loadSymbols = useCallback(async () => {
    setIsLoadingSymbols(true);
    setSymbolError(null);
    try {
      const res = await MarketDataService.fetchVerifiedSymbols(true);
      mergeVerifiedSymbols(res.symbols);
    } catch (err) {
      setSymbolError(err instanceof Error ? err.message : 'Unable to load markets');
    } finally {
      setIsLoadingSymbols(false);
    }
  }, [mergeVerifiedSymbols]);

  useEffect(() => {
    void loadSymbols();
    const timer = window.setInterval(() => {
      void MarketDataService.fetchVerifiedSymbols(true)
        .then((res) => mergeVerifiedSymbols(res.symbols))
        .catch(() => undefined);
    }, 45_000);
    return () => clearInterval(timer);
  }, [loadSymbols, mergeVerifiedSymbols]);

  const candlesMatchActiveScope =
    !isLoadingChart &&
    candles.length > 0 &&
    candlesScope !== null &&
    candlesScope.symbol === selectedSymbol &&
    candlesScope.timeframe === timeframe;

  // Isolate strategy analysis to the anchored initial full-range candle window (+ live updates).
  // Any older candles prepended visually when the user scrolls/zooms left NEVER alter decisions.
  const analysisCandles = useMemo<Candle[]>(() => {
    if (!candlesMatchActiveScope || candles.length === 0) return [];
    if (
      analysisScopeAnchor &&
      analysisScopeAnchor.symbol === selectedSymbol &&
      analysisScopeAnchor.timeframe === timeframe
    ) {
      return candles.filter((c) => c.time >= analysisScopeAnchor.startTime);
    }
    return candles.length > FULL_CHANNEL_CANDLE_LIMIT
      ? candles.slice(candles.length - FULL_CHANNEL_CANDLE_LIMIT)
      : candles;
  }, [candlesMatchActiveScope, candles, analysisScopeAnchor, selectedSymbol, timeframe]);

  // Deterministic Single-Timeframe Analysis derived strictly from anchored analysis candles
  const singleAnalysis = useMemo<SingleTimeframeAnalysis | null>(() => {
    if (!candlesMatchActiveScope || analysisCandles.length < 15) return null;
    return StrategyValidationEngine.analyzeSingleTimeframe(
      analysisCandles,
      timeframe,
      hasOrderSideVolume,
      fibOrientation
    );
  }, [candlesMatchActiveScope, analysisCandles, timeframe, hasOrderSideVolume, fibOrientation]);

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
    const mainId = singleAnalysis.mainChannel?.id ?? null;
    if (
      countedPoolState &&
      countedPoolState.key === key &&
      countedPoolState.mainChannelId === mainId
    ) {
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
    if (isCountingLive || !candlesMatchActiveScope) return;
    setIsCountingLive(true);
    const runSnapshot = activeRunIdRef.current;
    const reqSymbol = selectedSymbol;
    const reqTimeframe = timeframe;
    const key = `${reqSymbol}:${reqTimeframe}`;
    try {
      const [freshRes, tfData] = await Promise.all([
        HistoricalCandleService.fetchKlines(reqSymbol, reqTimeframe, FULL_CHANNEL_CANDLE_LIMIT, undefined, true),
        MarketDataService.fetchTradeFlow(reqSymbol).catch(() => null),
      ]);
      if (activeRunIdRef.current !== runSnapshot) return;
      if (tfData) setTradeFlow(tfData);

      const merged =
        candles.length > 0 && freshRes.candles.length > 0
          ? HistoricalCandleService.mergeHistoricalAndLive(
              candles.filter((c) => c.time < freshRes.candles[0].time),
              freshRes.candles
            )
          : freshRes.candles;

      setCandles(merged);
      setCandlesScope({ symbol: reqSymbol, timeframe: reqTimeframe });
      if (freshRes.candles.length > 0) {
        setAnalysisScopeAnchor((prev) =>
          prev && prev.symbol === reqSymbol && prev.timeframe === reqTimeframe
            ? prev
            : { symbol: reqSymbol, timeframe: reqTimeframe, startTime: freshRes.candles[0].time }
        );
      }
      setProvider(freshRes.provider);
      setHasOrderSideVolume(freshRes.hasOrderSideVolume);
      setLastUpdateMs(freshRes.fetchedAt);

      const anchorStart =
        analysisScopeAnchor &&
        analysisScopeAnchor.symbol === reqSymbol &&
        analysisScopeAnchor.timeframe === reqTimeframe
          ? analysisScopeAnchor.startTime
          : freshRes.candles[0]?.time ?? 0;
      const anchoredForPool =
        anchorStart > 0 ? merged.filter((c) => c.time >= anchorStart) : freshRes.candles;

      if (anchoredForPool.length >= 15) {
        const freshAnalysis = StrategyValidationEngine.analyzeSingleTimeframe(
          anchoredForPool,
          reqTimeframe,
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
      if (activeRunIdRef.current === runSnapshot && singleAnalysis) {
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
  }, [isCountingLive, candlesMatchActiveScope, selectedSymbol, timeframe, candles, analysisScopeAnchor, fibOrientation, singleAnalysis]);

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

  const pushAlertToast = useCallback(
    (toast: Omit<LiveAlertToastItem, 'id' | 'createdAt'>) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const item: LiveAlertToastItem = { ...toast, id, createdAt: Date.now() };
      setLiveAlertToasts((prev) => [item, ...prev].slice(0, 2));
      window.setTimeout(() => {
        setLiveAlertToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const handleSessionExpired = useCallback(() => {
    handleSignOut();
    pushAlertToast({
      symbol: selectedSymbol,
      timeframe,
      severity: 'WAIT',
      title: 'Session Expired',
      message: 'Please sign in again to sync saved setups and scanner.',
    });
  }, [handleSignOut, pushAlertToast, selectedSymbol, timeframe]);

  const loadUserHistory = useCallback(
    async (token: string) => {
      setHistoryLoading(true);
      try {
        const res = await UserHistoryService.fetchHistory(token);
        setTrackedHistory(res.records);
      } catch (err) {
        if (err instanceof AuthRequestError && err.status === 401) {
          handleSessionExpired();
        }
      } finally {
        setHistoryLoading(false);
      }
    },
    [handleSessionExpired]
  );

  useEffect(() => {
    if (!authToken) {
      return;
    }
    void loadUserHistory(authToken);
  }, [authToken, loadUserHistory]);

  // Full BLACKMONEY Analysis workflow (MTF)
  const handleAnalyze = useCallback(
    async (
      targetSymbol = selectedSymbol,
      targetMode = mode,
      targetTimeframe = timeframe,
      preloadedCandles?: Candle[],
      preloadedOrderSide?: boolean,
      _currentProvider?: MarketProvider,
      runIdSnapshot?: number
    ) => {
      const checkRun = () =>
        runIdSnapshot !== undefined
          ? activeRunIdRef.current === runIdSnapshot
          : lastMtfSymbolRef.current === targetSymbol;

      setIsAnalyzing(true);
      try {
        const cList = preloadedCandles ?? analysisCandles;
        const hasOrd = preloadedOrderSide ?? hasOrderSideVolume;

        const mtfResult = await MultiTimeframeEngine.analyzeMode(
          targetSymbol,
          targetMode,
          fibOrientation,
          cList.length > 0 ? { [targetTimeframe]: { candles: cList, hasOrderSideVolume: hasOrd } } : undefined
        );
        if (!checkRun()) return;

        if (targetMode === 'LONG_TERM') {
          setLongTermMtf(mtfResult);
        } else {
          setShortTermMtf(mtfResult);
        }

        // Quietly evaluate the opposite mode as well so alignment stays populated
        const otherMode: AnalysisMode = targetMode === 'LONG_TERM' ? 'SHORT_TERM' : 'LONG_TERM';
        void MultiTimeframeEngine.analyzeMode(targetSymbol, otherMode, fibOrientation)
          .then((otherRes) => {
            if (!checkRun()) return;
            if (otherMode === 'LONG_TERM') setLongTermMtf(otherRes);
            else setShortTermMtf(otherRes);
          })
          .catch(() => undefined);
      } catch {
        // ignore analysis error
      } finally {
        if (checkRun()) {
          setIsAnalyzing(false);
        }
      }
    },
    [selectedSymbol, mode, timeframe, analysisCandles, hasOrderSideVolume, fibOrientation]
  );

  // Load chart candles & connect real-time WebSocket when symbol or timeframe changes
  const loadMarketChart = useCallback(
    async (sym: string, tf: Timeframe, triggerFullAnalyze = true) => {
      const runId = ++activeRunIdRef.current;
      setIsLoadingChart(true);
      setCandlesScope(null);
      setAnalysisScopeAnchor(null);
      setCandles([]);
      setTradeFlow(null);
      setChartError(null);
      setFallbackNotice(null);
      if (lastMtfSymbolRef.current !== sym) {
        lastMtfSymbolRef.current = sym;
        setLongTermMtf(null);
        setShortTermMtf(null);
      }

      if (wsServiceRef.current) {
        wsServiceRef.current.disconnect();
      }
      if (liveTickTimerRef.current !== null) {
        clearTimeout(liveTickTimerRef.current);
        liveTickTimerRef.current = null;
      }
      liveTickBufferRef.current = null;

      try {
        const res = await HistoricalCandleService.fetchKlines(sym, tf, FULL_CHANNEL_CANDLE_LIMIT);
        if (activeRunIdRef.current !== runId) return;

        setCandles(res.candles);
        setCandlesScope({ symbol: sym, timeframe: tf });
        if (res.candles.length > 0) {
          setAnalysisScopeAnchor({ symbol: sym, timeframe: tf, startTime: res.candles[0].time });
        }
        setProvider(res.provider);
        setHasOrderSideVolume(res.hasOrderSideVolume);
        setLastUpdateMs(res.fetchedAt);
        setFallbackNotice(res.fallbackReason ?? null);
        setIsLoadingChart(false);

        // Fetch live order-side tradeflow from Binance only when pair is served by Binance
        if (res.provider === 'Binance') {
          void MarketDataService.fetchTradeFlow(sym).then((tfData) => {
            if (activeRunIdRef.current === runId) {
              setTradeFlow(tfData);
            }
          });
        } else {
          setTradeFlow(null);
        }

        const applyLiveCandle = (liveCandle: Candle, liveProv: MarketProvider, expectedRunId: number) => {
          if (activeRunIdRef.current !== expectedRunId) return;
          lastLiveFlushAtRef.current = Date.now();
          setLastUpdateMs(lastLiveFlushAtRef.current);
          setProvider(liveProv);
          setCandles((prev) => {
            if (prev.length === 0) return [liveCandle];
            const last = prev[prev.length - 1];
            if (last.time === liveCandle.time) {
              if (
                last.open === liveCandle.open &&
                last.high === liveCandle.high &&
                last.low === liveCandle.low &&
                last.close === liveCandle.close &&
                last.volume === liveCandle.volume &&
                last.isClosed === liveCandle.isClosed
              ) {
                return prev;
              }
              const copy = prev.slice();
              copy[copy.length - 1] = liveCandle;
              return copy;
            }
            if (liveCandle.time > last.time) {
              const copy = prev.slice();
              copy[copy.length - 1] = { ...last, isClosed: true };
              copy.push(liveCandle);
              return copy.length > 5000 ? copy.slice(copy.length - 5000) : copy;
            }
            return prev;
          });
        };

        // Connect live WebSocket stream
        const ws = new LiveWebSocketService();
        wsServiceRef.current = ws;
        ws.connect(sym, tf, {
          onCandleUpdate: (liveCandle, liveProv) => {
            if (activeRunIdRef.current !== runId) return;
            const now = Date.now();
            const elapsed = now - lastLiveFlushAtRef.current;

            if (liveCandle.isClosed || elapsed >= 600) {
              if (liveTickTimerRef.current !== null) {
                clearTimeout(liveTickTimerRef.current);
                liveTickTimerRef.current = null;
              }
              liveTickBufferRef.current = null;
              applyLiveCandle(liveCandle, liveProv, runId);
              return;
            }

            liveTickBufferRef.current = { candle: liveCandle, provider: liveProv, runId };
            if (liveTickTimerRef.current === null) {
              liveTickTimerRef.current = window.setTimeout(() => {
                liveTickTimerRef.current = null;
                const pending = liveTickBufferRef.current;
                liveTickBufferRef.current = null;
                if (pending) {
                  applyLiveCandle(pending.candle, pending.provider, pending.runId);
                }
              }, Math.max(80, 600 - elapsed));
            }
          },
          onStatusChange: (status, detail) => {
            if (activeRunIdRef.current !== runId) return;
            setConnectionStatus(status);
            setConnectionDetail(detail);
          },
        }, res.provider);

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
            res.provider,
            runId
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
    void loadMarketChart(selectedSymbol, timeframe, false);
    return () => {
      wsServiceRef.current?.disconnect();
      if (liveTickTimerRef.current !== null) {
        clearTimeout(liveTickTimerRef.current);
        liveTickTimerRef.current = null;
      }
      liveTickBufferRef.current = null;
    };
  }, [selectedSymbol, timeframe]);

  // Active locked / tracked state for the current (selectedSymbol, timeframe)
  const activeTrackedRecord = useMemo<TrackedAnalysisRecord | null>(
    () =>
      trackedHistory.find(
        (r) =>
          r.symbol === selectedSymbol &&
          r.timeframe === timeframe &&
          r.status !== 'ARCHIVED'
      ) ?? null,
    [trackedHistory, selectedSymbol, timeframe]
  );

  const isTimeframeTrackingActive = activeTrackedRecord?.status === 'TRACKING';

  const reversalOpportunityReady = useMemo(() => {
    if (!activeTrackedRecord || activeTrackedRecord.status !== 'WAITING_REVERSAL') return false;
    return isNewReversalReady(activeTrackedRecord, singleAnalysis, displayedVolumePool);
  }, [activeTrackedRecord, singleAnalysis, displayedVolumePool]);

  const liveAlert = useMemo(() => {
    if (!singleAnalysis) return null;
    return evaluateLiveStrategyAlert({
      candles: analysisCandles,
      analysis: singleAnalysis,
      volumePool: displayedVolumePool,
      activeRecord: activeTrackedRecord,
    });
  }, [analysisCandles, singleAnalysis, displayedVolumePool, activeTrackedRecord]);

  const persistTrackedRecord = useCallback(
    async (record: TrackedAnalysisRecord, archivePreviousForPair = true) => {
      setTrackedHistory((prev) => {
        const nextList = archivePreviousForPair
          ? prev.map((item) =>
              item.id !== record.id &&
              item.symbol === record.symbol &&
              item.timeframe === record.timeframe &&
              item.status !== 'ARCHIVED'
                ? { ...item, status: 'ARCHIVED' as const, updatedAt: Date.now() }
                : item
            )
          : [...prev];
        const idx = nextList.findIndex((item) => item.id === record.id);
        if (idx >= 0) nextList[idx] = record;
        else nextList.unshift(record);
        return nextList;
      });

      if (authToken) {
        try {
          const res = await UserHistoryService.upsertRecord(
            authToken,
            record,
            archivePreviousForPair
          );
          setTrackedHistory(res.records);
        } catch (err) {
          if (err instanceof AuthRequestError && err.status === 401) {
            handleSessionExpired();
          }
          // Keep optimistic in-memory record if request fails transiently
        }
      }
    },
    [authToken, handleSessionExpired]
  );

  const handleRunAnalyze = useCallback(
    async (archivePrevious = true) => {
      if (!candlesMatchActiveScope || analysisCandles.length < 15) return;
      // Snap chart immediately to already zoomed-out full Peak-to-Bottom range on Analyze
      setAnalyzeFitNonce((n) => n + 1);
      const computed =
        singleAnalysis ??
        StrategyValidationEngine.analyzeSingleTimeframe(
          analysisCandles,
          timeframe,
          hasOrderSideVolume,
          fibOrientation
        );
      const pool = displayedVolumePool ?? computed.volumePool;
      const recordId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `rec_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

      const newRecord = buildLockedRecordFromAnalysis({
        id: recordId,
        symbol: selectedSymbol,
        timeframe,
        mode,
        analysis: computed,
        pool,
        candles: analysisCandles,
      });

      await persistTrackedRecord(newRecord, archivePrevious);
      if (newRecord.status === 'TRACKING') {
        void handleAnalyze(selectedSymbol, mode, timeframe, analysisCandles, hasOrderSideVolume);
      }
    },
    [
      candlesMatchActiveScope,
      analysisCandles,
      singleAnalysis,
      timeframe,
      hasOrderSideVolume,
      fibOrientation,
      displayedVolumePool,
      selectedSymbol,
      mode,
      persistTrackedRecord,
      handleAnalyze,
    ]
  );

  const handleFindNextReversal = useCallback(async () => {
    if (!activeTrackedRecord) return;
    const waitingRecord: TrackedAnalysisRecord = {
      ...activeTrackedRecord,
      status: 'WAITING_REVERSAL',
      updatedAt: Date.now(),
    };
    await persistTrackedRecord(waitingRecord, false);
  }, [activeTrackedRecord, persistTrackedRecord]);

  const handleResetTimeframeToIdle = useCallback(async () => {
    if (!activeTrackedRecord) return;
    const archivedRecord: TrackedAnalysisRecord = {
      ...activeTrackedRecord,
      status: 'ARCHIVED',
      updatedAt: Date.now(),
    };
    await persistTrackedRecord(archivedRecord, false);
  }, [activeTrackedRecord, persistTrackedRecord]);

  const handleDeleteHistoryRecord = useCallback(
    async (recordId: string) => {
      setTrackedHistory((prev) => prev.filter((r) => r.id !== recordId));
      if (authToken) {
        try {
          const res = await UserHistoryService.deleteRecord(authToken, recordId);
          setTrackedHistory(res.records);
        } catch (err) {
          if (err instanceof AuthRequestError && err.status === 401) {
            handleSessionExpired();
          }
        }
      }
    },
    [authToken, handleSessionExpired]
  );

  // Auto-run MTF refresh only when user returns to an already TRACKING timeframe or clicked Open 15M from Scanner
  useEffect(() => {
    if (!candlesMatchActiveScope || analysisCandles.length < 15) return;

    const pending = pendingAutoAnalyzeRef.current;
    if (pending && pending.symbol === selectedSymbol && pending.timeframe === timeframe) {
      pendingAutoAnalyzeRef.current = null;
      void handleRunAnalyze(true);
      return;
    }

    if (isTimeframeTrackingActive && !activeMtf) {
      void handleAnalyze(selectedSymbol, mode, timeframe, analysisCandles, hasOrderSideVolume);
    }
  }, [
    candlesMatchActiveScope,
    analysisCandles,
    selectedSymbol,
    timeframe,
    isTimeframeTrackingActive,
    activeMtf,
    mode,
    hasOrderSideVolume,
    handleAnalyze,
    handleRunAnalyze,
  ]);

  // Monitor live candles against TRACKING record to lock TARGET_REACHED automatically
  useEffect(() => {
    if (
      !candlesMatchActiveScope ||
      !activeTrackedRecord ||
      activeTrackedRecord.status !== 'TRACKING' ||
      activeTrackedRecord.symbol !== selectedSymbol ||
      activeTrackedRecord.timeframe !== timeframe ||
      analysisCandles.length === 0
    ) {
      return;
    }
    const updated = evaluateLiveTrackingUpdate(activeTrackedRecord, analysisCandles, displayedVolumePool);
    if (!updated) return;

    const hitNow = updated.status === 'TARGET_REACHED';
    const now = Date.now();
    if (!hitNow && now - lastLiveHistorySyncRef.current < 15_000) {
      return;
    }
    lastLiveHistorySyncRef.current = now;
    if (hitNow) {
      const gainStr =
        updated.lockedGainPct !== null
          ? ` (${updated.lockedGainPct >= 0 ? '+' : ''}${updated.lockedGainPct.toFixed(2)}%)`
          : '';
      pushAlertToast({
        symbol: updated.symbol,
        timeframe: updated.timeframe,
        severity: 'CONFIRMED',
        title: `${updated.timeframe.toUpperCase()} Target Reached`,
        message: effectiveAdvanceMode
          ? `${updated.setupDirection} target locked${gainStr}. Timeframe paused for next choice.`
          : `${updated.setupDirection} move completed and locked. Wait for next setup.`,
      });
    }
    void persistTrackedRecord(updated, false);
  }, [
    candlesMatchActiveScope,
    activeTrackedRecord,
    selectedSymbol,
    timeframe,
    analysisCandles,
    displayedVolumePool,
    persistTrackedRecord,
    pushAlertToast,
    effectiveAdvanceMode,
  ]);

  // Auto-reconcile legacy false pre-lock TARGET_REACHED records where an active Forming Channel & Pool developed later
  useEffect(() => {
    if (
      !candlesMatchActiveScope ||
      !activeTrackedRecord ||
      activeTrackedRecord.status !== 'TARGET_REACHED' ||
      activeTrackedRecord.symbol !== selectedSymbol ||
      activeTrackedRecord.timeframe !== timeframe ||
      !singleAnalysis ||
      analysisCandles.length < 15
    ) {
      return;
    }
    const forming = singleAnalysis.secondaryChannel;
    const hitTs = activeTrackedRecord.targetHitAt;
    if (
      hitTs === null ||
      hitTs >= activeTrackedRecord.lockedAt ||
      !forming ||
      forming.tier !== 'FORMING' ||
      forming.endTime * 1000 <= hitTs
    ) {
      return;
    }
    if (repairedStaleTargetsRef.current.has(activeTrackedRecord.id)) {
      return;
    }
    repairedStaleTargetsRef.current.add(activeTrackedRecord.id);

    const pool = displayedVolumePool ?? singleAnalysis.volumePool;
    const repaired = buildLockedRecordFromAnalysis({
      id: activeTrackedRecord.id,
      symbol: selectedSymbol,
      timeframe,
      mode,
      analysis: singleAnalysis,
      pool,
      candles: analysisCandles,
      nowMs: Date.now(),
      note: activeTrackedRecord.note,
    });
    void persistTrackedRecord(repaired, false);
  }, [
    candlesMatchActiveScope,
    activeTrackedRecord,
    selectedSymbol,
    timeframe,
    singleAnalysis,
    analysisCandles,
    displayedVolumePool,
    mode,
    persistTrackedRecord,
  ]);

  // Emit brief live alert toasts only on state transitions for the active analyzed timeframe
  useEffect(() => {
    const pairKey = `${selectedSymbol}:${timeframe}`;
    if (!isTimeframeTrackingActive || !liveAlert) {
      delete lastAlertSignatureByPairRef.current[pairKey];
      return;
    }
    const prevSig = lastAlertSignatureByPairRef.current[pairKey];
    if (!prevSig) {
      lastAlertSignatureByPairRef.current[pairKey] = liveAlert.stateKey;
      return;
    }
    if (prevSig !== liveAlert.stateKey) {
      lastAlertSignatureByPairRef.current[pairKey] = liveAlert.stateKey;
      pushAlertToast({
        symbol: selectedSymbol,
        timeframe,
        severity: liveAlert.severity,
        title: effectiveAdvanceMode ? liveAlert.toastTitle : liveAlert.publicHeadline,
        message: effectiveAdvanceMode ? liveAlert.toastMessage : liveAlert.publicBrief,
      });
    }
  }, [
    selectedSymbol,
    timeframe,
    isTimeframeTrackingActive,
    liveAlert,
    effectiveAdvanceMode,
    pushAlertToast,
  ]);

  // Top 20 15M Pool Health (>= 70%) Scanner (Advance Mode Only)
  const load15mScanner = useCallback(
    async (fresh = false) => {
      if (!authToken || !effectiveAdvanceMode) return;
      setScannerLoading(true);
      setScannerError(null);
      try {
        const res = await PoolScannerService.fetch15mPoolTop20(authToken, fresh);
        setScannerData(res);
      } catch (err) {
        if (err instanceof AuthRequestError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        setScannerError(
          err instanceof Error ? err.message : 'Unable to scan 15M Pool Health opportunities.'
        );
      } finally {
        setScannerLoading(false);
      }
    },
    [authToken, effectiveAdvanceMode, handleSessionExpired]
  );

  useEffect(() => {
    if (authToken && effectiveAdvanceMode && !scannerData && !scannerLoading && !scannerError) {
      void load15mScanner(false);
    }
  }, [authToken, effectiveAdvanceMode, scannerData, scannerLoading, scannerError, load15mScanner]);

  // Historical pagination when user scrolls left or clicks Load Earlier
  const handleLoadMoreHistory = useCallback(async () => {
    if (isLoadingHistory || !candlesMatchActiveScope || candles.length === 0) return;
    setIsLoadingHistory(true);
    try {
      const oldestSec = candles[0].time;
      const endTimeMs = oldestSec * 1000 - 1;
      const olderRes = await HistoricalCandleService.fetchKlines(
        selectedSymbol,
        timeframe,
        500,
        endTimeMs
      );
      if (olderRes.candles.length > 0) {
        setCandles((prev) => {
          const merged = HistoricalCandleService.mergeHistoricalAndLive(olderRes.candles, prev);
          return merged.length > 5000 ? merged.slice(merged.length - 5000) : merged;
        });
      }
    } catch {
      // Silently ignore pagination end if exchange has no earlier bars
    } finally {
      setIsLoadingHistory(false);
    }
  }, [isLoadingHistory, candlesMatchActiveScope, candles, selectedSymbol, timeframe]);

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
    if (sym !== selectedSymbol) {
      setCandlesScope(null);
      setCandles([]);
    }
    setSelectedSymbol(sym);
    setRecentSymbols(MarketDataService.recordViewed(sym));
    setWorkspaceView('CHART');
  };

  const handleResolveAndSelectSymbol = useCallback(
    async (query: string): Promise<boolean> => {
      const resolved = await MarketDataService.resolveSymbol(query);
      if (!resolved) return false;
      setSymbols((prev) =>
        prev.some((s) => s.symbol === resolved.symbol) ? prev : [resolved, ...prev]
      );
      if (resolved.symbol !== selectedSymbol) {
        setCandlesScope(null);
        setCandles([]);
      }
      setSelectedSymbol(resolved.symbol);
      setRecentSymbols(MarketDataService.recordViewed(resolved.symbol));
      setWorkspaceView('CHART');
      return true;
    },
    [selectedSymbol]
  );

  const handleToggleFavorite = (sym: string) => {
    setFavorites(MarketDataService.toggleFavorite(sym));
  };

  const handleSwitchMode = (nextMode: AnalysisMode) => {
    setMode(nextMode);
    setWorkspaceView('CHART');
    const allowed = getModeTimeframes(nextMode);
    if (!allowed.includes(timeframe)) {
      const nextTf = nextMode === 'LONG_TERM' ? '4h' : '15m';
      if (nextTf !== timeframe) {
        setCandlesScope(null);
        setCandles([]);
      }
      setTimeframe(nextTf);
    } else {
      void handleAnalyze(selectedSymbol, nextMode, timeframe);
    }
  };

  const handleSelectTimeframe = (tf: Timeframe) => {
    const nextMode: AnalysisMode = LONG_TERM_TIMEFRAMES.includes(tf) ? 'LONG_TERM' : 'SHORT_TERM';
    if (tf !== timeframe) {
      setCandlesScope(null);
      setCandles([]);
    }
    setMode(nextMode);
    setTimeframe(tf);
    setWorkspaceView('CHART');
  };

  const handleOpenOpportunity15m = useCallback(
    (sym: string) => {
      pendingAutoAnalyzeRef.current = { symbol: sym, timeframe: '15m' };
      if (sym !== selectedSymbol || timeframe !== '15m') {
        setCandlesScope(null);
        setCandles([]);
      }
      setSelectedSymbol(sym);
      setMode('SHORT_TERM');
      setTimeframe('15m');
      setRecentSymbols(MarketDataService.recordViewed(sym));
      setWorkspaceView('CHART');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedSymbol, timeframe]
  );

  const handleOpenHistoryRecord = useCallback(
    (sym: string, tf: Timeframe) => {
      if (sym !== selectedSymbol || tf !== timeframe) {
        setCandlesScope(null);
        setCandles([]);
      }
      setSelectedSymbol(sym);
      setMode(LONG_TERM_TIMEFRAMES.includes(tf) ? 'LONG_TERM' : 'SHORT_TERM');
      setTimeframe(tf);
      setRecentSymbols(MarketDataService.recordViewed(sym));
      setWorkspaceView('CHART');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [selectedSymbol, timeframe]
  );

  const activeCoinMeta = useMemo(
    () => symbols.find((s) => s.symbol === selectedSymbol) ?? null,
    [symbols, selectedSymbol]
  );

  const latestCandle = candles[candles.length - 1];
  const displayPrice = latestCandle?.close ?? activeCoinMeta?.price ?? null;

  const connLabel =
    connectionStatus === 'LIVE_WS' || connectionStatus === 'LIVE_POLL'
      ? 'Live'
      : connectionStatus === 'RECONNECTING'
      ? 'Reconnecting'
      : connectionStatus === 'STALE'
      ? 'Stale Data Warning'
      : 'Connection Error';

  const connColor =
    connectionStatus === 'LIVE_WS' || connectionStatus === 'LIVE_POLL'
      ? 'text-[#0ECB81]'
      : connectionStatus === 'RECONNECTING' || connectionStatus === 'STALE'
      ? 'text-[#F0B90B]'
      : 'text-[#F6465D]';

  return (
    <>
    <div className="app-shell-print-hide min-h-screen w-full bg-[#0B0E11] text-[#EAECEF] overflow-x-hidden flex justify-center">
    <div
      className="w-[600px] min-w-[600px] max-w-[600px] shrink-0 flex flex-col p-2 gap-2.5"
      style={
        !isFullChart && uiScale < 1
          ? { zoom: uiScale, minHeight: `${Math.ceil(viewportSize.height / uiScale)}px` }
          : { minHeight: '100vh' }
      }
    >
      {/* Top Bar */}
      <header className="h-14 px-2.5 slab-surface rounded-xl flex items-center justify-between gap-1.5 shrink-0">
        {/* Zone 1: Brand Wordmark & Markets Drawer */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="h-7 w-7 inline-flex items-center justify-center text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] rounded-lg cursor-pointer transition-colors"
            aria-label="Open markets"
            title="Select market"
          >
            <Menu className="w-4 h-4" />
          </button>
          <span
            onClick={handleBrandTap}
            className="font-display font-bold text-[15px] tracking-tight text-[#EAECEF] whitespace-nowrap shrink-0 select-none"
          >
            BLACK<span className="text-[#F0B90B]">MONEY</span>
          </span>
        </div>

        {/* Zone 2: View Mode, Book & Account Controls */}
        <div className="flex items-center gap-1 shrink-0">
          {effectiveAdvanceMode && (
            <div className="flex items-center recessed-well p-0.5 rounded-lg">
              <button
                type="button"
                onClick={() => handleSwitchMode('LONG_TERM')}
                className={`h-7 px-1.5 text-[11px] font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === 'LONG_TERM'
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                Long-Term
              </button>
              <button
                type="button"
                onClick={() => handleSwitchMode('SHORT_TERM')}
                className={`h-7 px-1.5 text-[11px] font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === 'SHORT_TERM'
                    ? 'tactile-key text-[#F0B90B] font-semibold'
                    : 'text-[#848E9C] hover:text-[#EAECEF]'
                }`}
              >
                Short-Term
              </button>
            </div>
          )}

          {authUser?.premiumActive ? (
            <div className="flex items-center gap-1">
              <div className="flex items-center recessed-well p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode('PUBLIC');
                    setOverlaysMenuOpen(false);
                    setWorkspaceView((prev) => (prev === 'OPPORTUNITIES' ? 'CHART' : prev));
                  }}
                  className={`h-7 px-1.5 text-[11px] font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === 'PUBLIC'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('ADVANCE')}
                  className={`h-7 px-1.5 text-[11px] font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1 ${
                    viewMode === 'ADVANCE'
                      ? 'tactile-key text-[#F0B90B] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>Advance</span>
                </button>
              </div>
              <button
                type="button"
                onClick={handleSignOut}
                title={`Sign out (${authUser.username})`}
                aria-label="Sign out"
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : authUser ? (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setAccessModalOpen(true)}
                className="tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <KeyRound className="w-3 h-3 shrink-0" />
                <span>Activate Advance</span>
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329] transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setAccessModalOpen(true)}
              className="tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3 h-3 text-[#F0B90B] shrink-0" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setStrategyBookOpen(true)}
            title="Open BLACKMONEY Platform & Trading Guide (Read & Download)"
            className="tactile-key h-7 px-2 rounded-lg text-[11px] font-semibold text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3 h-3 text-[#F0B90B] shrink-0" />
            <span>Book</span>
          </button>

          <a
            href="https://whatsapp.com/channel/0029VbCM726LY6dEXt2MnC1F"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Visit WhatsApp channel"
            title="Join WhatsApp channel"
            className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#0ECB81] transition-colors hover:bg-[#0ECB81]/15 hover:text-[#34D399] shrink-0"
          >
            <svg viewBox="0 0 32 32" aria-hidden="true" className="size-4 fill-current">
              <path d="M16 2.7A13.2 13.2 0 0 0 4.7 22.7L3 29l6.5-1.7A13.2 13.2 0 1 0 16 2.7Zm0 23.9a10.7 10.7 0 0 1-5.4-1.5l-.4-.2-3.8 1 1-3.7-.2-.4a10.7 10.7 0 1 1 8.8 4.8Zm5.9-8c-.3-.1-1.8-.9-2.1-1-.3-.1-.5-.1-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.1-1.3-.5-2.5-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6.3-.5c.1-.2 0-.4 0-.5l-1-2.3c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1.1 1.1-1.1 2.6s1.1 3 1.2 3.2c.2.2 2.2 3.4 5.3 4.7.7.3 1.3.5 1.7.6.7.2 1.4.2 1.9.1.6-.1 1.8-.7 2.1-1.4.3-.7.3-1.3.2-1.4-.1-.2-.3-.3-.6-.4Z" />
            </svg>
          </a>
        </div>
      </header>

      {/* Main Architectural Stack */}
      <div className="flex-1 flex flex-col gap-2.5 min-h-0">
        <CoinSelectorSidebar
          symbols={symbols}
          selectedSymbol={selectedSymbol}
          favorites={favorites}
          recentSymbols={recentSymbols}
          backgroundSummaries={effectiveAdvanceMode ? backgroundSummaries : {}}
          onSelectSymbol={handleSelectSymbol}
          onResolveAndSelectSymbol={handleResolveAndSelectSymbol}
          onToggleFavorite={handleToggleFavorite}
          isLoadingSymbols={isLoadingSymbols}
          symbolError={symbolError}
          onRetrySymbols={() => void loadSymbols()}
          mobileOpen={mobileDrawerOpen}
          onCloseMobile={() => setMobileDrawerOpen(false)}
        />

        <div className="flex-1 flex flex-col gap-2.5 min-w-0">
          {/* Top Workspace Navigation Strip */}
          {!isFullChart && authUser && (
            <nav
              aria-label="Workspace Views"
              className="slab-surface rounded-xl px-3 py-2 flex flex-wrap items-center justify-between gap-2.5"
            >
              <div className="flex items-center recessed-well p-1 rounded-lg overflow-x-auto max-w-full gap-0.5">
                <button
                  type="button"
                  onClick={() => setWorkspaceView('CHART')}
                  className={`h-8 px-3 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'CHART'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Chart &amp; Desk</span>
                </button>

                {effectiveAdvanceMode && (
                  <button
                    type="button"
                    onClick={() => setWorkspaceView('OPPORTUNITIES')}
                    className={`h-8 px-3 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                      workspaceView === 'OPPORTUNITIES'
                        ? 'tactile-key text-[#EAECEF] font-semibold'
                        : 'text-[#848E9C] hover:text-[#EAECEF]'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5 text-[#F7931A] shrink-0" />
                    <span>Recent Opportunities</span>
                    {scannerData ? (
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0ECB81] pl-0.5">
                        {scannerData.items.length}
                      </span>
                    ) : scannerLoading ? (
                      <span className="font-mono text-[11px] text-[#848E9C] pl-0.5">…</span>
                    ) : null}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setWorkspaceView('HISTORY')}
                  className={`h-8 px-3 text-xs font-medium rounded-md transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'HISTORY'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Saved History</span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#848E9C] pl-0.5">
                    {trackedHistory.length}
                  </span>
                </button>
              </div>
            </nav>
          )}

          {!isFullChart && authUser && workspaceView === 'OPPORTUNITIES' && effectiveAdvanceMode ? (
            <PoolScanner15mPanel
              data={scannerData}
              loading={scannerLoading}
              error={scannerError}
              onRefresh={(fresh) => void load15mScanner(Boolean(fresh))}
              onSelectAndAnalyze15m={handleOpenOpportunity15m}
            />
          ) : !isFullChart && authUser && workspaceView === 'HISTORY' ? (
            <UserHistoryPanel
              records={trackedHistory}
              effectiveAdvanceMode={effectiveAdvanceMode}
              loading={historyLoading}
              onOpenRecord={handleOpenHistoryRecord}
              onDeleteRecord={(recordId) => void handleDeleteHistoryRecord(recordId)}
            />
          ) : (
            <>
          {/* Chart & Inspector Primary Slab */}
          <div
            className={
              isFullChart
                ? 'fixed inset-0 z-50 bg-[#0B0E11] flex justify-center overflow-hidden'
                : 'slab-surface rounded-xl overflow-hidden flex flex-col'
            }
          >
            <div
              className={
                isFullChart
                  ? 'w-[600px] min-w-[600px] max-w-[600px] bg-[#14181F] flex flex-col overflow-hidden border-x border-[#2B3139] shadow-2xl'
                  : 'flex flex-col'
              }
              style={
                isFullChart
                  ? uiScale < 1
                    ? { zoom: uiScale, height: `${Math.floor(viewportSize.height / uiScale)}px` }
                    : { height: '100%' }
                  : undefined
              }
            >
            {/* Chart Desk Toolbar */}
            <div className="px-3 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0">
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <h1 className="font-display font-bold text-base text-[#EAECEF] whitespace-nowrap">
                      {activeCoinMeta?.baseAsset ?? selectedSymbol.replace('USDT', '')}
                      <span className="text-[#848E9C] font-medium">/USDT</span>
                    </h1>
                    {activeCoinMeta?.name && (
                      <span className="text-xs text-[#848E9C] truncate">{activeCoinMeta.name}</span>
                    )}
                  </div>
                  <div className="text-[11px] font-mono text-[#848E9C]">
                    {provider} · <span className={connColor}>{connLabel}</span>
                  </div>
                </div>

                <div className="pl-3.5 border-l border-[#2B3139] font-mono tabular-nums flex items-baseline gap-2">
                  <span className="text-sm font-semibold text-[#EAECEF]">
                    {displayPrice ? `$${formatPrice(displayPrice)}` : '—'}
                  </span>
                  {activeCoinMeta && (
                    <span
                      className={`text-xs font-medium ${
                        activeCoinMeta.priceChangePercent24h >= 0
                          ? 'text-[#0ECB81]'
                          : 'text-[#F6465D]'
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
                <div className="flex items-center gap-0.5 recessed-well p-1 rounded-lg">
                  {LONG_TERM_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => handleSelectTimeframe(tf)}
                      className={`h-7 px-2 text-xs font-mono rounded-md cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                        timeframe === tf
                          ? 'tactile-key text-[#F0B90B] font-semibold'
                          : 'text-[#848E9C] hover:text-[#EAECEF]'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                  <span className="text-[#2B3139] px-1 select-none" aria-hidden="true">|</span>
                  {SHORT_TERM_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => handleSelectTimeframe(tf)}
                      className={`h-7 px-2 text-xs font-mono rounded-md cursor-pointer transition-all whitespace-nowrap shrink-0 ${
                        timeframe === tf
                          ? 'tactile-key text-[#F0B90B] font-semibold'
                          : 'text-[#848E9C] hover:text-[#EAECEF]'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                </div>

                {/* Primary Actions */}
                <div className="flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    disabled={isAnalyzing || isLoadingChart}
                    onClick={() => void handleRunAnalyze(true)}
                    title={
                      activeTrackedRecord?.status === 'TARGET_REACHED'
                        ? 'Target reached — click to continue from current level'
                        : 'Run analysis and lock setup for this timeframe'
                    }
                    className={`h-8 px-3.5 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-semibold disabled:opacity-50 ${
                      activeTrackedRecord?.status === 'TARGET_REACHED'
                        ? 'bg-[#0ECB81] text-[#0B0E11] hover:brightness-105'
                        : activeTrackedRecord?.status === 'TRACKING'
                        ? 'bg-[#F0B90B] text-[#0B0E11] hover:bg-[#FCD535]'
                        : activeTrackedRecord?.status === 'WAITING_REVERSAL'
                        ? 'bg-[#F7931A] text-[#0B0E11] hover:brightness-105'
                        : 'tactile-cta font-bold'
                    }`}
                  >
                    {activeTrackedRecord?.status === 'TARGET_REACHED' ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Target Hit · Re-Analyze</span>
                      </>
                    ) : activeTrackedRecord?.status === 'WAITING_REVERSAL' ? (
                      <>
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>Waiting Reversal</span>
                      </>
                    ) : activeTrackedRecord?.status === 'TRACKING' ? (
                      <>
                        <RefreshCw
                          className={`w-3.5 h-3.5 shrink-0 ${isAnalyzing ? 'animate-spin' : ''}`}
                        />
                        <span>Re-Analyze</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 shrink-0" />
                        <span>{isAnalyzing ? 'Analyzing...' : 'Analyze'}</span>
                      </>
                    )}
                  </button>

                  {effectiveAdvanceMode && (
                    <div className="relative" ref={overlaysMenuRef}>
                      <button
                        type="button"
                        onClick={() => setOverlaysMenuOpen((v) => !v)}
                        aria-expanded={overlaysMenuOpen}
                        title="Configure chart overlays"
                        className={`h-8 px-3 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-medium ${
                          overlaysMenuOpen
                            ? 'tactile-key text-[#F0B90B] border border-[#F0B90B]/45'
                            : 'tactile-key text-[#EAECEF] hover:text-[#FCD535]'
                        }`}
                      >
                        <Layers className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                        <span>Overlays</span>
                        <span className="font-mono tabular-nums text-[11px] text-[#848E9C]">
                          {Object.values(overlays).filter(Boolean).length}/{Object.keys(overlays).length}
                        </span>
                        <ChevronDown
                          className={`w-3 h-3 text-[#848E9C] transition-transform shrink-0 ${
                            overlaysMenuOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {overlaysMenuOpen && (
                        <div className="absolute right-0 top-full mt-2 w-56 slab-raised rounded-xl p-1.5 z-40">
                          <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-[#2B3139]">
                            <span className="text-[11px] font-semibold text-[#EAECEF]">
                              Chart Overlays
                            </span>
                            <button
                              type="button"
                              onClick={() => setOverlaysMenuOpen(false)}
                              className="p-0.5 text-[#848E9C] hover:text-[#EAECEF] rounded cursor-pointer"
                              title="Close menu"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="flex flex-col gap-0.5 text-xs">
                            {(
                              [
                                ['mainChannel', 'Main Channel', TrendingUp, 'text-[#F0B90B]', 'Highlight Main Channel (Peak to Bottom)'],
                                ['secondaryChannel', 'Forming Channel', Activity, 'text-[#0ECB81]', 'Show Forming Counter Channel'],
                                ['fibonacci', 'Key Levels', Percent, 'text-[#F7931A]', 'Show Entry, Peak, Bottom, Target & Stop Levels'],
                                ['formingFibonacci', 'Forming Trigger', Split, 'text-cyan-400', 'Show Forming Channel Trigger Line'],
                                ['markers', 'Chart Signals', MapPin, 'text-[#F0B90B]', 'Show Long/Short Signal Arrows & Pivots'],
                                ['volume', 'Volume Bars', BarChart2, 'text-[#0ECB81]', 'Show Volume Histogram'],
                              ] as Array<[keyof OverlayVisibility, string, typeof TrendingUp, string, string]>
                            ).map(([key, label, Icon, iconColor, tooltip]) => {
                              const active = overlays[key];
                              return (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => setOverlays((prev) => ({ ...prev, [key]: !prev[key] }))}
                                  title={tooltip}
                                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-all cursor-pointer ${
                                    active
                                      ? 'bg-[#252B34] text-[#EAECEF] hover:bg-[#2C333E]'
                                      : 'text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#1E2329]'
                                  }`}
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? iconColor : 'text-[#5E6673]'}`} />
                                    <span className="truncate font-medium">{label}</span>
                                  </span>
                                  {active ? (
                                    <Eye className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                                  ) : (
                                    <EyeOff className="w-3.5 h-3.5 text-[#5E6673] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setIsFullChart((v) => !v)}
                    title={isFullChart ? 'Exit full chart (Esc)' : 'Expand chart view'}
                    className={`h-8 px-3 rounded-lg transition-all cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-medium ${
                      isFullChart
                        ? 'tactile-key text-[#F0B90B] border border-[#F0B90B]/45'
                        : 'tactile-key text-[#EAECEF] hover:text-[#FCD535]'
                    }`}
                  >
                    {isFullChart ? (
                      <>
                        <Minimize2 className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                        <span>Exit Full</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                        <span>View Full</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            {(fallbackNotice || connectionStatus === 'STALE') && (
              <div className="px-4 py-1.5 bg-[#F0B90B]/10 border-b border-[#F0B90B]/25 text-xs text-[#FCD535]">
                {fallbackNotice || connectionDetail}
              </div>
            )}

            {/* Chart + Structure Bar */}
            <div className="flex-1 flex flex-col min-h-0">
              <main className="flex-1 min-w-0 relative flex flex-col">
                {chartError ? (
                  <div className="flex-1 h-[520px] flex flex-col items-center justify-center p-6 text-center space-y-3 chart-stage-lighting">
                    <AlertCircle className="w-8 h-8 text-rose-600" />
                    <div className="text-sm font-medium text-slate-800">
                      Market Data Unavailable
                    </div>
                    <p className="text-xs text-slate-500 max-w-md">{chartError}</p>
                    <button
                      type="button"
                      onClick={() => void loadMarketChart(selectedSymbol, timeframe, true)}
                      className="tactile-key px-4 py-2 text-xs font-medium text-[#EAECEF] rounded-lg flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5 text-[#F0B90B]" />
                      Retry
                    </button>
                  </div>
                ) : isLoadingChart && candles.length === 0 ? (
                  <div className="flex-1 h-[520px] flex items-center justify-center chart-stage-lighting">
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
                    analysis={isTimeframeTrackingActive ? singleAnalysis : null}
                    framingAnalysis={singleAnalysis}
                    volumePool={isTimeframeTrackingActive ? displayedVolumePool : null}
                    publicSignal={
                      !effectiveAdvanceMode && isTimeframeTrackingActive && liveAlert
                        ? {
                            label: liveAlert.chartVerdictTitle,
                            direction: liveAlert.chartDirection,
                            severity: liveAlert.severity,
                          }
                        : null
                    }
                    overlays={
                      effectiveAdvanceMode && isTimeframeTrackingActive
                        ? overlays
                        : CLEAN_PUBLIC_OVERLAYS
                    }
                    manualChannel={null}
                    testingMode={false}
                    onLoadMoreHistory={() => void handleLoadMoreHistory()}
                    isLoadingHistory={isLoadingHistory}
                    isFullScreen={isFullChart}
                    cleanMode={!effectiveAdvanceMode || !isTimeframeTrackingActive}
                    fitFullNonce={analyzeFitNonce}
                  />
                )}
              </main>

              {!isFullChart && effectiveAdvanceMode && isTimeframeTrackingActive && (
                <AnalysisPanel
                  symbol={selectedSymbol}
                  analysis={singleAnalysis}
                  mtf={activeMtf}
                  validationRecord={validationRecord}
                  tradeFlow={tradeFlow}
                />
              )}
            </div>
            </div>
          </div>

          {!isFullChart && (
            <TargetLifecycleBanner
              symbol={selectedSymbol}
              timeframe={timeframe}
              currentPrice={displayPrice}
              effectiveAdvanceMode={effectiveAdvanceMode}
              isAnalyzing={isAnalyzing}
              activeRecord={activeTrackedRecord}
              liveAnalysis={singleAnalysis}
              livePool={displayedVolumePool}
              reversalOpportunityReady={reversalOpportunityReady}
              onContinueFromLevel={() => void handleRunAnalyze(true)}
              onFindNextReversal={() => void handleFindNextReversal()}
              onLockNewReversal={() => void handleRunAnalyze(true)}
              onResetToIdle={() => void handleResetTimeframeToIdle()}
              onSwitchTimeframe={handleSelectTimeframe}
            />
          )}

          {!isFullChart &&
            isTimeframeTrackingActive &&
            (effectiveAdvanceMode ? (
              <MarketSummaryBox
                symbol={selectedSymbol}
                timeframe={timeframe}
                currentPrice={displayPrice}
                candles={analysisCandles}
                analysis={singleAnalysis}
                volumePoolOverride={displayedVolumePool}
                lastUpdatedAt={lastUpdateMs}
                activeRecord={activeTrackedRecord}
                onReAnalyze={() => void handleRunAnalyze(true)}
                onPauseTracking={() => void handleResetTimeframeToIdle()}
                onCountLive={() => void handleCountLiveVolume()}
                isCountingLive={isCountingLive}
                lastCountedAt={
                  countedPoolState?.key === `${selectedSymbol}:${timeframe}` &&
                  countedPoolState?.mainChannelId === (singleAnalysis?.mainChannel?.id ?? null)
                    ? countedPoolState.countedAt
                    : null
                }
                hasPendingLiveDelta={hasPendingLiveDelta}
              />
            ) : (
              <PublicDecisionCard
                symbol={selectedSymbol}
                timeframe={timeframe}
                candles={analysisCandles}
                analysis={singleAnalysis}
                volumePoolOverride={displayedVolumePool}
                lastUpdatedAt={lastUpdateMs}
                activeRecord={activeTrackedRecord}
                onReAnalyze={() => void handleRunAnalyze(true)}
                onPauseTracking={() => void handleResetTimeframeToIdle()}
              />
            ))}

          {!isFullChart && isTimeframeTrackingActive && singleAnalysis && (
            <TradeCalculatorCard
              symbol={selectedSymbol}
              currentPrice={displayPrice}
              candles={analysisCandles}
              analysis={singleAnalysis}
              volumePoolOverride={displayedVolumePool}
              activeRecord={activeTrackedRecord}
            />
          )}
            </>
          )}
        </div>
      </div>

      {/* Minimal Footer */}
      <footer className="px-3 py-1.5 text-[11px] font-mono text-[#848E9C] flex items-center justify-between gap-2">
        <span>
          BLACK<span className="text-[#F0B90B]">MONEY</span>
        </span>
        <span>Analysis Only · No Execution</span>
      </footer>
    </div>
    </div>
    <AdvanceAccessModal
      open={accessModalOpen}
      onClose={() => setAccessModalOpen(false)}
      user={authUser}
      token={authToken}
      onSessionUpdated={handleSessionUpdated}
      onSignOut={handleSignOut}
    />
    <SecretAdminPanel
      open={adminPanelOpen}
      onClose={() => setAdminPanelOpen(false)}
      user={authUser}
      token={authToken}
      adminToken={adminToken}
      onAdminTokenChange={setAdminToken}
      onTwoFactorStatusChange={handleTwoFactorStatusChange}
      onSessionExpired={handleSessionExpired}
    />
    <LiveAlertToasts
      toasts={liveAlertToasts}
      onDismiss={(id) => setLiveAlertToasts((prev) => prev.filter((t) => t.id !== id))}
    />
    <StrategyBookModal
      open={strategyBookOpen}
      onClose={() => setStrategyBookOpen(false)}
    />
    </>
  );
}
