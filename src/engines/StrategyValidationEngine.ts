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
      ChannelDetectionEngine.detectAllChannels(candles);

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
    const volume = VolumeAnalysisEngine.analyze(candles, hasOrderSideVolume);
    const volumePool = VolumePoolEngine.analyze(
      candles,
      previousChannel,
      formingChannel && formingChannel !== previousChannel ? formingChannel : null,
      hasOrderSideVolume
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

        if (counterBullishForming && formingChannel && formingFibonacci && formingLowerBand !== null) {
          const formingSpan = Math.max(
            formingFibonacci.topPrice - formingFibonacci.bottomPrice,
            currentPrice * 0.004
          );
          const bandTol = Math.max(
            formingChannel.widthPrice * 0.08,
            formingSpan * 0.035,
            currentPrice * 0.0025
          );

          // Locate peak inside Forming Channel so origin bottom doesn't trigger false Lower Band completion
          let formPeakIdx = Math.max(0, formingChannel.startIndex);
          let formPeakHigh = -Infinity;
          for (let i = Math.max(0, formingChannel.startIndex); i < candles.length; i++) {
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
            lastClosed &&
              lastClosed.close < effectiveLowerBand - bandTol * 0.35 &&
              currentPrice < effectiveLowerBand &&
              formingNetSellLeading
          );

          const touchedLowerBandAfterPeak = postPeakCandles.some(
            (c) => c.low <= effectiveLowerBand + bandTol * 0.5
          );

          if (formingLowerBroken) {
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
            signalStatus = candleCloseConfirmed ? 'CONFIRMED' : 'FORMING';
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
            targetLabel = 'Above 23.61% · Long -> Fib 100% Peak';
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
            targetLabel = 'Consolidating Below F 23.61% · Holding Main 23.61%';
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
            targetLabel = 'Above F 23.61% · Watching Main 23.61% Reclaim';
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
            targetLabel = '23.61% Reclaim · Long -> Fib 100% Peak';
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
              invalidationWarning = `Closed back below the 23.61% zone ($${formatPrice(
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
            targetLabel = '23.61% Zone Watch · Long -> Fib 100% Peak';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bearish continuation below 23.61%
            blackmoney.phase = 'MAIN_TREND_SHORT';
            blackmoney.avoidLong = true;
            blackmoney.longInvalidUntilBuyersLead = formingNetSellLeading;

            const shortAnchor = formingFibonacci ? Math.min(fib2361, formingFibonacci.fib2361) : fib2361;
            setupDirection = 'SHORT';
            setupType = 'CONTINUATION';
            potentialEntry = shortAnchor;
            primaryTarget = fib0;
            suggestedStopLoss = zoneHigh + buffer;
            targetLabel = 'Sellers Lead Below 23.61% · Target Main 0% Bottom';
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

        if (counterBearishForming && formingChannel && formingFibonacci && formingUpperBand !== null) {
          const formingSpan = Math.max(
            formingFibonacci.topPrice - formingFibonacci.bottomPrice,
            currentPrice * 0.004
          );
          const bandTol = Math.max(
            formingChannel.widthPrice * 0.08,
            formingSpan * 0.035,
            currentPrice * 0.0025
          );

          // Locate bottom inside Forming Channel so origin top doesn't trigger false Upper Band completion
          let formTroughIdx = Math.max(0, formingChannel.startIndex);
          let formTroughLow = Infinity;
          for (let i = Math.max(0, formingChannel.startIndex); i < candles.length; i++) {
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
            lastClosed &&
              lastClosed.close > effectiveUpperBand + bandTol * 0.35 &&
              currentPrice > effectiveUpperBand &&
              formingNetBuyLeading
          );

          const touchedUpperBandAfterTrough = postTroughCandles.some(
            (c) => c.high >= effectiveUpperBand - bandTol * 0.5
          );

          if (formingUpperBroken) {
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
            suggestedStopLoss = Math.max(zoneLow - buffer, effectiveUpperBand - bandTol * 2);
            targetLabel = 'Forming Upper Broken + Net Buy · Bullish Revived -> Main 0%';
            signalStatus = candleCloseConfirmed ? 'CONFIRMED' : 'FORMING';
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
            targetLabel = 'Below 23.61% · Short -> Fib 100% Bottom';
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
            targetLabel = 'Consolidating Above F 23.61% · Holding Below Main 23.61%';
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
            targetLabel = 'Below F 23.61% · Watching Main 23.61% Break';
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
            targetLabel = '23.61% Break · Short -> Fib 100% Bottom';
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
              invalidationWarning = `Closed back above the 23.61% zone ($${formatPrice(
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
            targetLabel = '23.61% Zone Watch · Short -> Fib 100% Bottom';
            signalStatus = 'FORMING';
          } else {
            // Aligned Bullish continuation above 23.61%
            blackmoney.phase = 'MAIN_TREND_LONG';
            blackmoney.avoidShort = true;
            blackmoney.shortInvalidUntilSellersLead = formingNetBuyLeading;

            const longAnchor = formingFibonacci ? Math.max(fib2361, formingFibonacci.fib2361) : fib2361;
            setupDirection = 'LONG';
            setupType = 'CONTINUATION';
            potentialEntry = longAnchor;
            primaryTarget = fib0;
            suggestedStopLoss = zoneLow - buffer;
            targetLabel = 'Buyers Lead Above 23.61% · Target Main 0% Peak';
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
        ? `Inside 23.61% Zone ($${formatPrice(fib.fib2361ZoneLow)} – $${formatPrice(fib.fib2361ZoneHigh)})`
        : fib.crossed2361Upward
        ? `Crossed 23.61% upward ($${formatPrice(fib.fib2361)})`
        : fib.crossed2361Downward
        ? `Crossed 23.61% downward ($${formatPrice(fib.fib2361)})`
        : `Watching 23.61% Zone ($${formatPrice(fib.fib2361ZoneLow)} – $${formatPrice(fib.fib2361ZoneHigh)})`
      : 'No Fibonacci range (no previous channel)';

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
