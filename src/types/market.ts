export type Timeframe = '1d' | '4h' | '1h' | '15m' | '5m' | '1m';

export type AnalysisMode = 'LONG_TERM' | 'SHORT_TERM';

export type MarketProvider = 'Binance' | 'Coinbase' | 'Kraken';

export type ConnectionStatus = 'LIVE_WS' | 'LIVE_POLL' | 'RECONNECTING' | 'STALE' | 'ERROR';

export interface Candle {
  time: number; // Unix timestamp in seconds (Lightweight Charts standard)
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number; // Unix timestamp in ms
  isClosed: boolean;
  quoteVolume: number;
  takerBuyBaseVolume: number | null; // Verified buyer-initiated volume when available (Binance)
}

export interface MarketSymbol {
  symbol: string; // e.g. BTCUSDT
  baseAsset: string; // e.g. BTC
  quoteAsset: string; // e.g. USDT
  name: string; // e.g. Bitcoin
  price: number;
  priceChangePercent24h: number;
  volume24hQuote: number;
  marketCapRank: number | null;
  marketCapUsd: number | null;
  provider: MarketProvider;
  verified: boolean;
}

export type ChannelDirection = 'BULLISH' | 'BEARISH' | 'SIDEWAYS';
export type ChannelTier = 'PREVIOUS' | 'FORMING' | 'MINOR';
export type ChannelQuality = 'VALID' | 'DEVELOPING' | 'REJECTED';

export interface ChannelTouchPoint {
  time: number;
  price: number; // Candle close price at touch
  boundary: 'UPPER' | 'LOWER';
  index: number;
}

export interface DetectedChannel {
  id: string;
  tier: ChannelTier;
  direction: ChannelDirection;
  quality: ChannelQuality;
  startIndex: number;
  endIndex: number; // End index of the impulse window itself
  projectedEndIndex: number; // Extended forward to latest chart candle
  startTime: number;
  endTime: number; // Time at impulse end
  projectedEndTime: number; // Latest chart candle time
  slopePerBar: number; // Price change per candle
  slopePctPerBar: number; // Normalized slope % per candle
  upperStartPrice: number;
  upperEndPrice: number; // Projected at latest chart candle
  lowerStartPrice: number;
  lowerEndPrice: number; // Projected at latest chart candle
  innerUpperStartPrice: number;
  innerUpperEndPrice: number;
  innerLowerStartPrice: number;
  innerLowerEndPrice: number;
  channelSwingHigh: number; // Peak price of this channel (for Fibonacci)
  channelSwingLow: number; // Bottom price of this channel (for Fibonacci)
  widthPrice: number;
  widthPct: number;
  upperTouches: ChannelTouchPoint[];
  lowerTouches: ChannelTouchPoint[];
  totalTouches: number;
  containmentRatio: number; // 0..1 fraction of candle closes inside channel boundaries
  rejectionReason?: string;
}

export interface FibonacciLevel {
  ratio: number; // 0, 0.2361, 0.382, 0.5, 0.618, 1
  label: string; // "0%", "23.61%", "38.2%", "50%", "61.8%", "100%"
  price: number;
  role: string;
}

export type FibOrientationMode = 'USER_SPEC_6C' | 'CONTINUATION_SWING';

export interface FibonacciResult {
  sourceChannelTier: ChannelTier;
  channelDirection: ChannelDirection;
  orientationUsed: FibOrientationMode;
  topPrice: number; // Peak of the previous channel
  bottomPrice: number; // Bottom of the previous channel
  levels: FibonacciLevel[];
  fib2361: number;
  fib2361ZoneLow: number;
  fib2361ZoneHigh: number;
  fib382: number;
  fib500: number;
  fib618: number;
  fib100: number;
  fib0: number;
  crossed2361Upward: boolean;
  crossed2361Downward: boolean;
  in2361Zone: boolean;
  crossCandleTime: number | null;
  conventionDiscrepancyNote: string;
  anchorHighTime?: number;
  anchorLowTime?: number;
}

