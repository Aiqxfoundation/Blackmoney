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

interface CreditsDepletedModalProps {
  open: boolean;
  onClose: () => void;
  credits: number;
  isVerified: boolean;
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
  isVerified,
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
        text: '+3 free credits added to your balance. You can run your analysis now.',
      });
    } catch (err) {
      setFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Unable to claim daily check-in right now.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bm-credits-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md slab-raised rounded-xl overflow-hidden bg-[#14181F]">
        {/* Header */}
        <div className="px-5 py-4 bg-[#181D25] border-b border-[#2B3139] flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F0B90B]/12 border border-[#F0B90B]/35 flex items-center justify-center shrink-0 mt-0.5">
              <Coins className="w-4 h-4 text-[#F0B90B]" />
            </div>
            <div className="min-w-0">
              <h2
                id="bm-credits-modal-title"
                className="font-display font-bold text-base text-[#EAECEF]"
              >
                {credits > 0 ? 'Credits Updated' : 'Analysis Credits Finished'}
              </h2>
              <p className="text-xs text-[#848E9C] mt-0.5">
                Every Analyze consumes 1 credit · Balance:{' '}
                <span className="font-mono font-semibold tabular-nums text-[#F0B90B]">
                  {credits} {credits === 1 ? 'Credit' : 'Credits'}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close popup"
            className="p-1 rounded-md text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3">
          {feedback && (
            <div
              role={feedback.kind === 'error' ? 'alert' : 'status'}
              className={`px-3.5 py-2.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${
                feedback.kind === 'error'
                  ? 'bg-[#F6465D]/10 border-[#F6465D]/35 text-[#FF8A9B]'
                  : 'bg-[#0ECB81]/10 border-[#0ECB81]/35 text-[#34D399]'
              }`}
            >
              <span>{feedback.text}</span>
              {feedback.kind === 'success' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAnalyzeNow();
                  }}
                  className="tactile-cta h-7 px-2.5 rounded-md text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="w-3 h-3 shrink-0" />
                  <span>Analyze</span>
                </button>
              )}
            </div>
          )}

          {/* Option 1: Daily Check-In Right Here */}
          <div className="recessed-well rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <CalendarCheck className="w-4 h-4 text-[#0ECB81] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#EAECEF]">
                    Daily Check-In
                  </span>
                  <span className="text-[11px] font-mono font-semibold text-[#0ECB81]">
                    +3 Free Credits
                  </span>
                </div>
                <p className="text-[11px] text-[#848E9C] mt-0.5 tabular-nums">
                  {!isVerified
                    ? 'Complete account verification in your Profile to unlock Daily Check-In'
                    : claimedToday
                      ? `Already claimed today UTC${streak ? ` · ${streak}d streak` : ''}`
                      : 'Claim your free daily credits without leaving this chart'}
                </p>
              </div>
            </div>

            {!isVerified ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenTasks();
                }}
                className="tactile-key h-8 px-3 rounded-lg text-xs font-semibold text-[#F0B90B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Verify First
              </button>
            ) : credits > 0 ? (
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
                {busy ? 'Claiming...' : 'Claim +3'}
              </button>
            )}
          </div>

          {/* Option 2: Earn Free via Tasks / Referrals */}
          <div className="recessed-well rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Gift className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#EAECEF]">
                  Tasks &amp; Referral Rewards
                </div>
                <p className="text-[11px] text-[#848E9C] mt-0.5">
                  Follow WhatsApp (+3) or invite friends (+2 each, +10 at 3 users)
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
              View Tasks
            </button>
          </div>

          {/* Option 3: Advance Mode */}
          <div className="recessed-well rounded-xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <Sparkles className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-[#EAECEF]">
                    Advance Mode
                  </span>
                </div>
                <p className="text-[11px] text-[#848E9C] mt-0.5">
                  Unlimited Analyze (no credits needed) + Overlays &amp; 15M Scanner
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
            Stay on Chart
          </button>
        </div>
      </div>
    </div>
  );
}
