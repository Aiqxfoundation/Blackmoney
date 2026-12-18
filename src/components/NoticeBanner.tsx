import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type NoticeTone = 'error' | 'success' | 'warning' | 'info';

interface NoticeBannerProps {
  tone: NoticeTone;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  className?: string;
}

const TONE_STYLES: Record<
  NoticeTone,
  { container: string; iconClass: string; Icon: typeof AlertCircle }
> = {
  error: {
    container: 'bg-[#F6465D]/10 border-[#F6465D]/30 text-[#FF8A9B]',
    iconClass: 'text-[#F6465D]',
    Icon: AlertCircle,
  },
  success: {
    container: 'bg-[#0ECB81]/10 border-[#0ECB81]/30 text-[#34D399]',
    iconClass: 'text-[#0ECB81]',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'bg-[#F0B90B]/10 border-[#F0B90B]/30 text-[#FCD535]',
    iconClass: 'text-[#F0B90B]',
    Icon: AlertTriangle,
  },
  info: {
    container: 'bg-[#181D25] border-[#2B3139] text-[#B7BDC6]',
    iconClass: 'text-[#848E9C]',
    Icon: Info,
  },
};

export function NoticeBanner({
  tone,
  message,
  actionLabel,
  onAction,
  onDismiss,
  className = '',
}: NoticeBannerProps) {
  const { container, iconClass, Icon } = TONE_STYLES[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`px-3 py-2 rounded-lg border text-xs flex items-center justify-between gap-2.5 ${container} ${className}`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <Icon className={`w-3.5 h-3.5 shrink-0 ${iconClass}`} />
        <span className="leading-snug break-words">{message}</span>
      </div>

      {(actionLabel || onDismiss) && (
        <div className="flex items-center gap-1.5 shrink-0">
          {actionLabel && onAction && (
            <button
              type="button"
              onClick={onAction}
              className="px-2 py-1 rounded-md bg-[#181D25] border border-[#2B3139] hover:border-[#F0B90B]/45 text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] transition-colors cursor-pointer whitespace-nowrap"
            >
              {actionLabel}
            </button>
          )}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss"
              className="p-1 rounded-md opacity-75 hover:opacity-100 hover:bg-black/20 transition-opacity cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
