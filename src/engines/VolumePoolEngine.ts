import type {
  Candle,
  ChannelDirection,
  ChannelVolumePool,
  DetectedChannel,
  FibonacciResult,
  PoolHealthStatus,
  PoolRole,
  VolumePoolComparison,
} from '../types/market';

interface AggregatedCandles {
  buyVolume: number;
  sellVolume: number;
  totalVolume: number;
  greenCandleCount: number;
  redCandleCount: number;
  highPrice: number;
  lowPrice: number;
  highestVolumeTime: number | null;
  highestVolumeValue: number;
  goldenCandleCount: number;
  goldenBuyCount: number;
  goldenSellCount: number;
  verifiedOrderSideBars: number;
  inferredBars: number;
  gapBarsDetected: number;
  auditPassed: boolean;
  usedOrderSide: boolean;
}

const MAX_MAIN_GOLDEN_CANDLES = 5;
const MAX_FORMING_GOLDEN_CANDLES = 3;

function selectTopGoldenCandles(slice: Candle[], maxCount = MAX_FORMING_GOLDEN_CANDLES): Candle[] {
  if (slice.length === 0 || maxCount <= 0) return [];
  return slice
    .filter((c) => Number.isFinite(c.volume) && c.volume > 0)
    .sort((a, b) => b.volume - a.volume || b.time - a.time)
    .slice(0, maxCount);
}

function selectMainGoldenCandles(slice: Candle[]): Candle[] {
  const positive = slice.filter((c) => Number.isFinite(c.volume) && c.volume > 0);
  if (positive.length === 0) return [];

  const mainLimit = Math.min(
    MAX_MAIN_GOLDEN_CANDLES,
    Math.max(1, Math.floor(slice.length * 0.25))
  );
  const topOverall = [...positive]
    .sort((a, b) => b.volume - a.volume || b.time - a.time)
    .slice(0, mainLimit);

  const selectedTimes = new Set<number>(topOverall.map((c) => c.time));
  const result = [...topOverall];

  // Also highlight standout high-volume Sell/Buy candles at the Main channel Top & Bottom
  // so major distribution/accumulation points at the start/end of the previous Main channel stay marked.
  if (slice.length >= 12) {
    const avgVol = positive.reduce((acc, c) => acc + c.volume, 0) / positive.length;
    const minSecretVol = avgVol * 1.15;

    let peakIdx = 0;
    let bottomIdx = 0;
    for (let i = 1; i < slice.length; i++) {
      if (slice[i].high > slice[peakIdx].high) peakIdx = i;
      if (slice[i].low < slice[bottomIdx].low) bottomIdx = i;
    }

    const addZoneStandouts = (centerIdx: number, preferSell: boolean) => {
      const zStart = Math.max(0, centerIdx - 3);
      const zEnd = Math.min(slice.length - 1, centerIdx + 4);
      const zone = slice
        .slice(zStart, zEnd + 1)
        .filter((c) => Number.isFinite(c.volume) && c.volume >= minSecretVol);
      if (zone.length === 0) return;

      const bestOverall = [...zone].sort((a, b) => b.volume - a.volume || b.time - a.time)[0];
      if (bestOverall && !selectedTimes.has(bestOverall.time)) {
        selectedTimes.add(bestOverall.time);
        result.push(bestOverall);
      }

      const directional = zone
        .filter((c) => (preferSell ? c.close < c.open : c.close >= c.open))
        .filter((c) => c.volume >= avgVol * 1.25)
        .sort((a, b) => b.volume - a.volume || b.time - a.time)[0];
      if (directional && !selectedTimes.has(directional.time)) {
        selectedTimes.add(directional.time);
        result.push(directional);
      }
    };

    addZoneStandouts(peakIdx, true);
    addZoneStandouts(bottomIdx, false);
  }

  return result;
}

function inferStepSeconds(candles: Candle[]): number {
  if (candles.length < 2) return 0;
  const diffs: number[] = [];
  const sampleLimit = Math.min(candles.length, 40);
  for (let i = 1; i < sampleLimit; i++) {
    const d = candles[i].time - candles[i - 1].time;
    if (d > 0) diffs.push(d);
  }
  if (diffs.length === 0) return 0;
  diffs.sort((a, b) => a - b);
  return diffs[Math.floor(diffs.length / 2)];
}

