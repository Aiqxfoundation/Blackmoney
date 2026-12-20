import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Gem,
  Gift,
  Hash,
  KeyRound,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Pickaxe,
  RefreshCw,
  Rocket,
  ShieldCheck,
  Sparkles,
  User,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  HARDCODED_ADVANCE_REFERRAL_GEM_REWARD,
  type PublicAuthUser,
  type UserProfileResponse,
} from '../services/AuthService';
import { formatTimestampUTC } from '../utils/formatters';
import { formatCleanError } from '../utils/errorMessage';
import { NoticeBanner } from './NoticeBanner';

export type ProfileTab = 'TASKS' | 'TEAM' | 'REWARDS';
type MenuSectionTab = 'DETAILS' | ProfileTab;

interface ProfilePageProps {
  user: PublicAuthUser;
  profileData: UserProfileResponse | null;
  loading: boolean;
  error: string | null;
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
  onRefresh: () => void;
  onDailyCheckin: () => Promise<void>;
  onClaimTask: (taskId: 'whatsapp' | 'invite_3') => Promise<void>;
  onStartMining: () => Promise<void>;
  onClaimMining: () => Promise<number>;
  onOpenGetPremium: () => void;
  onSignOut: () => void;
}

const WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbCM726LY6dEXt2MnC1F';
type TradeChartMode = 'CANDLES' | 'LINE';
type CandleIntervalKey = '1S' | '3S' | '5S';

const CANDLE_INTERVAL_MS: Record<CandleIntervalKey, number> = {
  '1S': 1100,
  '3S': 2400,
  '5S': 4000,
};

interface TradeCandle {
  open: number;
  high: number;
  low: number;
  close: number;
  vol: number;
  bull: boolean;
  ts: number;
}

function createNextPumpCandle(
  prevClose: number,
  stepGainBase: number,
  stepIdx: number,
  nowTs: number,
  liveIntensity: number
): TradeCandle {
  const safeBase = Math.max(0.015, stepGainBase);
  // Strictly positive pump-only gain (zero selling pressure, zero pullbacks)
  const wave = 0.72 + (Math.sin(stepIdx * 0.55) * 0.5 + 0.5) * 0.65;
  const burst = Math.random() < 0.22 ? 1.45 + Math.random() * 0.65 : 1;
  const gain = safeBase * (0.45 + Math.random() * 0.75) * wave * burst * liveIntensity;

  const open = prevClose;
  const close = open + gain;
  // Zero downward sell wick (low === open); only a subtle upward pump wick
  const wickTop = gain * (0.12 + Math.random() * 0.26);
  const high = close + wickTop;
  const low = open;
  const vol = Math.min(1, 0.34 + (gain / Math.max(0.01, safeBase * 1.6)) * 0.52);

  return {
    open,
    high,
    low,
    close,
    vol,
    bull: true,
    ts: nowTs,
  };
}

function seedPumpCandles(
  count: number,
  anchorRate: number,
  intervalMs: number,
  liveIntensity: number
): TradeCandle[] {
  const stepGainBase = Math.max(0.03, anchorRate * 0.085);
  const now = Date.now();
  const list: TradeCandle[] = [];
  // Start visibly low at 0.000 and climb steadily upward
  let cursor = 0;

  for (let i = 0; i < count; i++) {
    const candle = createNextPumpCandle(
      cursor,
      stepGainBase,
      i,
      now - (count - 1 - i) * intervalMs,
      liveIntensity
    );
    list.push(candle);
    cursor = candle.close;
  }
  return list;
}

function computeMovingAvg(candles: TradeCandle[], index: number, period: number): number {
  const start = Math.max(0, index - period + 1);
  let sum = 0;
  let n = 0;
  for (let i = start; i <= index; i++) {
    sum += candles[i].close;
    n++;
  }
  return n > 0 ? sum / n : candles[index]?.close ?? 0;
}

