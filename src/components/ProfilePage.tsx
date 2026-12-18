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
  Layers,
  Lock,
  LogOut,
  MessageCircle,
  RefreshCw,
  Rocket,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD,
  HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD,
  HARDCODED_VERIFIED_REFERRAL_GEM_REWARD,
  type PublicAuthUser,
  type UserProfileResponse,
} from '../services/AuthService';
import { formatTimestampUTC } from '../utils/formatters';

export type ProfileTab = 'TASKS' | 'TEAM' | 'REWARDS' | 'BALANCE';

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
        text: err instanceof Error ? err.message : 'Unable to complete action.',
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
      'Verification request submitted. Next request unlocks after 24 hours.'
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
    verificationStatus === 'VERIFIED'
      ? 'Verified'
      : verificationStatus === 'PENDING'
        ? 'Under Review'
        : verificationStatus === 'REJECTED'
          ? 'Action Required'
          : 'Unverified';

  const verificationColor =
    verificationStatus === 'VERIFIED'
      ? 'text-[#0ECB81]'
      : verificationStatus === 'REJECTED'
        ? 'text-[#F6465D]'
        : 'text-[#F0B90B]';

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
      {/* 1. Identity Bar + 3-Col Account Grid */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="min-w-0">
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

        {/* 3-Column Core Metrics Grid */}
        <div className="grid grid-cols-3 divide-x divide-[#232830] bg-[#10141B]">
          <button
            type="button"
            onClick={() => onTabChange('BALANCE')}
            className="min-w-0 px-3.5 py-2.5 text-left hover:bg-[#151A23] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
              Balance
            </div>
            <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#F0B90B] truncate">
              {unlimited ? 'Unlimited' : `${currentCredits} Credits`}
            </div>
          </button>

          <button
            type="button"
            onClick={() => onTabChange('TEAM')}
            className="min-w-0 px-3.5 py-2.5 text-left hover:bg-[#151A23] transition-colors cursor-pointer"
          >
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
              Invited Team
            </div>
            <div className="mt-0.5 font-mono font-semibold text-sm tabular-nums text-[#EAECEF] truncate">
              {invitedTeam.length} {invitedTeam.length === 1 ? 'User' : 'Users'}
            </div>
          </button>

          <div className="min-w-0 px-3.5 py-2.5">
            <div className="text-[10px] font-medium uppercase tracking-wider text-[#848E9C]">
              Verification
            </div>
            <div className={`mt-0.5 font-mono font-semibold text-sm truncate ${verificationColor}`}>
              {verificationLabel}
            </div>
          </div>
        </div>

        {/* Gems & Diamonds Vault Strip */}
        <div className="px-3.5 py-2 bg-[#14181F] border-t border-[#232830] flex items-center justify-between gap-2">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex items-center gap-1.5 min-w-0">
              <Gem className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span className="font-mono font-semibold text-xs tabular-nums text-[#EAECEF]">
                {currentGems}
              </span>
              <span className="text-[11px] text-[#848E9C]">
                {currentGems === 1 ? 'Gem' : 'Gems'}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#0ECB81] hidden sm:inline">
                (+{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD} per Verified Referral)
              </span>
            </div>

            <div className="h-3.5 w-px bg-[#2B3139]" aria-hidden="true" />

            <div className="flex items-center gap-1.5 min-w-0">
              <Gem className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
              <span className="font-mono font-semibold text-xs tabular-nums text-[#EAECEF]">
                {currentDiamonds}
              </span>
              <span className="text-[11px] text-[#848E9C]">
                {currentDiamonds === 1 ? 'Diamond' : 'Diamonds'}
              </span>
              <span className="text-[10px] font-mono tabular-nums text-[#38BDF8] hidden sm:inline">
                (+{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD} per Advance Referral)
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onTabChange('REWARDS')}
            className="tactile-key h-7 px-2.5 rounded-md text-[11px] font-semibold text-[#F0B90B] hover:text-[#FCD535] inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Rocket className="w-3 h-3 shrink-0" />
            <span>Rewards Vault</span>
          </button>
        </div>
      </div>

      {/* Inline Feedback Banner */}
      {(error || feedback) && (
        <div
          role={error || feedback?.kind === 'error' ? 'alert' : 'status'}
          className={`px-3.5 py-2 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            error || feedback?.kind === 'error'
              ? 'bg-[#F6465D]/10 border-[#F6465D]/35 text-[#FF8A9B]'
              : 'bg-[#0ECB81]/10 border-[#0ECB81]/35 text-[#34D399]'
          }`}
        >
          <span className="truncate">{error || feedback?.text}</span>
          {feedback && (
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-[11px] opacity-80 hover:opacity-100 underline cursor-pointer shrink-0"
            >
              Close
            </button>
          )}
        </div>
      )}

      {/* 2. Advance Mode Card */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <h2 className="font-display font-semibold text-sm text-[#EAECEF] truncate">
              {unlimited ? 'Advance Mode · Active' : 'Advance Mode'}
            </h2>
          </div>

          {unlimited ? (
            <span className="text-[11px] font-mono font-semibold text-[#0ECB81] whitespace-nowrap shrink-0">
              No Credits Required
            </span>
          ) : (
            <button
              type="button"
              onClick={onOpenGetPremium}
              className="tactile-cta h-8 px-3.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5 shrink-0" />
              <span>Open Advance</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#232830] bg-[#10141B] text-xs">
          <div className="px-3.5 py-2.5 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#EAECEF]">
              <Coins className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span>Unlimited Access</span>
            </div>
            <div className="text-[11px] text-[#848E9C]">No credits required</div>
          </div>

          <div className="px-3.5 py-2.5 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#EAECEF]">
              <Layers className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span>Pools &amp; Overlays</span>
            </div>
            <div className="text-[11px] text-[#848E9C]">Full chart &amp; pool tools</div>
          </div>

          <div className="px-3.5 py-2.5 space-y-0.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#EAECEF]">
              <TrendingUp className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span>Blackmoney Opportunities</span>
            </div>
            <div className="text-[11px] text-[#848E9C]">
              {unlimited ? 'Full Unlimited Access' : 'Opportunities + Calculator'}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Account Verification Card (hidden once verified) */}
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
              <div className="grid grid-cols-2 gap-2.5">
                <div className="recessed-well rounded-lg px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                    Account Profile
                  </div>
                  <div className="font-mono text-xs font-semibold text-[#EAECEF] truncate mt-0.5">
                    {submittedUsername} · {user.phoneMasked}
                  </div>
                </div>
                <div className="recessed-well rounded-lg px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                    Verification Stage
                  </div>
                  <div className="text-xs font-semibold text-[#F0B90B] truncate mt-0.5">
                    Manual Security Review
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-[#F0B90B]/25 bg-[#F0B90B]/8 px-3 py-2 text-[11px] text-[#FCD535] leading-relaxed">
                Your verification request is under security review. Daily Check-In, Tasks, and Public
                Market Brief Analysis work anytime—WhatsApp verification confirms account ownership.
              </div>

              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="tactile-key h-8 px-2.5 rounded-lg text-[11px] font-semibold text-[#F0B90B] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>{loading ? 'Checking' : 'Refresh'}</span>
                </button>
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
                <div className="rounded-lg border border-[#F6465D]/35 bg-[#F6465D]/10 px-3 py-1.5 text-xs text-[#FF8A9B]">
                  Verification Declined: {verificationNote || 'Account details did not match.'}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-[#B7BDC6] leading-relaxed">
                  Complete one-time WhatsApp ownership verification to confirm your account identity.
                  Check-In, Tasks, and Public Market Brief stay open; Advance unlocks full access.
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
                        ? 'Retry Verification'
                        : 'Verify Account'}
                  </span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>

              <div className="rounded-lg border border-[#F0B90B]/25 bg-[#F0B90B]/8 px-3 py-2 text-[11px] text-[#FCD535] leading-relaxed">
                Messages must originate from the mobile number registered to your BLACKMONEY
                account.
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. Separated Section Switcher (Tasks | Team | Rewards | Balance) */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-3 h-11 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="grid grid-cols-4 recessed-well p-0.5 rounded-lg gap-0.5 w-full">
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

            <button
              type="button"
              onClick={() => onTabChange('BALANCE')}
              className={`h-7 px-2 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                activeTab === 'BALANCE'
                  ? 'tactile-key text-[#EAECEF] font-semibold'
                  : 'text-[#848E9C] hover:text-[#EAECEF]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span>Balance</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === 'TASKS' && (
          <div className="p-3.5 space-y-3">
            {/* 3-Column Task Grid */}
            <div className="grid grid-cols-3 gap-2.5">
              {/* Grid 1: Daily Check-In */}
              <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <CalendarCheck className="w-4 h-4 text-[#0ECB81] shrink-0" />
                    <span className="font-mono text-[11px] font-semibold text-[#0ECB81]">
                      +3 Cr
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

              {/* Grid 2: Follow WhatsApp */}
              <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2.5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <MessageCircle className="w-4 h-4 text-[#0ECB81] shrink-0" />
                    <span className="font-mono text-[11px] font-semibold text-[#0ECB81]">
                      +{profile?.tasks.followWhatsapp.reward ?? 3} Cr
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

              {/* Grid 3: Follow X Account */}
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

            {/* Invite 3 Users Milestone Card */}
            <div className="recessed-well rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Users className="w-4 h-4 text-[#F0B90B] shrink-0" />
                  <span className="text-xs font-semibold text-[#EAECEF]">Invite 3 Verified Users</span>
                  <span className="text-[11px] font-mono font-semibold text-[#F0B90B]">
                    +{profile?.tasks.inviteThree.reward ?? 10} Cr Bonus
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
                          ? 'Claim +10 Cr'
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

        {activeTab === 'TEAM' && (
          <div className="divide-y divide-[#232830]">
            {/* Referral Grid */}
            <div className="p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="recessed-well rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Referral Code
                    </div>
                    <div className="font-mono text-xs font-bold text-[#F0B90B] mt-0.5">
                      {referralCode || '—'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopy(referralCode, 'code')}
                    className="tactile-key h-7 px-2 rounded-md text-[11px] text-[#EAECEF] cursor-pointer inline-flex items-center gap-1"
                  >
                    {copiedType === 'code' ? (
                      <Check className="w-3 h-3 text-[#0ECB81]" />
                    ) : (
                      <Copy className="w-3 h-3 text-[#F0B90B]" />
                    )}
                    <span>{copiedType === 'code' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="recessed-well rounded-lg px-3 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                    Referral Rewards
                  </div>
                  <div className="font-mono tabular-nums text-xs font-bold mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    <span className="text-[#F0B90B]">
                      +{HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD} Cr Verified
                    </span>
                    <span className="text-[#5E6673]">·</span>
                    <span className="text-[#0ECB81]">
                      +{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD} Gem Verified
                    </span>
                    <span className="text-[#5E6673]">·</span>
                    <span className="text-[#38BDF8]">
                      +{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD} Diamonds Advance
                    </span>
                  </div>
                </div>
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

            {/* Invited Team Grid Table */}
            <div>
              <div className="px-4 py-2 table-head-surface grid grid-cols-3 text-[11px] font-medium text-[#848E9C]">
                <span>User</span>
                <span>Tier / Reward</span>
                <span className="text-right">Joined UTC</span>
              </div>

              {invitedTeam.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#848E9C]">
                  No invited users yet. Share your link above.
                </div>
              ) : (
                <div className="divide-y divide-[#232830]">
                  {invitedTeam.map((member) => (
                    <div
                      key={member.id}
                      className="px-4 py-2.5 grid grid-cols-3 items-center gap-2 text-xs hover:bg-[#181D25]/60 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-[#EAECEF] truncate">
                          {member.username}
                        </div>
                        <div className="text-[11px] font-mono text-[#848E9C] tabular-nums">
                          {member.phoneMasked}
                        </div>
                      </div>
                      <div className="space-y-0.5">
                        <div
                          className={`text-[11px] font-semibold ${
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
                        </div>
                        {member.verifiedCreditAwarded && (
                          <div className="text-[10px] font-mono tabular-nums text-[#F0B90B] flex items-center gap-1">
                            <Coins className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              +{HARDCODED_VERIFIED_REFERRAL_CREDIT_REWARD} Cr Earned
                            </span>
                          </div>
                        )}
                        {member.verifiedGemAwarded && (
                          <div className="text-[10px] font-mono tabular-nums text-[#0ECB81] flex items-center gap-1">
                            <Gem className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              +{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD} Gem Earned
                            </span>
                          </div>
                        )}
                        {member.advanceDiamondAwarded && (
                          <div className="text-[10px] font-mono tabular-nums text-[#38BDF8] flex items-center gap-1">
                            <Gem className="w-2.5 h-2.5 shrink-0" />
                            <span>
                              +{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD} Diamonds Earned
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[11px] font-mono text-[#848E9C] tabular-nums">
                        {formatTimestampUTC(member.joinedAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'REWARDS' && (
          <div className="divide-y divide-[#232830]">
            {/* Gems & Diamonds Balance + Earning Rules */}
            <div className="p-3.5 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="recessed-well rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Verified Gems
                    </span>
                    <Gem className="w-4 h-4 text-[#0ECB81] shrink-0" />
                  </div>
                  <div className="font-mono font-bold text-xl tabular-nums text-[#EAECEF]">
                    {currentGems}{' '}
                    <span className="text-xs font-medium text-[#0ECB81]">
                      {currentGems === 1 ? 'Gem' : 'Gems'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#848E9C]">
                    Earn{' '}
                    <span className="text-[#0ECB81] font-mono tabular-nums font-semibold">
                      +{HARDCODED_VERIFIED_REFERRAL_GEM_REWARD} Gem
                    </span>{' '}
                    for every verified referral
                  </div>
                </div>

                <div className="recessed-well rounded-xl p-3 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Advance Diamonds
                    </span>
                    <Gem className="w-4 h-4 text-[#38BDF8] shrink-0" />
                  </div>
                  <div className="font-mono font-bold text-xl tabular-nums text-[#EAECEF]">
                    {currentDiamonds}{' '}
                    <span className="text-xs font-medium text-[#38BDF8]">
                      {currentDiamonds === 1 ? 'Diamond' : 'Diamonds'}
                    </span>
                  </div>
                  <div className="text-[11px] text-[#848E9C]">
                    Earn{' '}
                    <span className="text-[#38BDF8] font-mono tabular-nums font-semibold">
                      +{HARDCODED_ADVANCE_REFERRAL_DIAMOND_REWARD} Diamonds
                    </span>{' '}
                    for every Advance referral
                  </div>
                </div>
              </div>

              {/* Redemption & Airdrop Notice */}
              <div className="recessed-well rounded-xl p-3 flex items-start gap-2.5">
                <Rocket className="w-4 h-4 text-[#F0B90B] shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-semibold text-[#EAECEF]">
                    Redeem &amp; Airdrop Coming Soon
                  </div>
                  <p className="text-[11px] text-[#848E9C] leading-relaxed">
                    Your earned Gems and Diamonds are safely stored in your vault and will be
                    redeemable later into valuable rewards and Airdrop allocations.
                  </p>
                </div>
              </div>
            </div>

            {/* Gems & Diamonds Vault Ledger */}
            <div>
              <div className="px-4 py-2 table-head-surface flex items-center justify-between text-[11px] font-medium text-[#848E9C]">
                <span>Vault Activity</span>
                <span className="font-mono tabular-nums">{rewardLedger.length} Entries</span>
              </div>

              {rewardLedger.length === 0 ? (
                <div className="px-4 py-5 text-center text-xs text-[#848E9C]">
                  No Gem or Diamond transactions yet.
                </div>
              ) : (
                <div className="divide-y divide-[#232830]">
                  {rewardLedger.map((entry) => (
                    <div
                      key={entry.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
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
              )}
            </div>
          </div>
        )}

        {activeTab === 'BALANCE' && (
          <div className="divide-y divide-[#232830]">
            {/* 2-Column Balance & Check-In Grid */}
            <div className="p-3.5 grid grid-cols-2 gap-2.5">
              <div className="recessed-well rounded-xl p-3 space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                  Current Balance
                </div>
                <div className="font-mono font-bold text-xl tabular-nums text-[#EAECEF]">
                  {unlimited ? (
                    <span className="text-[#0ECB81]">Unlimited</span>
                  ) : (
                    <>
                      {currentCredits}{' '}
                      <span className="text-xs font-medium text-[#848E9C]">Cr</span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-[#848E9C]">
                  {unlimited ? 'No credits required' : 'Public Brief · 1 Cr / Analyze'}
                </div>
              </div>

              <div className="recessed-well rounded-xl p-3 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] uppercase tracking-wider text-[#848E9C]">
                      Daily Check-In
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-[#0ECB81]">
                      +3 Cr
                    </span>
                  </div>
                  <div className="text-xs font-mono text-[#EAECEF] tabular-nums mt-0.5">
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
                      '+3 free credits added.'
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
                      <span>Claimed Today</span>
                    </>
                  ) : (
                    <span>{busyAction === 'checkin' ? 'Claiming...' : 'Claim +3 Cr'}</span>
                  )}
                </button>
              </div>
            </div>

            {/* Credit Activity Ledger */}
            <div>
              <div className="px-4 py-2 table-head-surface flex items-center justify-between text-[11px] font-medium text-[#848E9C]">
                <span>Activity</span>
                <span className="font-mono tabular-nums">{ledger.length} Entries</span>
              </div>

              {ledger.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#848E9C]">
                  No credit activity yet.
                </div>
              ) : (
                <div className="divide-y divide-[#232830]">
                  {ledger.map((item) => (
                    <div
                      key={item.id}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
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
