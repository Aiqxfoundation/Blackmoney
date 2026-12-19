import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  KeyRound,
  Lock,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import {
  AuthService,
  type AuthSessionResponse,
  type PublicAuthUser,
} from '../services/AuthService';
import { formatCleanError } from '../utils/errorMessage';
import { NoticeBanner } from './NoticeBanner';

interface AdvanceModePageProps {
  user: PublicAuthUser;
  token: string | null;
  onSessionUpdated: (res: AuthSessionResponse) => void;
  onBackToChart: () => void;
  onOpenScanner: () => void;
}

type CellState = {
  label: string;
  tone: 'locked' | 'included' | 'advance' | 'muted';
};

interface PlanRow {
  feature: string;
  unverified: CellState;
  verified: CellState;
  advance: CellState;
}

const ADMIN_WHATSAPP_NUMBER = '+923166698983';

const PLAN_ROWS: PlanRow[] = [
  {
    feature: 'Chart Analysis',
    unverified: { label: 'Locked', tone: 'locked' },
    verified: { label: '1 credit each', tone: 'muted' },
    advance: { label: 'Unlimited', tone: 'advance' },
  },
  {
    feature: 'Market Summary',
    unverified: { label: 'Basic', tone: 'muted' },
    verified: { label: 'Full', tone: 'included' },
    advance: { label: 'Full', tone: 'included' },
  },
  {
    feature: 'Signals & Calculator',
    unverified: { label: 'Locked', tone: 'locked' },
    verified: { label: 'Included', tone: 'included' },
    advance: { label: 'Included', tone: 'included' },
  },
  {
    feature: 'Chart Overlays',
    unverified: { label: 'Locked', tone: 'locked' },
    verified: { label: 'Locked', tone: 'locked' },
    advance: { label: 'Included', tone: 'advance' },
  },
  {
    feature: '15M Opportunities',
    unverified: { label: 'Locked', tone: 'locked' },
    verified: { label: 'Locked', tone: 'locked' },
    advance: { label: 'Included', tone: 'advance' },
  },
];