function aggregateSlice(
  slice: Candle[],
  expectedStepSec: number,
  role: PoolRole
): AggregatedCandles {
  let buyVolume = 0;
  let sellVolume = 0;
  let rawTotalVolume = 0;
  let greenCandleCount = 0;
  let redCandleCount = 0;
  let highPrice = -Infinity;
  let lowPrice = Infinity;
  let highestVolumeTime: number | null = null;
  let highestVolumeValue = -1;
  let gapBarsDetected = 0;

  for (let i = 0; i < slice.length; i++) {
    const c = slice[i];
    if (i > 0 && expectedStepSec > 0) {
      const diff = c.time - slice[i - 1].time;
      if (diff > expectedStepSec * 1.1) {
        gapBarsDetected += Math.max(1, Math.round(diff / expectedStepSec) - 1);
      }
    }

    if (c.high > highPrice) highPrice = c.high;
    if (c.low < lowPrice) lowPrice = c.low;

    const vol = Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0;
    rawTotalVolume += vol;

    if (vol > 0 && vol >= highestVolumeValue) {
      highestVolumeValue = vol;
      highestVolumeTime = c.time;
    }

    // Green candle (close >= open) counts 100% of its volume as Buy; Red candle (close < open) counts 100% as Sell
    if (c.close >= c.open) {
      greenCandleCount += 1;
      buyVolume += vol;
    } else {
      redCandleCount += 1;
      sellVolume += vol;
    }
  }

  const totalVolume = buyVolume + sellVolume;
  const sumBalanced = Math.abs(totalVolume - rawTotalVolume) <= Math.max(1e-6, rawTotalVolume * 1e-9);
  const countBalanced = greenCandleCount + redCandleCount === slice.length;
  const auditPassed = slice.length > 0 && gapBarsDetected === 0 && sumBalanced && countBalanced;

  const isMainPoolRole = role === 'SUPPLY_BOX' || role === 'DEMAND_BOX';
  const topGolden = isMainPoolRole
    ? selectMainGoldenCandles(slice)
    : selectTopGoldenCandles(slice, MAX_FORMING_GOLDEN_CANDLES);
  const goldenCandleCount = topGolden.length;
  let goldenBuyCount = 0;
  let goldenSellCount = 0;
  for (const c of topGolden) {
    if (c.close >= c.open) goldenBuyCount += 1;
    else goldenSellCount += 1;
  }

  return {
    buyVolume,
    sellVolume,
    totalVolume,
    greenCandleCount,
    redCandleCount,
    highPrice: Number.isFinite(highPrice) ? highPrice : 0,
    lowPrice: Number.isFinite(lowPrice) ? lowPrice : 0,
    highestVolumeTime,
    highestVolumeValue: highestVolumeValue > 0 ? highestVolumeValue : 0,
    goldenCandleCount,
    goldenBuyCount,
    goldenSellCount,
    verifiedOrderSideBars: slice.length,
    inferredBars: 0,
    gapBarsDetected,
    auditPassed,
    usedOrderSide: true,
  };
}

