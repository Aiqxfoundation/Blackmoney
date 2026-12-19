import { useEffect, useMemo, useState } from 'react';
import {
  CalendarCheck,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  Gem,
  Gift,
  KeyRound,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Sparkles,
  Users,
} from 'lucide-react';
import {
  HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD,
  HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD,
  HARDCODED_VERIFIED_REFERRAL_GEM_REWARD,
  type PublicAuthUser,
  type UserProfileResponse,
} from '../services/AuthService';
import { formatTimestampUTC } from '../utils/formatters';
import { formatCleanError } from '../utils/errorMessage';
import { NoticeBanner } from './NoticeBanner';

export type ProfileTab = 'TASKS' | 'TEAM' | 'REWARDS';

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
  onRequestVerification: (params?: { username?: string; phone?: string }) => Promise<UserProfileResponse>;
  onOpenGetPremium: () => void;
  onSignOut: () => void;
}

type ActivityFilter = 'VAULT' | 'CREDITS';

const WHATSAPP_CHANNEL_URL = 'https://whatsapp.com/channel/0029VbCM726LY6dEXt2MnC1F';
const DEFAULT_ADMIN_WHATSAPP = '+923166698983';
const VERIFICATION_COOLDOWN_MS = 24 * 60 * 60 * 1000;

