import { AlertTriangle, CheckCircle2, Clock, ShieldAlert, X } from 'lucide-react';
import type { StrategyAlertSeverity } from '../utils/strategyAlerts';

export interface LiveAlertToastItem {
  id: string;
  symbol: string;
  timeframe: string;
  severity: StrategyAlertSeverity;
  title: string;
  message: string;
  createdAt: number;
}

interface LiveAlertToastsProps {
  toasts: LiveAlertToastItem[];
  onDismiss: (id: string) => void;
}

function severityStyles(severity: StrategyAlertSeverity): {
  iconBg: string;
  iconText: string;
  borderTint: string;
  badgeText: string;
} {
  switch (severity) {
    case 'CONFIRMED':
      return {
        iconBg: 'bg-emerald-50',
        iconText: 'text-emerald-700',
        borderTint: 'border-emerald-200/90',
        badgeText: 'text-emerald-700',
      };
    case 'INVALIDATED':
      return {
        iconBg: 'bg-rose-50',
        iconText: 'text-rose-700',
        borderTint: 'border-rose-200/90',
        badgeText: 'text-rose-700',
      };
    case 'TRAP':
      return {
        iconBg: 'bg-amber-50',
        iconText: 'text-amber-700',
        borderTint: 'border-amber-200/90',
        badgeText: 'text-amber-700',
      };
    default:
      return {
        iconBg: 'bg-slate-100',
        iconText: 'text-slate-700',
        borderTint: 'border-slate-200',
        badgeText: 'text-slate-700',
      };
  }
}

function SeverityIcon({ severity, className }: { severity: StrategyAlertSeverity; className: string }) {
  if (severity === 'CONFIRMED') return <CheckCircle2 className={className} />;
  if (severity === 'INVALIDATED') return <ShieldAlert className={className} />;
  if (severity === 'TRAP') return <AlertTriangle className={className} />;
  return <Clock className={className} />;
}

export function LiveAlertToasts({ toasts, onDismiss }: LiveAlertToastsProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Live Strategy Alerts"
      className="fixed bottom-3 right-3 z-50 flex flex-col gap-2 w-[min(360px,calc(100vw-1.5rem))] pointer-events-none"
    >
      {toasts.map((toast) => {
        const st = severityStyles(toast.severity);
        const baseAsset = toast.symbol.replace(/(USDT|USD|BUSD|USDC)$/i, '') || toast.symbol;

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto slab-raised rounded-xl border ${st.borderTint} px-3.5 py-2.5 flex items-start gap-2.5 transition-all duration-200`}
          >
            <div className={`p-1.5 rounded-lg shrink-0 mt-0.5 ${st.iconBg}`}>
              <SeverityIcon severity={toast.severity} className={`w-4 h-4 ${st.iconText}`} />
            </div>

            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-500">
                <span className="font-semibold text-slate-800">
                  {baseAsset}/USDT · {toast.timeframe.toUpperCase()}
                </span>
                <span aria-hidden="true">·</span>
                <span className={`font-sans font-semibold ${st.badgeText}`}>Strategy Alert</span>
              </div>
              <div className="text-xs font-display font-bold text-slate-900 truncate">
                {toast.title}
              </div>
              <p className="text-[11px] text-slate-600 leading-snug line-clamp-2">
                {toast.message}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="Dismiss alert"
              className="p-1 -mr-1 -mt-0.5 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
