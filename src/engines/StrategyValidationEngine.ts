import type {
  AnalysisMode,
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
import { ChannelDetectionEngine } from './ChannelDetectionEngine';
import { FibonacciEngine, HARDCODED_STRATEGY_FIB_MODE } from './FibonacciEngine';
import { TrendDetectionEngine } from './TrendDetectionEngine';
import { VolumeAnalysisEngine } from './VolumeAnalysisEngine';
import { VolumePoolEngine } from './VolumePoolEngine';
import { XXXDetectionEngine } from './XXXDetectionEngine';
import { formatPrice } from '../utils/formatters';

export class StrategyValidationEngine {
  /**
   * BLACKMONEY Deterministic Strategy Engine:
   * 1. Always identify the PREVIOUS completed directional channel (mainChannel) as the anchor.
   * 2. Separate it from the CURRENT FORMING channel (secondaryChannel).
   * 3. Fit Fibonacci strictly from the Previous Channel's Peak to Bottom:
   *    - Bearish Previous Channel: 100% Peak, 0% Bottom -> 23.61% near Bottom reversal/continuation trigger.
   *    - Bullish Previous Channel: 0% Peak, 100% Bottom -> 23.61% near Peak pullback/reversal trigger.
   * 4. Suggest the 23.61% Zone cleanly, then evaluate volume, XXX fake breakouts, and candle close confirmation.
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

    // Anchor strictly to the PREVIOUS Channel when present (even if still developing touches),
    // falling back to secondaryChannel only when no previous structural swing exists.
    const previousChannel = mainChannel ?? secondaryChannel;
    const formingChannel = secondaryChannel;

    const trend = TrendDetectionEngine.determineTrend(mainChannel, secondaryChannel, minorChannel);
    const formingTrend = formingChannel?.direction ?? minorChannel?.direction ?? 'SIDEWAYS';

    const fibonacci = FibonacciEngine.calculate(previousChannel, candles, fibOrientation);
    const formingFibonacci =
      formingChannel && formingChannel !== previousChannel
        ? FibonacciEngine.calculate(formingChannel, candles, fibOrientation)
        : null;
    const volume = VolumeAnalysisEngine.analyze(candles, hasOrderSideVolume);
    const volumePool = VolumePoolEngine.analyze(
      candles,
      previousChannel,
      formingChannel && formingChannel !== previousChannel ? formingChannel : null,
      hasOrderSideVolume
    );

    // Evaluate XXX on the active channel price is trading in:
    // If an established counter-trend Forming Channel (>= 10 bars) is underway, inspect it first;
    // otherwise inspect Previous Channel first and Forming Channel second.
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

    const xxx = activeFormingCounter && xxxOnForming
      ? xxxOnForming
      : xxxOnPrev.status === 'XXX_BULLISH_REVERSAL' || xxxOnPrev.status === 'XXX_BEARISH_REVERSAL'
      ? xxxOnPrev
      : xxxOnForming &&
        (xxxOnForming.status === 'XXX_BULLISH_REVERSAL' ||
          xxxOnForming.status === 'XXX_BEARISH_REVERSAL')
      ? xxxOnForming
      : xxxOnPrev;

    // Determine price zone cleanly:
    // Use projected Main boundaries only while price is still near the Main channel window and bounds are valid;
    // once a Main channel ended far earlier or drifted negative, anchor strictly to the Main Fib Peak/Bottom range.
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

    let setupDirection: SetupDirection = 'NONE';
    let setupType: SetupType = 'NONE';
    let signalStatus: SignalStatus = 'NO SETUP';
    let potentialEntry: number | null = null;
    let primaryTarget: number | null = null;
    let targetLabel: string | null = null;
    const target100: number | null = fibonacci ? fibonacci.fib100 : null;
    let suggestedStopLoss: number | null = null;
    let invalidationWarning: string | null = null;

    if (previousChannel && fibonacci) {
      const span = Math.max(fibonacci.topPrice - fibonacci.bottomPrice, currentPrice * 0.005);
      const buffer = Math.max(previousChannel.widthPrice * 0.06, span * 0.015);
      const fib0 = fibonacci.fib0;
      const fib2361 = fibonacci.fib2361;
      const fib100 = fibonacci.fib100;
      const zoneLow = fibonacci.fib2361ZoneLow;
      const zoneHigh = fibonacci.fib2361ZoneHigh;

      if (trend === 'BEARISH') {
        // PREVIOUS CHANNEL IS BEARISH:
        // Peak = 100% (topPrice), Bottom = 0% (bottomPrice), 23.61% = Bottom + 0.2361 * (Peak - Bottom)
        const counterBullishForming =
          formingTrend === 'BULLISH' ||
          (minorChannel && minorChannel.direction === 'BULLISH' && minorChannel.quality !== 'REJECTED');

        const testedOrRejected2361 =
          fibonacci.in2361Zone ||
          fibonacci.crossed2361Downward ||
          (lastClosed ? lastClosed.high >= zoneLow && lastClosed.close <= zoneHigh : false);

        const formingStillBearishAndWeak =
          !counterBullishForming &&
          !volumePool.meets70PctThreshold &&
          (formingFibonacci ? currentPrice < formingFibonacci.fib2361 : currentPrice < fib2361);

        const bullishPoolHoldsOver30 =
          volumePool.targetDirection === 'BULLISH_ABSORPTION' && volumePool.absorptionPct > 30;
        const bullishPoolStrong =
          volumePool.targetDirection === 'BULLISH_ABSORPTION' && volumePool.meets70PctThreshold;
        const belowForming2361 = Boolean(
          formingFibonacci && currentPrice < formingFibonacci.fib2361
        );

        if (
          counterBullishForming &&
          bullishPoolHoldsOver30 &&
          formingFibonacci &&
          belowForming2361
        ) {
          // 2-Scenario Guard: Forming Bullish Pool still holds > 30% (e.g. 97% not sold off).
          // Do NOT call Short even if below Main 23.61% — Long resumes > F 23.61%, Short only if pool drains <= 30%.
          setupDirection = 'NONE';
          setupType = 'NONE';
          potentialEntry = formingFibonacci.fib2361;
          primaryTarget = null;
          targetLabel = '2 Scenarios: Long > F 23.61% · Short only if Pool ≤ 30% -> F 100%';
          suggestedStopLoss = formingFibonacci.fib100;
          signalStatus = 'NO SETUP';
        } else if (
          counterBullishForming &&
          bullishPoolStrong &&
          formingFibonacci &&
          !belowForming2361
        ) {
          // Crossed back above Forming 23.61% while Bullish Forming Pool >= 70% -> Bullish continuation revives
          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = formingFibonacci.fib2361;
          primaryTarget = fib100;
          targetLabel = 'Above F 23.61% (Pool Strong) -> Fib 100% Peak';
          suggestedStopLoss = Math.max(formingFibonacci.fib100, fib0 - buffer * 0.5);
          signalStatus =
            lastClosed && lastClosed.close >= formingFibonacci.fib2361 ? 'CONFIRMED' : 'FORMING';
        } else if (xxx.status === 'XXX_BULLISH_REVERSAL') {
          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = fibonacci.in2361Zone || currentPrice < fib2361 ? fib2361 : currentPrice;
          primaryTarget = fib100;
          targetLabel = '23.61% Zone -> Fib 100% Peak (via 38.2% / 50% / 61.8%)';
          suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);
          signalStatus =
            xxx.has2361Confirmation && xxx.hasVolumeConfirmation && candleCloseConfirmed
              ? 'CONFIRMED'
              : 'FORMING';
        } else if (
          xxx.status === 'XXX_BEARISH_REVERSAL' &&
          (testedOrRejected2361 || !counterBullishForming)
        ) {
          setupDirection = 'SHORT';
          setupType = 'CONTINUATION';
          potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
          const drainedFormingTarget =
            counterBullishForming && formingFibonacci && !bullishPoolHoldsOver30
              ? formingFibonacci.fib100
              : fib0;
          primaryTarget = drainedFormingTarget;
          targetLabel =
            drainedFormingTarget !== fib0
              ? 'Pool ≤ 30% · Short -> Forming Fib 100% Extreme'
              : 'Fib 0% (Previous Channel Bottom)';
          suggestedStopLoss = zoneHigh + buffer;
          signalStatus =
            xxx.has2361Confirmation && xxx.hasVolumeConfirmation && candleCloseConfirmed
              ? 'CONFIRMED'
              : 'FORMING';
        } else if (
          fibonacci.crossed2361Upward &&
          lastClosed &&
          lastClosed.close >= zoneLow
        ) {
          // Crossed upward through 23.61% zone -> Bullish Reversal toward Peak (100%)
          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
          primaryTarget = fib100;
          targetLabel = '23.61% Zone Reclaim -> 38.2% / 50% / 61.8% / 100%';
          suggestedStopLoss = Math.max(fib0 - buffer * 0.5, zoneLow - buffer);

          if (
            lastClosed.close >= fib2361 &&
            volume.buyingConfirmed &&
            movingUp &&
            (priceZone === 'OUTSIDE_ABOVE' || counterBullishForming)
          ) {
            signalStatus = 'CONFIRMED';
          } else {
            signalStatus = 'FORMING';
          }

          if (
            prevClosed &&
            prevClosed.close >= fib2361 &&
            lastClosed.close < zoneLow &&
            movingDown
          ) {
            invalidationWarning = `Closed back below the 23.61% zone ($${formatPrice(
              zoneLow
            )}) against bullish reversal.`;
            signalStatus = 'INVALIDATED';
          }
        } else if (formingStillBearishAndWeak) {
          // Forming channel remains BEARISH / below Forming 23.61% with weak pool -> do NOT flash Watch Long
          setupDirection = 'NONE';
          setupType = 'NONE';
          potentialEntry = fib2361;
          primaryTarget = fib100;
          targetLabel = formingFibonacci
            ? 'Wait · Reclaim Forming 23.61% First'
            : 'Wait · Below 23.61% (Sellers Lead)';
          suggestedStopLoss = fib0 - buffer * 0.5;
          signalStatus = 'NO SETUP';
        } else if (
          fibonacci.in2361Zone ||
          (counterBullishForming &&
            (!formingFibonacci || !belowForming2361 || bullishPoolHoldsOver30 || fibonacci.crossed2361Upward)) ||
          (currentPrice >= fib0 &&
            currentPrice < fib2361 &&
            movingUp &&
            (!formingFibonacci || currentPrice >= formingFibonacci.fib2361 || volumePool.meets70PctThreshold))
        ) {
          // Price is bouncing from Previous Channel Bottom with Forming reclaim or active bullish structure
          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = fib2361;
          primaryTarget = fib100;
          targetLabel = '23.61% Zone Watch -> 38.2% / 50% / 61.8% / 100%';
          suggestedStopLoss = fib0 - buffer * 0.5;
          signalStatus = 'FORMING';
        } else {
          // Price remains weak below 23.61% or Bullish Forming Pool drained <= 30% -> Short toward Forming 100% Extreme / Main Bottom
          const drainedFormingPoolTarget =
            counterBullishForming &&
            formingFibonacci &&
            !bullishPoolHoldsOver30
              ? formingFibonacci.fib100
              : fib0;
          setupDirection = 'SHORT';
          setupType = 'CONTINUATION';
          potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
          primaryTarget = drainedFormingPoolTarget;
          targetLabel =
            drainedFormingPoolTarget !== fib0
              ? 'Pool ≤ 30% · Short -> Forming Fib 100% Extreme'
              : '23.61% Rejection -> Fib 0% (Bottom)';
          suggestedStopLoss = zoneHigh + buffer;
          signalStatus =
            fibonacci.crossed2361Downward && volume.sellingConfirmed && movingDown
              ? 'CONFIRMED'
              : 'FORMING';
        }
      } else if (trend === 'BULLISH') {
        // PREVIOUS CHANNEL IS BULLISH:
        // Peak = 0% (topPrice), Bottom = 100% (bottomPrice), 23.61% = Peak - 0.2361 * (Peak - Bottom)
        const counterBearishForming =
          formingTrend === 'BEARISH' ||
          (minorChannel && minorChannel.direction === 'BEARISH' && minorChannel.quality !== 'REJECTED');

        const formingStillBullishAndWeak =
          !counterBearishForming &&
          !volumePool.meets70PctThreshold &&
          (formingFibonacci ? currentPrice > formingFibonacci.fib2361 : currentPrice > fib2361);

        const bearishPoolHoldsOver30 =
          volumePool.targetDirection === 'BEARISH_DISTRIBUTION' && volumePool.absorptionPct > 30;
        const bearishPoolStrong =
          volumePool.targetDirection === 'BEARISH_DISTRIBUTION' && volumePool.meets70PctThreshold;
        const aboveForming2361 = Boolean(
          formingFibonacci && currentPrice > formingFibonacci.fib2361
        );

        if (
          counterBearishForming &&
          bearishPoolHoldsOver30 &&
          formingFibonacci &&
          aboveForming2361
        ) {
          // Mirror 2-Scenario Guard: Bearish Forming Pool still holds > 30% -> Avoid Risky Long
          setupDirection = 'NONE';
          setupType = 'NONE';
          potentialEntry = formingFibonacci.fib2361;
          primaryTarget = null;
          targetLabel = '2 Scenarios: Short < F 23.61% · Long only if Pool ≤ 30% -> F 100%';
          suggestedStopLoss = formingFibonacci.fib100;
          signalStatus = 'NO SETUP';
        } else if (
          counterBearishForming &&
          bearishPoolStrong &&
          formingFibonacci &&
          !aboveForming2361
        ) {
          setupDirection = 'SHORT';
          setupType = 'REVERSAL';
          potentialEntry = formingFibonacci.fib2361;
          primaryTarget = fib100;
          targetLabel = 'Below F 23.61% (Pool Strong) -> Fib 100% Bottom';
          suggestedStopLoss = Math.min(formingFibonacci.fib100, fib0 + buffer * 0.5);
          signalStatus =
            lastClosed && lastClosed.close <= formingFibonacci.fib2361 ? 'CONFIRMED' : 'FORMING';
        } else if (xxx.status === 'XXX_BEARISH_REVERSAL') {
          setupDirection = 'SHORT';
          setupType = 'REVERSAL';
          potentialEntry = fibonacci.in2361Zone || currentPrice > fib2361 ? fib2361 : currentPrice;
          primaryTarget = fib100;
          targetLabel = '23.61% Zone -> Fib 100% Bottom (via 38.2% / 50% / 61.8%)';
          suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);
          signalStatus =
            xxx.has2361Confirmation && xxx.hasVolumeConfirmation && candleCloseConfirmed
              ? 'CONFIRMED'
              : 'FORMING';
        } else if (xxx.status === 'XXX_BULLISH_REVERSAL') {
          const drainedBearFormingTarget =
            counterBearishForming && formingFibonacci && !bearishPoolHoldsOver30
              ? formingFibonacci.fib100
              : fib0;
          setupDirection = 'LONG';
          setupType = 'CONTINUATION';
          potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
          primaryTarget = drainedBearFormingTarget;
          targetLabel =
            drainedBearFormingTarget !== fib0
              ? 'Pool ≤ 30% · Long -> Forming Fib 100% Extreme'
              : 'Fib 0% (Previous Channel Peak)';
          suggestedStopLoss = zoneLow - buffer;
          signalStatus =
            xxx.has2361Confirmation && xxx.hasVolumeConfirmation && candleCloseConfirmed
              ? 'CONFIRMED'
              : 'FORMING';
        } else if (
          fibonacci.crossed2361Downward &&
          lastClosed &&
          lastClosed.close <= zoneHigh &&
          (priceZone === 'OUTSIDE_BELOW' || counterBearishForming || lastClosed.close < fib2361)
        ) {
          // Crossed downward through 23.61% zone -> Bearish Reversal toward Bottom (100%)
          setupDirection = 'SHORT';
          setupType = 'REVERSAL';
          potentialEntry = fibonacci.in2361Zone ? currentPrice : fib2361;
          primaryTarget = fib100;
          targetLabel = '23.61% Zone Break -> 38.2% / 50% / 61.8% / 100%';
          suggestedStopLoss = Math.min(fib0 + buffer * 0.5, zoneHigh + buffer);

          if (
            lastClosed.close <= fib2361 &&
            volume.sellingConfirmed &&
            movingDown &&
            (priceZone === 'OUTSIDE_BELOW' || counterBearishForming)
          ) {
            signalStatus = 'CONFIRMED';
          } else {
            signalStatus = 'FORMING';
          }

          if (
            prevClosed &&
            prevClosed.close <= fib2361 &&
            lastClosed.close > zoneHigh &&
            movingUp
          ) {
            invalidationWarning = `Closed back above the 23.61% zone ($${formatPrice(
              zoneHigh
            )}) against bearish reversal.`;
            signalStatus = 'INVALIDATED';
          }
        } else if (
          fibonacci.in2361Zone ||
          fibonacci.crossed2361Upward ||
          (currentPrice <= fib0 && currentPrice >= fib2361)
        ) {
          // Bullish Continuation at/above 23.61% pullback zone -> Target 0% (Peak) or Forming 100% Extreme if Sell Pool drained <= 30%
          const drainedBearFormingTarget =
            counterBearishForming && formingFibonacci && aboveForming2361 && !bearishPoolHoldsOver30
              ? formingFibonacci.fib100
              : fib0;
          setupDirection = 'LONG';
          setupType = 'CONTINUATION';
          potentialEntry = fibonacci.in2361Zone || currentPrice > fib2361 ? fib2361 : currentPrice;
          primaryTarget = drainedBearFormingTarget;
          targetLabel =
            drainedBearFormingTarget !== fib0
              ? 'Pool ≤ 30% · Long -> Forming Fib 100% Extreme'
              : '23.61% Zone Support -> Fib 0% (Peak)';
          suggestedStopLoss = zoneLow - buffer;

          if (
            fibonacci.crossed2361Upward &&
            volume.buyingConfirmed &&
            movingUp &&
            previousChannel.quality === 'VALID'
          ) {
            signalStatus = 'CONFIRMED';
          } else {
            signalStatus = 'FORMING';
          }
        } else if (formingStillBullishAndWeak) {
          // Forming remains BULLISH / above Forming 23.61% with weak sell pool -> do NOT flash Watch Short
          setupDirection = 'NONE';
          setupType = 'NONE';
          potentialEntry = fib2361;
          primaryTarget = fib100;
          targetLabel = formingFibonacci
            ? 'Wait · Break Below Forming 23.61% First'
            : 'Wait · Above 23.61% (Buyers Lead)';
          suggestedStopLoss = fib0 + buffer * 0.5;
          signalStatus = 'NO SETUP';
        } else if (
          counterBearishForming &&
          currentPrice < zoneLow &&
          (!formingFibonacci || currentPrice <= formingFibonacci.fib2361)
        ) {
          // Price is below Main 23.61% inside a Bearish Forming wave below Forming 23.61%
          const formingBuyersStillLead =
            !volumePool.meets70PctThreshold &&
            (volumePool.formingPool ? volumePool.formingPool.netSignedVolume >= 0 : false);

          if (formingBuyersStillLead) {
            // Conflict: Bearish Forming structure below F 23.61%, while Buyers still lead Forming Pool (0% distribution)
            setupDirection = 'NONE';
            setupType = 'NONE';
            potentialEntry = formingFibonacci ? formingFibonacci.fib2361 : fib2361;
            primaryTarget = null;
            targetLabel = formingFibonacci
              ? 'Wait · Conflict: Below F 23.61% vs Buyers Lead Pool'
              : 'Wait · Conflict: Bearish Wave vs Buyers Lead Pool';
            suggestedStopLoss = formingFibonacci ? formingFibonacci.fib0 : fib100;
            signalStatus = 'NO SETUP';
          } else {
            setupDirection = 'SHORT';
            setupType = 'REVERSAL';
            potentialEntry = fib2361;
            primaryTarget = fib100;
            targetLabel = 'Below 23.61% Zone -> Fib 100% (Bottom)';
            suggestedStopLoss = zoneHigh + buffer;
            signalStatus =
              volumePool.meets70PctThreshold && volume.sellingConfirmed && movingDown
                ? 'CONFIRMED'
                : 'FORMING';
          }
        } else if (
          currentPrice < zoneLow &&
          formingFibonacci &&
          currentPrice > formingFibonacci.fib2361
        ) {
          // Reclaimed Forming 23.61% while still below Main 23.61% -> Watch Main 23.61% reclaim
          setupDirection = 'LONG';
          setupType = 'REVERSAL';
          potentialEntry = fib2361;
          primaryTarget = fib0;
          targetLabel = 'Above F 23.61% -> Reclaim Main 23.61%';
          suggestedStopLoss = formingFibonacci.fib0 - buffer * 0.5;
          signalStatus = 'FORMING';
        } else {
          // Pulled deeper below 23.61% without Forming conflict -> Watch 23.61% reclaim vs reversal down
          setupDirection = movingDown ? 'SHORT' : 'LONG';
          setupType = movingDown ? 'REVERSAL' : 'CONTINUATION';
          potentialEntry = fib2361;
          primaryTarget = movingDown ? fib100 : fib0;
          targetLabel = movingDown
            ? 'Below 23.61% Zone -> Fib 100% (Bottom)'
            : '23.61% Zone Watch -> Fib 0% (Peak)';
          suggestedStopLoss = movingDown ? zoneHigh + buffer : zoneLow - buffer;
          signalStatus = 'FORMING';
        }
      }
    }

    // Target Reached alerts & targets strictly depend on a PREVIOUS Main Channel Top/Bottom — never a Forming channel.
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
