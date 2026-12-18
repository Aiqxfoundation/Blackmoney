import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Layers,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  AuthService,
  type AuthSessionResponse,
  type PublicAuthUser,
} from '../services/AuthService';

interface AdvanceModePageProps {
  user: PublicAuthUser;
  token: string | null;
  onSessionUpdated: (res: AuthSessionResponse) => void;
  onBackToChart: () => void;
  onOpenScanner: () => void;
}

const ADMIN_WHATSAPP_NUMBER = '+923166698983';

export function AdvanceModePage({
  user,
  token,
  onSessionUpdated,
  onBackToChart,
  onOpenScanner,
}: AdvanceModePageProps) {
  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isActive = Boolean(user.premiumActive || user.unlimitedAccess);

  const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER.replace(/\D/g, '')}?text=${encodeURIComponent(
    `BLACKMONEY Advance Mode Request\nUsername: ${user.username}`
  )}`;

  const handleActivateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!token) {
      setErrorMsg('Session expired. Please sign in again.');
      return;
    }

    const code = accessCode.trim();
    if (code.length < 4 || code.length > 64) {
      setErrorMsg('Access Code must be 4–64 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await AuthService.activate({
        token,
        accessCode: code,
      });
      setAccessCode('');
      onSessionUpdated(res);
      setSuccessMsg('Advance Mode activated. All features are now unlocked.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid Access Code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Advance Mode"
      className="w-full min-w-0 flex flex-col gap-2.5"
    >
      {/* 1. Hero & Core Capabilities */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F0B90B]/12 border border-[#F0B90B]/30 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4 text-[#F0B90B]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display font-bold text-base text-[#EAECEF] truncate">
                  Advance Mode
                </h1>
                <span
                  className={`text-[11px] font-mono font-semibold shrink-0 ${
                    isActive ? 'text-[#0ECB81]' : 'text-[#F0B90B]'
                  }`}
                >
                  · {isActive ? 'Active' : 'Pro Tier'}
                </span>
              </div>
              <p className="text-[11px] text-[#848E9C] truncate">
                {user.username} · {user.phoneMasked}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackToChart}
            className="tactile-key h-8 px-2.5 rounded-lg text-xs font-medium text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
            <span>Chart</span>
          </button>
        </div>

        <div className="p-4 bg-[#14181F] border-b border-[#232830]">
          <p className="text-xs text-[#B7BDC6] leading-relaxed">
            Unlock unlimited multi-timeframe analysis with zero credit deductions, live 15M Pool
            Health scanning, and full chart overlay controls.
          </p>
        </div>

        <div className="grid grid-cols-3 divide-x divide-[#232830] bg-[#10141B]">
          <div className="px-3.5 py-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EAECEF]">
              <Coins className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
              <span>Unlimited</span>
            </div>
            <div className="text-[11px] text-[#848E9C] leading-snug">
              No credits required for any Analyze run
            </div>
          </div>

          <div className="px-3.5 py-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EAECEF]">
              <Flame className="w-3.5 h-3.5 text-[#F7931A] shrink-0" />
              <span>Blackmoney Opportunities</span>
            </div>
            <div className="text-[11px] text-[#848E9C] leading-snug">
              Live qualifying ≥ 70% pool opportunities
            </div>
          </div>

          <div className="px-3.5 py-3 space-y-1">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EAECEF]">
              <Layers className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
              <span>Overlays</span>
            </div>
            <div className="text-[11px] text-[#848E9C] leading-snug">
              Custom control of channels, levels &amp; volume
            </div>
          </div>
        </div>
      </div>

      {/* 2. Tier Comparison Grid */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 table-head-surface grid grid-cols-3 text-[11px] font-semibold text-[#848E9C]">
          <span>Capability</span>
          <span>Public / Verified</span>
          <span className="text-right text-[#F0B90B]">Advance</span>
        </div>

        <div className="divide-y divide-[#232830] text-xs bg-[#10141B]">
          <div className="px-4 py-2.5 grid grid-cols-3 items-center">
            <span className="font-medium text-[#EAECEF]">Analyze Access</span>
            <span className="text-[#848E9C] font-mono text-[11px]">1 Credit / Run</span>
            <span className="text-right font-semibold text-[#0ECB81]">Unlimited (No Cr)</span>
          </div>
          <div className="px-4 py-2.5 grid grid-cols-3 items-center">
            <span className="font-medium text-[#EAECEF]">Market Insights</span>
            <span className="text-[#848E9C]">Market Brief &amp; Regime</span>
            <span className="text-right font-semibold text-[#0ECB81]">Pools + Full Desk</span>
          </div>
          <div className="px-4 py-2.5 grid grid-cols-3 items-center">
            <span className="font-medium text-[#EAECEF]">Chart Overlays</span>
            <span className="text-[#848E9C]">None (Clean)</span>
            <span className="text-right font-semibold text-[#0ECB81]">Full Control</span>
          </div>
          <div className="px-4 py-2.5 grid grid-cols-3 items-center">
            <span className="font-medium text-[#EAECEF]">Blackmoney Opportunities</span>
            <span className="text-[#848E9C]">Locked</span>
            <span className="text-right font-semibold text-[#0ECB81]">Unlocked</span>
          </div>
          <div className="px-4 py-2.5 grid grid-cols-3 items-center">
            <span className="font-medium text-[#EAECEF]">Switch Mode View</span>
            <span className="text-[#848E9C]">Public Only</span>
            <span className="text-right font-semibold text-[#F0B90B]">Public &amp; Advance</span>
          </div>
        </div>
      </div>

      {/* 3. Activation / Active Status Card */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-[#F0B90B] shrink-0" />
            <h2 className="font-display font-semibold text-sm text-[#EAECEF]">
              {isActive ? 'Advance Membership Active' : 'Activate Advance Access'}
            </h2>
          </div>

          {!isActive && (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-semibold text-[#0ECB81] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Get Code on WhatsApp</span>
              <ExternalLink className="w-3 h-3 shrink-0" />
            </a>
          )}
        </div>

        {isActive ? (
          <div className="p-4 space-y-3 bg-[#10141B]">
            <div className="flex items-center gap-2 text-xs text-[#0ECB81] font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Advance Mode is active on your account with unlimited access.</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onOpenScanner}
                className="tactile-cta h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Flame className="w-3.5 h-3.5 shrink-0" />
                <span>Open Blackmoney</span>
              </button>
              <button
                type="button"
                onClick={onBackToChart}
                className="tactile-key h-9 px-4 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#FCD535] cursor-pointer"
              >
                Go to Chart
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleActivateSubmit} className="p-4 space-y-3 bg-[#10141B]" noValidate>
            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-2 rounded-lg bg-[#F6465D]/10 border border-[#F6465D]/35 text-xs text-[#FF8A9B]"
              >
                {errorMsg}
              </div>
            )}

            {successMsg && (
              <div
                role="status"
                className="px-3 py-2 rounded-lg bg-[#0ECB81]/10 border border-[#0ECB81]/35 text-xs text-[#34D399]"
              >
                {successMsg}
              </div>
            )}

            <div className="recessed-well rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="text-xs text-[#B7BDC6]">
                Request your Advance Access Code directly from our{' '}
                <span className="font-semibold text-[#0ECB81]">Official Support Desk</span>.
              </div>
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="tactile-key h-8 px-3 rounded-lg text-[11px] font-semibold text-[#0ECB81] hover:text-[#34D399] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span>WhatsApp</span>
                <ExternalLink className="w-3 h-3 shrink-0" />
              </a>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="bm-page-access-code"
                className="block text-xs font-medium text-[#B7BDC6]"
              >
                Advance Access Code
              </label>
              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <KeyRound className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="bm-page-access-code"
                    type={showAccessCode ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Enter access code"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    className="desk-input w-full pl-9 pr-9 py-2 text-xs font-mono tracking-wider rounded-lg"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode((v) => !v)}
                    aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#848E9C] hover:text-[#EAECEF] cursor-pointer"
                  >
                    {showAccessCode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="tactile-cta h-9 px-4 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {isSubmitting ? 'Activating...' : 'Activate Advance'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