export interface VolumeAnalysisResult {
  dataSourceType: 'VERIFIED_ORDER_SIDE' | 'VOLUME_BASED_INFERENCE';
  latestVolume: number;
  avgVolume20: number;
  volumeRatioVsAvg: number;
  buyVolumeRatio: number | null; // 0..1 when order-side volume is available
  sellVolumeRatio: number | null;
  recentBuyTrendIncreasing: boolean;
  recentSellTrendIncreasing: boolean;
  buyingConfirmed: boolean;
  sellingConfirmed: boolean;
  summary: string;
}

export type XXXStatus =
  | 'NOT_DETECTED'
  | 'WICK_ONLY_PENETRATION'
  | 'SUSTAINED_BREAKOUT'
  | 'XXX_BULLISH_REVERSAL'
  | 'XXX_BEARISH_REVERSAL';

export interface XXXMarker {
  time: number;
  price: number;
  type: 'WICK_PENETRATION' | 'XXX_BULLISH_REVERSAL' | 'XXX_BEARISH_REVERSAL' | 'SUSTAINED_BREAKOUT';
  boundary: 'UPPER' | 'LOWER';
  label: string;
  details: string;
}

export interface XXXDetectionResult {
  status: XXXStatus;
  latestEvent: XXXMarker | null;
  markers: XXXMarker[];
  has2361Confirmation: boolean;
  hasVolumeConfirmation: boolean;
  summary: string;
}

export type PoolRole = 'SUPPLY_BOX' | 'DEMAND_BOX' | 'LIQUIDITY_BOX' | 'DISTRIBUTION_BOX';
export type PoolHealthStatus = 'STRONG_HEALTH' | 'BUILDING' | 'EARLY' | 'NO_DATA';

export interface ChannelVolumePool {
  role: PoolRole;
  label: string;
  channelDirection: ChannelDirection;
  candleCount: number;
  greenCandleCount: number;
  redCandleCount: number;
  verifiedOrderSideBars: number;
  inferredBars: number;
  gapBarsDetected: number;
  auditPassed: boolean;
  highestVolumeTime: number | null;
  highestVolumeValue: number;
  goldenCandleCount: number;
  goldenBuyCount: number;
  goldenSellCount: number;
  startIndex: number;
  endIndex: number;
  startTime: number;
  endTime: number;
  highPrice: number;
  lowPrice: number;
  buyVolume: number;
  sellVolume: number;
  totalVolume: number;
  netCorrectedVolume: number;
  netSignedVolume: number;
  buySharePct: number;
  sellSharePct: number;
}

export interface VolumePoolComparison {
  dataSourceType: 'VERIFIED_ORDER_SIDE' | 'VOLUME_BASED_INFERENCE';
  mainPool: ChannelVolumePool | null;
  formingPool: ChannelVolumePool | null;
  targetDirection: 'BULLISH_ABSORPTION' | 'BEARISH_DISTRIBUTION' | 'NEUTRAL';
  targetBaseVolume: number;
  usedRawFallback: boolean;
  formingCounterVolume: number;
  formingNetCounterVolume: number;
  absorptionPct: number;
  netDeltaAbsorptionPct: number;
  thresholdPct: number;
  meets70PctThreshold: boolean;
  healthStatus: PoolHealthStatus;
  healthLabel: string;
  summary: string;
}

export type SignalStatus = 'FORMING' | 'CONFIRMED' | 'INVALIDATED' | 'NO SETUP';
export type SetupDirection = 'LONG' | 'SHORT' | 'NONE';
export type SetupType = 'CONTINUATION' | 'REVERSAL' | 'NONE';