function formatStopwatchParts(ms: number): { hhmmss: string; centis: string } {
  const clamped = Math.max(0, Math.floor(ms));
  const totalSec = Math.floor(clamped / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const centis = Math.floor((clamped % 1000) / 10);
  return {
    hhmmss: `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`,
    centis: String(centis).padStart(2, '0'),
  };
}

export function ProfilePage({
  user,
  profileData,
  loading,
  error,
  activeTab,
  onTabChange,
  onRefresh,
  onDailyCheckin,
  onClaimTask,
  onStartMining,
  onClaimMining,
  onOpenGetPremium,
  onSignOut,
}: ProfilePageProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuSection, setMenuSection] = useState<MenuSectionTab>('DETAILS');
  const [nowTick, setNowTick] = useState(() => Date.now());
  const clockOffsetRef = useRef(0);
  const watchHmsRef = useRef<HTMLSpanElement | null>(null);
  const watchCentisRef = useRef<HTMLSpanElement | null>(null);
  const liveGemsTextRef = useRef<HTMLSpanElement | null>(null);
  const progressPctRef = useRef<HTMLSpanElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [chartMode, setChartMode] = useState<TradeChartMode>('CANDLES');
  const [candleInterval, setCandleInterval] = useState<CandleIntervalKey>('1S');
  const tradeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const ohlcLineRef = useRef<HTMLDivElement | null>(null);
  const maReadoutRef = useRef<HTMLDivElement | null>(null);

  const profile = profileData?.profile ?? null;
  const mining = profile?.mining ?? null;
  const invitedTeam = profileData?.invitedTeam ?? [];
  const rewardLedger = (profileData?.rewardLedger ?? []).filter(
    (entry) => entry.asset === 'GEM'
  );

  // Sync client display clock offset with server timestamp whenever profile refreshes
  useEffect(() => {
    if (mining && typeof mining.serverNow === 'number') {
      clockOffsetRef.current = mining.serverNow - Date.now();
      setNowTick(mining.serverNow);
    }
  }, [mining?.serverNow, mining?.status, mining?.startedAt, mining?.claimedGems]);

  // Lag-free smooth ticker: updates digits directly via DOM refs in rAF with zero full-component re-renders.
  // React state only re-renders when a whole Gem unlocks or the 24h cycle finishes.
  useEffect(() => {
    if (!mining || mining.status !== 'ACTIVE' || mining.startedAt === null || mining.endsAt === null) {
      return;
    }
    const { startedAt, endsAt, ratePerHour, claimedGems, cycleDurationMs: dur } = mining;
    const duration = Math.max(1, dur || endsAt - startedAt);
    let lastClaimable = Math.max(
      0,
      Math.floor(((Math.min(Date.now() + clockOffsetRef.current, endsAt) - startedAt) / 3600000) * ratePerHour + 1e-9) -
        claimedGems
    );
    let rafId = 0;
    let lastPaintTs = 0;
    let stopped = false;

    const frame = (frameTs: number) => {
      if (stopped) return;
      const now = Date.now() + clockOffsetRef.current;
      if (now >= endsAt) {
        setNowTick(now);
        return;
      }

      if (frameTs - lastPaintTs >= 33) {
        lastPaintTs = frameTs;
        const remaining = Math.max(0, endsAt - now);
        const parts = formatStopwatchParts(remaining);
        if (watchHmsRef.current) watchHmsRef.current.textContent = parts.hhmmss;
        if (watchCentisRef.current) watchCentisRef.current.textContent = `.${parts.centis}`;

        const elapsed = Math.max(0, Math.min(now, endsAt) - startedAt);
        const accrued = (elapsed / 3600000) * ratePerHour;
        const unclaimed = Math.max(0, accrued - claimedGems);
        if (liveGemsTextRef.current) liveGemsTextRef.current.textContent = unclaimed.toFixed(6);

        const pct = Math.min(100, Math.max(0, (elapsed / duration) * 100));
        if (progressPctRef.current) progressPctRef.current.textContent = `${pct.toFixed(1)}%`;
        if (progressBarRef.current) progressBarRef.current.style.width = `${pct}%`;

        const nextClaimable = Math.max(0, Math.floor(accrued + 1e-9) - claimedGems);
        if (nextClaimable !== lastClaimable) {
          lastClaimable = nextClaimable;
          setNowTick(now);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [mining?.status, mining?.startedAt, mining?.endsAt, mining?.ratePerHour, mining?.claimedGems, mining?.cycleDurationMs]);

  const referralCode = profile?.referralCode || user.referralCode || '';
  const referralLink = useMemo(() => {
    if (!referralCode) return '';
    if (typeof window === 'undefined') return `?ref=${referralCode}`;
    return `${window.location.origin}/?ref=${encodeURIComponent(referralCode)}`;
  }, [referralCode]);

  useEffect(() => {
    if (!copiedType) return;
    const t = window.setTimeout(() => setCopiedType(null), 1800);
    return () => window.clearTimeout(t);
  }, [copiedType]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const handleCopy = async (text: string, type: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
    } catch {
      setFeedback({ kind: 'error', text: 'Clipboard permission denied.' });
    }
  };

  const runAction = async (
    actionKey: string,
    fn: () => Promise<void>,
    successMsg?: string
  ) => {
    setBusyAction(actionKey);
    setFeedback(null);
    try {
      await fn();
      if (successMsg) {
        setFeedback({ kind: 'success', text: successMsg });
      }
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: formatCleanError(err, 'Unable to complete action.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const openMenuAt = (section: MenuSectionTab) => {
    if (section !== 'DETAILS') {
      onTabChange(section);
    }
    setMenuSection(section);
    setMenuOpen(true);
  };

  const handleMenuSectionSelect = (section: MenuSectionTab) => {
    setMenuSection(section);
    if (section !== 'DETAILS') {
      onTabChange(section);
    }
  };

  const currentGems = profile?.gems ?? user.gems ?? 0;
  const isAdvance = Boolean(user.premiumActive || user.isAdmin);
  const inviteProgress = profile?.tasks.inviteThree.progress ?? invitedTeam.length;
  const inviteTarget = profile?.tasks.inviteThree.target ?? 3;
  const invitePercent = Math.min(100, Math.round((inviteProgress / inviteTarget) * 100));

  const tierLabel = user.isAdmin
    ? 'Admin'
    : isAdvance
      ? 'Advance'
      : 'Free';

  const lockedPairs = user.dailyLockedPairs ?? [];
  const completedTasksCount =
    (profile?.tasks.followWhatsapp.claimed ? 1 : 0) +
    (profile?.tasks.inviteThree.claimed ? 1 : 0);

  // Derive live mobile mining metrics from server-synced session
  const baseRate = mining?.baseRatePerHour ?? (isAdvance ? 2 : 1);
  const teamBoost = mining?.teamBonusPerHour ?? Math.min(2, Math.round(invitedTeam.length * 0.2 * 100) / 100);
  const teamBonusCap = mining?.teamBonusCap ?? 2;
  const teamBonusPerUser = mining?.teamBonusPerUser ?? 0.2;
  const cycleDurationMs = mining?.cycleDurationMs ?? 24 * 60 * 60 * 1000;
  const displayRate = mining?.ratePerHour ?? Math.round((baseRate + teamBoost) * 100) / 100;
  const cycleTargetGems = mining?.cycleTotalGems ?? Math.round(displayRate * 24 * 100) / 100;
  const totalMinedLifetime = mining?.totalMinedGems ?? 0;
  const sessionsCompleted = mining?.sessionsCompleted ?? 0;

  let liveStatus: 'IDLE' | 'ACTIVE' | 'COMPLETED' = mining?.status ?? 'IDLE';
  let elapsedMs = 0;
  let remainingMs = cycleDurationMs;
  let liveAccruedSession = 0;
  let liveClaimable = 0;
  let claimedThisCycle = mining?.claimedGems ?? 0;

  if (mining && mining.startedAt !== null && mining.endsAt !== null && mining.status !== 'IDLE') {
    const duration = Math.max(1, mining.endsAt - mining.startedAt);
    const effectiveNow = Math.max(mining.startedAt, Math.min(nowTick, mining.endsAt));
    elapsedMs = effectiveNow - mining.startedAt;
    remainingMs = Math.max(0, mining.endsAt - nowTick);
    liveAccruedSession = (elapsedMs / 3600000) * mining.ratePerHour;
    liveClaimable = Math.max(0, Math.floor(liveAccruedSession + 1e-9) - claimedThisCycle);
    if (nowTick >= mining.endsAt || mining.status === 'COMPLETED') {
      liveStatus = 'COMPLETED';
      elapsedMs = duration;
      remainingMs = 0;
    }
  }

  const unclaimedFloat = Math.max(0, liveAccruedSession - claimedThisCycle);
  const progressPct =
    liveStatus === 'IDLE'
      ? 0
      : Math.min(100, Math.max(0, (elapsedMs / Math.max(1, cycleDurationMs)) * 100));

  const handleMineCoreAction = () => {
    if (busyAction === 'mining-start' || busyAction === 'mining-claim') return;
    if (liveStatus === 'IDLE') {
      void runAction('mining-start', onStartMining, '24h mining cycle started.');
    } else if (liveStatus === 'COMPLETED' || liveClaimable >= 1) {
      void runAction('mining-claim', async () => {
        const awarded = await onClaimMining();
        setFeedback({
          kind: 'success',
          text:
            awarded > 0
              ? `+${awarded} ${awarded === 1 ? 'Gem' : 'Gems'} claimed to your vault.`
              : 'Mining cycle completed. Ready to start a new cycle.',
        });
      });
    }
  };

  const miningBusy = busyAction === 'mining-start' || busyAction === 'mining-claim';
  const canClaimNow = liveStatus === 'COMPLETED' || (liveStatus === 'ACTIVE' && liveClaimable >= 1);

  // DPR-scaled smooth pumps-only green candle feed starting from low with live points bar (zero selling pressure)
  useEffect(() => {
    const canvas = tradeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const maxCandles = 26;
    const intervalMs = CANDLE_INTERVAL_MS[candleInterval];
    const safeAnchor = Math.max(0.2, displayRate);
    const stepGainBase = Math.max(0.03, safeAnchor * 0.085);
    const isActive = liveStatus === 'ACTIVE';
    const isComplete = liveStatus === 'COMPLETED';
    const liveIntensity = isActive ? 1.15 : isComplete ? 0.9 : 0.72;
    const padLeft = 8;
    const padRight = 62;
    const padTop = 26;
    const padBottom = 22;

    // Seed a calm low starting climb so the very first frame shows a clean rising staircase from low
    const initialCount = Math.min(maxCandles, isComplete ? 22 : isActive ? 12 : 10);
    const candles = seedPumpCandles(initialCount, safeAnchor, intervalMs, liveIntensity);
    let stepIdx = initialCount;
    let activeTarget = createNextPumpCandle(
      candles[candles.length - 1].close,
      stepGainBase,
      stepIdx++,
      Date.now(),
      liveIntensity
    );
    // Start active developing candle cleanly from its exact open
    candles.push({
      open: activeTarget.open,
      high: activeTarget.open,
      low: activeTarget.open,
      close: activeTarget.open,
      vol: 0.16,
      bull: true,
      ts: activeTarget.ts,
    });

    let width = 0;
    let height = 0;
    let lastCloseTs = performance.now();
    let lastReadoutTs = 0;
    let smoothMin = 0;
    let smoothMax = Math.max(0.6, activeTarget.high * 1.25);
    let rafId = 0;
    let stopped = false;

    const updateReadouts = () => {
      const last = candles[candles.length - 1];
      if (!last) return;
      const fmt = (n: number) => n.toFixed(2);
      if (ohlcLineRef.current) {
        ohlcLineRef.current.textContent = `O ${fmt(last.open)}  H ${fmt(last.high)}  L ${fmt(last.low)}  C ${fmt(last.close)}`;
        ohlcLineRef.current.style.color = isComplete ? '#F0B90B' : '#0ECB81';
      }
      if (maReadoutRef.current) {
        const idx = candles.length - 1;
        const ma7 = computeMovingAvg(candles, idx, 7);
        maReadoutRef.current.textContent = `MA(7): ${fmt(ma7)}`;
      }
    };

    const resizeCanvas = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(240, Math.round(rect.width || 420));
      height = Math.max(180, Math.round(rect.height || 236));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawChart = (progress: number, pulse: number) => {
      const plotW = Math.max(40, width - padLeft - padRight);
      const plotH = Math.max(40, height - padTop - padBottom);
      const plotBottom = padTop + plotH;

      // Smoothly pan camera upward keeping low floor visible so the climb always rises from bottom-left
      let targetMin = Infinity;
      let targetMax = -Infinity;
      for (let i = 0; i < candles.length; i++) {
        if (candles[i].low < targetMin) targetMin = candles[i].low;
        if (candles[i].high > targetMax) targetMax = candles[i].high;
      }
      const span = Math.max(stepGainBase * 5, targetMax - targetMin);
      const nextMin = Math.max(0, targetMin - span * 0.08);
      const nextMax = targetMax + span * 0.22;
      smoothMin += (nextMin - smoothMin) * 0.1;
      smoothMax += (nextMax - smoothMax) * 0.1;
      const viewMin = smoothMin;
      const viewMax = Math.max(viewMin + 0.05, smoothMax);

      const valToY = (v: number) =>
        padTop + plotH - ((v - viewMin) / Math.max(0.0001, viewMax - viewMin)) * plotH;

      ctx.fillStyle = '#0B0E11';
      ctx.fillRect(0, 0, width, height);

      // Horizontal dashed scale grid + right-axis point levels
      ctx.font = '10px "Inter", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const gridLevels = 4;
      for (let g = 0; g <= gridLevels; g++) {
        const val = viewMin + ((viewMax - viewMin) * g) / gridLevels;
        const y = Math.round(valToY(val)) + 0.5;
        ctx.strokeStyle = g === 0 ? '#232830' : '#161B23';
        ctx.lineWidth = 1;
        ctx.setLineDash(g === 0 ? [] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = '#5E6673';
        ctx.fillText(val.toFixed(2), padLeft + plotW + 6, y);
      }

      // Reserve clean space on the right of the live figure bar for the floating points bar
      const rightReserve = 52;
      const chartUsableW = Math.max(60, plotW - rightReserve);
      const slotW = chartUsableW / maxCandles;
      const bodyW = Math.max(4, Math.min(11, slotW * 0.6));
      const volMaxH = plotH * 0.16;

      // Smooth continuous scroll left once buffer fills maxCandles
      const scrollShift = candles.length >= maxCandles ? progress * slotW : 0;
      const baseOffsetX =
        padLeft + (candles.length < maxCandles ? 2 : chartUsableW - candles.length * slotW - scrollShift);

      // Vertical time-axis dividers
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let i = 3; i < candles.length; i += 6) {
        const cx = Math.round(baseOffsetX + (i + 0.5) * slotW) + 0.5;
        if (cx < padLeft + 16 || cx > padLeft + plotW - 18) continue;
        ctx.strokeStyle = '#141921';
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(cx, padTop);
        ctx.lineTo(cx, plotBottom);
        ctx.stroke();

        const dt = new Date(candles[i].ts);
        const label = `${String(dt.getMinutes()).padStart(2, '0')}:${String(dt.getSeconds()).padStart(2, '0')}`;
        ctx.fillStyle = '#5E6673';
        ctx.fillText(label, cx, plotBottom + 6);
      }

      // Right axis divider
      ctx.strokeStyle = '#1E2329';
      ctx.beginPath();
      ctx.moveTo(padLeft + plotW + 0.5, padTop);
      ctx.lineTo(padLeft + plotW + 0.5, plotBottom);
      ctx.stroke();

      const primaryCol = isComplete ? '#F0B90B' : '#0ECB81';
      const alphaMul = isActive ? 1 : isComplete ? 0.96 : 0.78;

      ctx.save();
      ctx.beginPath();
      ctx.rect(padLeft, padTop - 4, plotW, plotH + 6);
      ctx.clip();

      // Strictly green bullish volume bars along bottom
      for (let i = 0; i < candles.length; i++) {
        const cd = candles[i];
        const cx = baseOffsetX + (i + 0.5) * slotW;
        if (cx < padLeft - slotW) continue;
        const vh = Math.max(2, cd.vol * volMaxH);
        ctx.fillStyle = isComplete
          ? `rgba(240, 185, 11, ${(0.22 * alphaMul).toFixed(3)})`
          : `rgba(14, 203, 129, ${(0.24 * alphaMul).toFixed(3)})`;
        ctx.fillRect(cx - bodyW * 0.5, plotBottom - vh, bodyW, vh);
      }

      if (chartMode === 'LINE') {
        const areaGrad = ctx.createLinearGradient(0, padTop, 0, plotBottom);
        areaGrad.addColorStop(
          0,
          isComplete ? 'rgba(240, 185, 11, 0.28)' : 'rgba(14, 203, 129, 0.28)'
        );
        areaGrad.addColorStop(1, 'rgba(11, 14, 17, 0)');

        const firstVisibleX = Math.max(padLeft, baseOffsetX + 0.5 * slotW);
        ctx.beginPath();
        for (let i = 0; i < candles.length; i++) {
          const cx = baseOffsetX + (i + 0.5) * slotW;
          const cy = valToY(candles[i].close);
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        const lastX = baseOffsetX + (candles.length - 0.5) * slotW;
        ctx.lineTo(lastX, plotBottom);
        ctx.lineTo(firstVisibleX, plotBottom);
        ctx.closePath();
        ctx.fillStyle = areaGrad;
        ctx.fill();

        ctx.strokeStyle = primaryCol;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let i = 0; i < candles.length; i++) {
          const cx = baseOffsetX + (i + 0.5) * slotW;
          const cy = valToY(candles[i].close);
          if (i === 0) ctx.moveTo(cx, cy);
          else ctx.lineTo(cx, cy);
        }
        ctx.stroke();

        // Smooth tip beacon
        const lastY = valToY(candles[candles.length - 1].close);
        ctx.beginPath();
        ctx.arc(lastX, lastY, 4 + pulse * 5, 0, Math.PI * 2);
        ctx.fillStyle = isComplete
          ? `rgba(240, 185, 11, ${(0.3 * (1 - pulse)).toFixed(3)})`
          : `rgba(14, 203, 129, ${(0.34 * (1 - pulse)).toFixed(3)})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(lastX, lastY, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#A7F3D0';
        ctx.fill();
      } else {
        // Pure pumps-only bullish candles (zero red, zero downward wicks)
        for (let i = 0; i < candles.length; i++) {
          const cd = candles[i];
          const isLast = i === candles.length - 1;
          const cx = baseOffsetX + (i + 0.5) * slotW;
          if (cx < padLeft - slotW) continue;

          const highY = valToY(cd.high);
          const openY = valToY(cd.open);
          const closeY = valToY(cd.close);
          const topY = Math.min(openY, closeY);
          const bh = Math.max(2.5, Math.abs(openY - closeY));

          ctx.globalAlpha = alphaMul;
          // Upward pump wick only
          ctx.strokeStyle = isLast && isActive ? '#34D399' : primaryCol;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(Math.round(cx) + 0.5, highY);
          ctx.lineTo(Math.round(cx) + 0.5, openY);
          ctx.stroke();

          // Solid rising green figure bar
          ctx.fillStyle = isLast && isActive ? '#22E595' : primaryCol;
          ctx.fillRect(cx - bodyW * 0.5, topY, bodyW, bh);

          // Soft pulsing halo around the live developing figure bar
          if (isLast && isActive) {
            ctx.globalAlpha = 0.25 + 0.45 * (1 - pulse);
            ctx.strokeStyle = '#34D399';
            ctx.lineWidth = 1;
            ctx.strokeRect(cx - bodyW * 0.5 - 1.5, topY - 1.5, bodyW + 3, bh + 3);
          }
          ctx.globalAlpha = 1;
        }
      }

      // Smooth MA(7) gold trend line trailing beneath the green climb
      ctx.strokeStyle = 'rgba(240, 185, 11, 0.85)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      for (let i = 0; i < candles.length; i++) {
        const cx = baseOffsetX + (i + 0.5) * slotW;
        const cy = valToY(computeMovingAvg(candles, i, 7));
        if (i === 0) ctx.moveTo(cx, cy);
        else ctx.lineTo(cx, cy);
      }
      ctx.stroke();

      ctx.restore();

      // Active rising figure bar coordinates + Live Points Bar RIGHT BESIDE the figure bar
      const last = candles[candles.length - 1];
      const lastCx = baseOffsetX + (candles.length - 0.5) * slotW;
      const tipY = Math.max(padTop + 10, Math.min(plotBottom - 10, valToY(last.close)));
      const gainPts = Math.max(0, last.close - last.open);

      // Horizontal dashed green reference line to right axis
      ctx.strokeStyle = isComplete ? 'rgba(240, 185, 11, 0.72)' : 'rgba(14, 203, 129, 0.78)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(lastCx + bodyW * 0.5, Math.round(tipY) + 0.5);
      ctx.lineTo(padLeft + plotW, Math.round(tipY) + 0.5);
      ctx.stroke();
      ctx.setLineDash([]);

      // Live Points Bar right beside the climbing figure bar (exact side-by-side live points readout!)
      const pillW = 48;
      const pillH = 18;
      const pillX = Math.min(padLeft + plotW - pillW - 3, lastCx + bodyW * 0.5 + 5);
      const pillY = Math.max(padTop + 2, Math.min(plotBottom - pillH - 2, tipY - pillH * 0.5));
      ctx.fillStyle = isComplete ? 'rgba(240, 185, 11, 0.16)' : 'rgba(14, 203, 129, 0.18)';
      ctx.fillRect(pillX, pillY, pillW, pillH);
      // Small growing green fill strip along bottom of the points bar
      ctx.fillStyle = primaryCol;
      ctx.fillRect(pillX, pillY + pillH - 2, pillW * Math.max(0.12, progress), 2);
      ctx.strokeStyle = isComplete ? 'rgba(240, 185, 11, 0.65)' : 'rgba(14, 203, 129, 0.68)';
      ctx.lineWidth = 1;
      ctx.strokeRect(pillX + 0.5, pillY + 0.5, pillW - 1, pillH - 1);

      ctx.fillStyle = isComplete ? '#FCD535' : '#4ADE80';
      ctx.font = 'bold 9.5px "Inter", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${gainPts.toFixed(2)}`, pillX + pillW * 0.5, pillY + pillH * 0.46);

      // Right-axis live total points badge
      ctx.fillStyle = primaryCol;
      ctx.fillRect(padLeft + plotW + 1, tipY - 8.5, padRight - 3, 17);
      ctx.fillStyle = '#0B0E11';
      ctx.font = 'bold 10px "Inter", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(last.close.toFixed(2), padLeft + plotW + 5, tipY);
    };

    resizeCanvas();
    updateReadouts();
    drawChart(0.25, 0);

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            resizeCanvas();
            drawChart(0.25, 0);
          })
        : null;
    resizeObserver?.observe(canvas);

    if (!prefersReducedMotion) {
      const tick = (ts: number) => {
        if (stopped) return;

        const rawProgress = Math.min(1, Math.max(0, (ts - lastCloseTs) / intervalMs));
        // Smooth ease-out climb so every green candle grows fluidly upward with zero stutter
        const eased = 1 - Math.pow(1 - rawProgress, 1.55);

        const active = candles[candles.length - 1];
        if (active) {
          const nextClose = activeTarget.open + (activeTarget.close - activeTarget.open) * eased;
          const nextHigh = activeTarget.open + (activeTarget.high - activeTarget.open) * Math.min(1, eased * 1.05);
          active.close = Math.max(active.open, nextClose);
          active.high = Math.max(active.close, nextHigh);
          active.low = active.open;
          active.vol = 0.22 + (activeTarget.vol - 0.22) * eased;
          active.bull = true;
        }

        if (rawProgress >= 1) {
          // Lock finished pump candle cleanly & sprout the next green candle right from its top
          if (active) {
            active.close = activeTarget.close;
            active.high = activeTarget.high;
            active.low = activeTarget.open;
            active.vol = activeTarget.vol;
          }
          lastCloseTs = ts;
          activeTarget = createNextPumpCandle(
            active ? active.close : 0,
            stepGainBase,
            stepIdx++,
            Date.now(),
            liveIntensity
          );
          candles.push({
            open: activeTarget.open,
            high: activeTarget.open,
            low: activeTarget.open,
            close: activeTarget.open,
            vol: 0.16,
            bull: true,
            ts: activeTarget.ts,
          });
          if (candles.length > maxCandles) {
            candles.shift();
          }
          updateReadouts();
        } else if (ts - lastReadoutTs >= 90) {
          lastReadoutTs = ts;
          updateReadouts();
        }

        const pulse = (ts % 1200) / 1200;
        drawChart(rawProgress, pulse);
        rafId = window.requestAnimationFrame(tick);
      };
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      stopped = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
    };
  }, [liveStatus, chartMode, candleInterval, displayRate]);

  return (
    <section
      aria-label="Mine & Account"
      className="w-full min-w-0 flex flex-col gap-2.5"
    >
      {/* 1. Compact Mine Header Bar + Hamburger Menu */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-3.5 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                if (!menuOpen) {
                  setMenuSection((prev) => (prev === 'DETAILS' ? 'DETAILS' : activeTab));
                }
                setMenuOpen((open) => !open);
              }}
              aria-label={menuOpen ? 'Close account menu' : 'Open account menu'}
              aria-expanded={menuOpen}
              aria-controls="mine-account-menu"
              title="Account Menu"
              className={`tactile-key h-8 w-8 rounded-lg inline-flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                menuOpen
                  ? 'text-[#F0B90B] border-[#F0B90B]/50'
                  : 'text-[#B7BDC6] hover:text-[#EAECEF]'
              }`}
            >
              {menuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

            <Pickaxe className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <h1 className="font-display font-bold text-base text-[#EAECEF] truncate">
              Mine
            </h1>
            <span
              className={`text-[11px] font-mono font-semibold shrink-0 ${
                isAdvance ? 'text-[#F0B90B]' : 'text-[#848E9C]'
              }`}
            >
              · {tierLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openMenuAt('REWARDS')}
              className="recessed-well h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[#0ECB81] tabular-nums cursor-pointer hover:border-[#0ECB81]/40 transition-colors"
              title="Open Gem vault"
            >
              <Gem className="w-3.5 h-3.5 shrink-0" />
              <span>{currentGems}</span>
            </button>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh mine and account"
              className="tactile-key h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#848E9C] hover:text-[#EAECEF] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'text-[#F0B90B]' : ''}`} />
            </button>
          </div>
        </div>

        {/* Full Professional Account Menu (All Page Details Live Here) */}
        {menuOpen && (
          <div
            id="mine-account-menu"
            role="region"
            aria-label="Account details menu"
            className="bg-[#14181F] border-b border-[#2B3139] divide-y divide-[#232830]"
          >
            {/* Account Identity Header */}
            <div className="px-4 py-3 bg-[#10141B] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-8 rounded-lg bg-[#181D25] border border-[#2B3139] flex items-center justify-center shrink-0">
                  <User className="w-4 h-4 text-[#F0B90B]" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-display font-bold text-sm text-[#EAECEF] truncate">
                      {user.username}
                    </span>
                    <span
                      className={`text-[11px] font-mono font-semibold shrink-0 ${
                        isAdvance ? 'text-[#F0B90B]' : 'text-[#848E9C]'
                      }`}
                    >
                      · {tierLabel}
                    </span>
                  </div>
                  {user.phoneMasked && (
                    <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                      {user.phoneMasked}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={onSignOut}
                  className="h-8 px-2.5 rounded-lg bg-[#F6465D]/10 border border-[#F6465D]/30 hover:bg-[#F6465D]/20 text-[#FF8A9B] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" />
                  <span>Logout</span>
                </button>
              </div>
            </div>

            {/* 3-Column Account Counters */}
            <div className="grid grid-cols-3 divide-x divide-[#232830] bg-[#10141B]">
              <div className="min-w-0 px-3.5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Plan
                </div>
                <div
                  className={`mt-0.5 font-mono font-semibold text-sm truncate ${
                    isAdvance ? 'text-[#F0B90B]' : 'text-[#EAECEF]'
                  }`}
                >
                  {isAdvance ? 'Advance' : 'Free'}
                </div>
              </div>

              <div className="min-w-0 px-3.5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Gems
                </div>
                <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#0ECB81] truncate">
                  {currentGems}
                </div>
              </div>

              <div className="min-w-0 px-3.5 py-2.5">
                <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
                  Team
                </div>
                <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#EAECEF] truncate">
                  {invitedTeam.length}
                </div>
              </div>
            </div>

            {/* Slim Upgrade Row (hidden once Advance is active) */}
            {!isAdvance && (
              <div className="px-4 py-2.5 bg-[#14181F] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0 text-xs">
                  <Sparkles className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span className="text-[#B7BDC6] truncate">
                    Unlock 2x mining, overlays &amp; 15M scanner
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenGetPremium();
                  }}
                  className="tactile-cta h-7 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3 h-3 shrink-0" />
                  <span>Advance</span>
                </button>
              </div>
            )}

            {/* Menu 4-Tab Bar: Details | Tasks | Team | Rewards */}
            <div className="px-3 h-11 bg-[#181D25] flex items-center">
              <div className="grid grid-cols-4 recessed-well p-0.5 rounded-lg gap-0.5 w-full">
                <button
                  type="button"
                  onClick={() => handleMenuSectionSelect('DETAILS')}
                  className={`h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    menuSection === 'DETAILS'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <User className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Details</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMenuSectionSelect('TASKS')}
                  className={`h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    menuSection === 'TASKS'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <Gift className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Tasks</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMenuSectionSelect('TEAM')}
                  className={`h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    menuSection === 'TEAM'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <Users className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
                  <span>Team</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMenuSectionSelect('REWARDS')}
                  className={`h-7 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    menuSection === 'REWARDS'
                      ? 'tactile-key text-[#EAECEF] font-semibold'
                      : 'text-[#848E9C] hover:text-[#EAECEF]'
                  }`}
                >
                  <Gem className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
                  <span>Rewards</span>
                </button>
              </div>
            </div>

            {/* MENU TAB 0: DETAILS */}
            {menuSection === 'DETAILS' && (
              <div className="p-3.5 space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Username
                    </div>
                    <div className="mt-0.5 text-xs font-semibold text-[#EAECEF] truncate">
                      {user.username}
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Account Plan
                    </div>
                    <div
                      className={`mt-0.5 text-xs font-mono font-semibold inline-flex items-center gap-1 ${
                        isAdvance ? 'text-[#F0B90B]' : 'text-[#EAECEF]'
                      }`}
                    >
                      {user.isAdmin && <ShieldCheck className="w-3 h-3 shrink-0" />}
                      <span>{tierLabel}</span>
                    </div>
                  </div>

                  {user.phoneMasked && (
                    <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                        Phone
                      </div>
                      <div className="mt-0.5 text-xs font-mono text-[#EAECEF] tabular-nums truncate">
                        {user.phoneMasked}
                      </div>
                    </div>
                  )}

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Invited By
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-[#EAECEF] truncate">
                      {profile?.referredByUsername || 'Direct'}
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#848E9C] inline-flex items-center gap-1">
                        <Hash className="w-2.5 h-2.5" />
                        Account ID
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(user.id, 'user-id')}
                        className="text-[10px] font-medium text-[#848E9C] hover:text-[#F0B90B] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                      >
                        {copiedType === 'user-id' ? (
                          <Check className="w-2.5 h-2.5 text-[#0ECB81]" />
                        ) : (
                          <Copy className="w-2.5 h-2.5" />
                        )}
                        <span>{copiedType === 'user-id' ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                    <div className="mt-0.5 text-[11px] font-mono text-[#B7BDC6] truncate">
                      {user.id}
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                        Referral Code
                      </span>
                      {referralCode && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(referralCode, 'menu-ref-code')}
                          className="text-[10px] font-medium text-[#848E9C] hover:text-[#F0B90B] inline-flex items-center gap-0.5 cursor-pointer shrink-0"
                        >
                          {copiedType === 'menu-ref-code' ? (
                            <Check className="w-2.5 h-2.5 text-[#0ECB81]" />
                          ) : (
                            <Copy className="w-2.5 h-2.5" />
                          )}
                          <span>{copiedType === 'menu-ref-code' ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                    <div className="mt-0.5 text-xs font-mono font-semibold text-[#F0B90B] truncate">
                      {referralCode || '—'}
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Gems Balance
                    </div>
                    <div className="mt-0.5 text-xs font-mono font-semibold tabular-nums text-[#0ECB81]">
                      {currentGems} Gems
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Total Mined
                    </div>
                    <div className="mt-0.5 text-xs font-mono font-semibold tabular-nums text-[#EAECEF]">
                      {totalMinedLifetime} Gems · {sessionsCompleted} cycles
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Daily Check-In Streak
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#EAECEF]">
                      {profile?.dailyCheckin.streak ?? 0}d
                      {profile && (
                        <span
                          className={`ml-1.5 text-[10px] font-sans ${
                            profile.dailyCheckin.claimedToday ? 'text-[#0ECB81]' : 'text-[#848E9C]'
                          }`}
                        >
                          · {profile.dailyCheckin.claimedToday ? 'Claimed' : 'Ready'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Tasks &amp; Vault
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#EAECEF]">
                      {completedTasksCount}/2 Tasks · {rewardLedger.length} Log
                    </div>
                  </div>

                  {user.isAdmin && typeof user.twoFactorEnabled === 'boolean' && (
                    <div className="recessed-well rounded-lg px-3 py-2 min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                        Admin 2FA
                      </div>
                      <div
                        className={`mt-0.5 text-xs font-mono font-semibold ${
                          user.twoFactorEnabled ? 'text-[#0ECB81]' : 'text-[#F0B90B]'
                        }`}
                      >
                        {user.twoFactorEnabled ? 'Enabled' : 'Not Enabled'}
                      </div>
                    </div>
                  )}

                  <div
                    className={`recessed-well rounded-lg px-3 py-2 min-w-0 ${
                      Boolean(user.phoneMasked) !==
                      (user.isAdmin && typeof user.twoFactorEnabled === 'boolean')
                        ? 'col-span-2'
                        : ''
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Locked Pairs Today (UTC)
                    </div>
                    <div className="mt-0.5 text-xs font-mono tabular-nums text-[#EAECEF] truncate">
                      {lockedPairs.length === 0 ? 'None' : `${lockedPairs.length} active`}
                    </div>
                  </div>
                </div>

                {lockedPairs.length > 0 && (
                  <div className="recessed-well rounded-lg px-3 py-2">
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C] mb-1">
                      Active UTC Pair Locks
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {lockedPairs.map((pair) => (
                        <span
                          key={pair}
                          className="text-[11px] font-mono text-[#B7BDC6] bg-[#181D25] border border-[#2B3139] rounded px-1.5 py-0.5"
                        >
                          {pair}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* MENU TAB 1: TASKS */}
            {menuSection === 'TASKS' && (
              <div className="p-3.5 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  {/* Daily Check-In */}
                  <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <CalendarCheck className="w-4 h-4 text-[#0ECB81] shrink-0" />
                        <span className="font-mono text-[11px] font-semibold text-[#0ECB81]">
                          +3
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#EAECEF]">Daily Check-In</div>
                      <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                        Streak: {profile?.dailyCheckin.streak ?? 0}d
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={Boolean(profile?.dailyCheckin.claimedToday) || busyAction === 'checkin'}
                      onClick={() =>
                        void runAction(
                          'checkin',
                          onDailyCheckin,
                          'Daily check-in claimed.'
                        )
                      }
                      className={`h-8 w-full rounded-lg text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition-colors ${
                        profile?.dailyCheckin.claimedToday
                          ? 'bg-[#1B2028] border border-[#2B3139] text-[#0ECB81] cursor-default'
                          : 'tactile-cta cursor-pointer disabled:opacity-60'
                      }`}
                    >
                      {profile?.dailyCheckin.claimedToday ? (
                        <>
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Claimed</span>
                        </>
                      ) : (
                        <span>{busyAction === 'checkin' ? '...' : 'Check In'}</span>
                      )}
                    </button>
                  </div>

                  {/* Follow WhatsApp */}
                  <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2.5">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <MessageCircle className="w-4 h-4 text-[#0ECB81] shrink-0" />
                        <span className="font-mono text-[11px] font-semibold text-[#0ECB81]">
                          +{profile?.tasks.followWhatsapp.reward ?? 3}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#EAECEF]">WhatsApp</div>
                      <div className="text-[11px] text-[#848E9C]">Official Channel</div>
                    </div>

                    {profile?.tasks.followWhatsapp.claimed ? (
                      <a
                        href={WHATSAPP_CHANNEL_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-8 w-full rounded-lg bg-[#1B2028] border border-[#2B3139] text-[#0ECB81] text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:border-[#0ECB81]/40 transition-colors"
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Followed</span>
                      </a>
                    ) : (
                      <a
                        href={WHATSAPP_CHANNEL_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          void runAction(
                            'task-wa',
                            () => onClaimTask('whatsapp'),
                            'Task reward claimed.'
                          );
                        }}
                        className="tactile-cta h-8 w-full rounded-lg text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>Follow</span>
                      </a>
                    )}
                  </div>

                  {/* Follow X */}
                  <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2.5 opacity-80">
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-xs text-[#848E9C]">X</span>
                        <span className="font-mono text-[11px] text-[#848E9C]">Soon</span>
                      </div>
                      <div className="text-xs font-semibold text-[#B7BDC6]">Follow X</div>
                      <div className="text-[11px] text-[#848E9C]">Link soon</div>
                    </div>

                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="h-8 w-full rounded-lg bg-[#181D25] border border-[#2B3139] text-[#5E6673] text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-not-allowed"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Off</span>
                    </button>
                  </div>
                </div>

                {/* Invite 3 Users Milestone */}
                <div className="recessed-well rounded-xl p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <Users className="w-4 h-4 text-[#F0B90B] shrink-0" />
                      <span className="text-xs font-semibold text-[#EAECEF]">Invite 3 Users</span>
                    </div>

                    {profile?.tasks.inviteThree.claimed ? (
                      <span className="h-8 px-3 rounded-lg bg-[#1B2028] border border-[#2B3139] text-[#0ECB81] text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Claimed</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={inviteProgress < inviteTarget || busyAction === 'task-invite'}
                        onClick={() =>
                          void runAction(
                            'task-invite',
                            () => onClaimTask('invite_3'),
                            'Milestone claimed.'
                          )
                        }
                        className={`h-8 px-3 rounded-lg text-[11px] font-mono tabular-nums font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                          inviteProgress >= inviteTarget
                            ? 'tactile-cta cursor-pointer'
                            : 'bg-[#181D25] border border-[#2B3139] text-[#848E9C] cursor-not-allowed'
                        }`}
                      >
                        <span>
                          {busyAction === 'task-invite'
                            ? '...'
                            : inviteProgress >= inviteTarget
                              ? `Claim +${profile?.tasks.inviteThree.reward ?? 10}`
                              : `${inviteProgress}/${inviteTarget}`}
                        </span>
                      </button>
                    )}
                  </div>

                  <div className="h-1.5 w-full rounded-full bg-[#0B0E11] border border-[#232830] overflow-hidden">
                    <div className="h-full bg-[#F0B90B]" style={{ width: `${invitePercent}%` }} />
                  </div>
                </div>
              </div>
            )}

            {/* MENU TAB 2: TEAM */}
            {menuSection === 'TEAM' && (
              <div className="divide-y divide-[#232830]">
                <div className="p-3.5 space-y-2.5">
                  <div className="recessed-well rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-baseline gap-2.5 min-w-0">
                      <span className="text-[10px] uppercase tracking-wider text-[#848E9C] whitespace-nowrap">
                        Referral Code
                      </span>
                      <span className="font-mono text-sm font-bold text-[#F0B90B] tracking-wide truncate">
                        {referralCode || '—'}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopy(referralCode, 'code')}
                      className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-medium text-[#EAECEF] hover:text-[#FCD535] cursor-pointer inline-flex items-center gap-1.5 shrink-0"
                    >
                      {copiedType === 'code' ? (
                        <>
                          <Check className="w-3 h-3 text-[#0ECB81]" />
                          <span className="text-[#0ECB81]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 text-[#F0B90B]" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      readOnly
                      value={referralLink}
                      aria-label="Your referral link"
                      onClick={(e) => (e.target as HTMLInputElement).select()}
                      className="desk-input flex-1 min-w-0 px-3 py-2 text-xs font-mono rounded-lg text-[#EAECEF]"
                    />
                    <button
                      type="button"
                      onClick={() => void handleCopy(referralLink, 'link')}
                      className="tactile-key h-9 px-3 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {copiedType === 'link' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0ECB81]" />
                          <span className="text-[#0ECB81]">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#F0B90B]" />
                          <span>Copy Link</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-3.5">
                  <div className="rounded-xl border border-[#232830] bg-[#10141B] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#181D25] border-b border-[#232830] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#EAECEF]">Referral Rewards</span>
                      <span className="text-[11px] font-mono text-[#848E9C]">Per Qualified Invite</span>
                    </div>

                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr className="table-head-surface border-b border-[#232830] text-[10px] uppercase tracking-wider text-[#848E9C]">
                          <th className="py-2 px-3.5 text-left font-medium">Reward</th>
                          <th className="py-2 px-3.5 text-left font-medium">Requirement</th>
                          <th className="py-2 px-3.5 text-right font-medium">Bonus</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#232830]">
                        <tr className="hover:bg-[#181D25]/60 transition-colors">
                          <td className="py-2.5 px-3.5">
                            <div className="flex items-center gap-2 font-semibold text-[#EAECEF]">
                              <Gem className="w-4 h-4 text-[#0ECB81] shrink-0" />
                              <span>Gems</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5 text-[#B7BDC6]">1 Advance Referral</td>
                          <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#0ECB81]">
                            +{HARDCODED_ADVANCE_REFERRAL_GEM_REWARD}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <div className="rounded-xl border border-[#232830] bg-[#10141B] overflow-hidden">
                    <div className="px-3.5 py-2.5 bg-[#181D25] border-b border-[#232830] flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#EAECEF]">Invited Team</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#848E9C]">
                        {invitedTeam.length} {invitedTeam.length === 1 ? 'User' : 'Users'}
                      </span>
                    </div>

                    {invitedTeam.length === 0 ? (
                      <div className="px-4 py-8 text-center space-y-1.5">
                        <Users className="w-5 h-5 text-[#5E6673] mx-auto" />
                        <div className="text-xs font-semibold text-[#EAECEF]">
                          No Invited Users Yet
                        </div>
                        <p className="text-[11px] text-[#848E9C]">
                          Share your referral link above to boost mining speed and earn Gems.
                        </p>
                      </div>
                    ) : (
                      <table className="w-full text-xs border-collapse">
                        <thead>
                          <tr className="table-head-surface border-b border-[#232830] text-[10px] uppercase tracking-wider text-[#848E9C]">
                            <th className="py-2 px-3.5 text-left font-medium">User</th>
                            <th className="py-2 px-3.5 text-left font-medium">Tier</th>
                            <th className="py-2 px-3.5 text-left font-medium">Earned</th>
                            <th className="py-2 px-3.5 text-right font-medium">Joined UTC</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#232830]">
                          {invitedTeam.map((member) => (
                            <tr key={member.id} className="hover:bg-[#181D25]/60 transition-colors">
                              <td className="py-2.5 px-3.5 min-w-0">
                                <div className="font-semibold text-[#EAECEF] truncate max-w-[140px]">
                                  {member.username}
                                </div>
                                {member.phoneMasked && (
                                  <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                                    {member.phoneMasked}
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3.5">
                                <span
                                  className={`text-[11px] font-semibold whitespace-nowrap ${
                                    member.premiumActive
                                      ? 'text-[#F0B90B]'
                                      : 'text-[#848E9C]'
                                  }`}
                                >
                                  {member.premiumActive ? 'Advance' : 'Free'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3.5">
                                {member.advanceDiamondAwarded ? (
                                  <span className="font-mono text-[11px] tabular-nums text-[#0ECB81] inline-flex items-center gap-1">
                                    <Gem className="w-3 h-3 shrink-0" />
                                    +{HARDCODED_ADVANCE_REFERRAL_GEM_REWARD}
                                  </span>
                                ) : (
                                  <span className="text-[#5E6673] font-mono">—</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3.5 text-right text-[11px] font-mono text-[#848E9C] tabular-nums whitespace-nowrap">
                                {formatTimestampUTC(member.joinedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* MENU TAB 3: REWARDS */}
            {menuSection === 'REWARDS' && (
              <div className="divide-y divide-[#232830]">
                <div className="p-3.5">
                  <div className="recessed-well rounded-xl px-3.5 py-2.5 flex items-center gap-2.5">
                    <Rocket className="w-4 h-4 text-[#F0B90B] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#EAECEF]">
                        Redeem &amp; Airdrop Coming Soon
                      </div>
                      <p className="text-[11px] text-[#848E9C]">
                        Gems are stored securely for upcoming rewards and Airdrop allocations.
                      </p>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="px-4 py-2 table-head-surface flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-[#EAECEF]">
                      Vault Activity ({rewardLedger.length})
                    </span>
                    <span className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                      Gems
                    </span>
                  </div>

                  {rewardLedger.length === 0 ? (
                    <div className="px-4 py-6 text-center text-xs text-[#848E9C]">
                      No Gem activity yet.
                    </div>
                  ) : (
                    <div className="divide-y divide-[#232830]">
                      {rewardLedger.map((entry) => (
                        <div
                          key={entry.id}
                          className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-[#181D25]/60 transition-colors"
                        >
                          <div className="min-w-0">
                            <div className="text-[#EAECEF] font-medium truncate">{entry.reason}</div>
                            <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                              {formatTimestampUTC(entry.createdAt)}
                            </div>
                          </div>
                          <div
                            className={`font-mono font-semibold tabular-nums shrink-0 ${
                              entry.delta >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                            }`}
                          >
                            {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} {entry.asset}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Inline Feedback Banner */}
      {(error || feedback) && (
        <NoticeBanner
          tone={error || feedback?.kind === 'error' ? 'error' : 'success'}
          message={error || feedback?.text || ''}
          onDismiss={feedback && !error ? () => setFeedback(null) : undefined}
        />
      )}

      {/* 2. TRADING-STYLE MOBILE MINING TERMINAL */}
      <div className="slab-surface rounded-xl overflow-hidden">
        {/* Market Pair Header Bar */}
        <div className="px-4 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`h-2 w-2 rounded-full shrink-0 ${
                liveStatus === 'ACTIVE'
                  ? 'bg-[#0ECB81]'
                  : liveStatus === 'COMPLETED'
                    ? 'bg-[#F0B90B]'
                    : 'bg-[#5E6673]'
              }`}
            />
            <span className="text-xs font-bold tracking-tight text-[#EAECEF] shrink-0">
              GEM<span className="text-[#848E9C] font-medium">/24H</span>
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold uppercase tracking-wide shrink-0 ${
                isAdvance
                  ? 'bg-[#F0B90B]/15 text-[#F0B90B]'
                  : 'bg-[#2B3139]/70 text-[#848E9C]'
              }`}
            >
              {isAdvance ? '2X' : '1X'}
            </span>
          </div>

          {(() => {
            const headerWatch = formatStopwatchParts(
              liveStatus === 'ACTIVE'
                ? remainingMs
                : liveStatus === 'COMPLETED'
                  ? 0
                  : cycleDurationMs
            );
            return (
              <div className="flex items-center gap-1.5 text-xs font-mono tabular-nums text-[#EAECEF] shrink-0">
                <Clock className="w-3.5 h-3.5 text-[#848E9C] shrink-0" />
                <span ref={watchHmsRef}>{headerWatch.hhmmss}</span>
                <span
                  ref={watchCentisRef}
                  className={`text-[11px] font-semibold ${
                    liveStatus === 'ACTIVE'
                      ? 'text-[#0ECB81]'
                      : liveStatus === 'COMPLETED'
                        ? 'text-[#F0B90B]'
                        : 'text-[#5E6673]'
                  }`}
                >
                  .{headerWatch.centis}
                </span>
              </div>
            );
          })()}
        </div>

        {/* Live Market Ticker Summary Strip */}
        <div className="px-4 py-3 bg-[#10141B] border-b border-[#232830] flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
              {liveStatus === 'IDLE' ? 'Projected 24h Yield' : 'Live Session Gems'}
            </div>
            <div
              className={`mt-0.5 font-mono font-bold text-2xl sm:text-[28px] leading-none tracking-tight tabular-nums ${
                liveStatus === 'ACTIVE'
                  ? 'text-[#0ECB81]'
                  : liveStatus === 'COMPLETED'
                    ? 'text-[#F0B90B]'
                    : 'text-[#EAECEF]'
              }`}
            >
              <span ref={liveGemsTextRef}>
                {liveStatus === 'IDLE' ? cycleTargetGems.toFixed(2) : unclaimedFloat.toFixed(6)}
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono tabular-nums text-[#848E9C]">
              <span className="text-[#0ECB81] font-semibold">+{displayRate.toFixed(2)}/hr</span>
              <span className="mx-1.5 text-[#363D47]">·</span>
              <span>
                {liveStatus === 'ACTIVE'
                  ? 'Mining Live'
                  : liveStatus === 'COMPLETED'
                    ? 'Cycle Complete'
                    : 'Ready'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-x-5 gap-y-1.5 text-[11px] font-mono tabular-nums">
            <div>
              <div className="text-[9px] font-sans font-medium uppercase tracking-wider text-[#5E6673]">
                24h Target
              </div>
              <div className="text-[#EAECEF] font-semibold">{cycleTargetGems.toFixed(2)}</div>
            </div>
            <div>
              <div className="text-[9px] font-sans font-medium uppercase tracking-wider text-[#5E6673]">
                Claimable
              </div>
              <div className={`font-semibold ${liveClaimable >= 1 ? 'text-[#F0B90B]' : 'text-[#848E9C]'}`}>
                {liveClaimable}
              </div>
            </div>
            <div>
              <div className="text-[9px] font-sans font-medium uppercase tracking-wider text-[#5E6673]">
                Claimed
              </div>
              <div className="text-[#EAECEF] font-semibold">{claimedThisCycle}</div>
            </div>
            <div>
              <div className="text-[9px] font-sans font-medium uppercase tracking-wider text-[#5E6673]">
                Progress
              </div>
              <div className="text-[#EAECEF] font-semibold">
                <span ref={progressPctRef}>{progressPct.toFixed(1)}%</span>
              </div>
            </div>
          </div>
        </div>

        {/* Chart Toolbar */}
        <div className="px-4 py-1.5 bg-[#0E1217] border-b border-[#1E2329] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 text-[11px] font-semibold">
            {(['1S', '3S', '5S'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => setCandleInterval(tf)}
                className={`py-0.5 font-mono text-[10px] border-b-2 transition-colors cursor-pointer ${
                  candleInterval === tf
                    ? 'border-[#F0B90B] text-[#EAECEF]'
                    : 'border-transparent text-[#5E6673] hover:text-[#B7BDC6]'
                }`}
              >
                {tf}
              </button>
            ))}
            <span className="h-3 w-px bg-[#232830]" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setChartMode('CANDLES')}
              className={`py-0.5 border-b-2 transition-colors cursor-pointer ${
                chartMode === 'CANDLES'
                  ? 'border-[#0ECB81] text-[#EAECEF]'
                  : 'border-transparent text-[#5E6673] hover:text-[#B7BDC6]'
              }`}
            >
              Candles
            </button>
            <button
              type="button"
              onClick={() => setChartMode('LINE')}
              className={`py-0.5 border-b-2 transition-colors cursor-pointer ${
                chartMode === 'LINE'
                  ? 'border-[#0ECB81] text-[#EAECEF]'
                  : 'border-transparent text-[#5E6673] hover:text-[#B7BDC6]'
              }`}
            >
              Line
            </button>
          </div>

          <span className="text-[10px] font-mono text-[#0ECB81] uppercase tracking-wider shrink-0">
            Pump PTS
          </span>
        </div>

        {/* Live Scrolling Pumps-Only Candlestick / Line Chart */}
        <div className="relative w-full h-[238px] bg-[#0B0E11] border-b border-[#232830]">
          {/* Compact Top-Left OHLC + MA Legend */}
          <div className="pointer-events-none absolute top-1.5 left-2.5 right-16 z-10 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono tabular-nums leading-none">
            <span ref={ohlcLineRef} className="text-[#0ECB81] font-medium">
              O --  H --  L --  C --
            </span>
            <span ref={maReadoutRef} className="text-[#F0B90B]/90 hidden sm:inline">
              MA(7): --
            </span>
          </div>

          <canvas
            ref={tradeCanvasRef}
            aria-label="Live mining rate candlestick chart"
            className="block w-full h-full"
          />
        </div>

        {/* Cycle Fill Progress Rail */}
        <div className="h-1 w-full bg-[#181D25] overflow-hidden">
          <div
            ref={progressBarRef}
            className={`h-full ${
              liveStatus === 'COMPLETED' ? 'bg-[#F0B90B]' : 'bg-[#0ECB81]'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Trading Execution Ticket & Real Yield Depth Split */}
        <div className="p-4 bg-[#14181F] grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {/* Left: Execution Order Box */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
              <span>Mine Order</span>
              <span className="font-mono text-[#0ECB81]">Spot 24H</span>
            </div>

            <div className="recessed-well rounded-lg px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-[#848E9C]">Rate</span>
              <span className="font-mono font-semibold tabular-nums text-[#EAECEF]">
                {displayRate.toFixed(2)} <span className="text-[#5E6673]">GEM/h</span>
              </span>
            </div>

            <div className="recessed-well rounded-lg px-3 py-2 flex items-center justify-between text-xs">
              <span className="text-[#848E9C]">Claimable</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  liveClaimable >= 1 ? 'text-[#F0B90B]' : 'text-[#EAECEF]'
                }`}
              >
                {liveClaimable} <span className="text-[#5E6673]">GEM</span>
              </span>
            </div>

            <div className="mt-auto pt-1">
              {liveStatus === 'IDLE' && (
                <button
                  type="button"
                  disabled={miningBusy || !profileData}
                  onClick={handleMineCoreAction}
                  className="h-10 w-full rounded-lg bg-[#0ECB81] hover:bg-[#0BB574] text-[#0B0E11] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Pickaxe className="w-4 h-4 shrink-0" />
                  <span>{miningBusy ? 'Starting...' : 'Start 24h Mining'}</span>
                </button>
              )}

              {liveStatus === 'ACTIVE' && (
                <button
                  type="button"
                  disabled={miningBusy || liveClaimable < 1}
                  onClick={handleMineCoreAction}
                  className={`h-10 w-full rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                    liveClaimable >= 1
                      ? 'tactile-cta cursor-pointer disabled:opacity-60'
                      : 'bg-[#1B2028] border border-[#2B3139] text-[#848E9C] cursor-not-allowed'
                  }`}
                >
                  <Gem className="w-4 h-4 shrink-0" />
                  <span>
                    {miningBusy
                      ? 'Claiming...'
                      : liveClaimable >= 1
                        ? `Claim ${liveClaimable} ${liveClaimable === 1 ? 'Gem' : 'Gems'}`
                        : 'Accumulating (1+ Gem)'}
                  </span>
                </button>
              )}

              {liveStatus === 'COMPLETED' && (
                <button
                  type="button"
                  disabled={miningBusy}
                  onClick={handleMineCoreAction}
                  className="tactile-cta h-10 w-full rounded-lg text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Gem className="w-4 h-4 shrink-0" />
                  <span>
                    {miningBusy
                      ? 'Claiming...'
                      : liveClaimable > 0
                        ? `Claim ${liveClaimable} ${liveClaimable === 1 ? 'Gem' : 'Gems'} & Reset`
                        : 'Complete Cycle & Reset'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {/* Right: Real Yield Power Depth Ladder */}
          {(() => {
            const safeRate = Math.max(0.01, displayRate);
            const basePct = Math.min(100, (baseRate / safeRate) * 100);
            const teamPct = Math.min(100, (teamBoost / safeRate) * 100);
            const claimedPct = Math.min(100, (claimedThisCycle / Math.max(1, cycleTargetGems)) * 100);
            return (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#848E9C]">
                  <span>Yield Depth</span>
                  <span className="font-mono text-[#848E9C]">Allocation</span>
                </div>

                <div className="relative overflow-hidden rounded-md bg-[#0B0E11] border border-[#232830] px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-[#0ECB81]/14"
                    style={{ width: `${basePct}%` }}
                  />
                  <span className="relative text-[#B7BDC6]">
                    Base ({isAdvance ? 'Advance' : 'Free'})
                  </span>
                  <span className="relative font-mono font-semibold tabular-nums text-[#0ECB81]">
                    +{baseRate.toFixed(2)}/h
                  </span>
                </div>

                <div className="relative overflow-hidden rounded-md bg-[#0B0E11] border border-[#232830] px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-[#F0B90B]/15"
                    style={{ width: `${teamPct}%` }}
                  />
                  <span className="relative text-[#B7BDC6]">
                    Team ({invitedTeam.length} ref)
                  </span>
                  <span className="relative font-mono font-semibold tabular-nums text-[#F0B90B]">
                    +{teamBoost.toFixed(2)}/h
                  </span>
                </div>

                <div className="relative overflow-hidden rounded-md bg-[#0B0E11] border border-[#232830] px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 right-0 bg-[#0ECB81]/12"
                    style={{ width: `${claimedPct}%` }}
                  />
                  <span className="relative text-[#B7BDC6]">Claimed / Target</span>
                  <span className="relative font-mono font-semibold tabular-nums text-[#EAECEF]">
                    {claimedThisCycle} / {cycleTargetGems.toFixed(0)}
                  </span>
                </div>

                <div className="grid grid-cols-2 divide-x divide-[#232830] border border-[#232830] rounded-md bg-[#10141B] text-[11px]">
                  <div className="px-2.5 py-1.5 flex items-center justify-between gap-1">
                    <span className="text-[#5E6673]">Mined</span>
                    <span className="font-mono font-semibold tabular-nums text-[#0ECB81]">
                      {totalMinedLifetime}
                    </span>
                  </div>
                  <div className="px-2.5 py-1.5 flex items-center justify-between gap-1">
                    <span className="text-[#5E6673]">Cycles</span>
                    <span className="font-mono font-semibold tabular-nums text-[#EAECEF]">
                      {sessionsCompleted}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Compact Boost Action Footer */}
        <div className="px-4 py-2.5 bg-[#10141B] border-t border-[#232830] flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => openMenuAt('TEAM')}
            className="tactile-key h-8 px-3 rounded-lg text-[11px] font-semibold text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
            <span>Invite Team (+{teamBonusPerUser.toFixed(2)}/h · max +{teamBonusCap.toFixed(2)})</span>
          </button>

          {!isAdvance && (
            <button
              type="button"
              onClick={onOpenGetPremium}
              className="tactile-cta h-8 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Zap className="w-3 h-3 shrink-0" />
              <span>Advance (2x Rate)</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