function formatCooldownDuration(ms: number): string {
  const totalMins = Math.max(1, Math.ceil(ms / 60_000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

function buildWhatsAppVerificationUrl(
  adminPhone: string,
  username: string,
  phone?: string | null
): string {
  const digits = adminPhone.replace(/\D/g, '');
  const lines = [
    'BLACKMONEY Account Verification Request',
    `Username: ${username}`,
  ];
  if (phone && phone.trim()) {
    lines.push(`Phone: ${phone.trim()}`);
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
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
  onRequestVerification,
  onOpenGetPremium,
  onSignOut,
}: ProfilePageProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [copiedType, setCopiedType] = useState<string | null>(null);
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('VAULT');

  const profile = profileData?.profile ?? null;
  const invitedTeam = profileData?.invitedTeam ?? [];
  const ledger = profileData?.ledger ?? [];
  const rewardLedger = profileData?.rewardLedger ?? [];

  const verificationStatus =
    profile?.verification.status ?? user.verificationStatus ?? 'UNVERIFIED';
  const isVerified =
    profile?.verification.isVerified ?? user.isVerified ?? verificationStatus === 'VERIFIED';
  const adminWhatsappNumber =
    profile?.verification.adminWhatsappNumber || DEFAULT_ADMIN_WHATSAPP;
  const submittedUsername = profile?.verification.submittedUsername || user.username;
  const submittedPhone =
    profile?.verification.submittedPhone || profile?.verification.registeredPhone || null;
  const verificationNote = profile?.verification.note ?? user.verificationNote ?? null;
  const requestedAt =
    profile?.verification.requestedAt ?? user.verificationRequestedAt ?? null;
  const cooldownEndsAt =
    profile?.verification.cooldownEndsAt ??
    (verificationStatus === 'PENDING' && typeof requestedAt === 'number'
      ? requestedAt + VERIFICATION_COOLDOWN_MS
      : null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const isCooldownActive =
    !isVerified &&
    verificationStatus === 'PENDING' &&
    cooldownEndsAt !== null &&
    nowMs < cooldownEndsAt;
  const cooldownRemainingLabel =
    isCooldownActive && cooldownEndsAt !== null
      ? formatCooldownDuration(cooldownEndsAt - nowMs)
      : '';

  useEffect(() => {
    if (!isCooldownActive || cooldownEndsAt === null) return;
    setNowMs(Date.now());
    const intervalId = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    const msLeft = Math.max(200, cooldownEndsAt - Date.now() + 200);
    const timeoutId = window.setTimeout(() => {
      setNowMs(Date.now());
    }, Math.min(21_600_000, msLeft));
    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutId);
    };
  }, [isCooldownActive, cooldownEndsAt]);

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

  const handleDirectVerifyClick = () => {
    if (isVerified || isCooldownActive || busyAction === 'verify-request') {
      return;
    }
    setNowMs(Date.now());
    void runAction(
      'verify-request',
      async () => {
        await onRequestVerification();
      },
      'Verification submitted. Next request in 24h.'
    );
  };

  const pendingWaUrl = buildWhatsAppVerificationUrl(
    adminWhatsappNumber,
    submittedUsername,
    submittedPhone
  );

  const currentCredits = profile?.credits ?? user.credits ?? 0;
  const currentGems = profile?.gems ?? user.gems ?? 0;
  const currentDiamonds = profile?.diamonds ?? user.diamonds ?? 0;
  const unlimited = profile?.unlimitedAccess ?? user.unlimitedAccess ?? user.premiumActive;
  const inviteProgress = profile?.tasks.inviteThree.progress ?? invitedTeam.length;
  const inviteTarget = profile?.tasks.inviteThree.target ?? 3;
  const invitePercent = Math.min(100, Math.round((inviteProgress / inviteTarget) * 100));

  const verificationLabel =
    verificationStatus === 'PENDING'
      ? 'Under Review'
      : verificationStatus === 'REJECTED'
        ? 'Action Required'
        : 'Unverified';

  const verificationColor =
    verificationStatus === 'REJECTED' ? 'text-[#F6465D]' : 'text-[#F0B90B]';

  const tierLabel = user.isAdmin
    ? 'Admin'
    : unlimited
      ? 'Advance'
      : isVerified
        ? 'Verified'
        : 'Standard';

  return (
    <section
      aria-label="Profile & Account"
      className="w-full min-w-0 flex flex-col gap-2.5"
    >
      {/* 1. Identity & Account Summary Card */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h1 className="font-display font-bold text-base text-[#EAECEF] truncate">
              {user.username}
            </h1>
            <span className="text-xs font-mono text-[#848E9C] tabular-nums shrink-0">
              {user.phoneMasked}
            </span>
            <span
              className={`text-[11px] font-mono font-semibold shrink-0 ${
                unlimited ? 'text-[#F0B90B]' : isVerified ? 'text-[#0ECB81]' : 'text-[#848E9C]'
              }`}
            >
              · {tierLabel}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              title="Refresh"
              aria-label="Refresh profile"
              className="tactile-key h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#848E9C] hover:text-[#EAECEF] cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'text-[#F0B90B]' : ''}`} />
            </button>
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

        {/* Single Source of Truth: 4-Column Account Counters */}
        <div className="grid grid-cols-4 divide-x divide-[#232830] bg-[#10141B]">
          <div className="min-w-0 px-3.5 py-2.5">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
              Credits
            </div>
            <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#F0B90B] truncate">
              {unlimited ? 'Unlimited' : currentCredits}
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
              Diamonds
            </div>
            <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#38BDF8] truncate">
              {currentDiamonds}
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
        {!unlimited && (
          <div className="px-4 py-2.5 bg-[#14181F] border-t border-[#232830] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0 text-xs">
              <Sparkles className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span className="text-[#B7BDC6] truncate">
                Unlock unlimited analyses, chart overlays &amp; 15M scanner
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenGetPremium}
              className="tactile-cta h-7 px-3 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3 h-3 shrink-0" />
              <span>Advance</span>
            </button>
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

      {/* 2. Account Verification Card (hidden once verified) */}
      {!isVerified && (
        <div className="slab-surface rounded-xl overflow-hidden">
          <div className="px-4 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {verificationStatus === 'PENDING' ? (
                <Clock className="w-4 h-4 text-[#F0B90B] shrink-0" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-[#F0B90B] shrink-0" />
              )}
              <h2 className="font-display font-semibold text-sm text-[#EAECEF] truncate">
                Account Verification
              </h2>
            </div>

            <span className={`text-[11px] font-mono font-semibold shrink-0 ${verificationColor}`}>
              {verificationLabel}
            </span>
          </div>

          {verificationStatus === 'PENDING' ? (
            <div className="p-3.5 space-y-2.5">
              <div className="rounded-lg border border-[#F0B90B]/25 bg-[#F0B90B]/8 px-3 py-2 text-[11px] text-[#FCD535] leading-relaxed">
                Request under manual security review. Tasks and daily check-in stay available.
              </div>

              <div className="flex items-center justify-end gap-1.5">
                {isCooldownActive ? (
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    title="Verification request submitted. A follow-up request unlocks after 24 hours."
                    className="h-8 px-3 rounded-lg bg-[#181D25] border border-[#2B3139] text-[#848E9C] text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-not-allowed"
                  >
                    <Lock className="w-3 h-3 text-[#F0B90B] shrink-0" />
                    <span>Sent · {cooldownRemainingLabel}</span>
                  </button>
                ) : (
                  <a
                    href={pendingWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleDirectVerifyClick}
                    className="tactile-cta h-8 px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      {busyAction === 'verify-request' ? 'Submitting...' : 'Resubmit'}
                    </span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                )}
              </div>
            </div>
          ) : (
            <div className="p-3.5 space-y-2.5">
              {verificationStatus === 'REJECTED' && (
                <NoticeBanner
                  tone="error"
                  message={`Declined: ${verificationNote || 'Details did not match.'}`}
                />
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-[#B7BDC6] leading-relaxed">
                  Send a one-time WhatsApp message from your registered number to verify your account.
                </div>

                <a
                  href={pendingWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleDirectVerifyClick}
                  className="tactile-cta h-8 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {busyAction === 'verify-request'
                      ? 'Submitting...'
                      : verificationStatus === 'REJECTED'
                        ? 'Retry'
                        : 'Verify Account'}
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. Clean 3-Tab Workspace (Tasks | Team | Rewards) */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-3 h-11 bg-[#181D25] border-b border-[#2B3139] flex items-center">
          <div className="grid grid-cols-3 recessed-well p-0.5 rounded-lg gap-0.5 w-full">
            <button
              type="button"
              onClick={() => onTabChange('TASKS')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'TASKS'
                  ? 'tactile-key text-[#EAECEF] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <Gift className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span>Tasks</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('TEAM')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'TEAM'
                  ? 'tactile-key text-[#EAECEF] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span>Team</span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('REWARDS')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'REWARDS'
                  ? 'tactile-key text-[#EAECEF] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <Gem className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span>Rewards</span>
            </button>
          </div>
        </div>

        {/* TAB 1: TASKS */}
        {activeTab === 'TASKS' && (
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
                      '+3 credits added to balance.'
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
                        '+3 credits added.'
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

            {/* Invite 3 Verified Users Milestone */}
            <div className="recessed-well rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-4 h-4 text-[#F0B90B] shrink-0" />
                  <span className="text-xs font-semibold text-[#EAECEF]">Invite 3 Verified Users</span>
                  <span className="text-[11px] font-mono font-semibold text-[#F0B90B] whitespace-nowrap">
                    +{profile?.tasks.inviteThree.reward ?? 10}
                  </span>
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
                        '+10 credits bonus added.'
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

        {/* TAB 2: TEAM */}
        {activeTab === 'TEAM' && (
          <div className="divide-y divide-[#232830]">
            {/* Referral Code & Link */}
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

            {/* Tables Container with Clean Separation */}
            <div className="p-3.5 space-y-3.5">
              {/* Referral Rewards Card Table */}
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
                          <Coins className="w-4 h-4 text-[#F0B90B] shrink-0" />
                          <span>Credits</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-[#B7BDC6]">Verified Referral</td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#F0B90B]">
                        +{HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD}
                      </td>
                    </tr>

                    <tr className="hover:bg-[#181D25]/60 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2 font-semibold text-[#EAECEF]">
                          <Gem className="w-4 h-4 text-[#0ECB81] shrink-0" />
                          <span>Gems</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-[#B7BDC6]">Verified Referral</td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#0ECB81]">
                        +{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD}
                      </td>
                    </tr>

                    <tr className="hover:bg-[#181D25]/60 transition-colors">
                      <td className="py-2.5 px-3.5">
                        <div className="flex items-center gap-2 font-semibold text-[#EAECEF]">
                          <Gem className="w-4 h-4 text-[#38BDF8] shrink-0" />
                          <span>Diamonds</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3.5 text-[#B7BDC6]">Advance Referral</td>
                      <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-[#38BDF8]">
                        +{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Invited Team Card Table */}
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
                      Share your referral link above to start building your team.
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
                            <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                              {member.phoneMasked}
                            </div>
                          </td>
                          <td className="py-2.5 px-3.5">
                            <span
                              className={`text-[11px] font-semibold whitespace-nowrap ${
                                member.premiumActive
                                  ? 'text-[#F0B90B]'
                                  : member.isVerified
                                    ? 'text-[#0ECB81]'
                                    : 'text-[#848E9C]'
                              }`}
                            >
                              {member.premiumActive
                                ? 'Advance'
                                : member.isVerified
                                  ? 'Verified'
                                  : 'Member'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3.5">
                            {member.verifiedCreditAwarded ||
                            member.verifiedGemAwarded ||
                            member.advanceDiamondAwarded ? (
                              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                                {member.verifiedCreditAwarded && (
                                  <span className="text-[#F0B90B] inline-flex items-center gap-1">
                                    <Coins className="w-3 h-3 shrink-0" />
                                    +{HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD}
                                  </span>
                                )}
                                {member.verifiedGemAwarded && (
                                  <span className="text-[#0ECB81] inline-flex items-center gap-1">
                                    <Gem className="w-3 h-3 shrink-0" />
                                    +{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD}
                                  </span>
                                )}
                                {member.advanceDiamondAwarded && (
                                  <span className="text-[#38BDF8] inline-flex items-center gap-1">
                                    <Gem className="w-3 h-3 shrink-0" />
                                    +{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD}
                                  </span>
                                )}
                              </div>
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

        {/* TAB 3: REWARDS (Vault Info + Unified Activity Ledger) */}
        {activeTab === 'REWARDS' && (
          <div className="divide-y divide-[#232830]">
            <div className="p-3.5">
              <div className="recessed-well rounded-xl px-3.5 py-2.5 flex items-center gap-2.5">
                <Rocket className="w-4 h-4 text-[#F0B90B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#EAECEF]">
                    Redeem &amp; Airdrop Coming Soon
                  </div>
                  <p className="text-[11px] text-[#848E9C]">
                    Gems and Diamonds are stored securely for upcoming rewards and Airdrop allocations.
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="px-4 py-2 table-head-surface flex items-center justify-between gap-2">
                <div className="flex items-center recessed-well p-0.5 rounded-lg gap-0.5">
                  <button
                    type="button"
                    onClick={() => setActivityFilter('VAULT')}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      activityFilter === 'VAULT'
                        ? 'tactile-key text-[#EAECEF] font-semibold'
                        : 'text-[#848E9C] hover:text-[#EAECEF]'
                    }`}
                  >
                    Vault ({rewardLedger.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActivityFilter('CREDITS')}
                    className={`h-6 px-2.5 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      activityFilter === 'CREDITS'
                        ? 'tactile-key text-[#EAECEF] font-semibold'
                        : 'text-[#848E9C] hover:text-[#EAECEF]'
                    }`}
                  >
                    Credits ({ledger.length})
                  </button>
                </div>

                <span className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                  {activityFilter === 'VAULT' ? 'Gems & Diamonds' : 'Credit History'}
                </span>
              </div>

              {activityFilter === 'VAULT' ? (
                rewardLedger.length === 0 ? (
                  <div className="px-4 py-6 text-center text-xs text-[#848E9C]">
                    No Gem or Diamond activity yet.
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
                            entry.delta >= 0
                              ? entry.asset === 'GEM'
                                ? 'text-[#0ECB81]'
                                : 'text-[#38BDF8]'
                              : 'text-[#F6465D]'
                          }`}
                        >
                          {entry.delta >= 0 ? `+${entry.delta}` : entry.delta} {entry.asset}
                        </div>
                      </div>
                    ))}
                  </div>
                )
              ) : ledger.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#848E9C]">
                  No credit activity yet.
                </div>
              ) : (
                <div className="divide-y divide-[#232830]">
                  {ledger.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-[#181D25]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-[#EAECEF] font-medium truncate">{item.reason}</div>
                        <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                          {formatTimestampUTC(item.createdAt)}
                        </div>
                      </div>
                      <div
                        className={`font-mono font-semibold tabular-nums shrink-0 ${
                          item.delta >= 0 ? 'text-[#0ECB81]' : 'text-[#F6465D]'
                        }`}
                      >
                        {item.delta >= 0 ? `+${item.delta}` : item.delta}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
