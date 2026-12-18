import type {
  AnalysisMode,
  BlackmoneyPhase,
  BlackmoneyStrategyContext,
  Candle,
  DetectedChannel,
  FibonacciResult,
  FibOrientationMode,
  MarketProvider,
  MultiTimeframeResult,
  SetupDirection,
  SetupType,
  SignalStatus,
  SignalValidationRecord,
  SingleTimeframeAnalysis,
  Timeframe,
} from '../types/market';
import { ChannelDetectionEngine } from './ChannelDetectionEngine.ts';
import { FibonacciEngine, HARDCODED_STRATEGY_FIB_MODE } from './FibonacciEngine.ts';
import { TrendDetectionEngine } from './TrendDetectionEngine.ts';
import { VolumeAnalysisEngine } from './VolumeAnalysisEngine.ts';
import { VolumePoolEngine } from './VolumePoolEngine.ts';
import { XXXDetectionEngine } from './XXXDetectionEngine.ts';
import { formatPrice } from '../utils/formatters.ts';

function computeMoveProgressPct(
  direction: SetupDirection,
  entry: number | null,
  target: number | null,
  currentPrice: number
): number {
  if (
    entry === null ||
    target === null ||
    !Number.isFinite(entry) ||
    !Number.isFinite(target) ||
    !Number.isFinite(currentPrice) ||
    currentPrice <= 0
  ) {
    return 0;
  }
  if (direction === 'LONG' && target > entry) {
    const raw = ((currentPrice - entry) / (target - entry)) * 100;
    return Math.max(0, Math.min(100, raw));
  }
  if (direction === 'SHORT' && entry > target) {
    const raw = ((entry - currentPrice) / (entry - target)) * 100;
    return Math.max(0, Math.min(100, raw));
  }
  return 0;
}

function defaultBlackmoneyContext(): BlackmoneyStrategyContext {
  return {
    phase: 'NEUTRAL_RANGE',
    formingLowerBand: null,
    formingUpperBand: null,
    counterTargetPrice: null,
    isRiskyCounterTrade: false,
    counterTargetCompleted: false,
    formingBandBroken: false,
    missedEntry: false,
    moveProgressPct: 0,
    avoidShort: false,
    avoidLong: false,
    longInvalidUntilBuyersLead: false,
    shortInvalidUntilSellersLead: false,
    poolDrainToZeroActive: false,
  };
}

interface TracedRecentChannelResult {
  fib: FibonacciResult;
  channel: DetectedChannel;
}

/**
 * Traces the most recent active channel when an asset has sold off or extended so far
 * that Main 23.61% sits >22% away from live price. Preserves the exact fresh strategy
 * whenever Main 23.61% is reasonably close.
 */
function traceRecentChannelFib(
  candles: Candle[],
  timeframe: Timeframe,
  currentPrice: number,
  mainDistPct: number
): TracedRecentChannelResult | null {
  if (candles.length < 28 || currentPrice <= 0) return null;

  const closed = candles.filter((c) => c.isClosed);
  const source = closed.length >= 28 ? closed : candles;

  const sliceSizesByTf: Record<Timeframe, number[]> = {
    '1d': [150, 90, 52],
    '4h': [320, 180, 96],
    '1h': [360, 200, 110],
    '15m': [360, 200, 120],
    '5m': [360, 200, 120],
    '1m': [420, 240, 120],
  };

  const candidateWindows = sliceSizesByTf[timeframe] ?? [300, 160, 90];
  let best: { result: TracedRecentChannelResult; distPct: number; score: number } | null = null;

  for (const winLen of candidateWindows) {
    if (source.length < Math.min(28, winLen)) continue;
    const recentSlice = source.length > winLen ? source.slice(-winLen) : source;
    const detected = ChannelDetectionEngine.detectAllChannels(recentSlice, timeframe);

    const candidates: Array<{ ch: DetectedChannel; tierBonus: number }> = [];
    if (
      detected.secondaryChannel &&
      detected.secondaryChannel.endIndex - detected.secondaryChannel.startIndex >= 10
    ) {
      candidates.push({ ch: detected.secondaryChannel, tierBonus: 0.04 });
    }
    if (
      detected.mainChannel &&
      detected.mainChannel.endIndex - detected.mainChannel.startIndex >= 12
    ) {
      candidates.push({ ch: detected.mainChannel, tierBonus: 0.02 });
    }

    for (const { ch, tierBonus } of candidates) {
      const baseFib = FibonacciEngine.calculate(ch, candles, HARDCODED_STRATEGY_FIB_MODE);
      if (baseFib && baseFib.fib2361 > 0) {
        const distPct = Math.abs(baseFib.fib2361 - currentPrice) / currentPrice;
        const spanPct = (baseFib.topPrice - baseFib.bottomPrice) / currentPrice;
        if (spanPct >= 0.02 && distPct < mainDistPct * 0.78) {
          const taggedFib: FibonacciResult = {
            ...baseFib,
            sourceChannelTier: 'FORMING',
            anchorHighTime: ch.startTime,
            anchorLowTime: ch.endTime,
          };
          const qualityBonus = ch.quality === 'REJECTED' ? -0.08 : tierBonus;
          const score = -distPct + qualityBonus;
          if (!best || score > best.score) {
            best = { result: { fib: taggedFib, channel: ch }, distPct, score };
          }
        }
      }

      if (ch.direction === 'BEARISH' || ch.direction === 'BULLISH') {
        const touchLegMode = ch.direction === 'BEARISH' ? 'BEARISH_LEG' : 'BULLISH_LEG';
        const touchFib = FibonacciEngine.calculateFormingTouchLeg(ch, recentSlice, touchLegMode);
        if (touchFib && touchFib.fib2361 > 0) {
          const distPct = Math.abs(touchFib.fib2361 - currentPrice) / currentPrice;
          const spanPct = (touchFib.topPrice - touchFib.bottomPrice) / currentPrice;
          if (spanPct >= 0.02 && distPct < mainDistPct * 0.78) {
            const score = -distPct + (ch.quality === 'REJECTED' ? -0.08 : 0.01);
            if (!best || score > best.score) {
              best = { result: { fib: touchFib, channel: ch }, distPct, score };
            }
          }
        }
      }
    }

    if (best && best.distPct <= 0.22 && best.result.channel.quality !== 'REJECTED') {
      break;
    }
  }

  return best ? best.result : null;
}

