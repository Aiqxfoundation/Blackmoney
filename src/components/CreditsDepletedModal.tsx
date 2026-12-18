import { useEffect, useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Coins,
  Gift,
  KeyRound,
  Play,
  Sparkles,
  X,
} from 'lucide-react';
import type { UserProfileResponse } from '../services/AuthService';
import { formatCleanError } from '../utils/errorMessage';
import { NoticeBanner } from './NoticeBanner';

interface CreditsDepletedModalProps {
  open: boolean;
  onClose: () => void;
  credits: number;
  profileData: UserProfileResponse | null;
  onDailyCheckin: () => Promise<void>;
  onAnalyzeNow: () => void;
  onOpenTasks: () => void;
  onOpenPremium: () => void;
}

export function CreditsDepletedModal({
  open,
  onClose,
  credits,
  profileData,
  onDailyCheckin,
  onAnalyzeNow,
  onOpenTasks,
  onOpenPremium,
}: CreditsDepletedModalProps) {
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!open) {
      setFeedback(null);
      setBusy(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const claimedToday = Boolean(profileData?.profile.dailyCheckin.claimedToday);
  const streak = profileData?.profile.dailyCheckin.streak ?? 0;

  const handleClaimDaily = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await onDailyCheckin();
      setFeedback({
        kind: 'success',
        text: '+3 credits added.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: formatCleanError(err, 'Check-in unavailable.'),
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B0E11]/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bm-credits-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] bg-[#14181F] border border-[#2B3139] rounded-xl overflow-hidden shadow-[0_24px_48px_-16px_rgba(0,0,0,0.85)]">
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F0B90B]/12 border border-[#F0B90B]/30 flex items-center justify-center shrink-0">
              <Coins className="w-4 h-4 text-[#F0B90B]" />
            </div>
            <div className="min-w-0">
              <h2
                id="bm-credits-modal-title"
                className="font-display font-bold text-sm text-[#EAECEF] leading-tight"
              >
                {credits > 0 ? 'Credits Updated' : 'Out of Credits'}
              </h2>
              <p className="text-[11px] text-[#848E9C] mt-0.5 tabular-nums">
                Balance:{' '}
                <span className="font-mono font-semibold text-[#F0B90B]">
                  {credits} {credits === 1 ? 'Credit' : 'Credits'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5">
          {feedback && (
            <NoticeBanner
              tone={feedback.kind}
              message={feedback.text}
              actionLabel={feedback.kind === 'success' ? 'Analyze' : undefined}
              onAction={
                feedback.kind === 'success'
                  ? () => {
                      onClose();
                      onAnalyzeNow();
                    }
                  : undefined
              }
            />
          )}

          {/* Option 1: Daily Check-In */}
          <div className="recessed-well rounded-xl px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <CalendarCheck className="w-4 h-4 text-[#0ECB81] shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#EAECEF]">Daily Check-In</span>
                  <span className="text-[11px] font-mono font-semibold text-[#0ECB81]">+3 Cr</span>
                </div>
                <p className="text-[11px] text-[#848E9C] truncate tabular-nums">
                  {claimedToday
                    ? streak
                      ? `${streak}d streak · Claimed`
                      : 'Claimed today'
                    : 'Free daily claim'}
                </p>
              </div>
            </div>

            {credits > 0 ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAnalyzeNow();
                }}
                className="tactile-cta h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-3 h-3 shrink-0" />
                <span>Analyze</span>
              </button>
            ) : claimedToday ? (
              <span className="h-8 px-2.5 rounded-lg bg-[#181D25] border border-[#2B3139] text-[#0ECB81] text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>Claimed</span>
              </span>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleClaimDaily()}
                className="tactile-cta h-8 px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {busy ? '...' : 'Claim +3'}
              </button>
            )}
          </div>

          {/* Option 2: Tasks & Referrals */}
          <div className="recessed-well rounded-xl px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Gift className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#EAECEF]">Tasks &amp; Referrals</div>
                <p className="text-[11px] text-[#848E9C] truncate">
                  WhatsApp (+3) · Invite (+2 each)
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenTasks();
              }}
              className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#FCD535] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tasks
            </button>
          </div>

          {/* Option 3: Advance Mode */}
          <div className="recessed-well rounded-xl px-3.5 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#EAECEF]">Advance Mode</div>
                <p className="text-[11px] text-[#848E9C] truncate">
                  Unlimited analysis &amp; scanner
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenPremium();
              }}
              className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3 h-3 shrink-0" />
              <span>Advance</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#181D25] border-t border-[#2B3139] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-[#848E9C] hover:text-[#EAECEF] px-2.5 py-1 rounded-md cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