function buildPool(params: {
  allCandles: Candle[];
  startIndex: number;
  endIndex: number;
  expectedStepSec: number;
  role: PoolRole;
  label: string;
  direction: ChannelDirection;
  overrideHigh?: number;
  overrideLow?: number;
}): { pool: ChannelVolumePool | null; usedOrderSide: boolean } {
  const {
    allCandles,
    startIndex,
    endIndex,
    expectedStepSec,
    role,
    label,
    direction,
    overrideHigh,
    overrideLow,
  } = params;

  if (
    startIndex < 0 ||
    endIndex < startIndex ||
    endIndex >= allCandles.length
  ) {
    return { pool: null, usedOrderSide: true };
  }

  // Strictly index-contiguous slice so zero bars are ever skipped or duplicated
  const slice = allCandles.slice(startIndex, endIndex + 1);
  if (slice.length === 0) {
    return { pool: null, usedOrderSide: true };
  }

  const agg = aggregateSlice(slice, expectedStepSec, role);
  const first = slice[0];
  const last = slice[slice.length - 1];

  const netSignedVolume = agg.buyVolume - agg.sellVolume;
  const netCorrectedVolume =
    role === 'SUPPLY_BOX' || role === 'DISTRIBUTION_BOX'
      ? Math.max(0, agg.sellVolume - agg.buyVolume)
      : role === 'DEMAND_BOX' || role === 'LIQUIDITY_BOX'
      ? Math.max(0, agg.buyVolume - agg.sellVolume)
      : Math.abs(netSignedVolume);

  const total = agg.totalVolume;
  const buySharePct = total > 0 ? (agg.buyVolume / total) * 100 : 50;
  const sellSharePct = total > 0 ? (agg.sellVolume / total) * 100 : 50;

  return {
    usedOrderSide: agg.usedOrderSide,
    pool: {
      role,
      label,
      channelDirection: direction,
      candleCount: slice.length,
      greenCandleCount: agg.greenCandleCount,
      redCandleCount: agg.redCandleCount,
      verifiedOrderSideBars: agg.verifiedOrderSideBars,
      inferredBars: agg.inferredBars,
      gapBarsDetected: agg.gapBarsDetected,
      auditPassed: agg.auditPassed,
      highestVolumeTime: agg.highestVolumeTime,
      highestVolumeValue: agg.highestVolumeValue,
      goldenCandleCount: agg.goldenCandleCount,
      goldenBuyCount: agg.goldenBuyCount,
      goldenSellCount: agg.goldenSellCount,
      startIndex,
      endIndex,
      startTime: first.time,
      endTime: last.time,
      highPrice: overrideHigh ?? agg.highPrice,
      lowPrice: overrideLow ?? agg.lowPrice,
      buyVolume: agg.buyVolume,
      sellVolume: agg.sellVolume,
      totalVolume: total,
      netCorrectedVolume,
      netSignedVolume,
      buySharePct,
      sellSharePct,
    },
  };
}

