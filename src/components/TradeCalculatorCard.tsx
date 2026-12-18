import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calculator,
  ChevronDown,
  ChevronUp,
  RotateCcw,
} from 'lucide-react';
import type { SingleTimeframeAnalysis, VolumePoolComparison, Candle, TrackedAnalysisRecord } from '../types/market';
import { formatPrice } from '../utils/formatters';
import { evaluateLiveStrategyAlert } from '../utils/strategyAlerts';

interface TradeCalculatorCardProps {
  symbol: string;
  currentPrice: number | null;
  candles: Candle[];
  analysis: SingleTimeframeAnalysis | null;
  volumePoolOverride?: VolumePoolComparison | null;
  activeRecord?: TrackedAnalysisRecord | null;
  animateReveal?: boolean;
}

type CalcDirection = 'LONG' | 'SHORT';
type EntrySourceMode = 'STRATEGY' | 'LIVE';

const AMOUNT_PRESETS = [100, 500, 1000, 5000] as const;
const LEVERAGE_PRESETS = [1, 3, 5, 10, 20, 50] as const;

function formatInputPrice(price: number | null | undefined): string {
  if (price === null || price === undefined || !Number.isFinite(price) || price <= 0) return '';
  const abs = Math.abs(price);
  if (abs >= 1000) return price.toFixed(2);
  if (abs >= 1) return price.toFixed(4).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  if (abs >= 0.01) return price.toFixed(5).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  if (abs >= 0.0001) return price.toFixed(8).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
  return price.toFixed(10).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1');
}