export class StrategyValidationEngine {
  /**
   * BLACKMONEY Deterministic Strategy Engine:
   * 1. Anchor to the PREVIOUS completed directional channel (mainChannel) and its Fibonacci (0%/23.61%/100%).
   * 2. Track the CURRENT FORMING channel (secondaryChannel) + Forming Fib 23.61% + Forming Pool health.
   * 3. Above Main 23.61% + Forming 23.61% = Long bias (and symmetric mirror for Bullish Main).
   * 4. If Forming 23.61% & Main 23.61% break:
   *    - While Forming Pool > 30%: Clearly advise AVOID counter-short / counter-long until pool drains <= 30% or Forming band breaks with opposing Net flow leading.
   *    - When Forming Pool drains <= 30% -> 0%: Execute risky very-short-term counter-trade targeting the Forming Channel's opposite band (Lower Band for Short, Upper Band for Long).
   *    - Once Forming Band target is hit: Mark Target Completed & watch reversal/accumulation (highlight Missed Entry so users never chase late).
   *    - If Forming Band breaks with Net Sell/Buy leading: Prior bias is INVALID until opposing buyers/sellers lead, reviving Main trend momentum toward Main 0%.
   */
  static analyzeSingleTimeframe(
    candles: Candle[],
    timeframe: Timeframe,
    hasOrderSideVolume: boolean,
    _fibOrientation: FibOrientationMode = HARDCODED_STRATEGY_FIB_MODE
  ): SingleTimeframeAnalysis {
    const fibOrientation = HARDCODED_STRATEGY_FIB_MODE;
    const latestCandle = candles[candles.length - 1];
    const currentPrice = latestCandle?.close ?? 0;
    const latestCandleTime = latestCandle?.time ?? Math.floor(Date.now() / 1000);
    const candleCloseConfirmed = Boolean(latestCandle?.isClosed);

    const { mainChannel, secondaryChannel, minorChannel } =
      ChannelDetectionEngine.detectAllChannels(candles, timeframe);

    const previousChannel = mainChannel ?? secondaryChannel;
    const formingChannel = secondaryChannel;

    const trend = TrendDetectionEngine.determineTrend(mainChannel, secondaryChannel, minorChannel);
    const formingTrend = formingChannel?.direction ?? minorChannel?.direction ?? 'SIDEWAYS';

    const fibonacci = FibonacciEngine.calculate(previousChannel, candles, fibOrientation);
    // Bearish -> Bullish stays identical (Forming Bullish/Sideways uses 0% at Top, 100% at Bottom).
    // Bullish -> Bearish reverses Forming Fib: when Main is BULLISH and Forming is pulling back
    // (BEARISH or SIDEWAYS, or below Main Peak without an active higher breakout), anchor 100% at Top -> 0% at Final Bottom.
    const forceFormingZeroAtTop: boolean | undefined =
      formingChannel && formingChannel !== previousChannel && previousChannel?.direction === 'BULLISH'
        ? formingChannel.direction === 'BULLISH' &&
          currentPrice > previousChannel.channelSwingHigh &&
          formingChannel.channelSwingHigh > previousChannel.channelSwingHigh
          ? true
          : false
        : undefined;
    const formingFibonacci =
      formingChannel && formingChannel !== previousChannel
        ? FibonacciEngine.calculate(formingChannel, candles, fibOrientation, forceFormingZeroAtTop)
        : null;

    const isLongTermChannelFrame = timeframe === '1d' || timeframe === '4h';
    const formingBarCount =
      formingChannel && formingChannel !== previousChannel
        ? Math.max(0, formingChannel.endIndex - formingChannel.startIndex)
        : 0;
    const hasMatureFormingChannel = Boolean(
      formingChannel &&
        formingChannel !== previousChannel &&
        formingChannel.quality !== 'REJECTED' &&
        formingBarCount >= 12
    );

    const distToMain2361Pct =
      fibonacci && currentPrice > 0
        ? Math.abs(fibonacci.fib2361 - currentPrice) / currentPrice
        : 0;
    const isMain2361TooFar = Boolean(
      fibonacci &&
        currentPrice > 0 &&
        (distToMain2361Pct > 0.22 ||
          (trend === 'BEARISH' && fibonacci.fib2361 > currentPrice * 1.22) ||
          (trend === 'BULLISH' && fibonacci.fib2361 < currentPrice * 0.78))
    );

    let extraFibonacci = null as ReturnType<typeof FibonacciEngine.calculateFormingTouchLeg>;
    let extraFibFromMainChannel = false;
    let tracedRecentChannel: DetectedChannel | null = null;
    if (isLongTermChannelFrame && previousChannel && previousChannel.quality !== 'REJECTED') {
      const prevSpan = Math.max(previousChannel.channelSwingHigh - previousChannel.channelSwingLow, 0);

      if (hasMatureFormingChannel && formingChannel) {
        if (
          trend === 'BULLISH' &&
          (formingTrend === 'BEARISH' ||
            formingTrend === 'SIDEWAYS' ||
            (minorChannel && minorChannel.direction === 'BEARISH' && minorChannel.quality !== 'REJECTED'))
        ) {
          extraFibonacci = FibonacciEngine.calculateFormingTouchLeg(
            formingChannel,
            candles,
            'BEARISH_LEG'
          );
        } else if (
          trend === 'BEARISH' &&
          (formingTrend === 'BULLISH' ||
            formingTrend === 'SIDEWAYS' ||
            (minorChannel && minorChannel.direction === 'BULLISH' && minorChannel.quality !== 'REJECTED'))
        ) {
          extraFibonacci = FibonacciEngine.calculateFormingTouchLeg(
            formingChannel,
            candles,
            'BULLISH_LEG'
          );
        }
      } else if (previousChannel.direction === 'BEARISH') {
        const mainTouchLeg = FibonacciEngine.calculateFormingTouchLeg(
          previousChannel,
          candles,
          'BEARISH_LEG'
        );
        if (
          mainTouchLeg &&
          mainTouchLeg.topPrice < previousChannel.channelSwingHigh - prevSpan * 0.08 &&
          previousChannel.upperEndPrice > mainTouchLeg.bottomPrice
        ) {
          extraFibonacci = mainTouchLeg;
          extraFibFromMainChannel = true;
        }
      } else if (previousChannel.direction === 'BULLISH') {
        const mainTouchLeg = FibonacciEngine.calculateFormingTouchLeg(
          previousChannel,
          candles,
          'BULLISH_LEG'
        );
        if (
          mainTouchLeg &&
          mainTouchLeg.bottomPrice > previousChannel.channelSwingLow + prevSpan * 0.08 &&
          previousChannel.lowerEndPrice < mainTouchLeg.topPrice
        ) {
          extraFibonacci = mainTouchLeg;
          extraFibFromMainChannel = true;
        }
      }
    }

    // Apply recent-channel tracing only when Main 23.61% is too far away (>22%, e.g. deeply sold coins)
    // and no active Extra Fib already sits within <=22%; otherwise preserve the exact fresh strategy.
    const extraDistPct =
      extraFibonacci && currentPrice > 0
        ? Math.abs(extraFibonacci.fib2361 - currentPrice) / currentPrice
        : Infinity;
    if (isMain2361TooFar && (!extraFibonacci || extraDistPct > 0.22)) {
      const traced = traceRecentChannelFib(candles, timeframe, currentPrice, distToMain2361Pct);
      if (traced) {
        const tracedDistPct = Math.abs(traced.fib.fib2361 - currentPrice) / currentPrice;
        if (!extraFibonacci || tracedDistPct < extraDistPct * 0.85) {
          extraFibonacci = traced.fib;
          tracedRecentChannel = traced.channel;
          extraFibFromMainChannel = true;
        }
      }
    }

    const volume = VolumeAnalysisEngine.analyze(candles, hasOrderSideVolume);
    const volumePool = VolumePoolEngine.analyze(
      candles,
      previousChannel,
      formingChannel && formingChannel !== previousChannel ? formingChannel : null,
      hasOrderSideVolume,
      extraFibonacci
    );

    const activeFormingCounter =
      formingChannel &&
      previousChannel &&
      formingChannel !== previousChannel &&
      formingChannel.quality !== 'REJECTED' &&
      formingChannel.endIndex - formingChannel.startIndex >= 10 &&
      formingChannel.direction !== previousChannel.direction;

    const xxxOnPrev = XXXDetectionEngine.detect(candles, previousChannel, fibonacci, volume);
    const xxxOnForming =
      formingChannel && formingChannel !== previousChannel
        ? XXXDetectionEngine.detect(candles, formingChannel, fibonacci, volume)
        : null;

    const xxx =
      activeFormingCounter && xxxOnForming
        ? xxxOnForming
        : xxxOnPrev.status === 'XXX_BULLISH_REVERSAL' || xxxOnPrev.status === 'XXX_BEARISH_REVERSAL'
        ? xxxOnPrev
        : xxxOnForming &&
          (xxxOnForming.status === 'XXX_BULLISH_REVERSAL' ||
            xxxOnForming.status === 'XXX_BEARISH_REVERSAL')
        ? xxxOnForming
        : xxxOnPrev;

    // Determine price zone relative to Main Channel
    let priceZone: SingleTimeframeAnalysis['priceZone'] = 'NO_CHANNEL';
    if (previousChannel && fibonacci && fibonacci.topPrice > fibonacci.bottomPrice) {
      const barsSinceMainEnd = Math.max(0, candles.length - 1 - previousChannel.endIndex);
      const projUpper = previousChannel.upperEndPrice;
      const projLower = previousChannel.lowerEndPrice;
      const projValid =
        barsSinceMainEnd <= 20 &&
        projUpper > 0 &&
        projLower > 0 &&
        projUpper > projLower &&
        projLower >= fibonacci.bottomPrice * 0.5 &&
        projUpper <= fibonacci.topPrice * 1.5;

      const upper = projValid ? projUpper : fibonacci.topPrice;
      const lower = projValid ? projLower : fibonacci.bottomPrice;
      const pos = (currentPrice - lower) / (upper - lower);

      if (pos > 1.01) priceZone = 'OUTSIDE_ABOVE';
      else if (pos < -0.01) priceZone = 'OUTSIDE_BELOW';
      else if (pos <= 0.35) priceZone = 'LOWER_CHANNEL';
      else if (pos >= 0.65) priceZone = 'UPPER_CHANNEL';
      else priceZone = 'MIDDLE_CHANNEL';
    } else if (previousChannel && previousChannel.widthPrice > 0) {
      const upper = previousChannel.upperEndPrice;
      const lower = previousChannel.lowerEndPrice;
      if (upper > 0 && lower > 0 && upper > lower) {
        const pos = (currentPrice - lower) / (upper - lower);
        if (pos > 1.01) priceZone = 'OUTSIDE_ABOVE';
        else if (pos < -0.01) priceZone = 'OUTSIDE_BELOW';
        else if (pos <= 0.35) priceZone = 'LOWER_CHANNEL';
        else if (pos >= 0.65) priceZone = 'UPPER_CHANNEL';
        else priceZone = 'MIDDLE_CHANNEL';
      }
    }

    const closed = candles.filter((c) => c.isClosed);
    const prevClosed = closed[closed.length - 2];
    const lastClosed = closed[closed.length - 1];
    const movingUp = Boolean(lastClosed && prevClosed && lastClosed.close > prevClosed.close);
    const movingDown = Boolean(lastClosed && prevClosed && lastClosed.close < prevClosed.close);

    // Compute projected Forming Channel Upper & Lower Bands (safely bounded)
    let formingLowerBand: number | null = null;
    let formingUpperBand: number | null = null;
    if (formingChannel && formingChannel !== previousChannel && formingFibonacci) {
      const rawLower = formingChannel.lowerEndPrice;
      const rawUpper = formingChannel.upperEndPrice;
      formingLowerBand =
        Number.isFinite(rawLower) &&
        rawLower > 0 &&
        rawLower < formingFibonacci.topPrice &&
        rawLower >= formingFibonacci.bottomPrice * 0.92
          ? rawLower
          : formingFibonacci.bottomPrice;
      formingUpperBand =
        Number.isFinite(rawUpper) &&
        rawUpper > formingFibonacci.bottomPrice &&
        rawUpper <= formingFibonacci.topPrice * 1.08
          ? rawUpper
          : formingFibonacci.topPrice;
    } else if (formingChannel && formingChannel !== previousChannel) {
      if (
        Number.isFinite(formingChannel.lowerEndPrice) &&
        formingChannel.lowerEndPrice > 0 &&
        Number.isFinite(formingChannel.upperEndPrice) &&
        formingChannel.upperEndPrice > formingChannel.lowerEndPrice
      ) {
        formingLowerBand = formingChannel.lowerEndPrice;
        formingUpperBand = formingChannel.upperEndPrice;
      }
    }

    let setupDirection: SetupDirection = 'NONE';
    let setupType: SetupType = 'NONE';
    let signalStatus: SignalStatus = 'NO SETUP';
    let potentialEntry: number | null = null;
    let primaryTarget: number | null = null;
    let targetLabel: string | null = null;
    const target100: number | null = fibonacci ? fibonacci.fib100 : null;
    let suggestedStopLoss: number | null = null;
    let invalidationWarning: string | null = null;

    const blackmoney: BlackmoneyStrategyContext = {
      ...defaultBlackmoneyContext(),
      formingLowerBand,
      formingUpperBand,
    };

    if (previousChannel && fibonacci) {
      const span = Math.max(fibonacci.topPrice - fibonacci.bottomPrice, currentPrice * 0.005);
      const buffer = Math.max(previousChannel.widthPrice * 0.06, span * 0.015);
      const fib0 = fibonacci.fib0;
      const fib2361 = fibonacci.fib2361;
      const fib100 = fibonacci.fib100;
      const zoneLow = fibonacci.fib2361ZoneLow;
      const zoneHigh = fibonacci.fib2361ZoneHigh;

      const formingNetSigned = volumePool.formingPool?.netSignedVolume ?? 0;
      const formingNetSellLeading = volumePool.formingPool
        ? formingNetSigned < 0
        : volume.sellingConfirmed;
      const formingNetBuyLeading = volumePool.formingPool
        ? formingNetSigned > 0
        : volume.buyingConfirmed;

      let recentBuyVol = 0;
      let recentSellVol = 0;
      for (const rc of closed.slice(-4)) {
        const rv = Number.isFinite(rc.volume) && rc.volume > 0 ? rc.volume : 0;
        if (rc.close >= rc.open) recentBuyVol += rv;
        else recentSellVol += rv;
      }
      const recentNetSellLeading =
        recentSellVol > recentBuyVol && Boolean(lastClosed && lastClosed.close < lastClosed.open);
      const recentNetBuyLeading =
        recentBuyVol > recentSellVol && Boolean(lastClosed && lastClosed.close >= lastClosed.open);

      if (trend === 'BEARISH') {
        // PREVIOUS CHANNEL IS BEARISH:
        // Peak = 100% (topPrice), Bottom = 0% (bottomPrice), Main 23.61% = Bottom + 0.2361 * (Peak - Bottom)
        const counterBullishForming =
          formingTrend === 'BULLISH' ||
          formingTrend === 'SIDEWAYS' ||
          (minorChannel && minorChannel.direction === 'BULLISH' && minorChannel.quality !== 'REJECTED');

        const bullishPoolHoldsOver30 =
          volumePool.targetDirection === 'BULLISH_ABSORPTION' && volumePool.absorptionPct > 30;
        const bullishPoolStrong =
          volumePool.targetDirection === 'BULLISH_ABSORPTION' && volumePool.meets70PctThreshold;

        const aboveMain2361 = currentPrice >= fib2361;
        const belowMain2361 = currentPrice < fib2361;
        const belowForming2361 = Boolean(
          formingFibonacci && currentPrice < formingFibonacci.fib2361
        );
        const aboveForming2361 = Boolean(
          !formingFibonacci || currentPrice >= formingFibonacci.fib2361
        );
        const aboveBoth2361 = aboveMain2361 && aboveForming2361;
        const belowBoth2361 = belowMain2361 && (!formingFibonacci || belowForming2361);
        const secondBearTrigger = extraFibonacci?.fib2361 ?? formingFibonacci?.fib2361 ?? null;
        const betweenBear2361Zones = Boolean(
          !isMain2361TooFar &&
            secondBearTrigger !== null &&
            Math.abs(secondBearTrigger - fib2361) > Math.max(fib2361 * 0.002, 1e-12) &&
            currentPrice > Math.min(fib2361, secondBearTrigger) &&
            currentPrice < Math.max(fib2361, secondBearTrigger)
        );

        if (extraFibonacci && extraFibFromMainChannel) {
          const xFib = extraFibonacci;
          const x2361 = xFib.fib2361;
          const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
          const xBandChannel = tracedRecentChannel ?? previousChannel;
          const xTol = Math.min(
            currentPrice * 0.03,
            Math.max(xBandChannel.widthPrice * 0.08, xSpan * 0.035, currentPrice * 0.004)
          );
          const htfUpper =
            Number.isFinite(xBandChannel.upperEndPrice) &&
            xBandChannel.upperEndPrice > xFib.bottomPrice &&
            xBandChannel.upperEndPrice <= xFib.topPrice * 1.08
              ? xBandChannel.upperEndPrice
              : xFib.topPrice;
          const htfLower =
            Number.isFinite(xBandChannel.lowerEndPrice) &&
            xBandChannel.lowerEndPrice > 0 &&
            xBandChannel.lowerEndPrice < htfUpper &&
            xBandChannel.lowerEndPrice >= xFib.bottomPrice * 0.92
              ? xBandChannel.lowerEndPrice
              : xFib.bottomPrice;
          blackmoney.formingUpperBand = htfUpper;
          blackmoney.formingLowerBand = htfLower;

          const closedAboveHtfUpper = Boolean(
            lastClosed && lastClosed.close > htfUpper + xTol * 0.12 && currentPrice > htfUpper
          );
          const closedBelowHtfLower = Boolean(
            lastClosed && lastClosed.close < htfLower - xTol * 0.12 && currentPrice < htfLower
          );
          const htfUpperBroken =
            closedAboveHtfUpper &&
            (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading);
          const htfLowerBroken =
            closedBelowHtfLower &&
            (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading);

          const isStrictBearishContinuation =
            formingTrend === 'BEARISH' || xBandChannel.direction === 'BEARISH';
          const reachedHtfLowerBand =
            !isStrictBearishContinuation &&
            !closedBelowHtfLower &&
            currentPrice >= htfLower - xTol * 0.25 &&
            currentPrice <= htfLower + xTol * 0.45 &&
            (!movingDown ||
              Boolean(lastClosed && lastClosed.close >= lastClosed.open) ||
              recentNetBuyLeading ||
              volume.buyingConfirmed);

          const validLongTarget =
            htfUpper > x2361 * 1.005
              ? htfUpper
              : xFib.topPrice > x2361 * 1.005
              ? xFib.topPrice
              : fib2361 > x2361 * 1.005
              ? fib2361
              : fib100;
          const validShortTarget =
            htfLower < x2361 * 0.995
              ? htfLower
              : xFib.bottomPrice < x2361 * 0.995
              ? xFib.bottomPrice
              : fib0 < x2361 * 0.995
              ? fib0
              : Math.max(x2361 * 0.5, x2361 - Math.max(xSpan * 0.2361, xTol * 2));

          if (htfUpperBroken) {
            blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.shortInvalidUntilSellersLead = true;
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfUpper;

            const expansionLift = Math.max(
              xBandChannel.widthPrice * 0.35,
              (htfUpper - htfLower) * 0.35,
              currentPrice * 0.03
            );
            const targetMainZoneOrPeak =
              tracedRecentChannel && isMain2361TooFar
                ? xFib.topPrice > htfUpper + xTol * 0.5
                  ? xFib.topPrice
                  : htfUpper + expansionLift
                : fib2361 > htfUpper + span * 0.02 && currentPrice < fib2361
                ? fib2361
                : fib100 > htfUpper + xTol * 0.5
                ? fib100
                : htfUpper + expansionLift;
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = htfUpper;
            primaryTarget = targetMainZoneOrPeak;
            suggestedStopLoss =
              x2361 < htfUpper ? Math.max(x2361, htfUpper - xTol * 2) : htfUpper - xTol * 1.5;
            targetLabel =
              targetMainZoneOrPeak === fib2361
                ? 'Channel Upper Crossed + Volume · Target Main Entry Zone'
                : tracedRecentChannel && isMain2361TooFar
                ? 'Channel Upper Crossed + Volume · Bullish Target -> Recent High'
                : 'Channel Upper Crossed + Volume · Bullish Momentum -> Main Peak';
            signalStatus =
              lastClosed &&
              lastClosed.close > htfUpper + xTol * 0.12 &&
              formingNetBuyLeading &&
              volume.buyingConfirmed &&
              recentNetBuyLeading &&
              movingUp &&
              (bullishPoolStrong || volumePool.absorptionPct >= 30)
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Short invalid until sellers lead — Channel upper band ($${formatPrice(
              htfUpper
            )}) broke with Net Buy leading.`;
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (htfLowerBroken) {
            blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.longInvalidUntilBuyersLead = true;
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfLower;

            const continuationDrop = Math.max(
              xBandChannel.widthPrice * 0.35,
              (htfUpper - htfLower) * 0.35
            );
            const rawBreakTarget =
              fib0 < htfLower - xTol * 0.5 ? fib0 : htfLower - continuationDrop;
            const realisticBreakTarget = Math.max(htfLower * 0.25, rawBreakTarget);
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = htfLower;
            primaryTarget = realisticBreakTarget;
            suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh, htfLower + xTol * 2);
            targetLabel = 'Channel Lower Broken + Volume · Bearish Continuation';
            signalStatus =
              lastClosed &&
              lastClosed.close < htfLower - xTol * 0.12 &&
              formingNetSellLeading &&
              volume.sellingConfirmed &&
              recentNetSellLeading &&
              movingDown &&
              !bullishPoolHoldsOver30
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Long invalid until buyers lead — Channel lower band ($${formatPrice(
              htfLower
            )}) broke with Net Sell leading.`;
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (betweenBear2361Zones) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfLower;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.max(fib2361, x2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (currentPrice >= x2361 && (aboveBoth2361 || (isMain2361TooFar && bullishPoolStrong))) {
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = validLongTarget;

            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = validLongTarget;
            suggestedStopLoss = Math.max(xFib.fib0 - xTol * 0.35, htfLower - xTol * 0.45);
            targetLabel = 'Reclaimed Key Trigger · Momentum Target -> Channel Upper Band';
            signalStatus =
              bullishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close >= x2361 &&
                  (isMain2361TooFar || lastClosed.close >= fib2361) &&
                  (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading) &&
                  movingUp
              )
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              x2361,
              validLongTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (reachedHtfLowerBand) {
            blackmoney.phase = 'COUNTER_TARGET_HIT_BULL_WATCH';
            blackmoney.counterTargetCompleted = true;
            blackmoney.missedEntry = true;
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfLower;
            blackmoney.moveProgressPct = 100;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = x2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Channel Lower Reached · Stay Patient for Key Zone Reclaim or Breakdown';
            signalStatus = 'FORMING';
          } else if (currentPrice < x2361 && (!isMain2361TooFar ? belowBoth2361 : true) && !bullishPoolHoldsOver30 && closedBelowHtfLower) {
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = validShortTarget;

            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = x2361;
            primaryTarget = validShortTarget;
            suggestedStopLoss =
              htfUpper + xTol * 0.4 > x2361 * 1.0005
                ? Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.4)
                : Math.max(xFib.fib2361ZoneHigh + xTol * 0.3, x2361 + xTol * 0.5);
            targetLabel = 'Below Key Trigger · Short -> Channel Lower Band';
            signalStatus =
              lastClosed &&
              lastClosed.close <= x2361 &&
              formingNetSellLeading &&
              volume.sellingConfirmed &&
              recentNetSellLeading &&
              !bullishPoolHoldsOver30 &&
              movingDown
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              x2361,
              validShortTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 70 || closedBelowHtfLower;
          } else {
            blackmoney.phase = bullishPoolHoldsOver30 ? 'AVOID_SHORT_POOL_HEALTHY' : 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfLower;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = x2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Awaiting Confirmed Zone Crossing & Pool · Stay Patient';
            signalStatus = 'FORMING';
          }
        } else if (counterBullishForming && formingChannel && formingFibonacci && formingLowerBand !== null) {
          const formingSpan = Math.max(
            formingFibonacci.topPrice - formingFibonacci.bottomPrice,
            currentPrice * 0.004
          );
          const bandTol = Math.min(
            currentPrice * 0.025,
            Math.max(formingChannel.widthPrice * 0.08, formingSpan * 0.035, currentPrice * 0.0025)
          );

          // Locate peak inside Forming Channel so origin bottom doesn't trigger false Lower Band completion
          const formStartResolved = candles.findIndex((c) => c.time >= formingChannel.startTime);
          const formStartIdx =
            formStartResolved >= 0 ? formStartResolved : Math.max(0, formingChannel.startIndex);
          let formPeakIdx = formStartIdx;
          let formPeakHigh = -Infinity;
          for (let i = formStartIdx; i < candles.length; i++) {
            if (candles[i].high >= formPeakHigh) {
              formPeakHigh = candles[i].high;
              formPeakIdx = i;
            }
          }

          const effectiveLowerBand =
            formingLowerBand < Math.min(fib2361, formingFibonacci.fib2361) * 0.998
              ? formingLowerBand
              : Math.min(formingLowerBand, formingFibonacci.bottomPrice);
          blackmoney.formingLowerBand = effectiveLowerBand;

          const closedBelowEffectiveLower = Boolean(
            lastClosed &&
              lastClosed.close < effectiveLowerBand - bandTol * 0.12 &&
              currentPrice < effectiveLowerBand
          );
          const formingLowerBroken =
            hasMatureFormingChannel &&
            closedBelowEffectiveLower &&
            (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading);

          const stillInLowerReactionZone =
            !closedBelowEffectiveLower &&
            currentPrice >= effectiveLowerBand - bandTol * 0.25 &&
            currentPrice <=
              Math.min(
                Math.min(fib2361, formingFibonacci.fib2361),
                effectiveLowerBand + Math.max(bandTol * 1.4, formingSpan * 0.2)
              );
          const lowerAtBar = (absIdx: number) => {
            const projected =
              formingChannel.lowerStartPrice +
              formingChannel.slopePerBar * Math.max(0, absIdx - formStartIdx);
            return formingChannel.slopePerBar >= 0
              ? Math.max(formingFibonacci.bottomPrice * 0.92, Math.min(effectiveLowerBand, projected))
              : Math.max(effectiveLowerBand, Math.min(formingFibonacci.topPrice, projected));
          };
          let touchedLowerBandAfterPeak = false;
          if (stillInLowerReactionZone) {
            const scanFrom = Math.max(formPeakIdx + 1, candles.length - 18);
            for (let i = scanFrom; i < candles.length; i++) {
              if (candles[i].low <= lowerAtBar(i) + bandTol * 0.4) {
                touchedLowerBandAfterPeak = true;
                break;
              }
            }
          }

          if (
            extraFibonacci &&
            formingUpperBand !== null
          ) {
            const xFib = extraFibonacci;
            const x2361 = xFib.fib2361;
            const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
            const xTol = Math.min(
              currentPrice * 0.025,
              Math.max(formingChannel.widthPrice * 0.08, xSpan * 0.035, currentPrice * 0.003)
            );
            const htfLower =
              Number.isFinite(formingChannel.lowerEndPrice) &&
              formingChannel.lowerEndPrice > 0 &&
              formingChannel.lowerEndPrice < xFib.topPrice &&
              formingChannel.lowerEndPrice >= Math.min(effectiveLowerBand, xFib.bottomPrice) * 0.95
                ? formingChannel.lowerEndPrice
                : effectiveLowerBand;
            const htfUpper =
              Number.isFinite(formingChannel.upperEndPrice) &&
              formingChannel.upperEndPrice > htfLower &&
              formingChannel.upperEndPrice <= Math.max(formingUpperBand, xFib.topPrice) * 1.05
                ? formingChannel.upperEndPrice
                : formingUpperBand;
            blackmoney.formingLowerBand = htfLower;
            blackmoney.formingUpperBand = htfUpper;

            const closedBelowHtfLower = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.12 &&
                currentPrice < htfLower
            );
            const closedAboveHtfUpper = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.12 &&
                currentPrice > htfUpper
            );
            const htfLowerBroken =
              closedBelowHtfLower &&
              (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading);
            const htfUpperBroken =
              closedAboveHtfUpper &&
              (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading);

            const longTrigger = Math.max(x2361, formingFibonacci.fib2361);
            const shortTrigger = Math.min(x2361, formingFibonacci.fib2361);

            if (htfLowerBroken) {
              blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.longInvalidUntilBuyersLead = true;
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfLower;

              const continuationDrop = Math.max(
                formingChannel.widthPrice * 0.35,
                (htfUpper - htfLower) * 0.35,
                currentPrice * 0.03
              );
              const realisticBearBreakTarget =
                fib0 < htfLower - xTol * 0.5
                  ? fib0
                  : xFib.bottomPrice < htfLower - xTol * 0.5
                  ? xFib.bottomPrice
                  : Math.max(htfLower * 0.25, htfLower - continuationDrop);
              setupDirection = 'SHORT';
              setupType = 'CONTINUATION';
              potentialEntry = htfLower;
              primaryTarget = realisticBearBreakTarget;
              suggestedStopLoss = Math.min(
                x2361 > htfLower ? x2361 : htfLower + xTol * 2,
                htfLower + xTol * 2
              );
              targetLabel = 'Form Lower Broken + Volume · Bearish Revived -> Main 0%';
              signalStatus =
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.12 &&
                formingNetSellLeading &&
                volume.sellingConfirmed &&
                recentNetSellLeading &&
                movingDown &&
                !bullishPoolHoldsOver30
                  ? 'CONFIRMED'
                  : 'FORMING';
              invalidationWarning = `Long invalid until buyers lead — Forming lower band ($${formatPrice(
                htfLower
              )}) broke with Net Sell leading.`;
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'SHORT',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry =
                blackmoney.moveProgressPct >= 60 || currentPrice <= fib0 + span * 0.06;
            } else if (htfUpperBroken) {
              blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.shortInvalidUntilSellersLead = true;
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfUpper;

              const targetMainZoneOrPeak =
                fib2361 > htfUpper + span * 0.02 && currentPrice < fib2361 ? fib2361 : fib100;
              setupDirection = 'LONG';
              setupType = 'CONTINUATION';
              potentialEntry = htfUpper;
              primaryTarget = targetMainZoneOrPeak;
              suggestedStopLoss =
                xFib.fib2361ZoneLow < htfUpper
                  ? Math.max(xFib.fib2361ZoneLow, htfUpper - xTol * 2)
                  : htfUpper - xTol * 1.5;
              targetLabel =
                targetMainZoneOrPeak === fib2361
                  ? 'Form Upper Crossed + Volume · Target Main Entry Zone'
                  : 'Form Upper Crossed + Volume · Bullish Revived -> Main Peak';
              signalStatus =
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.12 &&
                formingNetBuyLeading &&
                volume.buyingConfirmed &&
                recentNetBuyLeading &&
                movingUp &&
                (bullishPoolStrong || volumePool.absorptionPct >= 30)
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'LONG',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (betweenBear2361Zones) {
              blackmoney.phase = 'CONSOLIDATING_FORMING';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = longTrigger;
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = 0;
            } else if (
              currentPrice >= longTrigger &&
              (aboveBoth2361 || (isMain2361TooFar && bullishPoolStrong))
            ) {
              // Above both Main 23.61% & Key 23.61% -> Bullish path only confirmed on 70% Pool + Closed Candle
              blackmoney.phase = 'MAIN_TREND_LONG';
              blackmoney.avoidShort = true;
              const fallbackUpperTarget =
                htfUpper > x2361 * 1.005
                  ? htfUpper
                  : xFib.topPrice > x2361 * 1.005
                  ? xFib.topPrice
                  : fib2361 > x2361 * 1.005
                  ? fib2361
                  : fib100;
              const bullTarget = bullishPoolStrong || htfUpper <= x2361 * 1.01 ? fib100 : fallbackUpperTarget;
              blackmoney.counterTargetPrice = fallbackUpperTarget;

              setupDirection = 'LONG';
              setupType = 'REVERSAL';
              potentialEntry = longTrigger;
              primaryTarget = bullTarget;
              suggestedStopLoss = Math.max(xFib.fib0 - xTol * 0.35, htfLower - xTol * 0.45);
              targetLabel =
                bullTarget === fib100
                  ? 'Above Key Trigger · Long -> Main Peak'
                  : 'Above Key Trigger · Long -> Forming Upper Band';
              signalStatus =
                bullishPoolStrong &&
                Boolean(
                  lastClosed &&
                    lastClosed.close >= longTrigger &&
                    (isMain2361TooFar || lastClosed.close >= fib2361) &&
                    (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading) &&
                    movingUp
                )
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'LONG',
                longTrigger,
                bullTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (aboveMain2361 && currentPrice < x2361) {
              blackmoney.phase = 'CONSOLIDATING_FORMING';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = longTrigger;
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = 0;
            } else if (bullishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_SHORT_POOL_HEALTHY';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = longTrigger;
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Pool Healthy (>30%) · Stay Patient Until Zone Crossing';
              signalStatus = 'FORMING';
            } else {
              const validHtfLowerTarget =
                htfLower < shortTrigger * 0.995
                  ? htfLower
                  : xFib.bottomPrice < shortTrigger * 0.995
                  ? xFib.bottomPrice
                  : fib0;
              const progressToLower = computeMoveProgressPct(
                'SHORT',
                shortTrigger,
                validHtfLowerTarget,
                currentPrice
              );
              const reachedHtfLowerBand =
                !closedBelowHtfLower &&
                ((currentPrice <= validHtfLowerTarget + xTol * 0.65 &&
                  currentPrice >= validHtfLowerTarget - xTol * 0.25) ||
                  touchedLowerBandAfterPeak ||
                  progressToLower >= 85);

              if (reachedHtfLowerBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BULL_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = validHtfLowerTarget;
                blackmoney.moveProgressPct = Math.max(progressToLower, 100);

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = longTrigger;
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Form Lower Reached · Wait for Reclaim or Volume Breakdown';
                signalStatus = 'FORMING';
              } else if (closedBelowHtfLower) {
                blackmoney.phase = 'MAIN_TREND_SHORT';
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = validHtfLowerTarget;
                blackmoney.moveProgressPct = Math.max(progressToLower, 75);
                blackmoney.missedEntry = true;

                setupDirection = 'SHORT';
                setupType = 'CONTINUATION';
                potentialEntry = shortTrigger;
                primaryTarget = fib0 < currentPrice ? fib0 : validHtfLowerTarget;
                const shortSlCands = [
                  xFib.fib2361ZoneHigh + xTol * 0.3,
                  htfUpper + xTol * 0.4,
                ].filter((v) => v > shortTrigger * 1.0005);
                suggestedStopLoss =
                  shortSlCands.length > 0 ? Math.min(...shortSlCands) : shortTrigger + xTol * 0.5;
                targetLabel = 'Below Form Lower Band · Short -> Main 0%';
                signalStatus =
                  lastClosed &&
                  lastClosed.close < htfLower - xTol * 0.12 &&
                  formingNetSellLeading &&
                  volume.sellingConfirmed &&
                  recentNetSellLeading &&
                  !bullishPoolHoldsOver30 &&
                  movingDown
                    ? 'CONFIRMED'
                    : 'FORMING';
              } else {
                blackmoney.phase = 'COUNTER_SHORT_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = validHtfLowerTarget;
                blackmoney.moveProgressPct = progressToLower;
                blackmoney.missedEntry = progressToLower >= 55;

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = longTrigger;
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Unconfirmed Pullback · Wait for Band Breakdown or Zone Reclaim';
                signalStatus = 'FORMING';
              }
            }
          } else if (formingLowerBroken) {
            // Forming Lower Band broke down + Forming Pool Net Sell leading -> Prior Long INVALID until buyers lead; Bearish revived
            blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.longInvalidUntilBuyersLead = true;
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = effectiveLowerBand;

            const breakDrop = Math.max(formingChannel.widthPrice * 0.35, formingSpan * 0.35, currentPrice * 0.02);
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = effectiveLowerBand;
            primaryTarget =
              fib0 < effectiveLowerBand - bandTol * 0.5
                ? fib0
                : Math.max(effectiveLowerBand * 0.25, effectiveLowerBand - breakDrop);
            suggestedStopLoss = Math.min(
              zoneHigh + buffer > effectiveLowerBand ? zoneHigh + buffer : effectiveLowerBand + bandTol * 2,
              effectiveLowerBand + bandTol * 2
            );
            targetLabel = 'Forming Band Broken + Net Sell · Bearish Revived -> Main 0%';
            signalStatus =
              lastClosed &&
              lastClosed.close < effectiveLowerBand - bandTol * 0.12 &&
              formingNetSellLeading &&
              volume.sellingConfirmed &&
              recentNetSellLeading &&
              movingDown &&
              !bullishPoolHoldsOver30
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Long invalid until buyers lead — Forming lower band ($${formatPrice(
              effectiveLowerBand
            )}) broke with Net Sell leading.`;

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 60 || currentPrice <= fib0 + span * 0.06;
          } else if (betweenBear2361Zones) {
            // Between Main 23.61% and Forming 23.61% -> Strictly WAIT & Stay Patient
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = effectiveLowerBand;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (aboveBoth2361) {
            // Above BOTH Main 23.61% & Forming 23.61% -> Long Bias Active; CONFIRMED only with 70% Pool + Closed Candle
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = effectiveLowerBand;

            const longTrigger = formingFibonacci.fib2361 > fib2361 ? formingFibonacci.fib2361 : fib2361;
            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry =
              fibonacci.in2361Zone && currentPrice >= longTrigger ? currentPrice : longTrigger;
            primaryTarget = fib100;
            suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);
            targetLabel = 'Above Key Entry · Long -> Main Peak';
            signalStatus =
              bullishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close >= longTrigger &&
                  (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading) &&
                  movingUp
              )
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              longTrigger,
              fib100,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 60;
          } else if (aboveMain2361 && belowForming2361) {
            // Above Main 23.61%, below Forming 23.61% -> Between Zones -> Wait
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = effectiveLowerBand;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (belowBoth2361) {
            // Both Forming 23.61% & Main 23.61% below! Gate strictly on Forming Pool health & Band Breakdown:
            if (bullishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_SHORT_POOL_HEALTHY';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = effectiveLowerBand;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Pool Healthy (>30%) · Stay Patient Until Key Zone Crossing or Band Break';
              signalStatus = 'FORMING';
            } else {
              const shortTrigger = Math.min(fib2361, formingFibonacci.fib2361);
              const validEffectiveLower =
                effectiveLowerBand < shortTrigger * 0.995
                  ? effectiveLowerBand
                  : Math.min(effectiveLowerBand, formingFibonacci.bottomPrice);
              const progressToLower = computeMoveProgressPct(
                'SHORT',
                shortTrigger,
                validEffectiveLower,
                currentPrice
              );
              const reachedLowerBand =
                !closedBelowEffectiveLower &&
                ((currentPrice <= validEffectiveLower + bandTol * 0.65 &&
                  currentPrice >= validEffectiveLower - bandTol * 0.25) ||
                  touchedLowerBandAfterPeak ||
                  progressToLower >= 85);

              if (reachedLowerBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BULL_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = validEffectiveLower;
                blackmoney.moveProgressPct = Math.max(progressToLower, 100);

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Form Lower Hit · Stay Patient for Key Zone Reclaim or Breakdown';
                signalStatus = 'FORMING';
              } else if (closedBelowEffectiveLower) {
                blackmoney.phase = 'MAIN_TREND_SHORT';
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = validEffectiveLower;
                blackmoney.moveProgressPct = Math.max(progressToLower, 75);
                blackmoney.missedEntry = true;

                setupDirection = 'SHORT';
                setupType = 'CONTINUATION';
                potentialEntry = shortTrigger;
                primaryTarget = fib0 < shortTrigger ? fib0 : validEffectiveLower;
                suggestedStopLoss = zoneHigh + buffer;
                targetLabel = 'Below Form Lower Band · Short -> Main Bottom';
                signalStatus =
                  lastClosed &&
                  lastClosed.close < effectiveLowerBand - bandTol * 0.12 &&
                  formingNetSellLeading &&
                  volume.sellingConfirmed &&
                  recentNetSellLeading &&
                  !bullishPoolHoldsOver30 &&
                  movingDown
                    ? 'CONFIRMED'
                    : 'FORMING';
              } else {
                // Counter pullback inside Forming -> Strictly WAIT until Forming Lower Band breakdown + Net Sell or 23.61% + 70% Pool Reclaim
                blackmoney.phase = 'COUNTER_SHORT_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = validEffectiveLower;
                blackmoney.moveProgressPct = progressToLower;
                blackmoney.missedEntry = progressToLower >= 55;

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Unconfirmed Pullback · Wait for Band Breakdown or Key Zone + Pool';
                signalStatus = 'FORMING';
              }
            }
          } else {
            // Between Main 23.61% & Forming 23.61% -> Strictly WAIT
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
          }
        } else {
          // Bearish Main WITHOUT active counter-bullish Forming channel (e.g. Bearish Main + Bearish Forming)
          const nearOrAboveMainEntry = currentPrice >= fib2361 * 0.94 || fibonacci.in2361Zone;
          if (
            (xxx.status === 'XXX_BULLISH_REVERSAL' && (xxx.has2361Confirmation || nearOrAboveMainEntry)) ||
            (fibonacci.crossed2361Upward && lastClosed && lastClosed.close >= zoneLow && nearOrAboveMainEntry)
          ) {
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;

            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);
            targetLabel = 'Key Entry Reclaim · Long -> Main Peak';
            signalStatus =
              bullishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close >= fib2361 &&
                  currentPrice >= fib2361 &&
                  (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading) &&
                  movingUp
              )
                ? 'CONFIRMED'
                : 'FORMING';

            if (
              prevClosed &&
              prevClosed.close >= fib2361 &&
              lastClosed &&
              lastClosed.close < zoneLow &&
              movingDown
            ) {
              invalidationWarning = `Closed back below the key entry zone ($${formatPrice(
                zoneLow
              )}) against bullish reversal.`;
              signalStatus = 'INVALIDATED';
            }

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              fib2361,
              fib100,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 60;
          } else if (fibonacci.in2361Zone || (formingFibonacci && betweenBear2361Zones)) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = fib2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Inside / Between Key Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bearish continuation below Main Entry
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.longInvalidUntilBuyersLead = formingNetSellLeading || recentNetSellLeading;

            const formingShortValid =
              formingFibonacci &&
              formingFibonacci.fib2361 > fib0 * 1.005 &&
              formingFibonacci.fib2361 < fib2361;
            const shortAnchor = formingShortValid ? formingFibonacci!.fib2361 : fib2361;
            const bearTarget =
              currentPrice < fib0 && formingFibonacci && formingFibonacci.fib0 < fib0
                ? formingFibonacci.fib0
                : fib0 < shortAnchor
                ? fib0
                : Math.min(fib0, shortAnchor * 0.85);
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = shortAnchor;
            primaryTarget = bearTarget;
            suggestedStopLoss = zoneHigh + buffer;
            targetLabel = 'Sellers Lead Below Key Entry · Target Main Bottom';
            signalStatus =
              lastClosed &&
              lastClosed.close < shortAnchor &&
              currentPrice < shortAnchor &&
              formingNetSellLeading &&
              volume.sellingConfirmed &&
              recentNetSellLeading &&
              !bullishPoolHoldsOver30 &&
              movingDown
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              shortAnchor,
              bearTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 60 || currentPrice <= fib0 + span * 0.08;
          }
        }
      } else if (trend === 'BULLISH') {
        // SYMMETRIC MIRROR — PREVIOUS CHANNEL IS BULLISH:
        // Peak = 0% (topPrice), Bottom = 100% (bottomPrice), Main 23.61% = Peak - 0.2361 * (Peak - Bottom)
        const counterBearishForming =
          formingTrend === 'BEARISH' ||
          formingTrend === 'SIDEWAYS' ||
          (minorChannel && minorChannel.direction === 'BEARISH' && minorChannel.quality !== 'REJECTED');

        const bearishPoolHoldsOver30 =
          volumePool.targetDirection === 'BEARISH_DISTRIBUTION' && volumePool.absorptionPct > 30;
        const bearishPoolStrong =
          volumePool.targetDirection === 'BEARISH_DISTRIBUTION' && volumePool.meets70PctThreshold;

        const belowMain2361 = currentPrice <= fib2361;
        const aboveMain2361 = currentPrice > fib2361;
        const aboveForming2361 = Boolean(
          formingFibonacci && currentPrice > formingFibonacci.fib2361
        );
        const belowForming2361 = Boolean(
          !formingFibonacci || currentPrice <= formingFibonacci.fib2361
        );
        const belowBoth2361 = belowMain2361 && belowForming2361;
        const aboveBoth2361 = aboveMain2361 && (!formingFibonacci || aboveForming2361);
        const secondBullTrigger = extraFibonacci?.fib2361 ?? formingFibonacci?.fib2361 ?? null;
        const betweenBull2361Zones = Boolean(
          !isMain2361TooFar &&
            secondBullTrigger !== null &&
            Math.abs(secondBullTrigger - fib2361) > Math.max(fib2361 * 0.002, 1e-12) &&
            currentPrice > Math.min(fib2361, secondBullTrigger) &&
            currentPrice < Math.max(fib2361, secondBullTrigger)
        );

        if (extraFibonacci && extraFibFromMainChannel) {
          const xFib = extraFibonacci;
          const x2361 = xFib.fib2361;
          const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
          const xBandChannel = tracedRecentChannel ?? previousChannel;
          const xTol = Math.min(
            currentPrice * 0.03,
            Math.max(xBandChannel.widthPrice * 0.08, xSpan * 0.035, currentPrice * 0.004)
          );
          const htfLower =
            Number.isFinite(xBandChannel.lowerEndPrice) &&
            xBandChannel.lowerEndPrice > 0 &&
            xBandChannel.lowerEndPrice < xFib.topPrice &&
            xBandChannel.lowerEndPrice >= xFib.bottomPrice * 0.92
              ? xBandChannel.lowerEndPrice
              : xFib.bottomPrice;
          const htfUpper =
            Number.isFinite(xBandChannel.upperEndPrice) &&
            xBandChannel.upperEndPrice > htfLower &&
            xBandChannel.upperEndPrice <= xFib.topPrice * 1.08
              ? xBandChannel.upperEndPrice
              : xFib.topPrice;
          blackmoney.formingLowerBand = htfLower;
          blackmoney.formingUpperBand = htfUpper;

          const closedBelowHtfLower = Boolean(
            lastClosed && lastClosed.close < htfLower - xTol * 0.12 && currentPrice < htfLower
          );
          const closedAboveHtfUpper = Boolean(
            lastClosed && lastClosed.close > htfUpper + xTol * 0.12 && currentPrice > htfUpper
          );
          const htfLowerBroken =
            closedBelowHtfLower &&
            (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading);
          const htfUpperBroken =
            closedAboveHtfUpper &&
            (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading);

          const isStrictBullishContinuation =
            formingTrend === 'BULLISH' || xBandChannel.direction === 'BULLISH';
          const reachedHtfUpperBand =
            !isStrictBullishContinuation &&
            !closedAboveHtfUpper &&
            currentPrice <= htfUpper + xTol * 0.25 &&
            currentPrice >= htfUpper - xTol * 0.45 &&
            (!movingUp ||
              Boolean(lastClosed && lastClosed.close <= lastClosed.open) ||
              recentNetSellLeading ||
              volume.sellingConfirmed);

          const validShortTarget =
            htfLower < x2361 * 0.995
              ? htfLower
              : xFib.bottomPrice < x2361 * 0.995
              ? xFib.bottomPrice
              : fib2361 < x2361 * 0.995
              ? fib2361
              : fib100;
          const validLongTarget =
            htfUpper > x2361 * 1.005
              ? htfUpper
              : xFib.topPrice > x2361 * 1.005
              ? xFib.topPrice
              : fib0 > x2361 * 1.005
              ? fib0
              : x2361 + Math.max(xSpan * 0.2361, xTol * 2);

          if (htfLowerBroken) {
            blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.longInvalidUntilBuyersLead = true;
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfLower;

            const continuationDrop = Math.max(
              xBandChannel.widthPrice * 0.35,
              (htfUpper - htfLower) * 0.35,
              currentPrice * 0.03
            );
            const targetMainZoneOrBottom =
              tracedRecentChannel && isMain2361TooFar
                ? xFib.bottomPrice < htfLower - xTol * 0.5
                  ? xFib.bottomPrice
                  : Math.max(htfLower * 0.25, htfLower - continuationDrop)
                : fib2361 < htfLower - span * 0.02 && currentPrice > fib2361
                ? fib2361
                : fib100 < htfLower - xTol * 0.5
                ? fib100
                : Math.max(htfLower * 0.25, htfLower - continuationDrop);
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = htfLower;
            primaryTarget = targetMainZoneOrBottom;
            suggestedStopLoss = Math.min(
              x2361 > htfLower ? x2361 : htfLower + xTol * 2,
              htfLower + xTol * 2
            );
            targetLabel =
              targetMainZoneOrBottom === fib2361
                ? 'Channel Lower Broken + Volume · Target Main Entry Zone'
                : 'Channel Lower Broken + Volume · Bearish Revived -> Main Low';
            signalStatus =
              lastClosed &&
              lastClosed.close < htfLower - xTol * 0.12 &&
              formingNetSellLeading &&
              volume.sellingConfirmed &&
              recentNetSellLeading &&
              movingDown &&
              (bearishPoolStrong || volumePool.absorptionPct >= 30)
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Long invalid until buyers lead — Channel lower band ($${formatPrice(
              htfLower
            )}) broke with Net Sell leading.`;
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (htfUpperBroken) {
            blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.shortInvalidUntilSellersLead = true;
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfUpper;

            const expansionLift = Math.max(
              xBandChannel.widthPrice * 0.35,
              (htfUpper - htfLower) * 0.35
            );
            const realisticPeakTarget =
              fib0 > htfUpper + xTol * 0.5 ? fib0 : htfUpper + expansionLift;
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = htfUpper;
            primaryTarget = realisticPeakTarget;
            suggestedStopLoss =
              xFib.fib2361ZoneLow < htfUpper
                ? Math.max(xFib.fib2361ZoneLow, htfUpper - xTol * 2)
                : htfUpper - xTol * 1.5;
            targetLabel = 'Channel Upper Crossed + Volume · Bullish Continuation';
            signalStatus =
              lastClosed &&
              lastClosed.close > htfUpper + xTol * 0.12 &&
              formingNetBuyLeading &&
              volume.buyingConfirmed &&
              recentNetBuyLeading &&
              movingUp &&
              !bearishPoolHoldsOver30
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Short invalid until sellers lead — Channel upper band ($${formatPrice(
              htfUpper
            )}) broke with Net Buy leading.`;
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (betweenBull2361Zones) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfUpper;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.min(fib2361, x2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (currentPrice <= x2361 && (belowBoth2361 || (isMain2361TooFar && bearishPoolStrong))) {
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = validShortTarget;

            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = validShortTarget;
            suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.45);
            targetLabel = 'Below Key Trigger · Momentum Target -> Channel Lower Band';
            signalStatus =
              bearishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close <= x2361 &&
                  (isMain2361TooFar || lastClosed.close <= fib2361) &&
                  (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading) &&
                  movingDown
              )
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              x2361,
              validShortTarget,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
          } else if (reachedHtfUpperBand) {
            blackmoney.phase = 'COUNTER_TARGET_HIT_BEAR_WATCH';
            blackmoney.counterTargetCompleted = true;
            blackmoney.missedEntry = true;
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfUpper;
            blackmoney.moveProgressPct = 100;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = x2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Channel Upper Reached · Stay Patient for Key Zone Break or Breakout';
            signalStatus = 'FORMING';
          } else if (
            currentPrice > x2361 &&
            (!isMain2361TooFar ? aboveBoth2361 : true) &&
            !bearishPoolHoldsOver30 &&
            closedAboveHtfUpper
          ) {
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = validLongTarget;

            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = x2361;
            primaryTarget = validLongTarget;
            suggestedStopLoss = Math.max(xFib.fib2361ZoneLow - xTol * 0.3, htfLower - xTol * 0.4);
            targetLabel = 'Above Key Trigger · Long -> Channel Upper Band';
            signalStatus =
              lastClosed &&
              lastClosed.close >= x2361 &&
              formingNetBuyLeading &&
              volume.buyingConfirmed &&
              recentNetBuyLeading &&
              !bearishPoolHoldsOver30 &&
              movingUp
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              x2361,
              validLongTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 70 || closedAboveHtfUpper;
          } else {
            blackmoney.phase = bearishPoolHoldsOver30 ? 'AVOID_LONG_POOL_HEALTHY' : 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfUpper;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = x2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Awaiting Confirmed Zone Crossing & Pool · Stay Patient';
            signalStatus = 'FORMING';
          }
        } else if (counterBearishForming && formingChannel && formingFibonacci && formingUpperBand !== null) {
          const formingSpan = Math.max(
            formingFibonacci.topPrice - formingFibonacci.bottomPrice,
            currentPrice * 0.004
          );
          const bandTol = Math.min(
            currentPrice * 0.025,
            Math.max(formingChannel.widthPrice * 0.08, formingSpan * 0.035, currentPrice * 0.0025)
          );

          // Locate bottom inside Forming Channel so origin top doesn't trigger false Upper Band completion
          const formStartResolved = candles.findIndex((c) => c.time >= formingChannel.startTime);
          const formStartIdx =
            formStartResolved >= 0 ? formStartResolved : Math.max(0, formingChannel.startIndex);
          let formTroughIdx = formStartIdx;
          let formTroughLow = Infinity;
          for (let i = formStartIdx; i < candles.length; i++) {
            if (candles[i].low <= formTroughLow) {
              formTroughLow = candles[i].low;
              formTroughIdx = i;
            }
          }

          const effectiveUpperBand =
            formingUpperBand > Math.max(fib2361, formingFibonacci.fib2361) * 1.002
              ? formingUpperBand
              : Math.max(formingUpperBand, formingFibonacci.topPrice);
          blackmoney.formingUpperBand = effectiveUpperBand;

          const closedAboveEffectiveUpper = Boolean(
            lastClosed &&
              lastClosed.close > effectiveUpperBand + bandTol * 0.12 &&
              currentPrice > effectiveUpperBand
          );
          const formingUpperBroken =
            hasMatureFormingChannel &&
            closedAboveEffectiveUpper &&
            (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading);

          const stillInUpperReactionZone =
            !closedAboveEffectiveUpper &&
            currentPrice <= effectiveUpperBand + bandTol * 0.25 &&
            currentPrice >=
              Math.max(
                Math.max(fib2361, formingFibonacci.fib2361),
                effectiveUpperBand - Math.max(bandTol * 1.4, formingSpan * 0.2)
              );
          const upperAtBar = (absIdx: number) => {
            const projected =
              formingChannel.upperStartPrice +
              formingChannel.slopePerBar * Math.max(0, absIdx - formStartIdx);
            return formingChannel.slopePerBar <= 0
              ? Math.max(effectiveUpperBand, Math.min(formingFibonacci.topPrice * 1.08, projected))
              : Math.max(formingFibonacci.bottomPrice, Math.min(effectiveUpperBand, projected));
          };
          let touchedUpperBandAfterTrough = false;
          if (stillInUpperReactionZone) {
            const scanFrom = Math.max(formTroughIdx + 1, candles.length - 18);
            for (let i = scanFrom; i < candles.length; i++) {
              if (candles[i].high >= upperAtBar(i) - bandTol * 0.4) {
                touchedUpperBandAfterTrough = true;
                break;
              }
            }
          }

          if (
            extraFibonacci &&
            formingLowerBand !== null
          ) {
            const xFib = extraFibonacci;
            const x2361 = xFib.fib2361;
            const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
            const xTol = Math.min(
              currentPrice * 0.025,
              Math.max(formingChannel.widthPrice * 0.08, xSpan * 0.035, currentPrice * 0.003)
            );
            const htfUpper =
              Number.isFinite(formingChannel.upperEndPrice) &&
              formingChannel.upperEndPrice > xFib.bottomPrice &&
              formingChannel.upperEndPrice <= Math.max(effectiveUpperBand, xFib.topPrice) * 1.05
                ? formingChannel.upperEndPrice
                : effectiveUpperBand;
            const htfLower =
              Number.isFinite(formingChannel.lowerEndPrice) &&
              formingChannel.lowerEndPrice > 0 &&
              formingChannel.lowerEndPrice < htfUpper &&
              formingChannel.lowerEndPrice >= Math.min(formingLowerBand, xFib.bottomPrice) * 0.95
                ? formingChannel.lowerEndPrice
                : formingLowerBand;
            blackmoney.formingUpperBand = htfUpper;
            blackmoney.formingLowerBand = htfLower;

            const closedAboveHtfUpper = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.12 &&
                currentPrice > htfUpper
            );
            const closedBelowHtfLower = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.12 &&
                currentPrice < htfLower
            );
            const htfUpperBroken =
              closedAboveHtfUpper &&
              (formingNetBuyLeading || volume.buyingConfirmed || recentNetBuyLeading);
            const htfLowerBroken =
              closedBelowHtfLower &&
              (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading);

            const shortTrigger = Math.min(x2361, formingFibonacci.fib2361);
            const longTrigger = Math.max(x2361, formingFibonacci.fib2361);

            if (htfUpperBroken) {
              blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.shortInvalidUntilSellersLead = true;
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfUpper;

              const expansionLift = Math.max(
                formingChannel.widthPrice * 0.35,
                (htfUpper - htfLower) * 0.35,
                currentPrice * 0.03
              );
              const realisticBullBreakTarget =
                fib0 > htfUpper + xTol * 0.5
                  ? fib0
                  : xFib.topPrice > htfUpper + xTol * 0.5
                  ? xFib.topPrice
                  : htfUpper + expansionLift;
              setupDirection = 'LONG';
              setupType = 'CONTINUATION';
              potentialEntry = htfUpper;
              primaryTarget = realisticBullBreakTarget;
              suggestedStopLoss =
                x2361 < htfUpper ? Math.max(x2361, htfUpper - xTol * 2) : htfUpper - xTol * 1.5;
              targetLabel = 'Form Upper Crossed + Volume · Bullish Revived -> Main 0%';
              signalStatus =
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.12 &&
                formingNetBuyLeading &&
                volume.buyingConfirmed &&
                recentNetBuyLeading &&
                movingUp &&
                !bearishPoolHoldsOver30
                  ? 'CONFIRMED'
                  : 'FORMING';
              invalidationWarning = `Short invalid until sellers lead — Forming upper band ($${formatPrice(
                htfUpper
              )}) broke with Net Buy leading.`;
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'LONG',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry =
                blackmoney.moveProgressPct >= 60 || currentPrice >= fib0 - span * 0.06;
            } else if (htfLowerBroken) {
              blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.longInvalidUntilBuyersLead = true;
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfLower;

              const targetMainZoneOrLow =
                fib2361 < htfLower - span * 0.02 && currentPrice > fib2361 ? fib2361 : fib100;
              setupDirection = 'SHORT';
              setupType = 'CONTINUATION';
              potentialEntry = htfLower;
              primaryTarget = targetMainZoneOrLow;
              suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh, htfLower + xTol * 2);
              targetLabel =
                targetMainZoneOrLow === fib2361
                  ? 'Form Lower Broken + Volume · Target Main Entry Zone'
                  : 'Form Lower Broken + Volume · Bearish Revived -> Main Low';
              signalStatus =
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.12 &&
                formingNetSellLeading &&
                volume.sellingConfirmed &&
                recentNetSellLeading &&
                movingDown &&
                (bearishPoolStrong || volumePool.absorptionPct >= 30)
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'SHORT',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (betweenBull2361Zones) {
              blackmoney.phase = 'CONSOLIDATING_FORMING';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = Math.min(fib2361, x2361);
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = 0;
            } else if (
              currentPrice <= x2361 &&
              (belowBoth2361 || (isMain2361TooFar && bearishPoolStrong))
            ) {
              blackmoney.phase = 'MAIN_TREND_SHORT';
              blackmoney.avoidLong = true;
              const fallbackLowerTarget =
                htfLower < x2361 * 0.995
                  ? htfLower
                  : xFib.bottomPrice < x2361 * 0.995
                  ? xFib.bottomPrice
                  : fib2361 < x2361 * 0.995
                  ? fib2361
                  : fib100;
              const bearTarget = bearishPoolStrong || htfLower >= x2361 * 0.99 ? fib100 : fallbackLowerTarget;
              blackmoney.counterTargetPrice = fallbackLowerTarget;

              setupDirection = 'SHORT';
              setupType = 'REVERSAL';
              potentialEntry = x2361;
              primaryTarget = bearTarget;
              const bullMainShortSlCands = [
                xFib.fib2361ZoneHigh + xTol * 0.3,
                htfUpper + xTol * 0.45,
              ].filter((v) => v > x2361 * 1.0005);
              suggestedStopLoss =
                bullMainShortSlCands.length > 0
                  ? Math.min(...bullMainShortSlCands)
                  : x2361 + xTol * 0.5;
              targetLabel =
                bearTarget === fib100
                  ? 'Below Key Trigger · Short -> Main Low'
                  : 'Below Key Trigger · Short -> Forming Lower Band';
              signalStatus =
                bearishPoolStrong &&
                Boolean(
                  lastClosed &&
                    lastClosed.close <= x2361 &&
                    (isMain2361TooFar || lastClosed.close <= fib2361) &&
                    (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading) &&
                    movingDown
                )
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'SHORT',
                x2361,
                bearTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (belowMain2361 && currentPrice > x2361) {
              blackmoney.phase = 'CONSOLIDATING_FORMING';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = x2361;
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = 0;
            } else if (bearishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_LONG_POOL_HEALTHY';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = shortTrigger;
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Sell Pool Healthy (>30%) · Wait for Band Break or Key Zone Reclaim';
              signalStatus = 'FORMING';
            } else {
              const validHtfUpperTarget =
                htfUpper > longTrigger * 1.005
                  ? htfUpper
                  : xFib.topPrice > longTrigger * 1.005
                  ? xFib.topPrice
                  : fib0;
              const progressToUpper = computeMoveProgressPct(
                'LONG',
                longTrigger,
                validHtfUpperTarget,
                currentPrice
              );
              const reachedHtfUpperBand =
                !closedAboveHtfUpper &&
                ((currentPrice >= validHtfUpperTarget - xTol * 0.65 &&
                  currentPrice <= validHtfUpperTarget + xTol * 0.25) ||
                  touchedUpperBandAfterTrough ||
                  progressToUpper >= 85);

              if (reachedHtfUpperBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BEAR_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = validHtfUpperTarget;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 100);

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = x2361;
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Form Upper Reached · Stay Patient for Breakdown or Breakout';
                signalStatus = 'FORMING';
              } else if (closedAboveHtfUpper) {
                blackmoney.phase = 'MAIN_TREND_LONG';
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = validHtfUpperTarget;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 75);
                blackmoney.missedEntry = true;

                setupDirection = 'LONG';
                setupType = 'CONTINUATION';
                potentialEntry = longTrigger;
                primaryTarget = fib0 > currentPrice ? fib0 : validHtfUpperTarget;
                suggestedStopLoss = Math.max(xFib.fib2361ZoneLow - xTol * 0.3, htfLower - xTol * 0.4);
                targetLabel = 'Above Form Upper Band · Long -> Main 0%';
                signalStatus =
                  lastClosed &&
                  lastClosed.close > htfUpper + xTol * 0.12 &&
                  formingNetBuyLeading &&
                  volume.buyingConfirmed &&
                  recentNetBuyLeading &&
                  !bearishPoolHoldsOver30 &&
                  movingUp
                    ? 'CONFIRMED'
                    : 'FORMING';
              } else {
                blackmoney.phase = 'COUNTER_LONG_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = validHtfUpperTarget;
                blackmoney.moveProgressPct = progressToUpper;
                blackmoney.missedEntry = progressToUpper >= 55;

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = Math.min(fib2361, x2361);
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Unconfirmed Bounce · Wait for Band Breakout or Key Zone + Pool';
                signalStatus = 'FORMING';
              }
            }
          } else if (formingUpperBroken) {
            // Forming Upper Band broke upward + Net Buy leading -> Prior Short INVALID until sellers lead; Bullish revived
            blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.shortInvalidUntilSellersLead = true;
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = effectiveUpperBand;

            const breakLift = Math.max(formingChannel.widthPrice * 0.35, formingSpan * 0.35, currentPrice * 0.02);
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = effectiveUpperBand;
            primaryTarget =
              fib0 > effectiveUpperBand + bandTol * 0.5 ? fib0 : effectiveUpperBand + breakLift;
            suggestedStopLoss =
              effectiveUpperBand > zoneLow
                ? Math.max(zoneLow - buffer, effectiveUpperBand - bandTol * 2)
                : Math.max(
                    (formingLowerBand ?? effectiveUpperBand - bandTol * 2) - bandTol * 0.5,
                    effectiveUpperBand - bandTol * 2
                  );
            targetLabel = 'Forming Upper Broken + Net Buy · Bullish Revived -> Main 0%';
            signalStatus =
              lastClosed &&
              lastClosed.close > effectiveUpperBand + bandTol * 0.12 &&
              formingNetBuyLeading &&
              volume.buyingConfirmed &&
              recentNetBuyLeading &&
              movingUp &&
              !bearishPoolHoldsOver30
                ? 'CONFIRMED'
                : 'FORMING';
            invalidationWarning = `Short invalid until sellers lead — Forming upper band ($${formatPrice(
              effectiveUpperBand
            )}) broke with Net Buy leading.`;

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              potentialEntry,
              primaryTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 60 || currentPrice >= fib0 - span * 0.06;
          } else if (betweenBull2361Zones) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = effectiveUpperBand;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.min(fib2361, formingFibonacci.fib2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (
            belowBoth2361 ||
            (belowForming2361 && bearishPoolStrong)
          ) {
            // Below Main 23.61% + Forming 23.61% -> Strictly confirmed ONLY with 70% Bearish Pool + closed candle
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = effectiveUpperBand;

            const shortTrigger = formingFibonacci.fib2361 < fib2361 ? formingFibonacci.fib2361 : fib2361;
            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry =
              fibonacci.in2361Zone && currentPrice <= shortTrigger ? currentPrice : shortTrigger;
            primaryTarget = fib100;
            suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
            targetLabel = 'Below Key Entry · Short -> Main Bottom';
            signalStatus =
              bearishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close <= shortTrigger &&
                  lastClosed.close <= fib2361 &&
                  currentPrice <= shortTrigger &&
                  (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading) &&
                  movingDown
              )
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              shortTrigger,
              fib100,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 60;
          } else if (belowMain2361 && aboveForming2361) {
            // Between Main 23.61% & Forming 23.61% -> Strictly WAIT
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = effectiveUpperBand;

            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = formingFibonacci.fib2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
            blackmoney.moveProgressPct = 0;
          } else if (aboveBoth2361) {
            // Both Forming 23.61% & Main 23.61% crossed upward! Gate strictly on Bearish Forming Pool health:
            if (bearishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_LONG_POOL_HEALTHY';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = effectiveUpperBand;

              setupDirection = 'NONE';
              setupType = 'NONE';
              potentialEntry = Math.min(fib2361, formingFibonacci.fib2361);
              primaryTarget = null;
              suggestedStopLoss = null;
              targetLabel = 'Sell Pool Healthy (>30%) · Wait for Band Break or Key Zone Reclaim';
              signalStatus = 'FORMING';
            } else {
              const longTrigger = Math.max(fib2361, formingFibonacci.fib2361);
              const validEffectiveUpper =
                effectiveUpperBand > longTrigger * 1.005
                  ? effectiveUpperBand
                  : Math.max(effectiveUpperBand, formingFibonacci.topPrice);
              const progressToUpper = computeMoveProgressPct(
                'LONG',
                longTrigger,
                validEffectiveUpper,
                currentPrice
              );
              const reachedUpperBand =
                !closedAboveEffectiveUpper &&
                ((currentPrice >= validEffectiveUpper - bandTol * 0.65 &&
                  currentPrice <= validEffectiveUpper + bandTol * 0.25) ||
                  touchedUpperBandAfterTrough ||
                  progressToUpper >= 85);

              if (reachedUpperBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BEAR_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = validEffectiveUpper;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 100);

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = fib2361;
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Form Upper Hit · Stay Patient for Breakdown or Breakout';
                signalStatus = 'FORMING';
              } else if (closedAboveEffectiveUpper) {
                blackmoney.phase = 'MAIN_TREND_LONG';
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = validEffectiveUpper;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 75);
                blackmoney.missedEntry = true;

                setupDirection = 'LONG';
                setupType = 'CONTINUATION';
                potentialEntry = longTrigger;
                primaryTarget = fib0 > longTrigger ? fib0 : validEffectiveUpper;
                suggestedStopLoss = zoneLow - buffer;
                targetLabel = 'Above Form Upper Band · Long -> Main Peak';
                signalStatus =
                  lastClosed &&
                  lastClosed.close > effectiveUpperBand + bandTol * 0.12 &&
                  formingNetBuyLeading &&
                  volume.buyingConfirmed &&
                  recentNetBuyLeading &&
                  !bearishPoolHoldsOver30 &&
                  movingUp
                    ? 'CONFIRMED'
                    : 'FORMING';
              } else {
                // Counter bounce inside Forming -> Strictly WAIT until Forming Upper Band breakout + Net Buy or 23.61% + 70% Pool Reclaim
                blackmoney.phase = 'COUNTER_LONG_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = validEffectiveUpper;
                blackmoney.moveProgressPct = progressToUpper;
                blackmoney.missedEntry = progressToUpper >= 55;

                setupDirection = 'NONE';
                setupType = 'NONE';
                potentialEntry = Math.min(fib2361, formingFibonacci.fib2361);
                primaryTarget = null;
                suggestedStopLoss = null;
                targetLabel = 'Unconfirmed Bounce · Wait for Band Breakout or Key Zone + Pool';
                signalStatus = 'FORMING';
              }
            }
          } else {
            // Between Main 23.61% & Forming 23.61% -> Strictly WAIT
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = Math.min(fib2361, formingFibonacci.fib2361);
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Between Main & Forming Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
          }
        } else {
          // Bullish Main WITHOUT active counter-bearish Forming channel (e.g. Bullish Main + Bullish Forming)
          const nearOrBelowMainEntry = currentPrice <= fib2361 * 1.06 || fibonacci.in2361Zone;
          if (
            (xxx.status === 'XXX_BEARISH_REVERSAL' && (xxx.has2361Confirmation || nearOrBelowMainEntry)) ||
            (fibonacci.crossed2361Downward && lastClosed && lastClosed.close <= zoneHigh && lastClosed.close < fib2361 && nearOrBelowMainEntry)
          ) {
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;

            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
            targetLabel = 'Key Entry Break · Short -> Main Bottom';
            signalStatus =
              bearishPoolStrong &&
              Boolean(
                lastClosed &&
                  lastClosed.close <= fib2361 &&
                  currentPrice <= fib2361 &&
                  (formingNetSellLeading || volume.sellingConfirmed || recentNetSellLeading) &&
                  movingDown
              )
                ? 'CONFIRMED'
                : 'FORMING';

            if (
              prevClosed &&
              prevClosed.close <= fib2361 &&
              lastClosed &&
              lastClosed.close > zoneHigh &&
              movingUp
            ) {
              invalidationWarning = `Closed back above the key entry zone ($${formatPrice(
                zoneHigh
              )}) against bearish reversal.`;
              signalStatus = 'INVALIDATED';
            }

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              fib2361,
              fib100,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 60;
          } else if (fibonacci.in2361Zone || (formingFibonacci && betweenBull2361Zones)) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = fib2361;
            primaryTarget = null;
            suggestedStopLoss = null;
            targetLabel = 'Inside / Between Key Zones · Wait & Stay Patient';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bullish continuation above Main Entry
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.shortInvalidUntilSellersLead = formingNetBuyLeading || recentNetBuyLeading;

            const formingLongValid =
              formingFibonacci &&
              formingFibonacci.fib2361 < fib0 * 0.995 &&
              formingFibonacci.fib2361 > fib2361;
            const longAnchor = formingLongValid ? formingFibonacci!.fib2361 : fib2361;
            const bullTarget =
              currentPrice > fib0 && formingFibonacci && formingFibonacci.fib0 > fib0
                ? formingFibonacci.fib0
                : fib0 > longAnchor
                ? fib0
                : Math.max(fib0, longAnchor * 1.15);
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = longAnchor;
            primaryTarget = bullTarget;
            suggestedStopLoss = zoneLow - buffer;
            targetLabel = 'Buyers Lead Above Key Entry · Target Main Peak';
            signalStatus =
              lastClosed &&
              lastClosed.close > longAnchor &&
              currentPrice > longAnchor &&
              formingNetBuyLeading &&
              volume.buyingConfirmed &&
              recentNetBuyLeading &&
              !bearishPoolHoldsOver30 &&
              movingUp
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              longAnchor,
              bullTarget,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 60 || currentPrice >= fib0 - span * 0.08;
          }
        }
      } else {
        // SIDEWAYS HORIZONTAL CHANNEL:
        // Wait inside the range; only confirm directional breakout/breakdown when boundary closes with Volume + Net Flow.
        const rangeHigh = Math.max(previousChannel.upperEndPrice, fibonacci.topPrice);
        const rangeLow = Math.max(
          fibonacci.bottomPrice * 0.5,
          Math.min(previousChannel.lowerEndPrice > 0 ? previousChannel.lowerEndPrice : fibonacci.bottomPrice, fibonacci.bottomPrice)
        );
        const rangeSpan = Math.max(rangeHigh - rangeLow, span);
        const boxTol = Math.max(previousChannel.widthPrice * 0.08, rangeSpan * 0.035);
        blackmoney.formingUpperBand = formingUpperBand ?? rangeHigh;
        blackmoney.formingLowerBand = formingLowerBand ?? rangeLow;

        const brokeUpper = Boolean(
          lastClosed &&
            lastClosed.close > rangeHigh + boxTol * 0.35 &&
            currentPrice > rangeHigh &&
            (formingNetBuyLeading || volume.buyingConfirmed)
        );
        const brokeLower = Boolean(
          lastClosed &&
            lastClosed.close < rangeLow - boxTol * 0.35 &&
            currentPrice < rangeLow &&
            (formingNetSellLeading || volume.sellingConfirmed)
        );

        const activeTrigger = formingFibonacci ? formingFibonacci.fib2361 : fib2361;

        if (brokeUpper) {
          blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
          blackmoney.formingBandBroken = true;
          blackmoney.shortInvalidUntilSellersLead = true;
          blackmoney.avoidShort = true;
          blackmoney.counterTargetPrice = rangeHigh;

          setupDirection = 'LONG';
          setupType = 'CONTINUATION';
          potentialEntry = rangeHigh;
          primaryTarget = rangeHigh + rangeSpan * 0.618;
          suggestedStopLoss =
            activeTrigger < rangeHigh
              ? Math.max(activeTrigger, rangeHigh - boxTol * 2)
              : rangeHigh - boxTol * 1.5;
          targetLabel = 'Range High Broken + Buy Volume · Bullish Breakout';
          signalStatus =
            lastClosed &&
            lastClosed.close > rangeHigh + boxTol * 0.35 &&
            volume.buyingConfirmed &&
            formingNetBuyLeading &&
            recentNetBuyLeading &&
            movingUp
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct(
            'LONG',
            potentialEntry,
            primaryTarget,
            currentPrice
          );
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
        } else if (brokeLower) {
          blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
          blackmoney.formingBandBroken = true;
          blackmoney.longInvalidUntilBuyersLead = true;
          blackmoney.avoidLong = true;
          blackmoney.counterTargetPrice = rangeLow;

          setupDirection = 'SHORT';
          setupType = 'CONTINUATION';
          potentialEntry = rangeLow;
          primaryTarget = Math.max(rangeLow * 0.25, rangeLow - rangeSpan * 0.618);
          suggestedStopLoss = Math.min(activeTrigger, rangeLow + boxTol * 2);
          targetLabel = 'Range Low Broken + Sell Volume · Bearish Breakdown';
          signalStatus =
            lastClosed &&
            lastClosed.close < rangeLow - boxTol * 0.35 &&
            volume.sellingConfirmed &&
            formingNetSellLeading &&
            recentNetSellLeading &&
            movingDown
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct(
            'SHORT',
            potentialEntry,
            primaryTarget,
            currentPrice
          );
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
        } else {
          blackmoney.phase = 'CONSOLIDATING_FORMING';
          blackmoney.counterTargetPrice = currentPrice >= activeTrigger ? rangeHigh : rangeLow;
          setupDirection = 'NONE';
          setupType = 'NONE';
          potentialEntry = activeTrigger;
          primaryTarget = null;
          suggestedStopLoss = null;
          targetLabel = 'Inside Sideways Range · Wait for Boundary Close & Pool Confirmation';
          signalStatus = 'FORMING';
          blackmoney.moveProgressPct = 0;
        }
      }
    }

    // Strict Long Stop-Loss invariant: for every LONG setup, stop-loss MUST be defined strictly below every Long entry.
    if (setupDirection === 'LONG' && suggestedStopLoss !== null) {
      const longEntries: number[] = [];
      if (potentialEntry !== null && Number.isFinite(potentialEntry) && potentialEntry > 0) {
        longEntries.push(potentialEntry);
      }
      if (
        blackmoney.phase === 'MAIN_TREND_LONG' &&
        extraFibonacci &&
        Number.isFinite(extraFibonacci.fib2361) &&
        extraFibonacci.fib2361 > 0
      ) {
        longEntries.push(extraFibonacci.fib2361);
      }
      if (longEntries.length > 0) {
        const minLongEntry = Math.min(...longEntries);
        if (!Number.isFinite(suggestedStopLoss) || suggestedStopLoss >= minLongEntry) {
          const chSpan = previousChannel
            ? Math.max(previousChannel.widthPrice * 0.08, (fibonacci ? fibonacci.topPrice - fibonacci.bottomPrice : minLongEntry * 0.02) * 0.03)
            : minLongEntry * 0.008;
          const fallbackPad = Math.max(minLongEntry * 0.004, Math.min(minLongEntry * 0.05, chSpan));
          const structuralFloors = [
            blackmoney.formingLowerBand,
            extraFibonacci?.bottomPrice,
            formingFibonacci?.bottomPrice,
            fibonacci?.bottomPrice,
          ].filter(
            (lvl): lvl is number =>
              typeof lvl === 'number' && Number.isFinite(lvl) && lvl > 0 && lvl < minLongEntry
          );
          const candidateFloor =
            structuralFloors.length > 0
              ? Math.max(...structuralFloors) - fallbackPad * 0.25
              : minLongEntry - fallbackPad;
          suggestedStopLoss = Math.max(
            minLongEntry * 0.1,
            Math.min(minLongEntry - fallbackPad, Math.max(candidateFloor, minLongEntry - fallbackPad * 3))
          );
        }
      }
    }

    // Strict Short Stop-Loss invariant: for every SHORT setup, stop-loss MUST be strictly above every Short entry.
    if (setupDirection === 'SHORT' && suggestedStopLoss !== null) {
      const shortEntries: number[] = [];
      if (potentialEntry !== null && Number.isFinite(potentialEntry) && potentialEntry > 0) {
        shortEntries.push(potentialEntry);
      }
      if (
        blackmoney.phase === 'MAIN_TREND_SHORT' &&
        extraFibonacci &&
        Number.isFinite(extraFibonacci.fib2361) &&
        extraFibonacci.fib2361 > 0
      ) {
        shortEntries.push(extraFibonacci.fib2361);
      }
      if (shortEntries.length > 0) {
        const maxShortEntry = Math.max(...shortEntries);
        if (!Number.isFinite(suggestedStopLoss) || suggestedStopLoss <= maxShortEntry) {
          const chSpan = previousChannel
            ? Math.max(
                previousChannel.widthPrice * 0.08,
                (fibonacci ? fibonacci.topPrice - fibonacci.bottomPrice : maxShortEntry * 0.02) * 0.03
              )
            : maxShortEntry * 0.008;
          const fallbackPad = Math.max(maxShortEntry * 0.004, Math.min(maxShortEntry * 0.05, chSpan));
          const structuralCeilings = [
            blackmoney.formingUpperBand,
            extraFibonacci?.fib2361ZoneHigh,
            extraFibonacci?.topPrice,
            formingFibonacci?.fib2361ZoneHigh,
            formingFibonacci?.topPrice,
            fibonacci?.fib2361ZoneHigh,
            fibonacci?.topPrice,
          ].filter(
            (lvl): lvl is number =>
              typeof lvl === 'number' && Number.isFinite(lvl) && lvl > maxShortEntry
          );
          const candidateCeiling =
            structuralCeilings.length > 0
              ? Math.min(...structuralCeilings) + fallbackPad * 0.25
              : maxShortEntry + fallbackPad;
          suggestedStopLoss = Math.max(
            maxShortEntry + fallbackPad,
            Math.min(candidateCeiling, maxShortEntry + fallbackPad * 3)
          );
        }
      }
    }

    // Target Reached alerts & targets strictly depend on a PREVIOUS Main Channel Top/Bottom — never a Forming channel alone.
    const hasMainChannel = Boolean(mainChannel && mainChannel.tier === 'PREVIOUS');
    if (!hasMainChannel || setupDirection === 'NONE') {
      primaryTarget = null;
    }

    return {
      timeframe,
      trend,
      formingTrend,
      mainChannel,
      secondaryChannel,
      minorChannel,
      fibonacci,
      formingFibonacci,
      extraFibonacci,
      volume,
      volumePool,
      xxx,
      priceZone,
      setupDirection,
      setupType,
      signalStatus,
      potentialEntry,
      primaryTarget,
      targetLabel,
      target100,
      suggestedStopLoss,
      invalidationWarning,
      candleCloseConfirmed,
      latestCandleTime,
      currentPrice,
      blackmoney,
    };
  }

  static buildValidationRecord(params: {
    coin: string;
    exchange: MarketProvider;
    mode: AnalysisMode;
    activeTimeframe: Timeframe;
    singleAnalysis: SingleTimeframeAnalysis;
    mtf: MultiTimeframeResult;
    recordKind?: 'LIVE' | 'HISTORICAL';
  }): SignalValidationRecord {
    const { coin, exchange, mode, activeTimeframe, singleAnalysis, mtf, recordKind = 'LIVE' } = params;
    const ch = singleAnalysis.mainChannel ?? singleAnalysis.secondaryChannel;
    const fib = singleAnalysis.fibonacci;

    let finalStatus: SignalStatus = singleAnalysis.signalStatus;
    if (finalStatus === 'CONFIRMED' && singleAnalysis.setupType === 'CONTINUATION') {
      if (singleAnalysis.setupDirection === 'LONG' && mtf.alignment !== 'ALL_ALIGNED_BULLISH') {
        finalStatus = 'FORMING';
      } else if (singleAnalysis.setupDirection === 'SHORT' && mtf.alignment !== 'ALL_ALIGNED_BEARISH') {
        finalStatus = 'FORMING';
      }
    }

    const priceCrossingConfirmation = fib
      ? fib.in2361Zone
        ? `Inside Key Entry Zone ($${formatPrice(fib.fib2361ZoneLow)} – $${formatPrice(fib.fib2361ZoneHigh)})`
        : fib.crossed2361Upward
        ? `Reclaimed Key Entry upward ($${formatPrice(fib.fib2361)})`
        : fib.crossed2361Downward
        ? `Broke Key Entry downward ($${formatPrice(fib.fib2361)})`
        : `Watching Key Entry Zone ($${formatPrice(fib.fib2361ZoneLow)} – $${formatPrice(fib.fib2361ZoneHigh)})`
      : 'No range anchor yet (no previous channel)';

    const volumeConfirmation =
      singleAnalysis.setupDirection === 'LONG'
        ? singleAnalysis.volume.buyingConfirmed
          ? `Confirmed (${singleAnalysis.volume.summary})`
          : `Insufficient (${singleAnalysis.volume.summary})`
        : singleAnalysis.setupDirection === 'SHORT'
        ? singleAnalysis.volume.sellingConfirmed
          ? `Confirmed (${singleAnalysis.volume.summary})`
          : `Insufficient (${singleAnalysis.volume.summary})`
        : singleAnalysis.volume.summary;

    const priceZoneLabel =
      singleAnalysis.priceZone === 'LOWER_CHANNEL'
        ? 'Lower Previous Ch'
        : singleAnalysis.priceZone === 'UPPER_CHANNEL'
        ? 'Upper Previous Ch'
        : singleAnalysis.priceZone === 'MIDDLE_CHANNEL'
        ? 'Mid Previous Ch'
        : singleAnalysis.priceZone === 'OUTSIDE_ABOVE'
        ? 'Above Previous Ch'
        : singleAnalysis.priceZone === 'OUTSIDE_BELOW'
        ? 'Below Previous Ch'
        : 'No Previous Ch';

    return {
      id: `${coin}-${activeTimeframe}-${singleAnalysis.latestCandleTime}`,
      recordKind,
      coin,
      exchange,
      mode,
      timeframe: activeTimeframe,
      trendDirection: singleAnalysis.trend,
      detectedChannelBoundaries: {
        upperCurrent: ch ? ch.upperEndPrice : null,
        lowerCurrent: ch ? ch.lowerEndPrice : null,
        upperStart: ch ? ch.upperStartPrice : null,
        lowerStart: ch ? ch.lowerStartPrice : null,
        slopePctPerBar: ch ? ch.slopePctPerBar : null,
        widthPct: ch ? ch.widthPct : null,
      },
      touchCount: ch ? ch.totalTouches : 0,
      channelQuality: ch ? ch.quality : 'NONE',
      fib2361: fib ? fib.fib2361 : null,
      fib100: fib ? fib.fib100 : null,
      fib0: fib ? fib.fib0 : null,
      currentPrice: singleAnalysis.currentPrice,
      priceCrossingConfirmation,
      volumeConfirmation,
      xxxStatus: singleAnalysis.xxx.status,
      higherTimeframeAlignment: mtf.higherTimeframeBias,
      lowerTimeframeAlignment: mtf.lowerTimeframeBias,
      candleCloseConfirmation: singleAnalysis.candleCloseConfirmed,
      dataTimestamp: singleAnalysis.latestCandleTime * 1000,
      signalStatus: finalStatus,
      setupDirection: singleAnalysis.setupDirection,
      setupType: singleAnalysis.setupType,
      potentialEntry: singleAnalysis.potentialEntry,
      primaryTarget: singleAnalysis.primaryTarget,
      suggestedStopLoss: singleAnalysis.suggestedStopLoss,
      invalidationWarning: singleAnalysis.invalidationWarning,
      priceZone: priceZoneLabel,
    };
  }
}