function PlanCell({ cell }: { cell: CellState }) {
  if (cell.tone === 'locked') {
    return (
      <span className="inline-flex items-center gap-1 text-xs text-[#5E6673] whitespace-nowrap">
        <Lock className="w-3 h-3 shrink-0" />
        <span>{cell.label}</span>
      </span>
    );
  }

  if (cell.tone === 'advance') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F0B90B] whitespace-nowrap">
        <Check className="w-3.5 h-3.5 text-[#0ECB81] shrink-0" />
        <span>{cell.label}</span>
      </span>
    );
  }

  if (cell.tone === 'included') {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0ECB81] whitespace-nowrap">
        <Check className="w-3.5 h-3.5 shrink-0" />
        <span>{cell.label}</span>
      </span>
    );
  }

  return (
    <span className="text-xs font-mono text-[#B7BDC6] tabular-nums whitespace-nowrap">
      {cell.label}
    </span>
  );
}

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
  const isVerified = Boolean(user.isVerified || user.verificationStatus === 'VERIFIED');
  const currentTier = user.isAdmin
    ? 'Admin'
    : isActive
      ? 'Advance'
      : isVerified
        ? 'Verified'
        : 'Unverified';

  const whatsappUrl = `https://wa.me/${ADMIN_WHATSAPP_NUMBER.replace(/\D/g, '')}?text=${encodeURIComponent(
    `BLACKMONEY Advance Request\nUsername: ${user.username}`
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
      setErrorMsg('Please enter a valid access code.');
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
      setSuccessMsg('Advance is now active on your account.');
    } catch (err) {
      setErrorMsg(formatCleanError(err, 'Invalid access code.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Advance"
      className="w-full min-w-0 flex flex-col gap-3"
    >
      {/* 1. Concise Header */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-[#181D25] border-b border-[#2B3139] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#0ECB81]' : 'text-[#F0B90B]'}`}
            />
            <h1 className="font-display font-bold text-base text-[#EAECEF] truncate">
              Advance
            </h1>
          </div>

          <button
            type="button"
            onClick={onBackToChart}
            className="tactile-key h-8 px-3 rounded-lg text-xs font-medium text-[#EAECEF] hover:text-[#FCD535] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#F0B90B] shrink-0" />
            <span>Chart</span>
          </button>
        </div>

        <div className="px-4 py-4 bg-[#10141B] space-y-1">
          <h2 className="font-display font-semibold text-lg text-[#EAECEF] tracking-tight text-balance">
            {isActive ? 'Your Advance Plan is Active' : 'Upgrade to Advance'}
          </h2>
          <p className="text-xs text-[#B7BDC6] leading-relaxed max-w-2xl">
            {isActive
              ? 'Everything on the platform is unlocked for your account with no usage limits.'
              : 'Get unlimited chart analyses, full overlay controls, and live 15-minute setups.'}
          </p>
        </div>
      </div>

      {/* 2. Single Source of Truth: Plan Comparison */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[#181D25] border-b border-[#232830] flex items-center justify-between gap-2">
          <h2 className="font-display font-semibold text-sm text-[#EAECEF]">
            Compare Plans
          </h2>
          <span className="text-[11px] font-mono text-[#848E9C] truncate">
            {user.username} · {currentTier}
          </span>
        </div>

        <div className="overflow-x-auto bg-[#10141B]">
          <table className="w-full min-w-[520px] text-xs border-collapse">
            <thead>
              <tr className="table-head-surface border-b border-[#232830] text-[10px] uppercase tracking-wider text-[#848E9C]">
                <th className="py-2.5 px-4 text-left font-medium">Feature</th>
                <th className="py-2.5 px-3.5 text-left font-medium">Unverified</th>
                <th className="py-2.5 px-3.5 text-left font-medium">Verified</th>
                <th className="py-2.5 px-4 text-right font-semibold text-[#F0B90B]">
                  Advance
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#232830]">
              {PLAN_ROWS.map((row) => (
                <tr key={row.feature} className="hover:bg-[#181D25]/60 transition-colors">
                  <td className="py-3 px-4 font-medium text-[#EAECEF] whitespace-nowrap">
                    {row.feature}
                  </td>
                  <td className="py-3 px-3.5">
                    <PlanCell cell={row.unverified} />
                  </td>
                  <td className="py-3 px-3.5">
                    <PlanCell cell={row.verified} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    <PlanCell cell={row.advance} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 3. Simple Action Section */}
      <div className="slab-surface rounded-xl overflow-hidden">
        <div className="px-4 py-2.5 bg-[#181D25] border-b border-[#2B3139] flex items-center gap-2">
          {isActive ? (
            <CheckCircle2 className="w-4 h-4 text-[#0ECB81] shrink-0" />
          ) : (
            <KeyRound className="w-4 h-4 text-[#F0B90B] shrink-0" />
          )}
          <h2 className="font-display font-semibold text-sm text-[#EAECEF]">
            {isActive ? 'Ready to Trade' : 'How to Activate'}
          </h2>
        </div>

        {isActive ? (
          <div className="p-4 bg-[#10141B] flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenScanner}
              className="tactile-cta h-9 px-4 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 shrink-0" />
              <span>Open 15M Opportunities</span>
            </button>
            <button
              type="button"
              onClick={onBackToChart}
              className="tactile-key h-9 px-4 rounded-lg text-xs font-semibold text-[#EAECEF] hover:text-[#FCD535] whitespace-nowrap cursor-pointer"
            >
              Go to Chart
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-[#232830] bg-[#10141B]">
            <div className="p-4 flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-[#EAECEF]">1. Request a Code</h3>
                <p className="text-xs text-[#848E9C] leading-relaxed">
                  Message our team on WhatsApp with your username to get an activation code.
                </p>
              </div>

              <div>
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="tactile-key h-9 px-3.5 rounded-lg text-xs font-semibold text-[#0ECB81] hover:text-[#34D399] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Message on WhatsApp</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              </div>
            </div>

            <form onSubmit={handleActivateSubmit} className="p-4 space-y-3" noValidate>
              <label
                htmlFor="bm-page-access-code"
                className="block text-xs font-semibold text-[#EAECEF]"
              >
                2. Enter Your Code
              </label>

              {errorMsg && <NoticeBanner tone="error" message={errorMsg} />}
              {successMsg && <NoticeBanner tone="success" message={successMsg} />}

              <div className="flex items-center gap-2">
                <div className="relative flex-1 min-w-0">
                  <KeyRound className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="bm-page-access-code"
                    type={showAccessCode ? 'text' : 'password'}
                    autoComplete="off"
                    placeholder="Paste activation code"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    className="desk-input w-full h-9 pl-9 pr-9 text-xs font-mono tracking-wider rounded-lg"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode((v) => !v)}
                    aria-label={showAccessCode ? 'Hide code' : 'Show code'}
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
                  {isSubmitting ? 'Checking...' : 'Activate'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </section>
  );
}