export type BlackmoneyPhase =
  | 'MAIN_TREND_LONG'
  | 'MAIN_TREND_SHORT'
  | 'CONSOLIDATING_FORMING'
  | 'AVOID_SHORT_POOL_HEALTHY'
  | 'AVOID_LONG_POOL_HEALTHY'
  | 'COUNTER_SHORT_RISKY'
  | 'COUNTER_LONG_RISKY'
  | 'COUNTER_TARGET_HIT_BULL_WATCH'
  | 'COUNTER_TARGET_HIT_BEAR_WATCH'
  | 'FORMING_BREAK_BEARISH_REVIVED'
  | 'FORMING_BREAK_BULLISH_REVIVED'
  | 'NEUTRAL_RANGE';

export interface BlackmoneyStrategyContext {
  phase: BlackmoneyPhase;
  formingLowerBand: number | null;
  formingUpperBand: number | null;
  counterTargetPrice: number | null;
  isRiskyCounterTrade: boolean;
  counterTargetCompleted: boolean;
  formingBandBroken: boolean;
  missedEntry: boolean;
  moveProgressPct: number;
  avoidShort: boolean;
  avoidLong: boolean;
  longInvalidUntilBuyersLead: boolean;
  shortInvalidUntilSellersLead: boolean;
  poolDrainToZeroActive: boolean;
}

export interface SingleTimeframeAnalysis {
  timeframe: Timeframe;
  trend: ChannelDirection; // Trend of Previous Channel (strategy anchor)
  formingTrend: ChannelDirection; // Trend of Current Forming Channel
  mainChannel: DetectedChannel | null; // The PREVIOUS Channel (anchor for Fibonacci & 23.61% zone)
  secondaryChannel: DetectedChannel | null; // The CURRENT FORMING Channel
  minorChannel: DetectedChannel | null;
  fibonacci: FibonacciResult | null;
  formingFibonacci: FibonacciResult | null;
  extraFibonacci: FibonacciResult | null;
  volume: VolumeAnalysisResult;
  volumePool: VolumePoolComparison;
  xxx: XXXDetectionResult;
  priceZone: 'UPPER_CHANNEL' | 'MIDDLE_CHANNEL' | 'LOWER_CHANNEL' | 'OUTSIDE_ABOVE' | 'OUTSIDE_BELOW' | 'NO_CHANNEL';
  setupDirection: SetupDirection;
  setupType: SetupType;
  signalStatus: SignalStatus;
  potentialEntry: number | null;
  primaryTarget: number | null;
  targetLabel: string | null;
  target100: number | null;
  suggestedStopLoss: number | null;
  invalidationWarning: string | null;
  candleCloseConfirmed: boolean;
  latestCandleTime: number;
  currentPrice: number;
  blackmoney: BlackmoneyStrategyContext;
}

export type AlignmentVerdict =
  | 'ALL_ALIGNED_BULLISH'
  | 'ALL_ALIGNED_BEARISH'
  | 'HIGHER_TF_BULLISH_LOWER_TF_BEARISH'
  | 'HIGHER_TF_BEARISH_LOWER_TF_BULLISH'
  | 'MIXED_TREND'
  | 'NO_CONFIRMED_SETUP';

export interface MultiTimeframeResult {
  mode: AnalysisMode;
  timeframes: Timeframe[];
  analyses: Record<string, SingleTimeframeAnalysis>;
  higherTimeframeBias: ChannelDirection;
  lowerTimeframeBias: ChannelDirection;
  alignment: AlignmentVerdict;
  alignmentLabel: string;
}

export interface SignalValidationRecord {
  id: string;
  recordKind: 'LIVE' | 'HISTORICAL';
  coin: string;
  exchange: MarketProvider;
  mode: AnalysisMode;
  timeframe: Timeframe;
  trendDirection: ChannelDirection;
  detectedChannelBoundaries: {
    upperCurrent: number | null;
    lowerCurrent: number | null;
    upperStart: number | null;
    lowerStart: number | null;
    slopePctPerBar: number | null;
    widthPct: number | null;
  };
  touchCount: number;
  channelQuality: ChannelQuality | 'NONE';
  fib2361: number | null;
  fib100: number | null;
  fib0: number | null;
  currentPrice: number;
  priceCrossingConfirmation: string;
  volumeConfirmation: string;
  xxxStatus: XXXStatus;
  higherTimeframeAlignment: string;
  lowerTimeframeAlignment: string;
  candleCloseConfirmation: boolean;
  dataTimestamp: number;
  signalStatus: SignalStatus;
  setupDirection: SetupDirection;
  setupType: SetupType;
  potentialEntry: number | null;
  primaryTarget: number | null;
  suggestedStopLoss: number | null;
  invalidationWarning: string | null;
  priceZone: string;
}