export class VolumePoolEngine {
  /**
   * Computes Supply/Demand Box (Main Channel) vs. Liquidity/Distribution Box (Forming Channel)
   * across all candles inside each window, subtracting opposing main-channel flow to isolate
   * the corrected net supply/demand and measuring forming absorption against the 70% threshold.
   */
  static analyze(
    candles: Candle[],
    mainChannel: DetectedChannel | null,
    formingChannel: DetectedChannel | null,
    hasOrderSideVolume: boolean,
    extraFibonacci: FibonacciResult | null = null
  ): VolumePoolComparison {
    const thresholdPct = 70;

    if (!mainChannel || candles.length < 5) {
      return {
        dataSourceType: hasOrderSideVolume ? 'VERIFIED_ORDER_SIDE' : 'VOLUME_BASED_INFERENCE',
        mainPool: null,
        formingPool: null,
        targetDirection: 'NEUTRAL',
        targetBaseVolume: 0,
        usedRawFallback: false,
        formingCounterVolume: 0,
        formingNetCounterVolume: 0,
        absorptionPct: 0,
        netDeltaAbsorptionPct: 0,
        thresholdPct,
        meets70PctThreshold: false,
        healthStatus: 'NO_DATA',
        healthLabel: 'Awaiting Main Channel',
        summary: 'Waiting for a completed Main Channel to establish Supply/Demand pool math.',
      };
    }

    const expectedStepSec = inferStepSeconds(candles);

    // For 1D / 4H long-term recent-move cases (extraFibonacci present), calculate the baseline
    // Supply/Demand Pool from Top -> Bottom (or Bottom -> Top) of this recent move, and count
    // post-extreme candles as the Forming Pool with all standard rules applied identically.
    let poolDirection: ChannelDirection = mainChannel.direction;
    let overrideHigh = mainChannel.channelSwingHigh;
    let overrideLow = mainChannel.channelSwingLow;
    let baseStartIdx = Math.max(0, candles.findIndex((c) => c.time >= mainChannel.startTime));
    const foundEndIdx = candles.findIndex((c) => c.time >= mainChannel.endTime);
    let baseEndIdx = foundEndIdx >= 0 ? foundEndIdx : candles.length - 1;
    let usingRecentMovePool = false;

    if (
      extraFibonacci &&
      extraFibonacci.anchorHighTime !== undefined &&
      extraFibonacci.anchorLowTime !== undefined
    ) {
      const isBearishLeg = extraFibonacci.channelDirection === 'BEARISH';
      const legStartTime = isBearishLeg
        ? extraFibonacci.anchorHighTime
        : extraFibonacci.anchorLowTime;
      const legEndTime = isBearishLeg
        ? extraFibonacci.anchorLowTime
        : extraFibonacci.anchorHighTime;
      const legStartIdx = candles.findIndex((c) => c.time >= legStartTime);
      const legEndIdx = candles.findIndex((c) => c.time >= legEndTime);

      if (legStartIdx >= 0 && legEndIdx > legStartIdx) {
        baseStartIdx = legStartIdx;
        baseEndIdx = legEndIdx;
        poolDirection = extraFibonacci.channelDirection;
        overrideHigh = extraFibonacci.topPrice;
        overrideLow = extraFibonacci.bottomPrice;
        usingRecentMovePool = true;
      }
    }

    const isBearishMain = poolDirection === 'BEARISH';
    const isBullishMain = poolDirection === 'BULLISH';

    let mainStartIndex = baseStartIdx;
    let mainEndIndex = Math.max(baseStartIdx, baseEndIdx);

    if (baseEndIdx > baseStartIdx + 5) {
      // 1. Snap Start Candle to true Peak (Bearish) or Bottom (Bullish) within ±3 bars
      let extremeStartIdx = baseStartIdx;
      const startMin = Math.max(0, baseStartIdx - 3);
      const startMax = Math.min(baseEndIdx - 5, baseStartIdx + 3);
      for (let i = startMin; i <= startMax; i++) {
        if (isBearishMain && candles[i].high > candles[extremeStartIdx].high) {
          extremeStartIdx = i;
        } else if (isBullishMain && candles[i].low < candles[extremeStartIdx].low) {
          extremeStartIdx = i;
        }
      }
      mainStartIndex = extremeStartIdx;

      // 2. Snap Final Candle to the true bottom/peak extreme supply/demand climax candle
      //    so every main sell/buy bar down to the absolute extreme stays inside the baseline pool,
      //    and Forming starts cleanly on the very next reversal candle.
      if (baseEndIdx < candles.length - 1) {
        const zMin = Math.max(extremeStartIdx + 5, baseEndIdx - 4);
        const zMax = Math.min(candles.length - 2, baseEndIdx + 4);

        const getSideVolumes = (c: Candle): { buy: number; sell: number; total: number } => {
          const vol = Number.isFinite(c.volume) && c.volume > 0 ? c.volume : 0;
          if (vol <= 0) return { buy: 0, sell: 0, total: 0 };
          if (c.close >= c.open) return { buy: vol, sell: 0, total: vol };
          return { buy: 0, sell: vol, total: vol };
        };

        let absExtremeIdx = Math.max(zMin, Math.min(zMax, baseEndIdx));
        for (let i = zMin; i <= zMax; i++) {
          if (isBearishMain) {
            if (candles[i].low < candles[absExtremeIdx].low) {
              absExtremeIdx = i;
            } else if (candles[i].low === candles[absExtremeIdx].low) {
              const curVol = getSideVolumes(candles[i]).sell;
              const bestVol = getSideVolumes(candles[absExtremeIdx]).sell;
              if (curVol >= bestVol) absExtremeIdx = i;
            }
          } else {
            if (candles[i].high > candles[absExtremeIdx].high) {
              absExtremeIdx = i;
            } else if (candles[i].high === candles[absExtremeIdx].high) {
              const curVol = getSideVolumes(candles[i]).buy;
              const bestVol = getSideVolumes(candles[absExtremeIdx]).buy;
              if (curVol >= bestVol) absExtremeIdx = i;
            }
          }
        }

        const zoneExtreme = isBearishMain
          ? candles[absExtremeIdx].low
          : candles[absExtremeIdx].high;
        const poolSpan = Math.max(overrideHigh - overrideLow, zoneExtreme * 0.002);
        const prevSnapTol = Math.min(zoneExtreme * 0.025, Math.max(poolSpan * 0.08, zoneExtreme * 0.0015));
        const retestSnapTol = Math.min(zoneExtreme * 0.005, Math.max(poolSpan * 0.02, zoneExtreme * 0.0004));

        let climaxIdx = absExtremeIdx;

        // If the absolute extreme bar itself flipped strongly to the reversal side
        // while the immediately preceding bar was a true same-side supply/demand bar near the extreme,
        // start Forming right on that strong reversal bar.
        const extVol = getSideVolumes(candles[absExtremeIdx]);
        const extremeFlippedStrong = isBearishMain
          ? candles[absExtremeIdx].close > candles[absExtremeIdx].open &&
            extVol.total > 0 &&
            (extVol.buy - extVol.sell) / extVol.total > 0.03
          : candles[absExtremeIdx].close < candles[absExtremeIdx].open &&
            extVol.total > 0 &&
            (extVol.sell - extVol.buy) / extVol.total > 0.03;

        if (extremeFlippedStrong && absExtremeIdx - 1 >= extremeStartIdx + 5) {
          const prev = candles[absExtremeIdx - 1];
          const prevVol = getSideVolumes(prev);
          const prevSameSide = isBearishMain
            ? prevVol.sell >= prevVol.buy && prev.low <= zoneExtreme + prevSnapTol
            : prevVol.buy >= prevVol.sell && prev.high >= zoneExtreme - prevSnapTol;
          if (prevSameSide) {
            climaxIdx = absExtremeIdx - 1;
          }
        } else {
          // Otherwise, only advance forward if a subsequent bar retests the exact extreme
          // with dominant same-side flow (never snap backwards before the absolute bottom/peak).
          for (let i = absExtremeIdx + 1; i <= zMax; i++) {
            const retestsExtreme = isBearishMain
              ? candles[i].low <= zoneExtreme + retestSnapTol
              : candles[i].high >= zoneExtreme - retestSnapTol;
            if (!retestsExtreme) break;

            const v = getSideVolumes(candles[i]);
            const sameSideDominant = isBearishMain ? v.sell > v.buy : v.buy > v.sell;
            if (sameSideDominant) {
              climaxIdx = i;
            } else {
              break;
            }
          }
        }

        mainEndIndex = Math.max(mainStartIndex, climaxIdx);
      }
    }

    const mainRole: PoolRole = isBearishMain ? 'SUPPLY_BOX' : 'DEMAND_BOX';
    const mainLabel = isBearishMain
      ? usingRecentMovePool
        ? 'Supply Box (Move Top → Bottom)'
        : 'Supply Box (Main Bearish)'
      : isBullishMain
      ? usingRecentMovePool
        ? 'Demand Box (Move Bottom → Top)'
        : 'Demand Box (Main Bullish)'
      : 'Main Channel Box';

    const mainBuilt = buildPool({
      allCandles: candles,
      startIndex: mainStartIndex,
      endIndex: mainEndIndex,
      expectedStepSec,
      role: mainRole,
      label: mainLabel,
      direction: poolDirection,
      overrideHigh,
      overrideLow,
    });

    const formingRole: PoolRole = isBearishMain ? 'LIQUIDITY_BOX' : 'DISTRIBUTION_BOX';
    const formingLabel = isBearishMain
      ? 'Liquidity Box (Forming)'
      : isBullishMain
      ? 'Distribution Box (Forming)'
      : 'Forming Pool Box';

    // Forming Pool spans strictly from mainEndIndex + 1 through candles.length - 1 (zero overlap, zero gap)
    const formingBuilt = buildPool({
      allCandles: candles,
      startIndex: mainEndIndex + 1,
      endIndex: candles.length - 1,
      expectedStepSec,
      role: formingRole,
      label: formingLabel,
      direction: usingRecentMovePool
        ? isBearishMain
          ? 'BULLISH'
          : 'BEARISH'
        : formingChannel?.direction ?? 'SIDEWAYS',
    });

    const mainPool = mainBuilt.pool;
    const formingPool = formingBuilt.pool;
    const dataSourceType = 'VERIFIED_ORDER_SIDE';

    if (!mainPool) {
      return {
        dataSourceType,
        mainPool: null,
        formingPool,
        targetDirection: 'NEUTRAL',
        targetBaseVolume: 0,
        usedRawFallback: false,
        formingCounterVolume: 0,
        formingNetCounterVolume: 0,
        absorptionPct: 0,
        netDeltaAbsorptionPct: 0,
        thresholdPct,
        meets70PctThreshold: false,
        healthStatus: 'NO_DATA',
        healthLabel: 'No Main Pool Data',
        summary: 'Unable to isolate candles inside the Main Channel window.',
      };
    }

    const targetDirection = isBearishMain
      ? 'BULLISH_ABSORPTION'
      : isBullishMain
      ? 'BEARISH_DISTRIBUTION'
      : 'NEUTRAL';

    // Corrected Net Supply (Main Red Sell - Main Green Buy) or Net Demand (Main Green Buy - Main Red Sell)
    const rawSideVolume = isBearishMain ? mainPool.sellVolume : mainPool.buyVolume;
    const usedRawFallback = mainPool.netCorrectedVolume <= 0 && rawSideVolume > 0;
    const targetBaseVolume =
      mainPool.netCorrectedVolume > 0 ? mainPool.netCorrectedVolume : rawSideVolume;

    if (!formingPool || targetBaseVolume <= 0) {
      return {
        dataSourceType,
        mainPool,
        formingPool,
        targetDirection,
        targetBaseVolume,
        usedRawFallback,
        formingCounterVolume: 0,
        formingNetCounterVolume: 0,
        absorptionPct: 0,
        netDeltaAbsorptionPct: 0,
        thresholdPct,
        meets70PctThreshold: false,
        healthStatus: 'NO_DATA',
        healthLabel: formingPool ? 'Zero Net Imbalance' : 'Awaiting Forming Bars',
        summary: formingPool
          ? 'Main channel net imbalance is neutral; watching forming candle volume.'
          : 'Main Supply/Demand Pool measured; waiting for post-channel candles to form the Liquidity Pool.',
      };
    }

    const formingNetCounterVolume = isBearishMain
      ? Math.max(0, formingPool.buyVolume - formingPool.sellVolume)
      : Math.max(0, formingPool.sellVolume - formingPool.buyVolume);
    const formingCounterVolume = formingNetCounterVolume;

    const absorptionPct = (formingNetCounterVolume / targetBaseVolume) * 100;
    const netDeltaAbsorptionPct = absorptionPct;
    const meets70PctThreshold = absorptionPct >= thresholdPct;

    const isBalancedPool =
      formingPool.totalVolume <= 0 ||
      Math.abs(formingPool.buyVolume - formingPool.sellVolume) <= formingPool.totalVolume * 0.01;
    const sellersDominateForming = formingPool.sellVolume > formingPool.buyVolume;
    const buyersDominateForming = formingPool.buyVolume > formingPool.sellVolume;

    let healthStatus: PoolHealthStatus = 'EARLY';
    let healthLabel = 'Early Accumulation';
    if (meets70PctThreshold) {
      healthStatus = 'STRONG_HEALTH';
      healthLabel = isBearishMain ? 'Strong Bullish Health (≥ 70%)' : 'Strong Sell Pressure (≥ 70%)';
    } else if (absorptionPct >= 40) {
      healthStatus = 'BUILDING';
      healthLabel = isBearishMain ? 'Building Net Buy (40–69%)' : 'Building Net Sell (40–69%)';
    } else if (absorptionPct > 0) {
      healthLabel = isBearishMain ? 'Early Net Buy (< 40%)' : 'Early Net Sell (< 40%)';
    } else if (isBalancedPool) {
      healthStatus = 'NO_DATA';
      healthLabel = 'Neutral Pool · 0% (Avoid Pair)';
    } else if (isBearishMain && sellersDominateForming) {
      healthLabel = 'Sellers Lead · 0% Absorption';
    } else if (isBullishMain && buyersDominateForming) {
      healthLabel = 'Buyers Lead · 0% Distribution';
    } else {
      healthLabel = '0% Counter Pool';
    }

    const summary = isBearishMain
      ? meets70PctThreshold
        ? `Forming Net Buy (Green − Red) reached ${absorptionPct.toFixed(1)}% of Main Net Sell (≥ 70% threshold) — strong buying health supports higher highs.`
        : isBalancedPool
        ? `Forming Green Buy and Red Sell are balanced at 0% net pool — neither side controls. Avoid trading this pair or check higher timeframes.`
        : formingPool.buyVolume <= formingPool.sellVolume
        ? `Forming Red Sell leads Forming Green Buy (0% supply absorbed) — sellers control. Avoid Long; wait for bulls or check higher timeframes.`
        : `Forming Net Buy (Green − Red) is at ${absorptionPct.toFixed(1)}% of Main Net Sell (needs 70% to confirm strong supply absorption).`
      : meets70PctThreshold
      ? `Forming Net Sell (Red − Green) reached ${absorptionPct.toFixed(1)}% of Main Net Buy (≥ 70% threshold) — heavy distribution favors downside continuation.`
      : isBalancedPool
      ? `Forming Red Sell and Green Buy are balanced at 0% net pool — neither side controls. Avoid trading this pair or check higher timeframes.`
      : formingPool.sellVolume <= formingPool.buyVolume
      ? `Forming Green Buy leads Forming Red Sell (0% distribution) — buyers control. Avoid Short; wait for bears or check higher timeframes.`
      : `Forming Net Sell (Red − Green) is at ${absorptionPct.toFixed(1)}% of Main Net Buy (needs 70% to overcome prior demand).`;

    return {
      dataSourceType,
      mainPool,
      formingPool,
      targetDirection,
      targetBaseVolume,
      usedRawFallback,
      formingCounterVolume,
      formingNetCounterVolume,
      absorptionPct,
      netDeltaAbsorptionPct,
      thresholdPct,
      meets70PctThreshold,
      healthStatus,
      healthLabel,
      summary,
    };
  }

