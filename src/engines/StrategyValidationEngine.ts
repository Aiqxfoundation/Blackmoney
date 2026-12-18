import type {
  AnalysisMode,
  BlackmoneyPhase,
  BlackmoneyStrategyContext,
  Candle,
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

    let extraFibonacci = null as ReturnType<typeof FibonacciEngine.calculateFormingTouchLeg>;
    let extraFibFromMainChannel = false;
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

      if (trend === 'BEARISH') {
        // PREVIOUS CHANNEL IS BEARISH:
        // Peak = 100% (topPrice), Bottom = 0% (bottomPrice), Main 23.61% = Bottom + 0.2361 * (Peak - Bottom)
        const counterBullishForming =
          formingTrend === 'BULLISH' ||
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

        if (isLongTermChannelFrame && extraFibonacci && extraFibFromMainChannel) {
          const xFib = extraFibonacci;
          const x2361 = xFib.fib2361;
          const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
          const xTol = Math.min(
            currentPrice * 0.03,
            Math.max(xSpan * 0.035, currentPrice * 0.004)
          );
          const htfUpper =
            Number.isFinite(previousChannel.upperEndPrice) &&
            previousChannel.upperEndPrice > xFib.bottomPrice &&
            previousChannel.upperEndPrice <= xFib.topPrice * 1.08
              ? previousChannel.upperEndPrice
              : xFib.topPrice;
          const htfLower =
            Number.isFinite(previousChannel.lowerEndPrice) &&
            previousChannel.lowerEndPrice > 0 &&
            previousChannel.lowerEndPrice < htfUpper &&
            previousChannel.lowerEndPrice >= xFib.bottomPrice * 0.92
              ? previousChannel.lowerEndPrice
              : xFib.bottomPrice;
          blackmoney.formingUpperBand = htfUpper;
          blackmoney.formingLowerBand = htfLower;

          const htfUpperBroken = Boolean(
            lastClosed &&
              lastClosed.close > htfUpper + xTol * 0.35 &&
              currentPrice > htfUpper &&
              (formingNetBuyLeading || volume.buyingConfirmed)
          );
          const htfLowerBroken = Boolean(
            lastClosed &&
              lastClosed.close < htfLower - xTol * 0.35 &&
              currentPrice < htfLower &&
              (formingNetSellLeading || volume.sellingConfirmed)
          );

          const anchorTime = xFib.anchorHighTime ?? previousChannel.startTime;
          const recentLowerTouchBars = candles.filter((c) => c.time >= anchorTime).slice(-8);
          const reachedHtfLowerBand =
            currentPrice <= htfLower + xTol * 0.75 ||
            recentLowerTouchBars.some((c) => c.low <= htfLower + xTol * 0.65);

          if (htfUpperBroken) {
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
              x2361 < htfUpper ? Math.max(x2361, htfUpper - xTol * 2) : htfUpper - xTol * 1.5;
            targetLabel =
              targetMainZoneOrPeak === fib2361
                ? 'Channel Upper Crossed + Volume · Target Main Entry Zone'
                : 'Channel Upper Crossed + Volume · Bullish Momentum -> Main Peak';
            signalStatus =
              lastClosed && (bullishPoolStrong || (volume.buyingConfirmed && formingNetBuyLeading))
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
              previousChannel.widthPrice * 0.35,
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
              lastClosed && (volume.sellingConfirmed || formingNetSellLeading)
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
          } else if (currentPrice >= x2361) {
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfUpper;

            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = htfUpper;
            suggestedStopLoss = Math.max(xFib.fib0 - xTol * 0.35, htfLower - xTol * 0.45);
            targetLabel = 'Reclaimed Key Trigger · Momentum Target -> Channel Upper Band';
            signalStatus =
              bullishPoolStrong ||
              (lastClosed &&
                lastClosed.close >= x2361 &&
                volume.buyingConfirmed &&
                movingUp &&
                formingNetBuyLeading)
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              x2361,
              htfUpper,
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

            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = htfUpper;
            suggestedStopLoss = htfLower - xTol * 0.45;
            targetLabel = 'Channel Lower Reached · Watch Reversal (or Volume Breakdown)';
            signalStatus = 'FORMING';
          } else {
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfLower;

            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = x2361;
            primaryTarget = htfLower;
            suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.4);
            targetLabel = 'Below Key Trigger · Short -> Channel Lower Band';
            signalStatus =
              lastClosed &&
              lastClosed.close <= x2361 &&
              volume.sellingConfirmed &&
              movingDown &&
              formingNetSellLeading
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              x2361,
              htfLower,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 70;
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
          const postPeakCandles = candles.slice(formPeakIdx + 1);

          const effectiveLowerBand =
            formingLowerBand < Math.min(fib2361, formingFibonacci.fib2361) * 0.998
              ? formingLowerBand
              : Math.min(formingLowerBand, formingFibonacci.bottomPrice);
          blackmoney.formingLowerBand = effectiveLowerBand;

          const formingLowerBroken = Boolean(
            hasMatureFormingChannel &&
              lastClosed &&
              lastClosed.close < effectiveLowerBand - bandTol * 0.35 &&
              currentPrice < effectiveLowerBand &&
              (formingNetSellLeading || volume.sellingConfirmed)
          );

          const touchedLowerBandAfterPeak = postPeakCandles.some(
            (c) => c.low <= effectiveLowerBand + bandTol * 0.5
          );

          if (
            isLongTermChannelFrame &&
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

            const htfLowerBroken = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.35 &&
                currentPrice < htfLower &&
                (formingNetSellLeading || volume.sellingConfirmed)
            );
            const htfUpperBroken = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.35 &&
                currentPrice > htfUpper &&
                (formingNetBuyLeading || volume.buyingConfirmed)
            );

            const longTrigger = Math.max(x2361, formingFibonacci.fib2361);
            const shortTrigger = Math.min(x2361, formingFibonacci.fib2361);

            if (htfLowerBroken) {
              blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.longInvalidUntilBuyersLead = true;
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'SHORT';
              setupType = 'CONTINUATION';
              potentialEntry = htfLower;
              primaryTarget = fib0;
              suggestedStopLoss = Math.min(x2361, htfLower + xTol * 2);
              targetLabel = 'Form Lower Broken + Volume · Bearish Revived -> Main 0%';
              signalStatus =
                lastClosed && (volume.sellingConfirmed || formingNetSellLeading)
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
                lastClosed && (bullishPoolStrong || (volume.buyingConfirmed && formingNetBuyLeading))
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'LONG',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (
              currentPrice >= x2361 &&
              (aboveMain2361 || aboveForming2361 || bullishPoolStrong)
            ) {
              // Above Extra 23.61% inside Forming Bullish Channel -> Bullish path toward Forming Upper Band (or Main Peak if 70%+ pool)
              blackmoney.phase = 'MAIN_TREND_LONG';
              blackmoney.avoidShort = true;
              const bullTarget = bullishPoolStrong || htfUpper <= x2361 * 1.01 ? fib100 : htfUpper;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'LONG';
              setupType = 'REVERSAL';
              potentialEntry = x2361;
              primaryTarget = bullTarget;
              suggestedStopLoss = Math.max(xFib.fib0 - xTol * 0.35, htfLower - xTol * 0.45);
              targetLabel =
                bullTarget === fib100
                  ? 'Above Key Trigger · Long -> Main Peak'
                  : 'Above Key Trigger · Long -> Forming Upper Band';
              signalStatus =
                bullishPoolStrong ||
                (lastClosed &&
                  lastClosed.close >= x2361 &&
                  volume.buyingConfirmed &&
                  movingUp &&
                  formingNetBuyLeading)
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'LONG',
                x2361,
                bullTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (aboveMain2361 && currentPrice < x2361) {
              blackmoney.phase = 'CONSOLIDATING_FORMING';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'LONG';
              setupType = 'REVERSAL';
              potentialEntry = x2361;
              primaryTarget = fib100;
              suggestedStopLoss = Math.max(xFib.fib0 - xTol * 0.35, htfLower - xTol * 0.45);
              targetLabel = 'Consolidating Below Key Trigger · Holding Main Entry';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct('LONG', fib2361, fib100, currentPrice);
            } else if (bullishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_SHORT_POOL_HEALTHY';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'LONG';
              setupType = 'REVERSAL';
              potentialEntry = longTrigger;
              primaryTarget = fib100;
              suggestedStopLoss = htfLower - xTol * 0.5;
              targetLabel = 'Pool Healthy (>30%) · Avoid Short Until Band Breaks';
              signalStatus = 'FORMING';
            } else {
              const progressToLower = computeMoveProgressPct(
                'SHORT',
                shortTrigger,
                htfLower,
                currentPrice
              );
              const reachedHtfLowerBand =
                currentPrice <= htfLower + xTol * 0.65 ||
                touchedLowerBandAfterPeak ||
                progressToLower >= 85;

              if (reachedHtfLowerBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BULL_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = htfLower;
                blackmoney.moveProgressPct = Math.max(progressToLower, 100);

                setupDirection = 'LONG';
                setupType = 'REVERSAL';
                potentialEntry = x2361;
                primaryTarget = htfUpper;
                suggestedStopLoss = htfLower - xTol * 0.45;
                targetLabel = 'Form Lower Reached · Watch Reversal (or Volume Breakdown)';
                signalStatus = 'FORMING';
              } else {
                blackmoney.phase = 'COUNTER_SHORT_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = htfLower;
                blackmoney.moveProgressPct = progressToLower;
                blackmoney.missedEntry = progressToLower >= 55;

                setupDirection = 'SHORT';
                setupType = 'CONTINUATION';
                potentialEntry = shortTrigger;
                primaryTarget = htfLower;
                suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.4);
                targetLabel = 'Risky Short-Term · Target: Forming Lower Band';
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

            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = effectiveLowerBand;
            primaryTarget = fib0;
            suggestedStopLoss = Math.min(zoneHigh + buffer, effectiveLowerBand + bandTol * 2);
            targetLabel = 'Forming Band Broken + Net Sell · Bearish Revived -> Main 0%';
            signalStatus =
              lastClosed && (volume.sellingConfirmed || formingNetSellLeading)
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
          } else if (
            aboveBoth2361 ||
            (aboveForming2361 && (xxx.status === 'XXX_BULLISH_REVERSAL' || bullishPoolStrong))
          ) {
            // Above Main 23.61% + Forming 23.61% (or strong XXX Bullish Reversal) -> Long Bias Active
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
            const strongImpulseUp = Boolean(
              lastClosed &&
                lastClosed.close >= longTrigger &&
                lastClosed.close > lastClosed.open &&
                movingUp &&
                volume.volumeRatioVsAvg >= 1.2 &&
                formingNetBuyLeading
            );
            signalStatus =
              bullishPoolStrong ||
              (lastClosed && lastClosed.close >= longTrigger && volume.buyingConfirmed && movingUp) ||
              strongImpulseUp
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
            // Above Main 23.61% (Long bias), but broke below Forming 23.61% -> Consolidating / Pullback inside Forming
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = effectiveLowerBand;

            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = formingFibonacci.fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);
            targetLabel = 'Consolidating Below Form Trigger · Holding Main Entry';
            signalStatus = 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              fib2361,
              fib100,
              currentPrice
            );
          } else if (belowBoth2361) {
            // Both Forming 23.61% & Main 23.61% broken downward! Gate strictly on Forming Pool health:
            if (bullishPoolHoldsOver30) {
              // Forming Pool still > 30% -> Clearly advise AVOID SHORT
              blackmoney.phase = 'AVOID_SHORT_POOL_HEALTHY';
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = effectiveLowerBand;

              setupDirection = 'LONG';
              setupType = 'REVERSAL';
              potentialEntry = Math.max(fib2361, formingFibonacci.fib2361);
              primaryTarget = fib100;
              suggestedStopLoss = effectiveLowerBand - bandTol * 0.5;
              targetLabel = 'Pool Healthy (>30%) · Avoid Short Until Band Breaks';
              signalStatus = 'FORMING';
            } else {
              // Forming Pool drained <= 30% (toward 0% / sellers lead) -> Risky Short toward Forming Lower Band
              const shortTrigger = Math.min(fib2361, formingFibonacci.fib2361);
              const progressToLower = computeMoveProgressPct(
                'SHORT',
                shortTrigger,
                effectiveLowerBand,
                currentPrice
              );
              const reachedLowerBand =
                currentPrice <= effectiveLowerBand + bandTol * 0.65 ||
                touchedLowerBandAfterPeak ||
                progressToLower >= 85;

              if (reachedLowerBand) {
                // Counter-trade Short reached Forming Lower Band -> Target Completed & Watch Bullish Reversal
                blackmoney.phase = 'COUNTER_TARGET_HIT_BULL_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidShort = true;
                blackmoney.counterTargetPrice = effectiveLowerBand;
                blackmoney.moveProgressPct = Math.max(progressToLower, 100);

                setupDirection = 'LONG';
                setupType = 'REVERSAL';
                potentialEntry = fib2361;
                primaryTarget = fib100;
                suggestedStopLoss = effectiveLowerBand - bandTol * 0.5;
                targetLabel = 'Form Lower Hit · Look for Bullish Reversal (or Breakdown)';
                signalStatus = 'FORMING';
              } else {
                // Active Risky Short-Term Counter-Trade toward Forming Lower Band
                blackmoney.phase = 'COUNTER_SHORT_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = effectiveLowerBand;
                blackmoney.moveProgressPct = progressToLower;
                blackmoney.missedEntry = progressToLower >= 55;

                setupDirection = 'SHORT';
                setupType = 'CONTINUATION';
                potentialEntry = shortTrigger;
                primaryTarget = effectiveLowerBand;
                suggestedStopLoss = zoneHigh + buffer;
                targetLabel = 'Risky Short-Term · Target: Forming Lower Band';
                signalStatus =
                  lastClosed && lastClosed.close < shortTrigger ? 'CONFIRMED' : 'FORMING';
              }
            }
          } else {
            // Above Forming 23.61% while just below Main 23.61% (reclaiming)
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);
            targetLabel = 'Above Form Trigger · Watching Main Entry Reclaim';
            signalStatus = 'FORMING';
          }
        } else {
          // Bearish Main WITHOUT active counter-bullish Forming channel (e.g. Bearish Main + Bearish Forming)
          if (
            xxx.status === 'XXX_BULLISH_REVERSAL' ||
            (fibonacci.crossed2361Upward && lastClosed && lastClosed.close >= zoneLow)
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
              lastClosed && lastClosed.close >= fib2361 && volume.buyingConfirmed && movingUp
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
          } else if (fibonacci.in2361Zone && movingUp && !formingNetSellLeading) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidShort = true;
            setupDirection = 'LONG';
            setupType = 'REVERSAL';
            potentialEntry = fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = fib0 - buffer * 0.5;
            targetLabel = 'Key Entry Watch · Long -> Main Peak';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bearish continuation below Main Entry
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.longInvalidUntilBuyersLead = formingNetSellLeading;

            const shortAnchor = formingFibonacci ? Math.min(fib2361, formingFibonacci.fib2361) : fib2361;
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = shortAnchor;
            primaryTarget = fib0;
            suggestedStopLoss = zoneHigh + buffer;
            targetLabel = 'Sellers Lead Below Key Entry · Target Main Bottom';
            signalStatus =
              (lastClosed && lastClosed.close < fib2361 && volume.sellingConfirmed && movingDown) ||
              xxx.status === 'XXX_BEARISH_REVERSAL'
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              fib2361,
              fib0,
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

        if (isLongTermChannelFrame && extraFibonacci && extraFibFromMainChannel) {
          const xFib = extraFibonacci;
          const x2361 = xFib.fib2361;
          const xSpan = Math.max(xFib.topPrice - xFib.bottomPrice, currentPrice * 0.005);
          const xTol = Math.min(
            currentPrice * 0.03,
            Math.max(xSpan * 0.035, currentPrice * 0.004)
          );
          const htfLower =
            Number.isFinite(previousChannel.lowerEndPrice) &&
            previousChannel.lowerEndPrice > 0 &&
            previousChannel.lowerEndPrice < xFib.topPrice &&
            previousChannel.lowerEndPrice >= xFib.bottomPrice * 0.92
              ? previousChannel.lowerEndPrice
              : xFib.bottomPrice;
          const htfUpper =
            Number.isFinite(previousChannel.upperEndPrice) &&
            previousChannel.upperEndPrice > htfLower &&
            previousChannel.upperEndPrice <= xFib.topPrice * 1.08
              ? previousChannel.upperEndPrice
              : xFib.topPrice;
          blackmoney.formingLowerBand = htfLower;
          blackmoney.formingUpperBand = htfUpper;

          const htfLowerBroken = Boolean(
            lastClosed &&
              lastClosed.close < htfLower - xTol * 0.35 &&
              currentPrice < htfLower &&
              (formingNetSellLeading || volume.sellingConfirmed)
          );
          const htfUpperBroken = Boolean(
            lastClosed &&
              lastClosed.close > htfUpper + xTol * 0.35 &&
              currentPrice > htfUpper &&
              (formingNetBuyLeading || volume.buyingConfirmed)
          );

          const anchorTime = xFib.anchorLowTime ?? previousChannel.startTime;
          const recentUpperTouchBars = candles.filter((c) => c.time >= anchorTime).slice(-8);
          const reachedHtfUpperBand =
            currentPrice >= htfUpper - xTol * 0.75 ||
            recentUpperTouchBars.some((c) => c.high >= htfUpper - xTol * 0.65);

          if (htfLowerBroken) {
            blackmoney.phase = 'FORMING_BREAK_BEARISH_REVIVED';
            blackmoney.formingBandBroken = true;
            blackmoney.longInvalidUntilBuyersLead = true;
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfLower;

            const targetMainZoneOrBottom =
              fib2361 < htfLower - span * 0.02 && currentPrice > fib2361 ? fib2361 : fib100;
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = htfLower;
            primaryTarget = targetMainZoneOrBottom;
            suggestedStopLoss = Math.min(x2361, htfLower + xTol * 2);
            targetLabel =
              targetMainZoneOrBottom === fib2361
                ? 'Channel Lower Broken + Volume · Target Main Entry Zone'
                : 'Channel Lower Broken + Volume · Bearish Revived -> Main Low';
            signalStatus =
              lastClosed && (bearishPoolStrong || (volume.sellingConfirmed && formingNetSellLeading))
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
              previousChannel.widthPrice * 0.35,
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
              lastClosed && (volume.buyingConfirmed || formingNetBuyLeading)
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
          } else if (currentPrice <= x2361) {
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = htfLower;

            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = htfLower;
            suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.45);
            targetLabel = 'Below Key Trigger · Momentum Target -> Channel Lower Band';
            signalStatus =
              bearishPoolStrong ||
              (lastClosed &&
                lastClosed.close <= x2361 &&
                volume.sellingConfirmed &&
                movingDown &&
                formingNetSellLeading)
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              x2361,
              htfLower,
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

            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = x2361;
            primaryTarget = htfLower;
            suggestedStopLoss = htfUpper + xTol * 0.45;
            targetLabel = 'Channel Upper Reached · Watch Reversal (or Volume Breakout)';
            signalStatus = 'FORMING';
          } else {
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.counterTargetPrice = htfUpper;

            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = x2361;
            primaryTarget = htfUpper;
            suggestedStopLoss = Math.max(xFib.fib2361ZoneLow - xTol * 0.3, htfLower - xTol * 0.4);
            targetLabel = 'Above Key Trigger · Long -> Channel Upper Band';
            signalStatus =
              lastClosed &&
              lastClosed.close >= x2361 &&
              volume.buyingConfirmed &&
              movingUp &&
              formingNetBuyLeading
                ? 'CONFIRMED'
                : 'FORMING';
            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              x2361,
              htfUpper,
              currentPrice
            );
            blackmoney.missedEntry = blackmoney.moveProgressPct >= 70;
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
          const postTroughCandles = candles.slice(formTroughIdx + 1);

          const effectiveUpperBand =
            formingUpperBand > Math.max(fib2361, formingFibonacci.fib2361) * 1.002
              ? formingUpperBand
              : Math.max(formingUpperBand, formingFibonacci.topPrice);
          blackmoney.formingUpperBand = effectiveUpperBand;

          const formingUpperBroken = Boolean(
            hasMatureFormingChannel &&
              lastClosed &&
              lastClosed.close > effectiveUpperBand + bandTol * 0.35 &&
              currentPrice > effectiveUpperBand &&
              (formingNetBuyLeading || volume.buyingConfirmed)
          );

          const touchedUpperBandAfterTrough = postTroughCandles.some(
            (c) => c.high >= effectiveUpperBand - bandTol * 0.5
          );

          if (
            isLongTermChannelFrame &&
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

            const htfUpperBroken = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close > htfUpper + xTol * 0.35 &&
                currentPrice > htfUpper &&
                (formingNetBuyLeading || volume.buyingConfirmed)
            );
            const htfLowerBroken = Boolean(
              hasMatureFormingChannel &&
                lastClosed &&
                lastClosed.close < htfLower - xTol * 0.35 &&
                currentPrice < htfLower &&
                (formingNetSellLeading || volume.sellingConfirmed)
            );

            const shortTrigger = Math.min(x2361, formingFibonacci.fib2361);
            const longTrigger = Math.max(x2361, formingFibonacci.fib2361);

            if (htfUpperBroken) {
              blackmoney.phase = 'FORMING_BREAK_BULLISH_REVIVED';
              blackmoney.formingBandBroken = true;
              blackmoney.shortInvalidUntilSellersLead = true;
              blackmoney.avoidShort = true;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'LONG';
              setupType = 'CONTINUATION';
              potentialEntry = htfUpper;
              primaryTarget = fib0;
              suggestedStopLoss =
                x2361 < htfUpper ? Math.max(x2361, htfUpper - xTol * 2) : htfUpper - xTol * 1.5;
              targetLabel = 'Form Upper Crossed + Volume · Bullish Revived -> Main 0%';
              signalStatus =
                lastClosed && (volume.buyingConfirmed || formingNetBuyLeading)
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
                lastClosed && (bearishPoolStrong || (volume.sellingConfirmed && formingNetSellLeading))
                  ? 'CONFIRMED'
                  : 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct(
                'SHORT',
                potentialEntry,
                primaryTarget,
                currentPrice
              );
              blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
            } else if (
              currentPrice <= x2361 &&
              (belowMain2361 || belowForming2361 || bearishPoolStrong)
            ) {
              blackmoney.phase = 'MAIN_TREND_SHORT';
              blackmoney.avoidLong = true;
              const bearTarget = bearishPoolStrong || htfLower >= x2361 * 0.99 ? fib100 : htfLower;
              blackmoney.counterTargetPrice = htfLower;

              setupDirection = 'SHORT';
              setupType = 'REVERSAL';
              potentialEntry = x2361;
              primaryTarget = bearTarget;
              suggestedStopLoss = Math.min(xFib.fib2361ZoneHigh + xTol * 0.3, htfUpper + xTol * 0.45);
              targetLabel =
                bearTarget === fib100
                  ? 'Below Key Trigger · Short -> Main Low'
                  : 'Below Key Trigger · Short -> Forming Lower Band';
              signalStatus =
                bearishPoolStrong ||
                (lastClosed &&
                  lastClosed.close <= x2361 &&
                  volume.sellingConfirmed &&
                  movingDown &&
                  formingNetSellLeading)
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

              setupDirection = 'SHORT';
              setupType = 'REVERSAL';
              potentialEntry = x2361;
              primaryTarget = fib100;
              suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
              targetLabel = 'Consolidating Above Key Trigger · Holding Below Main Entry';
              signalStatus = 'FORMING';
              blackmoney.moveProgressPct = computeMoveProgressPct('SHORT', fib2361, fib100, currentPrice);
            } else if (bearishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_LONG_POOL_HEALTHY';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = htfUpper;

              setupDirection = 'SHORT';
              setupType = 'REVERSAL';
              potentialEntry = shortTrigger;
              primaryTarget = fib100;
              suggestedStopLoss = htfUpper + xTol * 0.5;
              targetLabel = 'Sell Pool Healthy (>30%) · Avoid Long Until Band Breaks';
              signalStatus = 'FORMING';
            } else {
              const progressToUpper = computeMoveProgressPct(
                'LONG',
                longTrigger,
                htfUpper,
                currentPrice
              );
              const reachedHtfUpperBand =
                currentPrice >= htfUpper - xTol * 0.65 ||
                touchedUpperBandAfterTrough ||
                progressToUpper >= 85;

              if (reachedHtfUpperBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BEAR_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = htfUpper;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 100);

                setupDirection = 'SHORT';
                setupType = 'REVERSAL';
                potentialEntry = x2361;
                primaryTarget = htfLower;
                suggestedStopLoss = htfUpper + xTol * 0.45;
                targetLabel = 'Form Upper Reached · Watch Reversal (or Volume Breakout)';
                signalStatus = 'FORMING';
              } else {
                blackmoney.phase = 'COUNTER_LONG_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = htfUpper;
                blackmoney.moveProgressPct = progressToUpper;
                blackmoney.missedEntry = progressToUpper >= 55;

                setupDirection = 'LONG';
                setupType = 'CONTINUATION';
                potentialEntry = longTrigger;
                primaryTarget = htfUpper;
                suggestedStopLoss = Math.max(xFib.fib2361ZoneLow - xTol * 0.3, htfLower - xTol * 0.4);
                targetLabel = 'Risky Short-Term · Target: Forming Upper Band';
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

            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = effectiveUpperBand;
            primaryTarget = fib0;
            suggestedStopLoss =
              effectiveUpperBand > zoneLow
                ? Math.max(zoneLow - buffer, effectiveUpperBand - bandTol * 2)
                : Math.max(
                    (formingLowerBand ?? effectiveUpperBand - bandTol * 2) - bandTol * 0.5,
                    effectiveUpperBand - bandTol * 2
                  );
            targetLabel = 'Forming Upper Broken + Net Buy · Bullish Revived -> Main 0%';
            signalStatus =
              lastClosed && (volume.buyingConfirmed || formingNetBuyLeading)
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
          } else if (
            belowBoth2361 ||
            (belowForming2361 && (xxx.status === 'XXX_BEARISH_REVERSAL' || bearishPoolStrong))
          ) {
            // Below Main 23.61% + Forming 23.61% -> Bearish Bias Active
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
            const strongImpulseDown = Boolean(
              lastClosed &&
                lastClosed.close <= shortTrigger &&
                lastClosed.close < lastClosed.open &&
                movingDown &&
                volume.volumeRatioVsAvg >= 1.2 &&
                formingNetSellLeading
            );
            signalStatus =
              bearishPoolStrong ||
              (lastClosed && lastClosed.close <= shortTrigger && volume.sellingConfirmed && movingDown) ||
              strongImpulseDown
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
            // Below Main 23.61% (Short bias), bounced above F 23.61% -> Consolidating inside Forming
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            blackmoney.counterTargetPrice = effectiveUpperBand;

            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = formingFibonacci.fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
            targetLabel = 'Consolidating Above Form Trigger · Holding Below Main Entry';
            signalStatus = 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'SHORT',
              fib2361,
              fib100,
              currentPrice
            );
          } else if (aboveBoth2361) {
            // Both Forming 23.61% & Main 23.61% broken upward! Gate strictly on Bearish Forming Pool health:
            if (bearishPoolHoldsOver30) {
              blackmoney.phase = 'AVOID_LONG_POOL_HEALTHY';
              blackmoney.avoidLong = true;
              blackmoney.counterTargetPrice = effectiveUpperBand;

              setupDirection = 'SHORT';
              setupType = 'REVERSAL';
              potentialEntry = Math.min(fib2361, formingFibonacci.fib2361);
              primaryTarget = fib100;
              suggestedStopLoss = effectiveUpperBand + bandTol * 0.5;
              targetLabel = 'Sell Pool Healthy (>30%) · Avoid Long Until Band Breaks';
              signalStatus = 'FORMING';
            } else {
              const longTrigger = Math.max(fib2361, formingFibonacci.fib2361);
              const progressToUpper = computeMoveProgressPct(
                'LONG',
                longTrigger,
                effectiveUpperBand,
                currentPrice
              );
              const reachedUpperBand =
                currentPrice >= effectiveUpperBand - bandTol * 0.65 ||
                touchedUpperBandAfterTrough ||
                progressToUpper >= 85;

              if (reachedUpperBand) {
                blackmoney.phase = 'COUNTER_TARGET_HIT_BEAR_WATCH';
                blackmoney.counterTargetCompleted = true;
                blackmoney.missedEntry = true;
                blackmoney.avoidLong = true;
                blackmoney.counterTargetPrice = effectiveUpperBand;
                blackmoney.moveProgressPct = Math.max(progressToUpper, 100);

                setupDirection = 'SHORT';
                setupType = 'REVERSAL';
                potentialEntry = fib2361;
                primaryTarget = fib100;
                suggestedStopLoss = effectiveUpperBand + bandTol * 0.5;
                targetLabel = 'Form Upper Hit · Look for Bearish Reversal (or Breakout)';
                signalStatus = 'FORMING';
              } else {
                blackmoney.phase = 'COUNTER_LONG_RISKY';
                blackmoney.isRiskyCounterTrade = true;
                blackmoney.poolDrainToZeroActive = true;
                blackmoney.counterTargetPrice = effectiveUpperBand;
                blackmoney.moveProgressPct = progressToUpper;
                blackmoney.missedEntry = progressToUpper >= 55;

                setupDirection = 'LONG';
                setupType = 'CONTINUATION';
                potentialEntry = longTrigger;
                primaryTarget = effectiveUpperBand;
                suggestedStopLoss = zoneLow - buffer;
                targetLabel = 'Risky Short-Term · Target: Forming Upper Band';
                signalStatus =
                  lastClosed && lastClosed.close > longTrigger ? 'CONFIRMED' : 'FORMING';
              }
            }
          } else {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
            targetLabel = 'Below Form Trigger · Watching Main Entry Break';
            signalStatus = 'FORMING';
          }
        } else {
          // Bullish Main WITHOUT active counter-bearish Forming channel (e.g. Bullish Main + Bullish Forming)
          if (
            xxx.status === 'XXX_BEARISH_REVERSAL' ||
            (fibonacci.crossed2361Downward && lastClosed && lastClosed.close <= zoneHigh && lastClosed.close < fib2361)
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
              lastClosed && lastClosed.close <= fib2361 && volume.sellingConfirmed && movingDown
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
          } else if (fibonacci.in2361Zone && movingDown && !formingNetBuyLeading) {
            blackmoney.phase = 'CONSOLIDATING_FORMING';
            blackmoney.avoidLong = true;
            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = fib2361;
            primaryTarget = fib100;
            suggestedStopLoss = fib0 + buffer * 0.5;
            targetLabel = 'Key Entry Watch · Short -> Main Bottom';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bullish continuation above Main Entry
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.shortInvalidUntilSellersLead = formingNetBuyLeading;

            const longAnchor = formingFibonacci ? Math.max(fib2361, formingFibonacci.fib2361) : fib2361;
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = longAnchor;
            primaryTarget = fib0;
            suggestedStopLoss = zoneLow - buffer;
            targetLabel = 'Buyers Lead Above Key Entry · Target Main Peak';
            signalStatus =
              (lastClosed && lastClosed.close > fib2361 && volume.buyingConfirmed && movingUp) ||
              xxx.status === 'XXX_BULLISH_REVERSAL'
                ? 'CONFIRMED'
                : 'FORMING';

            blackmoney.moveProgressPct = computeMoveProgressPct(
              'LONG',
              fib2361,
              fib0,
              currentPrice
            );
            blackmoney.missedEntry =
              blackmoney.moveProgressPct >= 60 || currentPrice >= fib0 - span * 0.08;
          }
        }
      } else {
        // SIDEWAYS HORIZONTAL CHANNEL:
        // topPrice = fib100 (Range High), bottomPrice = fib0 (Range Low), 23.61% = Bottom + 0.2361 * span.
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

        if (brokeUpper || xxx.status === 'XXX_BULLISH_REVERSAL') {
          const isBreakout = brokeUpper && xxx.status !== 'XXX_BULLISH_REVERSAL';
          blackmoney.phase = isBreakout ? 'FORMING_BREAK_BULLISH_REVIVED' : 'MAIN_TREND_LONG';
          blackmoney.formingBandBroken = isBreakout;
          blackmoney.shortInvalidUntilSellersLead = isBreakout;
          blackmoney.avoidShort = true;
          blackmoney.counterTargetPrice = rangeHigh;

          setupDirection = 'LONG';
          setupType = isBreakout ? 'CONTINUATION' : 'REVERSAL';
          potentialEntry = isBreakout ? rangeHigh : activeTrigger;
          primaryTarget = isBreakout ? rangeHigh + rangeSpan * 0.618 : rangeHigh;
          suggestedStopLoss = isBreakout
            ? activeTrigger < rangeHigh
              ? Math.max(activeTrigger, rangeHigh - boxTol * 2)
              : rangeHigh - boxTol * 1.5
            : rangeLow - boxTol * 0.5;
          targetLabel = isBreakout
            ? 'Range High Broken + Buy Volume · Bullish Breakout'
            : 'Sideways XXX Reclaim · Long -> Range High';
          signalStatus =
            lastClosed && (volume.buyingConfirmed || formingNetBuyLeading)
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct(
            'LONG',
            potentialEntry,
            primaryTarget,
            currentPrice
          );
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
        } else if (brokeLower || xxx.status === 'XXX_BEARISH_REVERSAL') {
          const isBreakdown = brokeLower && xxx.status !== 'XXX_BEARISH_REVERSAL';
          blackmoney.phase = isBreakdown ? 'FORMING_BREAK_BEARISH_REVIVED' : 'MAIN_TREND_SHORT';
          blackmoney.formingBandBroken = isBreakdown;
          blackmoney.longInvalidUntilBuyersLead = isBreakdown;
          blackmoney.avoidLong = true;
          blackmoney.counterTargetPrice = rangeLow;

          setupDirection = 'SHORT';
          setupType = isBreakdown ? 'CONTINUATION' : 'REVERSAL';
          potentialEntry = isBreakdown ? rangeLow : activeTrigger;
          primaryTarget = isBreakdown ? Math.max(rangeLow * 0.25, rangeLow - rangeSpan * 0.618) : rangeLow;
          suggestedStopLoss = isBreakdown ? Math.min(activeTrigger, rangeLow + boxTol * 2) : rangeHigh + boxTol * 0.5;
          targetLabel = isBreakdown
            ? 'Range Low Broken + Sell Volume · Bearish Breakdown'
            : 'Sideways XXX Reject · Short -> Range Low';
          signalStatus =
            lastClosed && (volume.sellingConfirmed || formingNetSellLeading)
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct(
            'SHORT',
            potentialEntry,
            primaryTarget,
            currentPrice
          );
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
        } else if (currentPrice >= activeTrigger) {
          blackmoney.phase = 'MAIN_TREND_LONG';
          blackmoney.avoidShort = true;
          blackmoney.counterTargetPrice = rangeHigh;

          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = activeTrigger;
          primaryTarget = rangeHigh;
          suggestedStopLoss = Math.max(rangeLow * 0.5, rangeLow - boxTol * 0.5);
          targetLabel = 'Above Key Entry in Range · Long -> Range High';
          signalStatus =
            lastClosed && lastClosed.close >= activeTrigger && volume.buyingConfirmed && movingUp
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct('LONG', activeTrigger, rangeHigh, currentPrice);
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
        } else {
          blackmoney.phase = 'MAIN_TREND_SHORT';
          blackmoney.avoidLong = true;
          blackmoney.counterTargetPrice = rangeLow;

          setupDirection = 'SHORT';
          setupType = 'CONTINUATION';
          potentialEntry = activeTrigger;
          primaryTarget = rangeLow;
          suggestedStopLoss = Math.min(rangeHigh + boxTol * 0.5, zoneHigh + buffer);
          targetLabel = 'Below Key Entry in Range · Short -> Range Low';
          signalStatus =
            lastClosed && lastClosed.close < activeTrigger && volume.sellingConfirmed && movingDown
              ? 'CONFIRMED'
              : 'FORMING';
          blackmoney.moveProgressPct = computeMoveProgressPct('SHORT', activeTrigger, rangeLow, currentPrice);
          blackmoney.missedEntry = blackmoney.moveProgressPct >= 65;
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