export interface AIExplanationResponse {
  structuredHeader: string;
  narrative: string;
  conditionsToWatch: string[];
  invalidationNote: string;
  modelUsed: string;
  generatedAt: number;
}

export interface ManualChannelInput {
  startTime: number;
  endTime: number;
  upperStartPrice: number;
  upperEndPrice: number;
  lowerStartPrice: number;
  lowerEndPrice: number;
}

export type TrackedAnalysisStatus =
  | 'TRACKING'
  | 'TARGET_REACHED'
  | 'WAITING_REVERSAL'
  | 'ARCHIVED';

export interface TrackedAnalysisRecord {
  id: string;
  symbol: string;
  timeframe: Timeframe;
  mode: AnalysisMode;
  status: TrackedAnalysisStatus;
  setupDirection: SetupDirection;
  setupType: SetupType;
  signalStatusAtLock: SignalStatus;
  trend: ChannelDirection;
  formingTrend: ChannelDirection;
  mainChannelId: string | null;
  channelPeak: number | null;
  channelBottom: number | null;
  fib2361: number | null;
  entryPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  poolHealthPct: number;
  poolMeets70Pct: boolean;
  xxxStatus: XXXStatus;
  lockedPrice: number;
  lockedGainPct: number | null;
  peakPriceReached: number | null;
  peakGainPct: number | null;
  hitPrice: number | null;
  targetHitAt: number | null;
  lockedAt: number;
  updatedAt: number;
  note?: string;
}

export type ScannerSetupGrade = 'BEST_TRADE' | 'HIGH_PROB' | 'WATCH';

export interface PoolScannerConditions {
  poolMet: boolean;
  triggerConfirmed: boolean;
  freshWindow: boolean;
  riskDefined: boolean;
  goldenBoost: boolean;
}

export interface PoolScannerItem {
  symbol: string;
  baseAsset: string;
  name: string;
  price: number;
  priceChangePercent24h: number;
  volume24hQuote: number;
  timeframe: '15m';
  trend: ChannelDirection;
  formingTrend: ChannelDirection;
  setupDirection: SetupDirection;
  setupType: SetupType;
  signalStatus: SignalStatus;
  absorptionPct: number;
  healthLabel: string;
  poolMetAt: number | null;
  barsSincePoolMet?: number | null;
  isRecent70?: boolean;
  poolVelocity4b?: number | null;
  fib2361: number | null;
  entryPrice: number | null;
  targetPrice: number | null;
  stopLoss: number | null;
  goldenBuyCount: number;
  goldenSellCount: number;
  targetAlreadyHit: boolean;
  blackmoneyPhase?: BlackmoneyPhase;
  isRiskyCounterTrade?: boolean;
  missedEntry?: boolean;
  counterTargetCompleted?: boolean;
  grade?: ScannerSetupGrade;
  allConditionsMet?: boolean;
  probabilityScore?: number;
  riskRewardRatio?: number | null;
  conditionsMetCount?: number;
  conditionsTotal?: number;
  conditions?: PoolScannerConditions;
  decisionLabel?: string;
  alertHeadline?: string;
  alertMessage?: string;
}

export interface PoolScannerResponse {
  timeframe: '15m';
  scannedCount: number;
  qualifyingCount: number;
  recent70Count?: number;
  bestTradeCount?: number;
  highProbCount?: number;
  updatedAt: number;
  items: PoolScannerItem[];
}

