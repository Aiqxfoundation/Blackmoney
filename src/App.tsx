import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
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
  Lock,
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
  User,
  Wallet,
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
import { isStablecoinAsset } from './utils/stablecoins';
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
import { MarketSummaryBox, type DeskTab } from './components/MarketSummaryBox';
import { TradeCalculatorCard } from './components/TradeCalculatorCard';
import { TargetLifecycleBanner } from './components/TargetLifecycleBanner';
import { PoolScanner15mPanel } from './components/PoolScanner15mPanel';
import { UserHistoryPanel } from './components/UserHistoryPanel';
import { ProfilePage, type ProfileTab } from './components/ProfilePage';
import { AdvanceModePage } from './components/AdvanceModePage';
import { LiveAlertToasts, type LiveAlertToastItem } from './components/LiveAlertToasts';
import { AdvanceAccessModal } from './components/AdvanceAccessModal';
import { CreditsDepletedModal } from './components/CreditsDepletedModal';
import { SecretAdminPanel } from './components/SecretAdminPanel';
import { GuidePage } from './components/GuidePage';
import {
  AuthRequestError,
  AuthService,
  type AuthSessionResponse,
  type PublicAuthUser,
  type UserProfileResponse,
} from './services/AuthService';
import { UserHistoryService } from './services/UserHistoryService';
import { PoolScannerService } from './services/PoolScannerService';
import {
  buildLockedRecordFromAnalysis,
  evaluateLiveTrackingUpdate,
  isNewReversalReady,
} from './utils/targetLifecycle';
import { evaluateLiveStrategyAlert } from './utils/strategyAlerts';
import {
  formatPrice,
  formatTimestampUTC,
  formatUtcResetCountdown,
  getMsUntilNextUtcReset,
  getUtcDayKey,
} from './utils/formatters';
import { formatCleanError } from './utils/errorMessage';

const CLEAN_PUBLIC_OVERLAYS: OverlayVisibility = {
  mainChannel: false,
  secondaryChannel: false,
  fibonacci: false,
  formingFibonacci: false,
  markers: false,
  volume: false,
};

function getPublicSignalLabel(
  alert: ReturnType<typeof evaluateLiveStrategyAlert>
): string {
  if (!alert) return 'Wait · Stay Patient';
  if (alert.severity === 'CONFIRMED') {
    if (
      alert.code === 'CONFIRMED_LONG' ||
      alert.code === 'FORMING_BREAK_BULLISH_REVIVED'
    ) {
      return 'Bullish Trend · Confirmed';
    }
    if (
      alert.code === 'CONFIRMED_SHORT' ||
      alert.code === 'FORMING_BREAK_BEARISH_REVIVED'
    ) {
      return 'Bearish Trend · Confirmed';
    }
  }
  switch (alert.code) {
    case 'INVALIDATED':
      return 'Setup Invalidated · Wait';
    case 'AVOID_SHORT_POOL_HEALTHY':
      return 'Support Holds · Wait';
    case 'AVOID_LONG_POOL_HEALTHY':
      return 'Resistance Holds · Wait';
    case 'CONSOLIDATING_FORMING':
      return 'Between Zones · Wait';
    case 'MISSED_ENTRY':
      return 'Late Move · Wait';
    default:
      return 'Wait · Stay Patient';
  }
}

const DESIGN_APP_WIDTH = 600;

