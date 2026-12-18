import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import type { StrategyAlertSeverity } from '../utils/strategyAlerts';

export type ToastKind = 'SIGNAL' | 'NOTICE' | 'ERROR';

export interface LiveAlertToastItem {
  id: string;
  symbol: string;
  timeframe: string;
  severity: StrategyAlertSeverity;
  kind?: ToastKind;
  title: string;
  message: string;
  createdAt: number;
}

interface LiveAlertToastsProps {
  toasts: LiveAlertToastItem[];
  onDismiss: (id: string) => void;
}

function resolveToastTheme(
  severity: StrategyAlertSeverity,
  kind?: ToastKind
): {
  iconBg: string;
  iconText: string;
  borderTint: string;
  titleText: string;
} {
  if (kind === 'ERROR' || severity === 'INVALIDATED') {
    return {
      iconBg: 'bg-[#F6465D]/12 border border-[#F6465D]/30',
      iconText: 'text-[#F6465D]',
      borderTint: 'border-[#F6465D]/35',
      titleText: 'text-[#EAECEF]',
    };
  }

  if (severity === 'CONFIRMED') {
    return {
      iconBg: 'bg-[#0ECB81]/12 border border-[#0ECB81]/30',
      iconText: 'text-[#0ECB81]',
      borderTint: 'border-[#0ECB81]/35',
      titleText: 'text-[#EAECEF]',
    };
  }

  if (severity === 'TRAP') {
    return {
      iconBg: 'bg-[#F0B90B]/12 border border-[#F0B90B]/30',
      iconText: 'text-[#F0B90B]',
      borderTint: 'border-[#F0B90B]/35',
      titleText: 'text-[#EAECEF]',
    };
  }

  return {
    iconBg: 'bg-[#F0B90B]/10 border border-[#F0B90B]/25',
    iconText: 'text-[#F0B90B]',
    borderTint: 'border-[#2B3139]',
    titleText: 'text-[#EAECEF]',
  };
}

function ToastIcon({
  severity,
  kind,
  className,
}: {
  severity: StrategyAlertSeverity;
  kind?: ToastKind;
  className: string;
}) {
  if (kind === 'ERROR' || severity === 'INVALIDATED') {
    return <AlertCircle className={className} />;
  }
  if (severity === 'CONFIRMED') {
    return <CheckCircle2 className={className} />;
  }
  if (severity === 'TRAP') {
    return <AlertTriangle className={className} />;
  }
  return <Info className={className} />;
}

export function LiveAlertToasts({ toasts, onDismiss }: LiveAlertToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Notifications"
      className="fixed top-3 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 w-[min(420px,calc(100vw-1.5rem))] pointer-events-none"
    >
      {toasts.map((toast) => {
        const st = resolveToastTheme(toast.severity, toast.kind);
        const isSignal = toast.kind === 'SIGNAL';
        const baseAsset = toast.symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || toast.symbol;

        return (
          <div
            key={toast.id}
            role={toast.kind === 'ERROR' ? 'alert' : 'status'}
            className={`pointer-events-auto bg-[#14181F]/95 backdrop-blur-md border ${st.borderTint} rounded-xl shadow-[0_18px_36px_-12px_rgba(0,0,0,0.85)] px-3.5 py-2.5 flex items-center gap-3`}
          >
            <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${st.iconBg}`}>
              <ToastIcon
                severity={toast.severity}
                kind={toast.kind}
                className={`w-3.5 h-3.5 ${st.iconText}`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`text-xs font-display font-bold truncate ${st.titleText}`}>
                  {toast.title}
                </span>
                {isSignal && (
                  <span className="text-[11px] font-mono tabular-nums text-[#848E9C] whitespace-nowrap shrink-0">
                    · {baseAsset} {toast.timeframe.toUpperCase()}
                  </span>
                )}
              </div>
              {toast.message && (
                <p className="text-[11px] text-[#848E9C] leading-snug truncate mt-0.5">
                  {toast.message}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss"
              className="p-1 rounded-lg text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
