import type { Candle, VolumeAnalysisResult } from '../types/market';

export class VolumeAnalysisEngine {
  /**
   * Evaluates real buying/selling volume.
   * Uses verified order-side takerBuyBaseVolume when provided by Binance.
   * Explicitly labels results as "volume-based inference" when only aggregate candle volume is available.
   */
  static analyze(candles: Candle[], hasOrderSideVolume: boolean): VolumeAnalysisResult {
    const closed = candles.filter((c) => c.isClosed);
    const source = closed.length >= 20 ? closed : candles;
    if (source.length < 5) {
      return {
        dataSourceType: hasOrderSideVolume ? 'VERIFIED_ORDER_SIDE' : 'VOLUME_BASED_INFERENCE',
        latestVolume: 0,
        avgVolume20: 0,
        volumeRatioVsAvg: 0,
        buyVolumeRatio: null,
        sellVolumeRatio: null,
        recentBuyTrendIncreasing: false,
        recentSellTrendIncreasing: false,
        buyingConfirmed: false,
        sellingConfirmed: false,
        summary: 'Insufficient candle history for volume verification.',
      };
    }

    const lookback = source.slice(-20);
    const avgVolume20 = lookback.reduce((sum, c) => sum + c.volume, 0) / lookback.length;
    const recent3 = source.slice(-3);
    const latest = source[source.length - 1];
    const latestVolume = latest.volume;
    const volumeRatioVsAvg = avgVolume20 > 0 ? latestVolume / avgVolume20 : 0;

    // Check whether Binance verified taker-buy order-side volume is present
    const orderSideAvailable =
      hasOrderSideVolume && recent3.every((c) => c.takerBuyBaseVolume !== null && c.volume > 0);

    if (orderSideAvailable) {
      const buyRatios = recent3.map((c) => (c.takerBuyBaseVolume as number) / c.volume);
      const buyVolumes = recent3.map((c) => c.takerBuyBaseVolume as number);
      const sellVolumes = recent3.map((c) => Math.max(0, c.volume - (c.takerBuyBaseVolume as number)));

      const latestBuyRatio = buyRatios[buyRatios.length - 1];
      const latestSellRatio = 1 - latestBuyRatio;

      const recentBuyTrendIncreasing =
        buyVolumes[2] > buyVolumes[1] && buyVolumes[2] > avgVolume20 * 0.55;
      const recentSellTrendIncreasing =
        sellVolumes[2] > sellVolumes[1] && sellVolumes[2] > avgVolume20 * 0.55;

      const buyingConfirmed =
        latestBuyRatio >= 0.53 && volumeRatioVsAvg >= 1.05 && recentBuyTrendIncreasing;
      const sellingConfirmed =
        latestSellRatio >= 0.53 && volumeRatioVsAvg >= 1.05 && recentSellTrendIncreasing;

      let summary = `Order-side flow neutral (${Math.round(latestBuyRatio * 100)}% buy / ${Math.round(
        latestSellRatio * 100
      )}% sell, ${volumeRatioVsAvg.toFixed(2)}x 20-bar avg).`;
      if (buyingConfirmed) {
        summary = `Verified order-side buying volume confirms (${Math.round(
          latestBuyRatio * 100
        )}% taker buy, ${volumeRatioVsAvg.toFixed(2)}x avg).`;
      } else if (sellingConfirmed) {
        summary = `Verified order-side selling volume confirms (${Math.round(
          latestSellRatio * 100
        )}% taker sell, ${volumeRatioVsAvg.toFixed(2)}x avg).`;
      }

      return {
        dataSourceType: 'VERIFIED_ORDER_SIDE',
        latestVolume,
        avgVolume20,
        volumeRatioVsAvg,
        buyVolumeRatio: latestBuyRatio,
        sellVolumeRatio: latestSellRatio,
        recentBuyTrendIncreasing,
        recentSellTrendIncreasing,
        buyingConfirmed,
        sellingConfirmed,
        summary,
      };
    }

    // Secondary provider fallback: volume-based inference (never claim verified order-side volume)
    const upBars = recent3.filter((c) => c.close >= c.open);
    const downBars = recent3.filter((c) => c.close < c.open);
    const upVol = upBars.reduce((s, c) => s + c.volume, 0);
    const downVol = downBars.reduce((s, c) => s + c.volume, 0);
    const totalRecent = upVol + downVol;
    const inferredBuyRatio = totalRecent > 0 ? upVol / totalRecent : 0.5;
    const inferredSellRatio = 1 - inferredBuyRatio;

    const recentBuyTrendIncreasing =
      recent3[2].close > recent3[2].open && recent3[2].volume > recent3[1].volume;
    const recentSellTrendIncreasing =
      recent3[2].close < recent3[2].open && recent3[2].volume > recent3[1].volume;

    const buyingConfirmed =
      volumeRatioVsAvg >= 1.1 && inferredBuyRatio >= 0.6 && recentBuyTrendIncreasing;
    const sellingConfirmed =
      volumeRatioVsAvg >= 1.1 && inferredSellRatio >= 0.6 && recentSellTrendIncreasing;

    return {
      dataSourceType: 'VOLUME_BASED_INFERENCE',
      latestVolume,
      avgVolume20,
      volumeRatioVsAvg,
      buyVolumeRatio: inferredBuyRatio,
      sellVolumeRatio: inferredSellRatio,
      recentBuyTrendIncreasing,
      recentSellTrendIncreasing,
      buyingConfirmed,
      sellingConfirmed,
      summary: `Volume-based inference (${volumeRatioVsAvg.toFixed(2)}x 20-bar avg; order-side flow unavailable from current provider).`,
    };
  }
}