export default function App() {
  const [viewportSize, setViewportSize] = useState<{ width: number; height: number }>(() =>
    typeof window === 'undefined'
      ? { width: DESIGN_APP_WIDTH, height: 800 }
      : {
          width: window.innerWidth || document.documentElement.clientWidth,
          height: window.innerHeight || document.documentElement.clientHeight,
        }
  );

  useEffect(() => {
    const syncViewport = () => {
      const width = window.innerWidth || document.documentElement.clientWidth;
      const height = window.innerHeight || document.documentElement.clientHeight;
      setViewportSize((prev) =>
        prev.width === width && prev.height === height ? prev : { width, height }
      );
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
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
  const [analysisPlayback, setAnalysisPlayback] = useState<{
    key: string;
    stage: number;
    active: boolean;
  }>({ key: '', stage: 6, active: false });
  const playbackTimersRef = useRef<number[]>([]);
  const lastMtfSymbolRef = useRef<string>('BTCUSDT');
  const [isFullChart, setIsFullChart] = useState<boolean>(false);
  const [advanceDeskTab, setAdvanceDeskTab] = useState<DeskTab>('OVERVIEW');
  const [overlaysMenuOpen, setOverlaysMenuOpen] = useState<boolean>(false);
  const overlaysMenuRef = useRef<HTMLDivElement | null>(null);

  // Public + Advance Auth & View Mode State (in-memory Bearer session only)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<PublicAuthUser | null>(null);
  const [accessModalOpen, setAccessModalOpen] = useState<boolean>(false);
  const [accessModalTab, setAccessModalTab] = useState<'login' | 'signup'>('login');
  const [referralCodeFromUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const params = new URLSearchParams(window.location.search);
      const ref = params.get('ref') || '';
      return ref.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16);
    } catch {
      return '';
    }
  });
  const [guideOpen, setGuideOpen] = useState<boolean>(false);

  // Secret Admin Console State (8-tap trigger active ONLY when hardcoded admin is signed in)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminPanelOpen, setAdminPanelOpen] = useState<boolean>(false);
  const brandTapCountRef = useRef<number>(0);
  const brandTapTimerRef = useRef<number | null>(null);

  // Per-Timeframe Analyze-on-Demand, Target Lock History, Profile & 15M Pool Scanner State
  const [trackedHistory, setTrackedHistory] = useState<TrackedAnalysisRecord[]>([]);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [scannerData, setScannerData] = useState<PoolScannerResponse | null>(null);
  const [scannerLoading, setScannerLoading] = useState<boolean>(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerDataRef = useRef<PoolScannerResponse | null>(null);
  const scannerCloseRescanTimerRef = useRef<number | null>(null);
  const on15mCandleClosedRef = useRef<(() => void) | null>(null);
  const [chartReloadNonce, setChartReloadNonce] = useState<number>(0);
  const forceNextChartRefreshRef = useRef<boolean>(false);
  const [workspaceView, setWorkspaceView] = useState<
    'CHART' | 'OPPORTUNITIES' | 'HISTORY' | 'PROFILE' | 'ADVANCE'
  >('CHART');
  const [profileTab, setProfileTab] = useState<ProfileTab>('TASKS');
  const [profileData, setProfileData] = useState<UserProfileResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState<boolean>(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [creditsModalOpen, setCreditsModalOpen] = useState<boolean>(false);
  const pendingAutoAnalyzeRef = useRef<{ symbol: string; timeframe: Timeframe } | null>(null);
  const lastLiveHistorySyncRef = useRef<number>(0);
  const [liveAlertToasts, setLiveAlertToasts] = useState<LiveAlertToastItem[]>([]);
  const lastAlertSignatureByPairRef = useRef<Record<string, string>>({});
  const [currentUtcDay, setCurrentUtcDay] = useState<string>(() => getUtcDayKey());
  const [utcResetCountdown, setUtcResetCountdown] = useState<string>(() =>
    formatUtcResetCountdown(getMsUntilNextUtcReset())
  );

  const isAdvanceUser = Boolean(authUser?.premiumActive || authUser?.unlimitedAccess);
  const isVerifiedUser = Boolean(
    authUser?.isVerified ||
      authUser?.verificationStatus === 'VERIFIED' ||
      authUser?.isAdmin ||
      isAdvanceUser
  );
  const canSeeFullOverview = isVerifiedUser;
  const canUseOverlays = isAdvanceUser;
  const canUseMomentumChecklist = isVerifiedUser;
  const effectiveAdvanceMode = isAdvanceUser;

  useEffect(() => {
    let active = true;
    void AuthService.getSession()
      .then((res) => {
        if (!active) return;
        if (res.user) {
          if (res.token) setAuthToken(res.token);
          setAuthUser(res.user);
        } else if (referralCodeFromUrl) {
          setAccessModalTab('signup');
          setAccessModalOpen(true);
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [referralCodeFromUrl]);

  useEffect(() => {
    return () => {
      if (brandTapTimerRef.current !== null) {
        window.clearTimeout(brandTapTimerRef.current);
      }
    };
  }, []);

  const handleCloseAccessModal = useCallback(() => {
    setAccessModalOpen(false);
  }, []);

  const handleCloseCreditsModal = useCallback(() => {
    setCreditsModalOpen(false);
  }, []);

  const handleSessionUpdated = useCallback((res: AuthSessionResponse) => {
    if (res.token) setAuthToken(res.token);
    setAuthUser(res.user);
    if (!res.user?.premiumActive && !res.user?.unlimitedAccess) {
      setWorkspaceView((prev) => (prev === 'OPPORTUNITIES' ? 'CHART' : prev));
    }
    if (!res.user?.isAdmin) {
      setAdminToken(null);
      setAdminPanelOpen(false);
    }
  }, []);

  const handleSignOut = useCallback(() => {
    void AuthService.logout().catch(() => undefined);
    setAuthToken(null);
    setAuthUser(null);
    setAdminToken(null);
    setAdminPanelOpen(false);
    brandTapCountRef.current = 0;
    setWorkspaceView('CHART');
    setProfileTab('TASKS');
    setProfileData(null);
    setProfileError(null);
    setCreditsModalOpen(false);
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
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !overlaysMenuOpen) setIsFullChart(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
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
    const cleanIncoming = incoming.filter((s) => !isStablecoinAsset(s.baseAsset || s.symbol, s.name));
    setSymbols((prev) => {
      const incomingIds = new Set(cleanIncoming.map((s) => s.symbol));
      const customExtra = prev.filter(
        (s) => !incomingIds.has(s.symbol) && !isStablecoinAsset(s.baseAsset || s.symbol, s.name)
      );
      return [...cleanIncoming, ...customExtra];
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
      setSymbolError(formatCleanError(err, 'Markets unavailable.'));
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

  // Always keep Volume Pool strictly synced live with singleAnalysis so Chart & 15M Pool Scanner match 1:1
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
    setCountedPoolState({
      key,
      mainChannelId: mainId,
      pool: singleAnalysis.volumePool,
      countedAt: lastUpdateMs || Date.now(),
    });
  }, [singleAnalysis, selectedSymbol, timeframe, lastUpdateMs]);

  const displayedVolumePool = useMemo<VolumePoolComparison | null>(() => {
    if (!singleAnalysis) return null;
    return singleAnalysis.volumePool;
  }, [singleAnalysis]);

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
      kind: 'ERROR',
      title: 'Session Expired',
      message: 'Sign in again to continue.',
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

  const loadUserProfile = useCallback(
    async (token: string) => {
      setProfileLoading(true);
      setProfileError(null);
      try {
        const res = await AuthService.getProfile(token);
        setProfileData(res);
        setAuthUser(res.user);
      } catch (err) {
        if (err instanceof AuthRequestError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        setProfileError(formatCleanError(err, 'Unable to load profile.'));
      } finally {
        setProfileLoading(false);
      }
    },
    [handleSessionExpired]
  );

  const handleDailyCheckin = useCallback(async () => {
    if (!authToken) return;
    const res = await AuthService.dailyCheckin(authToken);
    setProfileData(res);
    setAuthUser(res.user);
  }, [authToken]);

  const handleClaimProfileTask = useCallback(
    async (taskId: 'whatsapp' | 'invite_3') => {
      if (!authToken) return;
      const res = await AuthService.claimProfileTask(authToken, taskId);
      setProfileData(res);
      setAuthUser(res.user);
    },
    [authToken]
  );

  const handleRequestVerification = useCallback(
    async (params?: { username?: string; phone?: string }) => {
      if (!authToken) {
        throw new Error('Authentication required.');
      }
      const res = await AuthService.requestWhatsappVerification(authToken, params);
      setProfileData(res);
      setAuthUser(res.user);
      return res;
    },
    [authToken]
  );

  useEffect(() => {
    if (!authToken) {
      return;
    }
    void loadUserHistory(authToken);
    void loadUserProfile(authToken);
  }, [authToken, loadUserHistory, loadUserProfile]);

  // Live UTC midnight reset watcher + minute-level countdown (avoids per-second chart re-renders)
  useEffect(() => {
    const syncUtcClock = () => {
      const nextDay = getUtcDayKey();
      setCurrentUtcDay((prev) => (prev === nextDay ? prev : nextDay));
      setUtcResetCountdown(formatUtcResetCountdown(getMsUntilNextUtcReset()));
    };

    syncUtcClock();
    const intervalId = window.setInterval(syncUtcClock, 30_000);
    const msUntilReset = getMsUntilNextUtcReset();
    const rolloverDelay = Math.min(21_600_000, msUntilReset + 200);
    const timeoutId = window.setTimeout(syncUtcClock, rolloverDelay);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [currentUtcDay]);

  // Automatically remove expired positions from History & re-enable Analyze right when a new UTC day begins
  const prevUtcDayRef = useRef<string>(currentUtcDay);
  useEffect(() => {
    if (prevUtcDayRef.current === currentUtcDay) return;
    prevUtcDayRef.current = currentUtcDay;

    setTrackedHistory((prev) => prev.filter((r) => getUtcDayKey(r.lockedAt) === currentUtcDay));
    setAuthUser((prev) => (prev ? { ...prev, dailyLockedPairs: [] } : prev));
    if (authToken) {
      void loadUserHistory(authToken);
      void loadUserProfile(authToken);
    }
  }, [currentUtcDay, authToken, loadUserHistory, loadUserProfile]);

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
    async (sym: string, tf: Timeframe, triggerFullAnalyze = true, forceFresh = false) => {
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
        const res = await HistoricalCandleService.fetchKlines(
          sym,
          tf,
          FULL_CHANNEL_CANDLE_LIMIT,
          undefined,
          forceFresh
        );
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
            const mergedIncoming: Candle =
              liveCandle.takerBuyBaseVolume !== null || last.time !== liveCandle.time
                ? liveCandle
                : { ...liveCandle, takerBuyBaseVolume: last.takerBuyBaseVolume };

            if (last.time === mergedIncoming.time) {
              if (
                last.open === mergedIncoming.open &&
                last.high === mergedIncoming.high &&
                last.low === mergedIncoming.low &&
                last.close === mergedIncoming.close &&
                last.volume === mergedIncoming.volume &&
                last.isClosed === mergedIncoming.isClosed &&
                last.takerBuyBaseVolume === mergedIncoming.takerBuyBaseVolume
              ) {
                return prev;
              }
              const copy = prev.slice();
              copy[copy.length - 1] = mergedIncoming;
              return copy;
            }
            if (mergedIncoming.time > last.time) {
              const copy = prev.slice();
              copy[copy.length - 1] = { ...last, isClosed: true };
              copy.push(mergedIncoming);
              return copy.length > 5000 ? copy.slice(copy.length - 5000) : copy;
            }

            // Reconnect / REST catch-up can emit a trailing closed bar with time < latest live candle.
            const searchFloor = Math.max(0, prev.length - 20);
            for (let i = prev.length - 2; i >= searchFloor; i--) {
              const existing = prev[i];
              if (existing.time === liveCandle.time) {
                const updated: Candle =
                  liveCandle.takerBuyBaseVolume !== null
                    ? liveCandle
                    : { ...liveCandle, takerBuyBaseVolume: existing.takerBuyBaseVolume };
                if (
                  existing.open === updated.open &&
                  existing.high === updated.high &&
                  existing.low === updated.low &&
                  existing.close === updated.close &&
                  existing.volume === updated.volume &&
                  existing.isClosed === updated.isClosed &&
                  existing.takerBuyBaseVolume === updated.takerBuyBaseVolume
                ) {
                  return prev;
                }
                const copy = prev.slice();
                copy[i] = updated;
                return copy;
              }
              if (existing.time < liveCandle.time) {
                const copy = prev.slice();
                copy.splice(i + 1, 0, liveCandle);
                return copy.length > 5000 ? copy.slice(copy.length - 5000) : copy;
              }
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
              if (liveCandle.isClosed && tf === '15m') {
                on15mCandleClosedRef.current?.();
              }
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
        setChartError(formatCleanError(err, 'Market feed unavailable.'));
        setConnectionStatus('ERROR');
        setConnectionDetail('Market data request failed');
        setIsLoadingChart(false);
      }
    },
    [handleAnalyze]
  );

  const clearAnalysisPlayback = useCallback(() => {
    for (const id of playbackTimersRef.current) {
      window.clearTimeout(id);
    }
    playbackTimersRef.current = [];
    setAnalysisPlayback({ key: '', stage: 6, active: false });
  }, []);

  const startAnalysisPlayback = useCallback(
    (scopeKey: string) => {
      for (const id of playbackTimersRef.current) {
        window.clearTimeout(id);
      }
      playbackTimersRef.current = [];
      setAnalysisPlayback({ key: scopeKey, stage: 1, active: true });
      const schedule: Array<[number, number, boolean]> = [
        [450, 2, true],
        [900, 3, true],
        [1350, 4, true],
        [1850, 5, true],
        [2500, 6, true],
        [4200, 6, false],
      ];
      playbackTimersRef.current = schedule.map(([delay, stage, active]) =>
        window.setTimeout(() => {
          setAnalysisPlayback((prev) =>
            prev.key === scopeKey ? { key: scopeKey, stage, active } : prev
          );
        }, delay)
      );
    },
    []
  );

  useEffect(() => {
    clearAnalysisPlayback();
    const forceFresh = forceNextChartRefreshRef.current;
    forceNextChartRefreshRef.current = false;
    void loadMarketChart(selectedSymbol, timeframe, false, forceFresh);
    return () => {
      clearAnalysisPlayback();
      wsServiceRef.current?.disconnect();
      if (liveTickTimerRef.current !== null) {
        clearTimeout(liveTickTimerRef.current);
        liveTickTimerRef.current = null;
      }
      liveTickBufferRef.current = null;
    };
  }, [selectedSymbol, timeframe, chartReloadNonce, clearAnalysisPlayback]);

  const todayHistoryRecords = useMemo(
    () => trackedHistory.filter((r) => getUtcDayKey(r.lockedAt) === currentUtcDay),
    [trackedHistory, currentUtcDay]
  );

  // Active locked / tracked state for the current (selectedSymbol, timeframe)
  const activeTrackedRecord = useMemo<TrackedAnalysisRecord | null>(
    () =>
      todayHistoryRecords.find(
        (r) =>
          r.symbol === selectedSymbol &&
          r.timeframe === timeframe &&
          r.status !== 'ARCHIVED'
      ) ?? null,
    [todayHistoryRecords, selectedSymbol, timeframe]
  );

  const isPairLockedFor = useCallback(
    (sym: string, tf: Timeframe) => {
      const normalizedSym = sym.toUpperCase();
      const normalizedTf = tf.toLowerCase() as Timeframe;
      const pairKey = `${normalizedSym}:${normalizedTf}`;
      const activeToday = trackedHistory.some(
        (r) =>
          r.symbol === normalizedSym &&
          r.timeframe === normalizedTf &&
          r.status !== 'ARCHIVED' &&
          getUtcDayKey(r.lockedAt) === currentUtcDay
      );
      return activeToday || Boolean(authUser?.dailyLockedPairs?.includes(pairKey));
    },
    [trackedHistory, currentUtcDay, authUser?.dailyLockedPairs]
  );

  const isPairLockedTodayUtc = useMemo(
    () => isPairLockedFor(selectedSymbol, timeframe),
    [isPairLockedFor, selectedSymbol, timeframe]
  );

  const isTimeframeTrackingActive = activeTrackedRecord?.status === 'TRACKING';
  const currentPlaybackKey = `${selectedSymbol}:${timeframe}`;
  const isPlaybackForCurrentPair =
    analysisPlayback.active && analysisPlayback.key === currentPlaybackKey;
  const playbackStage = isPlaybackForCurrentPair ? analysisPlayback.stage : 6;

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

      if (isPairLockedTodayUtc) {
        pushAlertToast({
          symbol: selectedSymbol,
          timeframe,
          severity: 'WAIT',
          kind: 'NOTICE',
          title: 'Locked Until 00:00 UTC',
          message: `${selectedSymbol} ${timeframe.toUpperCase()} resets in ${utcResetCountdown}.`,
        });
        return;
      }

      if (!authUser || !authToken) {
        pushAlertToast({
          symbol: selectedSymbol,
          timeframe,
          severity: 'WAIT',
          kind: 'NOTICE',
          title: 'Sign In Required',
          message: 'Sign in to analyze.',
        });
        setAccessModalTab(referralCodeFromUrl ? 'signup' : 'login');
        setAccessModalOpen(true);
        return;
      }

      try {
        const creditRes = await AuthService.consumeAnalyzeCredit(authToken, {
          symbol: selectedSymbol,
          timeframe,
        });
        setAuthUser(creditRes.user);
        void loadUserProfile(authToken);
      } catch (err) {
        if (err instanceof AuthRequestError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        if (err instanceof AuthRequestError && err.status === 402) {
          setAuthUser((prev) => (prev ? { ...prev, credits: 0 } : prev));
          void loadUserProfile(authToken);
          setCreditsModalOpen(true);
          return;
        }
        if (err instanceof AuthRequestError && err.status === 409 && err.code === 'UTC_DAY_LOCKED') {
          void loadUserHistory(authToken);
          void loadUserProfile(authToken);
          pushAlertToast({
            symbol: selectedSymbol,
            timeframe,
            severity: 'WAIT',
            kind: 'NOTICE',
            title: 'Locked Until 00:00 UTC',
            message: formatCleanError(err, 'Pair locked until UTC reset.'),
          });
          return;
        }
        pushAlertToast({
          symbol: selectedSymbol,
          timeframe,
          severity: 'WAIT',
          kind: 'ERROR',
          title: 'Analyze Unavailable',
          message: formatCleanError(err, 'Could not verify credits.'),
        });
        return;
      }

      if (effectiveAdvanceMode) {
        // Snap chart immediately to already zoomed-out full Peak-to-Bottom range on Advance Analyze
        setAnalyzeFitNonce((n) => n + 1);
      }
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

      if (effectiveAdvanceMode) {
        // Start sequential playbook/overlay reveal in Advance Mode
        startAnalysisPlayback(`${selectedSymbol}:${timeframe}`);
      } else {
        clearAnalysisPlayback();
      }
      await persistTrackedRecord(newRecord, archivePrevious);
      if (effectiveAdvanceMode && newRecord.status === 'TRACKING') {
        void handleAnalyze(selectedSymbol, mode, timeframe, analysisCandles, hasOrderSideVolume);
      }
    },
    [
      candlesMatchActiveScope,
      analysisCandles,
      isPairLockedTodayUtc,
      utcResetCountdown,
      authUser,
      authToken,
      pushAlertToast,
      selectedSymbol,
      timeframe,
      referralCodeFromUrl,
      loadUserProfile,
      loadUserHistory,
      handleSessionExpired,
      effectiveAdvanceMode,
      singleAnalysis,
      hasOrderSideVolume,
      fibOrientation,
      displayedVolumePool,
      mode,
      startAnalysisPlayback,
      clearAnalysisPlayback,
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
        kind: 'SIGNAL',
        title: 'Target Reached',
        message: `${updated.setupDirection} target locked${gainStr}.`,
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

  // Emit brief live alert toasts strictly for CONFIRMED or INVALIDATED transitions (never on WAIT / between-zones noise)
  useEffect(() => {
    const pairKey = `${selectedSymbol}:${timeframe}`;
    if (!effectiveAdvanceMode || !isTimeframeTrackingActive || !liveAlert) {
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
      if (liveAlert.severity === 'CONFIRMED' || liveAlert.severity === 'INVALIDATED') {
        pushAlertToast({
          symbol: selectedSymbol,
          timeframe,
          severity: liveAlert.severity,
          kind: 'SIGNAL',
          title: liveAlert.toastTitle,
          message: liveAlert.toastMessage,
        });
      }
    }
  }, [
    effectiveAdvanceMode,
    selectedSymbol,
    timeframe,
    isTimeframeTrackingActive,
    liveAlert,
    pushAlertToast,
  ]);

  // Live 15M Pool & Setup Scanner (Advance Mode Only · Auto-Synced Every 15 Minutes)
  const load15mScanner = useCallback(
    async (fresh = false, silent = false) => {
      if (!authToken || !effectiveAdvanceMode) return;
      if (!silent || !scannerDataRef.current) {
        setScannerLoading(true);
      }
      if (!silent) {
        setScannerError(null);
      }
      try {
        const res = await PoolScannerService.fetch15mPoolTop20(authToken, fresh);
        const filteredRes: PoolScannerResponse = {
          ...res,
          items: res.items.filter((item) => !isStablecoinAsset(item.baseAsset || item.symbol)),
        };
        scannerDataRef.current = filteredRes;
        setScannerData(filteredRes);
        setScannerError(null);
      } catch (err) {
        if (err instanceof AuthRequestError && err.status === 401) {
          handleSessionExpired();
          return;
        }
        if (!silent || !scannerDataRef.current) {
          setScannerError(formatCleanError(err, '15M scan unavailable.'));
        }
      } finally {
        setScannerLoading(false);
      }
    },
    [authToken, effectiveAdvanceMode, handleSessionExpired]
  );

  useEffect(() => {
    on15mCandleClosedRef.current = () => {
      if (!authToken || !effectiveAdvanceMode) return;
      if (scannerCloseRescanTimerRef.current !== null) {
        window.clearTimeout(scannerCloseRescanTimerRef.current);
      }
      scannerCloseRescanTimerRef.current = window.setTimeout(() => {
        scannerCloseRescanTimerRef.current = null;
        void load15mScanner(true, true);
      }, 2800);
    };
    return () => {
      on15mCandleClosedRef.current = null;
      if (scannerCloseRescanTimerRef.current !== null) {
        window.clearTimeout(scannerCloseRescanTimerRef.current);
        scannerCloseRescanTimerRef.current = null;
      }
    };
  }, [authToken, effectiveAdvanceMode, load15mScanner]);

  useEffect(() => {
    if (authToken && effectiveAdvanceMode && !scannerData && !scannerLoading && !scannerError) {
      void load15mScanner(false, false);
    }
  }, [authToken, effectiveAdvanceMode, scannerData, scannerLoading, scannerError, load15mScanner]);

  // Automatic Every-15-Minute Candle-Close Scanner + Live Tracking Polling
  useEffect(() => {
    if (!authToken || !effectiveAdvanceMode) return;

    let boundaryTimer: number | null = null;
    const scheduleNext15mBoundary = () => {
      const intervalMs = 900_000;
      const now = Date.now();
      const nextBoundary = (Math.floor(now / intervalMs) + 1) * intervalMs + 3500;
      const delay = Math.max(4000, nextBoundary - now);
      boundaryTimer = window.setTimeout(() => {
        void load15mScanner(true, true);
        scheduleNext15mBoundary();
      }, delay);
    };
    scheduleNext15mBoundary();

    const pollIntervalMs = workspaceView === 'OPPORTUNITIES' ? 60_000 : 180_000;
    const livePollTimer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      void load15mScanner(true, true);
    }, pollIntervalMs);

    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return;
      const lastUpdated = scannerDataRef.current?.updatedAt ?? 0;
      const prevBucket = Math.floor(lastUpdated / 900_000);
      const currBucket = Math.floor(Date.now() / 900_000);
      if (currBucket > prevBucket || Date.now() - lastUpdated > 75_000) {
        void load15mScanner(true, true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      if (boundaryTimer !== null) window.clearTimeout(boundaryTimer);
      window.clearInterval(livePollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [authToken, effectiveAdvanceMode, workspaceView, load15mScanner]);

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
    setGuideOpen(false);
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
      setGuideOpen(false);
      setWorkspaceView('CHART');
      return true;
    },
    [selectedSymbol]
  );

  const handleToggleFavorite = (sym: string) => {
    setFavorites(MarketDataService.toggleFavorite(sym));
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
      pendingAutoAnalyzeRef.current = isPairLockedFor(sym, '15m')
        ? null
        : { symbol: sym, timeframe: '15m' };
      forceNextChartRefreshRef.current = true;
      setCandlesScope(null);
      setAnalysisScopeAnchor(null);
      setCandles([]);
      setCountedPoolState(null);
      setSelectedSymbol(sym);
      setMode('SHORT_TERM');
      setTimeframe('15m');
      setChartReloadNonce((n) => n + 1);
      setRecentSymbols(MarketDataService.recordViewed(sym));
      setWorkspaceView('CHART');
      window.scrollTo(0, 0);
    },
    [isPairLockedFor]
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
      window.scrollTo(0, 0);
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
      : connectionStatus === 'RECONNECTING' || connectionStatus === 'STALE'
      ? 'Syncing'
      : 'Offline';

  const connColor =
    connectionStatus === 'LIVE_WS' || connectionStatus === 'LIVE_POLL'
      ? 'text-[#0ECB81]'
      : connectionStatus === 'RECONNECTING' || connectionStatus === 'STALE'
      ? 'text-[#F0B90B]'
      : 'text-[#F6465D]';

  return (
    <>
    <div className="min-h-screen w-full bg-[#0B0E11] text-[#EAECEF] overflow-x-hidden flex justify-center">
    <div
      className="w-[600px] min-w-[600px] max-w-[600px] shrink-0 flex flex-col p-2 gap-2.5 overflow-x-hidden"
      style={
        !isFullChart && uiScale < 1
          ? { zoom: uiScale, minHeight: `${Math.ceil(viewportSize.height / uiScale)}px` }
          : { minHeight: '100vh' }
      }
    >
      {/* Top Bar */}
      <header className="h-14 px-3 slab-surface rounded-xl flex items-center justify-between gap-2 shrink-0">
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

          {isAdvanceUser ? (
            <span
              title="Advance access active"
              className="h-7 px-2.5 rounded-lg recessed-well text-[11px] font-semibold text-[#F0B90B] inline-flex items-center gap-1 whitespace-nowrap shrink-0 select-none"
            >
              <ShieldCheck className="w-3 h-3 shrink-0" />
              <span>Advance</span>
            </span>
          ) : authUser ? (
            <button
              type="button"
              onClick={() => {
                setGuideOpen(false);
                setIsFullChart(false);
                setWorkspaceView((prev) => (prev === 'ADVANCE' ? 'CHART' : 'ADVANCE'));
              }}
              title="Open Advance Mode features and activation"
              className={`tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
                !guideOpen && workspaceView === 'ADVANCE'
                  ? 'text-[#FCD535] border border-[#F0B90B]/45'
                  : 'text-[#F0B90B] hover:text-[#FCD535]'
              }`}
            >
              <KeyRound className="w-3 h-3 shrink-0" />
              <span>Advance</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAccessModalTab(referralCodeFromUrl ? 'signup' : 'login');
                setAccessModalOpen(true);
              }}
              className="tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3 h-3 text-[#F0B90B] shrink-0" />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setMobileDrawerOpen(false);
              setIsFullChart(false);
              setGuideOpen((prev) => !prev);
            }}
            title="Open BLACKMONEY Beginner Platform Guide"
            className={`tactile-key h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer ${
              guideOpen
                ? 'text-[#FCD535] border border-[#F0B90B]/45'
                : 'text-[#EAECEF] hover:text-[#FCD535]'
            }`}
          >
            <BookOpen className="w-3 h-3 text-[#F0B90B] shrink-0" />
            <span>Guide</span>
          </button>
        </div>
      </header>

      {/* Main Architectural Stack */}
      <div className="flex-1 flex flex-col gap-2.5 min-h-0">
        <CoinSelectorSidebar
          symbols={symbols}
          selectedSymbol={selectedSymbol}
          favorites={favorites}
          recentSymbols={recentSymbols}
          backgroundSummaries={canSeeFullOverview ? backgroundSummaries : {}}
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
          {/* Dedicated 600px Guide View */}
          {!isFullChart && guideOpen && (
            <GuidePage onClose={() => setGuideOpen(false)} />
          )}

          {/* Top Workspace Navigation Strip (Hardcoded 48px single-row frame) */}
          {!isFullChart && !guideOpen && authUser && (
            <nav
              aria-label="Workspace Views"
              className="slab-surface rounded-xl h-12 px-3 flex items-center justify-between gap-2 shrink-0 flex-nowrap"
            >
              <div className="flex items-center recessed-well p-1 rounded-lg gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setWorkspaceView('CHART')}
                  className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'CHART'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <BarChart2 className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Chart</span>
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceView('OPPORTUNITIES')}
                  title={
                    effectiveAdvanceMode
                      ? 'Open Blackmoney Opportunities'
                      : 'Advance Feature · Upgrade to unlock Blackmoney Opportunities'
                  }
                  className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'OPPORTUNITIES'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <Flame
                    className={`w-3.5 h-3.5 shrink-0 ${
                      effectiveAdvanceMode ? 'text-[#F7931A]' : 'text-[#848E9C]'
                    }`}
                  />
                  <span>Blackmoney</span>
                  {effectiveAdvanceMode ? (
                    scannerData ? (
                      <span className="font-mono tabular-nums text-[11px] font-semibold text-[#0ECB81] pl-0.5">
                        {scannerData.items.length}
                      </span>
                    ) : scannerLoading ? (
                      <span className="font-mono text-[11px] text-[#848E9C] pl-0.5">…</span>
                    ) : null
                  ) : (
                    <Lock className="w-3 h-3 text-[#F0B90B] shrink-0" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setWorkspaceView('HISTORY')}
                  className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'HISTORY'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <History className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>History</span>
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-[#848E9C] pl-0.5">
                    {trackedHistory.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setWorkspaceView('PROFILE');
                    if (authToken && !profileData && !profileLoading) {
                      void loadUserProfile(authToken);
                    }
                  }}
                  className={`h-8 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
                    workspaceView === 'PROFILE'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Profile</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProfileTab('REWARDS');
                  setWorkspaceView('PROFILE');
                  if (authToken && !profileData && !profileLoading) {
                    void loadUserProfile(authToken);
                  }
                }}
                title="Open Balance tab (Every Analyze consumes 1 credit)"
                className="h-8 px-2.5 rounded-lg recessed-well hover:border-[#F0B90B]/40 transition-colors inline-flex items-center gap-1.5 text-xs font-mono tabular-nums whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
                {authUser.unlimitedAccess || authUser.premiumActive ? (
                  <span className="font-semibold text-[#0ECB81]">Unlimited</span>
                ) : (
                  <span className="font-semibold text-[#F0B90B]">
                    {authUser.credits}
                  </span>
                )}
              </button>
            </nav>
          )}

          {!isFullChart && !guideOpen && authUser && workspaceView === 'OPPORTUNITIES' && (
            <PoolScanner15mPanel
              data={effectiveAdvanceMode ? scannerData : null}
              loading={effectiveAdvanceMode ? scannerLoading : false}
              error={effectiveAdvanceMode ? scannerError : null}
              isAdvanceLocked={!effectiveAdvanceMode}
              hasAdvanceAccount={isAdvanceUser}
              onUnlockAdvance={() => {
                setGuideOpen(false);
                setIsFullChart(false);
                setWorkspaceView('ADVANCE');
              }}
              onRefresh={(fresh) => void load15mScanner(Boolean(fresh))}
              onSelectAndAnalyze15m={handleOpenOpportunity15m}
            />
          )}

          {!isFullChart && !guideOpen && authUser && workspaceView === 'HISTORY' && (
            <UserHistoryPanel
              records={todayHistoryRecords}
              effectiveAdvanceMode={canSeeFullOverview}
              loading={historyLoading}
              utcResetLabel={utcResetCountdown}
              onOpenRecord={handleOpenHistoryRecord}
              onDeleteRecord={(recordId) => void handleDeleteHistoryRecord(recordId)}
            />
          )}

          {!isFullChart && !guideOpen && authUser && workspaceView === 'PROFILE' && (
            <ProfilePage
              user={authUser}
              profileData={profileData}
              loading={profileLoading}
              error={profileError}
              activeTab={profileTab}
              onTabChange={setProfileTab}
              onRefresh={() => {
                if (authToken) void loadUserProfile(authToken);
              }}
              onDailyCheckin={handleDailyCheckin}
              onClaimTask={handleClaimProfileTask}
              onRequestVerification={handleRequestVerification}
              onOpenGetPremium={() => {
                setIsFullChart(false);
                setWorkspaceView('ADVANCE');
              }}
              onSignOut={handleSignOut}
            />
          )}

          {!isFullChart && !guideOpen && authUser && workspaceView === 'ADVANCE' && (
            <AdvanceModePage
              user={authUser}
              token={authToken}
              onSessionUpdated={handleSessionUpdated}
              onBackToChart={() => setWorkspaceView('CHART')}
              onOpenScanner={() => setWorkspaceView('OPPORTUNITIES')}
            />
          )}

          <div
            className={
              isFullChart || (!guideOpen && (!authUser || workspaceView === 'CHART'))
                ? 'flex flex-col gap-2.5'
                : 'hidden'
            }
          >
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
            <div className="bg-[#181D25] border-b border-[#2B3139] flex flex-col">
              {/* Row 1: Asset Identity & Price (left) + Analyze CTA in Top-Right Corner */}
              <div className="px-3 pt-2.5 pb-2 flex items-center justify-between gap-2.5">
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
                    <div className="text-[11px] font-mono text-[#848E9C]" title={connectionDetail}>
                      {provider === 'Binance' ? 'Blackmoney' : provider} ·{' '}
                      <span className={connColor}>{connLabel}</span>
                    </div>
                  </div>

                  <div className="pl-3.5 border-l border-[#2B3139] font-mono tabular-nums flex items-baseline gap-2 shrink-0">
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

                {/* Analyze Button Pinned Top-Right Corner */}
                <button
                  type="button"
                  disabled={isAnalyzing || isLoadingChart || isPairLockedTodayUtc}
                  onClick={() => void handleRunAnalyze(true)}
                  title={
                    isPairLockedTodayUtc
                      ? `Analysis locked until 00:00 UTC reset (${utcResetCountdown} remaining)`
                      : authUser && !(authUser.unlimitedAccess || authUser.premiumActive)
                        ? 'Run analysis and lock setup · Consumes 1 credit'
                        : 'Run analysis and lock setup for this timeframe'
                  }
                  className={`h-8 px-3.5 rounded-lg text-xs transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-semibold ${
                    isPairLockedTodayUtc
                      ? activeTrackedRecord?.status === 'TARGET_REACHED'
                        ? 'bg-[#0ECB81]/15 border border-[#0ECB81]/40 text-[#0ECB81] cursor-not-allowed'
                        : 'bg-[#1E2329] border border-[#2B3139] text-[#848E9C] cursor-not-allowed'
                      : 'tactile-cta font-bold cursor-pointer disabled:opacity-50'
                  }`}
                >
                  {isPairLockedTodayUtc ? (
                    activeTrackedRecord?.status === 'TARGET_REACHED' ? (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Target Hit · {utcResetCountdown}</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5 shrink-0" />
                        <span>Locked · {utcResetCountdown}</span>
                      </>
                    )
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAnalyzing ? 'Analyzing...' : 'Analyze'}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Row 2: Timeframes (left) + Overlays & View Full (right) */}
              <div className="px-3 py-2 border-t border-[#232830] bg-[#14181F]/55 flex items-center justify-between gap-2">
                {/* Timeframes */}
                <div className="flex items-center gap-0.5 recessed-well p-1 rounded-lg">
                  {LONG_TERM_TIMEFRAMES.map((tf) => (
                    <button
                      key={tf}
                      type="button"
                      onClick={() => handleSelectTimeframe(tf)}
                      className={`h-7 px-2 text-xs font-mono rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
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
                      className={`h-7 px-2 text-xs font-mono rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                        timeframe === tf
                          ? 'tactile-key text-[#F0B90B] font-semibold'
                          : 'text-[#848E9C] hover:text-[#EAECEF]'
                      }`}
                    >
                      {tf.toUpperCase()}
                    </button>
                  ))}
                </div>

                {/* Chart Display Actions */}
                <div className="flex items-center gap-1.5 text-xs shrink-0">
                  {canUseOverlays ? (
                    <div className="relative" ref={overlaysMenuRef}>
                      <button
                        type="button"
                        onClick={() => setOverlaysMenuOpen((v) => !v)}
                        aria-expanded={overlaysMenuOpen}
                        title="Configure chart overlays"
                        className={`h-8 px-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-medium ${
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
                          className={`w-3 h-3 text-[#848E9C] shrink-0 ${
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
                                  className={`w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between gap-2 transition-colors cursor-pointer ${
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
                  ) : canSeeFullOverview ? (
                    <button
                      type="button"
                      onClick={() => {
                        setGuideOpen(false);
                        setIsFullChart(false);
                        setWorkspaceView('ADVANCE');
                      }}
                      title="Advance Feature · Upgrade to unlock chart overlays"
                      className="tactile-key h-8 px-3 rounded-lg text-[#848E9C] hover:text-[#FCD535] transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-medium"
                    >
                      <Layers className="w-3.5 h-3.5 text-[#848E9C] shrink-0" />
                      <span>Overlays</span>
                      <Lock className="w-3 h-3 text-[#F0B90B] shrink-0" />
                    </button>
                  ) : null}

                  <button
                    type="button"
                    onClick={() => setIsFullChart((v) => !v)}
                    title={isFullChart ? 'Exit full chart (Esc)' : 'Expand chart view'}
                    className={`h-8 px-3 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 font-medium ${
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

            {fallbackNotice && (
              <div
                role="status"
                className="px-4 py-2 bg-[#F0B90B]/10 border-b border-[#F0B90B]/25 text-xs text-[#FCD535] flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span className="truncate">{fallbackNotice}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFallbackNotice(null)}
                  aria-label="Dismiss notice"
                  className="p-0.5 rounded text-[#F0B90B] hover:text-[#FCD535] cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Chart + Structure Bar */}
            <div className="flex-1 flex flex-col min-h-0">
              <main className="flex-1 min-w-0 relative flex flex-col">
                <ChartEngine
                  symbol={selectedSymbol}
                  timeframe={timeframe}
                  candles={candles}
                  analysis={canUseOverlays && isTimeframeTrackingActive ? singleAnalysis : null}
                  framingAnalysis={canUseOverlays ? singleAnalysis : null}
                  volumePool={canUseOverlays && isTimeframeTrackingActive ? displayedVolumePool : null}
                  publicSignal={
                    !canUseOverlays && isTimeframeTrackingActive && liveAlert
                      ? {
                          label: getPublicSignalLabel(liveAlert),
                          direction: liveAlert.chartDirection,
                          severity: liveAlert.severity,
                        }
                      : null
                  }
                  overlays={(() => {
                    if (!canUseOverlays || !isTimeframeTrackingActive) {
                      return CLEAN_PUBLIC_OVERLAYS;
                    }
                    if (!isPlaybackForCurrentPair) return overlays;
                    return {
                      volume: overlays.volume && playbackStage >= 1,
                      mainChannel: overlays.mainChannel && playbackStage >= 2,
                      secondaryChannel: overlays.secondaryChannel && playbackStage >= 3,
                      fibonacci: overlays.fibonacci && playbackStage >= 4,
                      formingFibonacci: overlays.formingFibonacci && playbackStage >= 4,
                      markers: overlays.markers && playbackStage >= 5,
                    };
                  })()}
                  manualChannel={null}
                  testingMode={false}
                  onLoadMoreHistory={() => void handleLoadMoreHistory()}
                  isLoadingHistory={isLoadingHistory}
                  isFullScreen={isFullChart}
                  cleanMode={!canUseOverlays || !isTimeframeTrackingActive}
                  hideAttributionLogo={!canUseOverlays}
                  fitFullNonce={analyzeFitNonce}
                  analysisPlayback={{
                    active: canUseOverlays && isPlaybackForCurrentPair,
                    stage: canUseOverlays ? playbackStage : 6,
                  }}
                />

                {chartError && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-[#0B0E11]/95 backdrop-blur-sm">
                    <div className="w-full max-w-xs bg-[#14181F] border border-[#2B3139] rounded-xl p-5 text-center space-y-3 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.85)]">
                      <div className="w-9 h-9 rounded-lg bg-[#F6465D]/12 border border-[#F6465D]/30 flex items-center justify-center mx-auto">
                        <AlertCircle className="w-4 h-4 text-[#F6465D]" />
                      </div>
                      <div className="space-y-1">
                        <div className="text-sm font-display font-bold text-[#EAECEF]">
                          Market Feed Unavailable
                        </div>
                        <p className="text-xs text-[#848E9C] leading-snug">{chartError}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void loadMarketChart(selectedSymbol, timeframe, true)}
                        className="tactile-cta h-8 px-4 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    </div>
                  </div>
                )}

                {!chartError && isLoadingChart && candles.length === 0 && (
                  <div className="absolute inset-0 z-20 flex items-center justify-center chart-stage-lighting">
                    <div className="text-xs font-mono text-slate-500">
                      Loading {selectedSymbol} · {timeframe.toUpperCase()}...
                    </div>
                  </div>
                )}
              </main>

              {!isFullChart && canSeeFullOverview && isTimeframeTrackingActive && (
                  <AnalysisPanel
                    symbol={selectedSymbol}
                    analysis={singleAnalysis}
                    mtf={activeMtf}
                    validationRecord={validationRecord}
                    tradeFlow={tradeFlow}
                    animateReveal={canUseOverlays && isPlaybackForCurrentPair}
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
              effectiveAdvanceMode={canSeeFullOverview}
              isAnalyzing={isAnalyzing}
              isDailyLocked={isPairLockedTodayUtc}
              utcResetLabel={utcResetCountdown}
              activeRecord={activeTrackedRecord}
              liveAnalysis={canSeeFullOverview ? singleAnalysis : null}
              livePool={canSeeFullOverview ? displayedVolumePool : null}
              reversalOpportunityReady={reversalOpportunityReady}
              onContinueFromLevel={() => void handleRunAnalyze(true)}
              onFindNextReversal={() => void handleFindNextReversal()}
              onLockNewReversal={() => void handleRunAnalyze(true)}
              onResetToIdle={() => void handleResetTimeframeToIdle()}
              onSwitchTimeframe={handleSelectTimeframe}
              animateReveal={canUseOverlays && isPlaybackForCurrentPair}
            />
          )}

          {!isFullChart &&
            isTimeframeTrackingActive &&
            (!canUseOverlays || playbackStage >= 4) && (
            <MarketSummaryBox
              symbol={selectedSymbol}
              timeframe={timeframe}
              currentPrice={displayPrice}
              candles={analysisCandles}
              analysis={singleAnalysis}
              volumePoolOverride={canSeeFullOverview ? displayedVolumePool : null}
              effectiveAdvanceMode={canSeeFullOverview}
              canUseMomentumChecklist={canUseMomentumChecklist}
              onUnlockAdvance={() => {
                if (authUser) {
                  setGuideOpen(false);
                  setIsFullChart(false);
                  setWorkspaceView('ADVANCE');
                } else {
                  setAccessModalTab(referralCodeFromUrl ? 'signup' : 'login');
                  setAccessModalOpen(true);
                }
              }}
              lastUpdatedAt={lastUpdateMs}
              activeRecord={activeTrackedRecord}
              isDailyLocked={isPairLockedTodayUtc}
              utcResetLabel={utcResetCountdown}
              onReAnalyze={() => void handleRunAnalyze(true)}
              onPauseTracking={isPairLockedTodayUtc ? undefined : () => void handleResetTimeframeToIdle()}
              onCountLive={canSeeFullOverview ? () => void handleCountLiveVolume() : undefined}
              isCountingLive={isCountingLive}
              lastCountedAt={
                canSeeFullOverview &&
                countedPoolState?.key === `${selectedSymbol}:${timeframe}` &&
                countedPoolState?.mainChannelId === (singleAnalysis?.mainChannel?.id ?? null)
                  ? countedPoolState.countedAt
                  : null
              }
              hasPendingLiveDelta={canSeeFullOverview && hasPendingLiveDelta}
              animateReveal={canUseOverlays && isPlaybackForCurrentPair}
              advanceTab={canUseMomentumChecklist ? advanceDeskTab : 'OVERVIEW'}
              onAdvanceTabChange={canUseMomentumChecklist ? setAdvanceDeskTab : undefined}
            />
          )}

          {!isFullChart &&
            canSeeFullOverview &&
            isTimeframeTrackingActive &&
            singleAnalysis &&
            (!canUseOverlays || playbackStage >= 6) &&
            advanceDeskTab === 'OVERVIEW' && (
            <TradeCalculatorCard
              symbol={selectedSymbol}
              currentPrice={displayPrice}
              candles={analysisCandles}
              analysis={singleAnalysis}
              volumePoolOverride={displayedVolumePool}
              activeRecord={activeTrackedRecord}
              animateReveal={canUseOverlays && isPlaybackForCurrentPair}
            />
          )}
          </div>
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
      onClose={handleCloseAccessModal}
      user={authUser}
      token={authToken}
      initialTab={accessModalTab}
      initialReferralCode={referralCodeFromUrl}
      onSessionUpdated={handleSessionUpdated}
      onSignOut={handleSignOut}
    />
    <CreditsDepletedModal
      open={creditsModalOpen}
      onClose={handleCloseCreditsModal}
      credits={authUser?.credits ?? 0}
      profileData={profileData}
      onDailyCheckin={handleDailyCheckin}
      onAnalyzeNow={() => void handleRunAnalyze(true)}
      onOpenTasks={() => {
        setProfileTab('TASKS');
        setWorkspaceView('PROFILE');
        if (authToken) void loadUserProfile(authToken);
      }}
      onOpenPremium={() => {
        setIsFullChart(false);
        setWorkspaceView('ADVANCE');
      }}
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
    </>
  );
}