function formatUsd(value: number): string {
  if (!Number.isFinite(value)) return '$0.00';
  const abs = Math.abs(value);
  const decimals = abs >= 1000 ? 2 : abs >= 1 ? 2 : 4;
  return `$${abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function formatQty(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0';
  if (value >= 1000) return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
  if (value >= 1) return value.toLocaleString('en-US', { maximumFractionDigits: 4 });
  return value.toLocaleString('en-US', { maximumFractionDigits: 6 });
}

export function TradeCalculatorCard({
  symbol,
  currentPrice,
  candles,
  analysis,
  volumePoolOverride,
  activeRecord,
  animateReveal = false,
}: TradeCalculatorCardProps) {
  const baseAsset = symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || symbol;
  const pool = volumePoolOverride ?? analysis?.volumePool ?? null;

  const alertState = useMemo(() => {
    if (!analysis) return null;
    return evaluateLiveStrategyAlert({
      candles,
      analysis,
      volumePool: pool,
      activeRecord,
    });
  }, [candles, analysis, pool, activeRecord]);

  const liveMarketPrice =
    currentPrice !== null && Number.isFinite(currentPrice) && currentPrice > 0
      ? currentPrice
      : analysis?.currentPrice && Number.isFinite(analysis.currentPrice) && analysis.currentPrice > 0
      ? analysis.currentPrice
      : null;

  // Resolve exact Strategy & Decision Rules for Entry, Target, Stop-Loss, and Direction
  const strategyRules = useMemo(() => {
    if (!analysis) return null;

    const isRiskyShort = alertState?.decisionLabel === 'RISKY SHORT';
    const isRiskyLong = alertState?.decisionLabel === 'RISKY LONG';

    let direction: CalcDirection =
      analysis.setupDirection === 'SHORT'
        ? 'SHORT'
        : analysis.setupDirection === 'LONG'
        ? 'LONG'
        : analysis.trend === 'BEARISH'
        ? 'LONG'
        : 'SHORT';

    if (isRiskyShort) direction = 'SHORT';
    else if (isRiskyLong) direction = 'LONG';
    else if (alertState?.decisionLabel === 'SHORT' || alertState?.decisionLabel === 'WATCH SHORT') {
      direction = 'SHORT';
    } else if (alertState?.decisionLabel === 'LONG' || alertState?.decisionLabel === 'WATCH LONG') {
      direction = 'LONG';
    } else if (alertState?.chartDirection === 'DOWN') {
      direction = 'SHORT';
    } else if (alertState?.chartDirection === 'UP') {
      direction = 'LONG';
    }

    const entry =
      alertState?.resolvedEntryPrice ??
      analysis.potentialEntry ??
      analysis.fibonacci?.fib2361 ??
      analysis.formingFibonacci?.fib2361 ??
      liveMarketPrice ??
      analysis.currentPrice;

    let target =
      alertState?.resolvedTargetPrice ??
      analysis.primaryTarget ??
      analysis.fibonacci?.fib100 ??
      (direction === 'LONG' ? entry * 1.05 : entry * 0.95);

    if (
      (isRiskyShort || isRiskyLong) &&
      analysis.blackmoney.counterTargetPrice !== null &&
      analysis.blackmoney.counterTargetPrice > 0
    ) {
      target = analysis.blackmoney.counterTargetPrice;
    }

    const resolveSafeLongStop = (entryPriceVal: number, baseStop: number): number => {
      if (direction !== 'LONG' || entryPriceVal <= 0 || baseStop < entryPriceVal) {
        return baseStop;
      }
      const floorCandidates = [
        analysis.blackmoney.formingLowerBand,
        analysis.extraFibonacci?.bottomPrice,
        analysis.formingFibonacci?.bottomPrice,
        analysis.fibonacci?.bottomPrice,
      ].filter(
        (lvl): lvl is number =>
          typeof lvl === 'number' && Number.isFinite(lvl) && lvl > 0 && lvl < entryPriceVal
      );
      return floorCandidates.length > 0
        ? Math.max(...floorCandidates) * 0.996
        : entryPriceVal * 0.985;
    };

    const stop = resolveSafeLongStop(
      entry,
      alertState?.resolvedStopPrice ??
        analysis.suggestedStopLoss ??
        (direction === 'LONG' ? entry * 0.98 : entry * 1.02)
    );

    // Ensure directional sanity for fallback math if strategy is neutral
    if (direction === 'LONG' && target <= entry && analysis.fibonacci) {
      target = Math.max(analysis.fibonacci.topPrice, entry * 1.03);
    } else if (direction === 'SHORT' && target >= entry && analysis.fibonacci) {
      target = Math.min(analysis.fibonacci.bottomPrice, entry * 0.97);
    }

    return {
      direction,
      entry,
      target,
      stop,
      resolveSafeLongStop,
      ruleSourceLabel: alertState?.decisionLabel
        ? `${alertState.decisionLabel} Rules`
        : isRiskyShort || isRiskyLong
        ? 'Counter Setup Rules'
        : activeRecord?.status === 'TRACKING'
        ? 'Locked Strategy Rules'
        : 'Main Strategy Rules',
    };
  }, [analysis, alertState, activeRecord, liveMarketPrice]);

  const [amountInput, setAmountInput] = useState<string>('1000');
  const [leverage, setLeverage] = useState<number>(10);
  const [entrySource, setEntrySource] = useState<EntrySourceMode>('STRATEGY');
  const [direction, setDirection] = useState<CalcDirection>(
    () => strategyRules?.direction ?? 'LONG'
  );
  const [entryInput, setEntryInput] = useState<string>(
    () => (strategyRules ? formatInputPrice(strategyRules.entry) : '')
  );
  const [targetInput, setTargetInput] = useState<string>(
    () => (strategyRules ? formatInputPrice(strategyRules.target) : '')
  );
  const [stopInput, setStopInput] = useState<string>(
    () => (strategyRules ? formatInputPrice(strategyRules.stop) : '')
  );
  const [isCustomEdited, setIsCustomEdited] = useState<boolean>(false);
  const [isCollapsed, setIsCollapsed] = useState<boolean>(false);

  const scopeKey = `${symbol}:${analysis?.timeframe ?? '15m'}:${strategyRules?.direction ?? 'NONE'}:${
    strategyRules ? strategyRules.entry.toFixed(6) : '0'
  }:${strategyRules ? strategyRules.target.toFixed(6) : '0'}:${
    strategyRules ? strategyRules.stop.toFixed(6) : '0'
  }`;

  // Sync automatically whenever symbol, timeframe, or active strategy rules change
  useEffect(() => {
    if (!strategyRules) return;
    setDirection(strategyRules.direction);
    const activeEntry =
      entrySource === 'LIVE' && liveMarketPrice
        ? liveMarketPrice
        : strategyRules.entry;
    setEntryInput(formatInputPrice(activeEntry));
    setTargetInput(formatInputPrice(strategyRules.target));
    setStopInput(formatInputPrice(strategyRules.resolveSafeLongStop(activeEntry, strategyRules.stop)));
    setIsCustomEdited(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  // Keep Live Price entry updated when user is in LIVE mode and hasn't manually edited fields
  useEffect(() => {
    if (!strategyRules || entrySource !== 'LIVE' || isCustomEdited || !liveMarketPrice) return;
    setEntryInput(formatInputPrice(liveMarketPrice));
    if (strategyRules.direction === 'LONG' && strategyRules.stop >= liveMarketPrice) {
      setStopInput(formatInputPrice(strategyRules.resolveSafeLongStop(liveMarketPrice, strategyRules.stop)));
    }
  }, [liveMarketPrice, entrySource, isCustomEdited, strategyRules]);

  const handleToggleEntrySource = (mode: EntrySourceMode) => {
    setEntrySource(mode);
    setIsCustomEdited(false);
    if (!strategyRules) return;
    const nextEntry = mode === 'LIVE' && liveMarketPrice ? liveMarketPrice : strategyRules.entry;
    setEntryInput(formatInputPrice(nextEntry));
    setTargetInput(formatInputPrice(strategyRules.target));
    setStopInput(formatInputPrice(strategyRules.resolveSafeLongStop(nextEntry, strategyRules.stop)));
    setDirection(strategyRules.direction);
  };

  const handleResetToRules = () => {
    if (!strategyRules) return;
    setEntrySource('STRATEGY');
    setDirection(strategyRules.direction);
    setEntryInput(formatInputPrice(strategyRules.entry));
    setTargetInput(formatInputPrice(strategyRules.target));
    setStopInput(formatInputPrice(strategyRules.stop));
    setIsCustomEdited(false);
  };

  if (!analysis || !strategyRules) return null;

  const amount = Math.max(0, Number.parseFloat(amountInput.replace(/,/g, '')) || 0);
  const entryPrice = Math.max(0, Number.parseFloat(entryInput.replace(/,/g, '')) || 0);
  const targetPrice = Math.max(0, Number.parseFloat(targetInput.replace(/,/g, '')) || 0);
  const stopPrice = Math.max(0, Number.parseFloat(stopInput.replace(/,/g, '')) || 0);
  const safeLeverage = Math.min(100, Math.max(1, Number.isFinite(leverage) ? leverage : 1));

  const positionSizeUsd = amount * safeLeverage;
  const assetQty = entryPrice > 0 ? positionSizeUsd / entryPrice : 0;

  // Unleveraged price moves relative to Trade Direction
  const rawMovePct =
    entryPrice > 0 && targetPrice > 0
      ? direction === 'LONG'
        ? ((targetPrice - entryPrice) / entryPrice) * 100
        : ((entryPrice - targetPrice) / entryPrice) * 100
      : 0;

  const rawStopLossPct =
    entryPrice > 0 && stopPrice > 0
      ? direction === 'LONG'
        ? ((entryPrice - stopPrice) / entryPrice) * 100
        : ((stopPrice - entryPrice) / entryPrice) * 100
      : 0;

  // Leveraged ROE % & Dollar Profit / Loss
  const leveragedTargetRoePct = rawMovePct * safeLeverage;
  const estimatedProfitUsd = (amount * leveragedTargetRoePct) / 100;
  const finalBalanceTargetUsd = Math.max(0, amount + estimatedProfitUsd);

  const leveragedStopLossPct = rawStopLossPct * safeLeverage;
  const estimatedStopLossUsd = (amount * Math.max(0, leveragedStopLossPct)) / 100;
  const cappedStopLossUsd = Math.min(amount, estimatedStopLossUsd);
  const remainingBalanceStopUsd = Math.max(0, amount - cappedStopLossUsd);

  const riskReward =
    rawStopLossPct > 0 && rawMovePct > 0 ? rawMovePct / rawStopLossPct : null;

  // Est. Isolated Liquidation Price (maintenance margin buffer ~0.5% accounted cleanly)
  const liqPrice =
    entryPrice > 0 && safeLeverage > 1
      ? direction === 'LONG'
        ? Math.max(0, entryPrice * (1 - 0.995 / safeLeverage))
        : entryPrice * (1 + 0.995 / safeLeverage)
      : null;

  const liquidatesBeforeStop =
    liqPrice !== null &&
    stopPrice > 0 &&
    ((direction === 'LONG' && liqPrice >= stopPrice) ||
      (direction === 'SHORT' && liqPrice <= stopPrice));

  const targetDirectionInvalid =
    entryPrice > 0 &&
    targetPrice > 0 &&
    ((direction === 'LONG' && targetPrice <= entryPrice) ||
      (direction === 'SHORT' && targetPrice >= entryPrice));

  const stopDirectionInvalid =
    entryPrice > 0 &&
    stopPrice > 0 &&
    ((direction === 'LONG' && stopPrice >= entryPrice) ||
      (direction === 'SHORT' && stopPrice <= entryPrice));

  return (
    <section
      aria-label="Position and Leverage Calculator"
      className={`w-full min-w-0 slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-[#2B3139] ${
        animateReveal ? 'bm-reveal-row bm-d-0' : ''
      }`}
    >
      {/* Calculator Header (Collapsible toggle + toolbar when expanded) */}
      <div className="bg-[#181D25] divide-y divide-[#2B3139]">
        <button
          type="button"
          onClick={() => setIsCollapsed((v) => !v)}
          aria-expanded={!isCollapsed}
          className={`w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#1E242E] transition-colors ${
            animateReveal ? 'bm-reveal-row bm-d-0' : ''
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Calculator className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <h2 className="text-sm font-display font-semibold text-[#EAECEF] whitespace-nowrap truncate">
              Position &amp; Leverage Calculator
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-[11px] font-mono text-[#848E9C] whitespace-nowrap truncate max-w-[200px]">
              {isCollapsed
                ? `${direction} · ${safeLeverage}x${
                    riskReward !== null ? ` · 1:${riskReward.toFixed(2)}` : ''
                  }`
                : strategyRules.ruleSourceLabel}
            </span>
            {isCollapsed ? (
              <ChevronDown className="w-4 h-4 text-[#848E9C] shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-[#848E9C] shrink-0" />
            )}
          </div>
        </button>

        {!isCollapsed && (
          <div
            className={`px-4 py-2 bg-[#14181F] grid grid-cols-[152px_1fr_76px] items-center gap-2 ${
              animateReveal ? 'bm-reveal-row bm-d-1' : ''
            }`}
          >
          {/* Direction Toggle (Fixed Left) */}
          <div className="recessed-well p-1 rounded-lg grid grid-cols-2 gap-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setDirection('LONG');
                setIsCustomEdited(true);
              }}
              className={`h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                direction === 'LONG'
                  ? 'tactile-key text-[#0ECB81]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <ArrowUp className="w-3 h-3 shrink-0" />
              <span>LONG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('SHORT');
                setIsCustomEdited(true);
              }}
              className={`h-7 px-2 rounded-md inline-flex items-center justify-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                direction === 'SHORT'
                  ? 'tactile-key text-[#F6465D]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <ArrowDown className="w-3 h-3 shrink-0" />
              <span>SHORT</span>
            </button>
          </div>

          {/* Entry Source Toggle (Fixed Center) */}
          <div className="recessed-well p-1 rounded-lg grid grid-cols-2 gap-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => handleToggleEntrySource('STRATEGY')}
              className={`h-7 px-2 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors whitespace-nowrap ${
                entrySource === 'STRATEGY'
                  ? 'tactile-key text-[#F0B90B]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Strategy Entry
            </button>
            <button
              type="button"
              onClick={() => handleToggleEntrySource('LIVE')}
              disabled={!liveMarketPrice}
              className={`h-7 px-2 rounded-md inline-flex items-center justify-center cursor-pointer transition-colors disabled:opacity-40 whitespace-nowrap ${
                entrySource === 'LIVE'
                  ? 'tactile-key text-[#F0B90B]'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              Live Price
            </button>
          </div>

          {/* Reset Button (Fixed Right — always mounted in place) */}
          <button
            type="button"
            onClick={handleResetToRules}
            disabled={!isCustomEdited}
            className={`tactile-key h-9 px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
              isCustomEdited
                ? 'text-[#EAECEF] hover:text-[#F0B90B] cursor-pointer'
                : 'text-[#5E6673] opacity-45 cursor-not-allowed'
            }`}
          >
            <RotateCcw className={`w-3 h-3 shrink-0 ${isCustomEdited ? 'text-[#F0B90B]' : 'text-[#5E6673]'}`} />
            <span>Reset</span>
          </button>
          </div>
        )}
      </div>

      {!isCollapsed && (
        <>
          {/* Inputs Grid */}
          <div className="grid grid-cols-2 text-xs">
        {/* Capital Amount */}
        <div
          className={`px-4 py-4 space-y-2.5 border-b border-r border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-2' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="calc-amount" className="text-[11px] font-medium text-[#B7BDC6]">
              Margin Capital (USDT)
            </label>
            <span className="text-[10px] font-mono text-[#848E9C]">Allocation</span>
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-[#848E9C]">
              $
            </span>
            <input
              id="calc-amount"
              type="number"
              min="0"
              step="any"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              className="w-full pl-6 pr-3 py-1.5 rounded-lg desk-input font-mono tabular-nums text-sm font-semibold"
            />
          </div>
          <div className="grid grid-cols-4 gap-1">
            {AMOUNT_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmountInput(String(preset))}
                className={`h-7 flex items-center justify-center rounded-md text-[10px] font-mono font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  amount === preset
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'bg-[#1E2329] hover:bg-[#2B3139] text-[#EAECEF]'
                }`}
              >
                ${preset >= 1000 ? `${preset / 1000}k` : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Leverage Selector */}
        <div
          className={`px-4 py-4 space-y-2.5 border-b border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-3' : ''
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="calc-leverage" className="text-[11px] font-medium text-[#B7BDC6]">
              Leverage Multiplier
            </label>
            <div className="flex items-center gap-1">
              <input
                id="calc-leverage"
                type="number"
                min={1}
                max={100}
                step={1}
                value={safeLeverage}
                onChange={(e) => {
                  const val = Math.min(100, Math.max(1, Number(e.target.value) || 1));
                  setLeverage(val);
                }}
                className="w-14 px-2 py-0.5 rounded-md desk-input font-mono tabular-nums text-xs font-bold text-right text-[#F0B90B]"
              />
              <span className="font-mono text-xs font-bold text-[#848E9C]">x</span>
            </div>
          </div>

          <input
            type="range"
            min={1}
            max={100}
            value={safeLeverage}
            onChange={(e) => setLeverage(Number(e.target.value))}
            className="w-full accent-[#F7931A] cursor-pointer h-1.5"
            aria-label="Leverage slider"
          />

          <div className="grid grid-cols-6 gap-1">
            {LEVERAGE_PRESETS.map((lev) => (
              <button
                key={lev}
                type="button"
                onClick={() => setLeverage(lev)}
                className={`h-7 flex items-center justify-center rounded-md text-[10px] font-mono font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  safeLeverage === lev
                    ? 'bg-[#F0B90B] text-[#0B0E11]'
                    : 'bg-[#1E2329] hover:bg-[#2B3139] text-[#EAECEF]'
                }`}
              >
                {lev}x
              </button>
            ))}
          </div>
        </div>

        {/* Rule-Based Price Levels */}
        <div
          className={`col-span-2 px-4 py-3.5 grid grid-cols-3 gap-3 ${
            animateReveal ? 'bm-reveal-row bm-d-4' : ''
          }`}
        >
          <div className="space-y-1.5">
            <label htmlFor="calc-entry" className="text-[11px] font-medium text-[#B7BDC6] block">
              Entry Price
            </label>
            <input
              id="calc-entry"
              type="number"
              min="0"
              step="any"
              value={entryInput}
              onChange={(e) => {
                setEntryInput(e.target.value);
                setIsCustomEdited(true);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg desk-input font-mono tabular-nums text-xs font-semibold"
            />
            <div className="text-[10px] font-mono text-[#848E9C]">
              {entrySource === 'LIVE' ? 'Live market rate' : 'Strategy trigger'}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="calc-target" className="text-[11px] font-medium text-[#B7BDC6] block">
              Target Price
            </label>
            <input
              id="calc-target"
              type="number"
              min="0"
              step="any"
              value={targetInput}
              onChange={(e) => {
                setTargetInput(e.target.value);
                setIsCustomEdited(true);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg desk-input font-mono tabular-nums text-xs font-semibold ${
                targetDirectionInvalid ? '!border-[#F0B90B] text-[#F0B90B]' : 'text-[#0ECB81]'
              }`}
            />
            <div className="text-[10px] font-mono tabular-nums text-[#0ECB81] font-medium">
              Move {rawMovePct >= 0 ? '+' : ''}
              {rawMovePct.toFixed(2)}%
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="calc-stop" className="text-[11px] font-medium text-[#B7BDC6] block">
              Stop-Loss Price
            </label>
            <input
              id="calc-stop"
              type="number"
              min="0"
              step="any"
              value={stopInput}
              onChange={(e) => {
                setStopInput(e.target.value);
                setIsCustomEdited(true);
              }}
              className={`w-full px-2.5 py-1.5 rounded-lg desk-input font-mono tabular-nums text-xs font-semibold ${
                stopDirectionInvalid ? '!border-[#F0B90B] text-[#F0B90B]' : 'text-[#F6465D]'
              }`}
            />
            <div className="text-[10px] font-mono tabular-nums text-[#F6465D] font-medium">
              Stop -{Math.max(0, rawStopLossPct).toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* Output Summary Grid */}
      <div className="grid grid-cols-2 bg-[#10141B] text-xs">
        <div
          className={`px-4 py-3.5 space-y-1 border-b border-r border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-5' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">
            Position Exposure ({safeLeverage}x)
          </div>
          <div className="text-base font-mono font-bold tabular-nums text-[#EAECEF]">
            {formatUsd(positionSizeUsd)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#848E9C]">
            {formatQty(assetQty)} {baseAsset}
          </div>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1 border-b border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-6' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">Projected Target Return</div>
          <div
            className={`text-base font-mono font-bold tabular-nums ${
              estimatedProfitUsd >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
            }`}
          >
            {estimatedProfitUsd >= 0 ? '+' : '-'}
            {formatUsd(estimatedProfitUsd)} ({leveragedTargetRoePct >= 0 ? '+' : ''}
            {leveragedTargetRoePct.toFixed(1)}%)
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#B7BDC6]">
            Final Equity: <strong className="text-[#EAECEF]">{formatUsd(finalBalanceTargetUsd)}</strong>
          </div>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1 border-r border-[#2B3139] ${
            animateReveal ? 'bm-reveal-row bm-d-7' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">Stop-Loss Risk</div>
          <div className="text-base font-mono font-bold tabular-nums text-[#F6465D]">
            -{formatUsd(cappedStopLossUsd)} (-{Math.min(100, Math.max(0, leveragedStopLossPct)).toFixed(1)}%)
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#B7BDC6]">
            Remaining: <strong className="text-[#EAECEF]">{formatUsd(remainingBalanceStopUsd)}</strong>
          </div>
        </div>

        <div
          className={`px-4 py-3.5 space-y-1 ${
            animateReveal ? 'bm-reveal-row bm-d-8' : ''
          }`}
        >
          <div className="text-[11px] font-medium text-[#848E9C]">Risk : Reward · Est. Liquidation</div>
          <div className="text-base font-mono font-bold tabular-nums text-[#EAECEF]">
            {riskReward !== null ? `1 : ${riskReward.toFixed(2)}` : '—'}
          </div>
          <div
            className={`text-[11px] font-mono tabular-nums ${
              liquidatesBeforeStop ? 'text-[#F6465D] font-semibold' : 'text-[#848E9C]'
            }`}
          >
            {liqPrice !== null ? `Est. Liq $${formatPrice(liqPrice)}` : 'Spot / 1x (No Liquidation)'}
          </div>
        </div>
      </div>

      {/* Guardrail Warning Row */}
      {(liquidatesBeforeStop || targetDirectionInvalid || stopDirectionInvalid) && (
        <div className="px-4 py-2.5 bg-[#F0B90B]/10 text-[#FCD535] text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
          <span>
            {liquidatesBeforeStop
              ? `High leverage alert: Estimated liquidation ($${formatPrice(
                  liqPrice ?? 0
                )}) triggers before your Stop-Loss ($${formatPrice(
                  stopPrice
                )}). Reduce leverage to keep your stop protected.`
              : targetDirectionInvalid
              ? `Target price sits on the opposite side of your ${direction} entry — adjust direction or price levels.`
              : `Stop-Loss sits on the winning side of your ${direction} entry — verify your stop level.`}
          </span>
        </div>
      )}
        </>
      )}
    </section>
  );
}
