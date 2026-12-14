import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Calculator,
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
}

type CalcDirection = 'LONG' | 'SHORT';
type EntrySourceMode = 'STRATEGY' | 'LIVE';

const AMOUNT_PRESETS = [100, 500, 1000, 5000] as const;
const LEVERAGE_PRESETS = [1, 3, 5, 10, 20, 50] as const;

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

  // Resolve exact Strategy Rules for Entry, Target, Stop-Loss, and Direction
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
    else if (alertState?.decisionLabel === 'SHORT') direction = 'SHORT';
    else if (alertState?.decisionLabel === 'LONG') direction = 'LONG';

    const entry =
      analysis.potentialEntry ??
      analysis.fibonacci?.fib2361 ??
      currentPrice ??
      analysis.currentPrice;

    let target =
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

    const stop =
      analysis.suggestedStopLoss ??
      (direction === 'LONG' ? entry * 0.98 : entry * 1.02);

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
      ruleSourceLabel:
        isRiskyShort || isRiskyLong
          ? 'Counter Setup Rules'
          : activeRecord?.status === 'TRACKING'
          ? 'Locked Strategy Rules'
          : 'Main Strategy Rules',
    };
  }, [analysis, alertState, activeRecord, currentPrice]);

  const [amountInput, setAmountInput] = useState<string>('1000');
  const [leverage, setLeverage] = useState<number>(10);
  const [entrySource, setEntrySource] = useState<EntrySourceMode>('STRATEGY');
  const [direction, setDirection] = useState<CalcDirection>('LONG');
  const [entryInput, setEntryInput] = useState<string>('');
  const [targetInput, setTargetInput] = useState<string>('');
  const [stopInput, setStopInput] = useState<string>('');
  const [isCustomEdited, setIsCustomEdited] = useState<boolean>(false);

  const scopeKey = `${symbol}:${analysis?.timeframe ?? '15m'}:${strategyRules?.direction ?? 'NONE'}:${
    strategyRules ? strategyRules.entry.toFixed(6) : '0'
  }:${strategyRules ? strategyRules.target.toFixed(6) : '0'}:${
    strategyRules ? strategyRules.stop.toFixed(6) : '0'
  }`;

  // Sync automatically whenever symbol, timeframe, or active strategy rules change (unless user made custom edits in current scope)
  useEffect(() => {
    if (!strategyRules) return;
    setDirection(strategyRules.direction);
    const activeEntry =
      entrySource === 'LIVE' && currentPrice && currentPrice > 0
        ? currentPrice
        : strategyRules.entry;
    setEntryInput(formatPrice(activeEntry));
    setTargetInput(formatPrice(strategyRules.target));
    setStopInput(formatPrice(strategyRules.stop));
    setIsCustomEdited(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopeKey]);

  const handleToggleEntrySource = (mode: EntrySourceMode) => {
    setEntrySource(mode);
    setIsCustomEdited(false);
    if (!strategyRules) return;
    if (mode === 'LIVE' && currentPrice && currentPrice > 0) {
      setEntryInput(formatPrice(currentPrice));
    } else {
      setEntryInput(formatPrice(strategyRules.entry));
    }
    setTargetInput(formatPrice(strategyRules.target));
    setStopInput(formatPrice(strategyRules.stop));
    setDirection(strategyRules.direction);
  };

  const handleResetToRules = () => {
    if (!strategyRules) return;
    setEntrySource('STRATEGY');
    setDirection(strategyRules.direction);
    setEntryInput(formatPrice(strategyRules.entry));
    setTargetInput(formatPrice(strategyRules.target));
    setStopInput(formatPrice(strategyRules.stop));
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
      className="slab-surface rounded-xl overflow-hidden flex flex-col divide-y divide-slate-200/80"
    >
      {/* Calculator Header */}
      <div className="px-4 sm:px-5 py-3 bg-slate-50/75 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <Calculator className="w-4 h-4 text-sky-600 shrink-0" />
          <h2 className="text-xs sm:text-sm font-display font-semibold text-slate-950">
            Position &amp; Leverage Calculator
          </h2>
          <span aria-hidden="true" className="text-slate-300 hidden sm:inline">·</span>
          <span className="text-[11px] font-mono text-slate-500 hidden sm:inline">
            {strategyRules.ruleSourceLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Direction Toggle */}
          <div className="recessed-well p-1 rounded-lg inline-flex items-center gap-0.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={() => {
                setDirection('LONG');
                setIsCustomEdited(true);
              }}
              className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                direction === 'LONG'
                  ? 'tactile-key text-emerald-700'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ArrowUp className="w-3 h-3" />
              <span>LONG</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setDirection('SHORT');
                setIsCustomEdited(true);
              }}
              className={`h-7 px-2.5 rounded-md inline-flex items-center gap-1 cursor-pointer transition-all whitespace-nowrap ${
                direction === 'SHORT'
                  ? 'tactile-key text-rose-700'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ArrowDown className="w-3 h-3" />
              <span>SHORT</span>
            </button>
          </div>

          {/* Entry Source Toggle */}
          <div className="recessed-well p-1 rounded-lg inline-flex items-center gap-0.5 text-[11px] font-medium">
            <button
              type="button"
              onClick={() => handleToggleEntrySource('STRATEGY')}
              className={`h-7 px-2.5 rounded-md cursor-pointer transition-all whitespace-nowrap ${
                entrySource === 'STRATEGY'
                  ? 'tactile-key text-sky-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Strategy Entry
            </button>
            <button
              type="button"
              onClick={() => handleToggleEntrySource('LIVE')}
              disabled={!currentPrice || currentPrice <= 0}
              className={`h-7 px-2.5 rounded-md cursor-pointer transition-all disabled:opacity-40 whitespace-nowrap ${
                entrySource === 'LIVE'
                  ? 'tactile-key text-sky-700 font-semibold'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              Live Price
            </button>
          </div>

          {isCustomEdited && (
            <button
              type="button"
              onClick={handleResetToRules}
              className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-slate-700 hover:text-slate-950 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inputs Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 text-xs">
        {/* Capital Amount */}
        <div className="lg:col-span-3 px-4 sm:px-5 py-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="calc-amount" className="text-[11px] font-medium text-slate-600">
              Margin Capital (USDT)
            </label>
            <span className="text-[10px] font-mono text-slate-400">Allocation</span>
          </div>
          <div className="relative">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400">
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
                className={`py-1 rounded-md text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                  Number(amountInput) === preset
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                ${preset >= 1000 ? `${preset / 1000}k` : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Leverage Selector */}
        <div className="lg:col-span-3 px-4 sm:px-5 py-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="calc-leverage" className="text-[11px] font-medium text-slate-600">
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
                className="w-14 px-2 py-0.5 rounded-md desk-input font-mono tabular-nums text-xs font-bold text-right text-sky-700"
              />
              <span className="font-mono text-xs font-bold text-slate-500">x</span>
            </div>
          </div>

          <input
            type="range"
            min={1}
            max={100}
            value={safeLeverage}
            onChange={(e) => setLeverage(Number(e.target.value))}
            className="w-full accent-sky-600 cursor-pointer h-1.5"
            aria-label="Leverage slider"
          />

          <div className="grid grid-cols-6 gap-1">
            {LEVERAGE_PRESETS.map((lev) => (
              <button
                key={lev}
                type="button"
                onClick={() => setLeverage(lev)}
                className={`py-1 rounded-md text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
                  safeLeverage === lev
                    ? 'bg-sky-700 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                }`}
              >
                {lev}x
              </button>
            ))}
          </div>
        </div>

        {/* Rule-Based Price Levels */}
        <div className="lg:col-span-6 px-4 sm:px-5 py-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="calc-entry" className="text-[11px] font-medium text-slate-600 block">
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
            <div className="text-[10px] font-mono text-slate-500">
              {entrySource === 'LIVE' ? 'Live market rate' : 'Strategy trigger'}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="calc-target" className="text-[11px] font-medium text-slate-600 block">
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
                targetDirectionInvalid ? 'border-amber-400 text-amber-800' : 'text-emerald-700'
              }`}
            />
            <div className="text-[10px] font-mono tabular-nums text-emerald-700 font-medium">
              Move {rawMovePct >= 0 ? '+' : ''}
              {rawMovePct.toFixed(2)}%
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="calc-stop" className="text-[11px] font-medium text-slate-600 block">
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
                stopDirectionInvalid ? 'border-amber-400 text-amber-800' : 'text-rose-700'
              }`}
            />
            <div className="text-[10px] font-mono tabular-nums text-rose-700 font-medium">
              Stop -{Math.max(0, rawStopLossPct).toFixed(2)}%
            </div>
          </div>
        </div>
      </div>

      {/* Output Summary Grid */}
      <div className="grid grid-cols-2 xl:grid-cols-4 bg-slate-50/55 text-xs">
        <div className="px-4 sm:px-5 py-3.5 space-y-1 border-b border-r border-slate-200/80 xl:border-b-0">
          <div className="text-[11px] font-medium text-slate-500">
            Position Exposure ({safeLeverage}x)
          </div>
          <div className="text-base font-mono font-bold tabular-nums text-slate-950">
            {formatUsd(positionSizeUsd)}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-500">
            {formatQty(assetQty)} {baseAsset}
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 space-y-1 border-b border-slate-200/80 xl:border-b-0 xl:border-r">
          <div className="text-[11px] font-medium text-slate-500">Projected Target Return</div>
          <div
            className={`text-base font-mono font-bold tabular-nums ${
              estimatedProfitUsd >= 0 ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {estimatedProfitUsd >= 0 ? '+' : '-'}
            {formatUsd(estimatedProfitUsd)} ({leveragedTargetRoePct >= 0 ? '+' : ''}
            {leveragedTargetRoePct.toFixed(1)}%)
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-600">
            Final Equity: <strong className="text-slate-950">{formatUsd(finalBalanceTargetUsd)}</strong>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 space-y-1 border-r border-slate-200/80">
          <div className="text-[11px] font-medium text-slate-500">Stop-Loss Risk</div>
          <div className="text-base font-mono font-bold tabular-nums text-rose-700">
            -{formatUsd(cappedStopLossUsd)} (-{Math.min(100, Math.max(0, leveragedStopLossPct)).toFixed(1)}%)
          </div>
          <div className="text-[11px] font-mono tabular-nums text-slate-600">
            Remaining: <strong className="text-slate-950">{formatUsd(remainingBalanceStopUsd)}</strong>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3.5 space-y-1">
          <div className="text-[11px] font-medium text-slate-500">Risk : Reward · Est. Liquidation</div>
          <div className="text-base font-mono font-bold tabular-nums text-slate-950">
            {riskReward !== null ? `1 : ${riskReward.toFixed(2)}` : '—'}
          </div>
          <div
            className={`text-[11px] font-mono tabular-nums ${
              liquidatesBeforeStop ? 'text-rose-700 font-semibold' : 'text-slate-500'
            }`}
          >
            {liqPrice !== null ? `Est. Liq $${formatPrice(liqPrice)}` : 'Spot / 1x (No Liquidation)'}
          </div>
        </div>
      </div>

      {/* Guardrail Warning Row */}
      {(liquidatesBeforeStop || targetDirectionInvalid || stopDirectionInvalid) && (
        <div className="px-4 sm:px-5 py-2.5 bg-amber-50/85 text-amber-950 text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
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
    </section>
  );
}