  /**
   * Returns timestamps of Golden candles:
   * - Main channel: top 5 highest-volume candles plus standout Top/Bottom high-volume Sell/Buy candles.
   * - Current Forming channel: top 3 highest-volume candles, dynamically shifting to newest higher-volume bars.
   */
  static getGoldenCandleTimes(
    candles: Candle[],
    volumePool: VolumePoolComparison | null,
    _minorChannel?: DetectedChannel | null
  ): Set<number> {
    const goldenTimes = new Set<number>();
    if (candles.length === 0) return goldenTimes;

    const markMainGolden = (startIdx: number, endIdx: number) => {
      if (startIdx < 0 || endIdx < startIdx || endIdx >= candles.length) return;
      for (const c of selectMainGoldenCandles(candles.slice(startIdx, endIdx + 1))) {
        goldenTimes.add(c.time);
      }
    };

    const markFormingGolden = (startIdx: number, endIdx: number) => {
      if (startIdx < 0 || endIdx < startIdx || endIdx >= candles.length) return;
      const top = selectTopGoldenCandles(
        candles.slice(startIdx, endIdx + 1),
        MAX_FORMING_GOLDEN_CANDLES
      );
      for (const c of top) {
        goldenTimes.add(c.time);
      }
    };

    const mainPool = volumePool?.mainPool ?? null;
    const formingPool = volumePool?.formingPool ?? null;

    if (mainPool) {
      markMainGolden(mainPool.startIndex, mainPool.endIndex);
      if (formingPool) {
        markFormingGolden(formingPool.startIndex, formingPool.endIndex);
      }
    } else if (formingPool) {
      markFormingGolden(formingPool.startIndex, formingPool.endIndex);
    } else {
      markFormingGolden(0, candles.length - 1);
    }

    return goldenTimes;
  }
}
