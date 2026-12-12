import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  KeyRound,
  LayoutDashboard,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import {
  AuthRequestError,
  AuthService,
  type AccessCodeStatus,
  type AdminManagedAccessCode,
  type AdminManagedUser,
  type AdminOverviewResponse,
  type AdminTwoFactorSetupResponse,
  type GeneratedAccessCodeItem,
  type PublicAuthUser,
} from '../services/AuthService';
import { formatTimestampUTC } from '../utils/formatters';

interface SecretAdminPanelProps {
  open: boolean;
  onClose: () => void;
  user: PublicAuthUser | null;
  token: string | null;
  adminToken: string | null;
  onAdminTokenChange: (nextAdminToken: string | null) => void;
  onTwoFactorStatusChange: (enabled: boolean) => void;
  onSessionExpired?: () => void;
}

type AdminPage = 'OVERVIEW' | 'CODES' | 'USERS' | 'SECURITY';
type UserFilter = 'ALL' | 'PREMIUM' | 'PENDING';
type CodeFilter = 'ALL' | AccessCodeStatus;

const PAGE_LABELS: Record<AdminPage, string> = {
  OVERVIEW: 'Overview',
  CODES: 'Access Codes',
  USERS: 'Users',
  SECURITY: 'Security & 2FA',
};

function formatSecretBlocks(secret: string): string {
  return secret.replace(/(.{4})/g, '$1 ').trim();
}

export function SecretAdminPanel({
  open,
  onClose,
  user,
  token,
  adminToken,
  onAdminTokenChange,
  onTwoFactorStatusChange,
  onSessionExpired,
}: SecretAdminPanelProps) {
  const [activePage, setActivePage] = useState<AdminPage>('OVERVIEW');
  const [statusLoading, setStatusLoading] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState<boolean>(
    Boolean(user?.twoFactorEnabled)
  );
  const [setupData, setSetupData] = useState<AdminTwoFactorSetupResponse | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [recoveryCodesToSave, setRecoveryCodesToSave] = useState<string[] | null>(null);
  const [copiedRecovery, setCopiedRecovery] = useState(false);

  const [verifyCode, setVerifyCode] = useState('');
  const [useRecoveryMode, setUseRecoveryMode] = useState(false);

  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);

  // Access Code Generator State
  const [codeNote, setCodeNote] = useState('');
  const [codeCount, setCodeCount] = useState<number>(1);
  const [generatingCodes, setGeneratingCodes] = useState(false);
  const [freshCodes, setFreshCodes] = useState<GeneratedAccessCodeItem[]>([]);
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [copiedAllFresh, setCopiedAllFresh] = useState(false);
  const [codeFilter, setCodeFilter] = useState<CodeFilter>('ALL');
  const [revokingCodeId, setRevokingCodeId] = useState<string | null>(null);

  // Users Directory State
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<UserFilter>('ALL');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Security & 2FA Management State
  const [securityCodeInput, setSecurityCodeInput] = useState('');
  const [confirmReset2FA, setConfirmReset2FA] = useState(false);
  const [securityBusy, setSecurityBusy] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const adminTokenRef = useRef<string | null>(adminToken);
  adminTokenRef.current = adminToken;
  const onAdminTokenChangeRef = useRef(onAdminTokenChange);
  onAdminTokenChangeRef.current = onAdminTokenChange;
  const onTwoFactorStatusChangeRef = useRef(onTwoFactorStatusChange);
  onTwoFactorStatusChangeRef.current = onTwoFactorStatusChange;
  const onSessionExpiredRef = useRef(onSessionExpired);
  onSessionExpiredRef.current = onSessionExpired;
  const initRunIdRef = useRef<number>(0);

  const loadOverview = useCallback(async (activeToken: string, activeAdminToken: string) => {
    setLoadingOverview(true);
    try {
      const data = await AuthService.getAdminOverview(activeToken, activeAdminToken);
      setOverview(data);
      setErrorMsg(null);
    } catch (err) {
      if (err instanceof AuthRequestError && err.status === 401) {
        onAdminTokenChangeRef.current(null);
        setOverview(null);
        if (err.message.toLowerCase().includes('authentication required')) {
          onSessionExpiredRef.current?.();
          return;
        }
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const initializePanel = useCallback(async () => {
    if (!open || !token || !user?.isAdmin) return;
    const runId = ++initRunIdRef.current;
    setErrorMsg(null);
    setStatusLoading(true);

    try {
      const currentAdminToken = adminTokenRef.current;
      const status = await AuthService.getAdminStatus(token, currentAdminToken);
      if (initRunIdRef.current !== runId) return;

      setTwoFactorEnabled(status.twoFactorEnabled);
      onTwoFactorStatusChangeRef.current(status.twoFactorEnabled);

      if (!status.twoFactorEnabled) {
        const started = await AuthService.startAdminTwoFactorSetup(token);
        if (initRunIdRef.current !== runId) return;
        setSetupData(started);
      } else if (status.adminSessionValid && currentAdminToken) {
        await loadOverview(token, currentAdminToken);
      } else if (!status.adminSessionValid && currentAdminToken) {
        onAdminTokenChangeRef.current(null);
      }
    } catch (err) {
      if (initRunIdRef.current !== runId) return;
      if (err instanceof AuthRequestError && err.status === 401) {
        onAdminTokenChangeRef.current(null);
        onSessionExpiredRef.current?.();
        return;
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to check admin status.');
    } finally {
      if (initRunIdRef.current === runId) {
        setStatusLoading(false);
      }
    }
  }, [open, token, user?.isAdmin, loadOverview]);

  useEffect(() => {
    if (!open || !token || !user?.isAdmin) {
      initRunIdRef.current += 1;
      setStatusLoading(false);
      setSetupCode('');
      setVerifyCode('');
      setSecurityCodeInput('');
      setConfirmDeleteId(null);
      setConfirmReset2FA(false);
      setErrorMsg(null);
      return;
    }
    void initializePanel();
    return () => {
      initRunIdRef.current += 1;
    };
  }, [open, token, user?.isAdmin, initializePanel]);

  useEffect(() => {
    if (!setupData?.otpauthUri) {
      setQrDataUrl(null);
      setQrError(false);
      return;
    }
    let active = true;
    setQrError(false);
    void QRCode.toDataURL(setupData.otpauthUri, {
      width: 200,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) {
          setQrDataUrl(url);
          setQrError(false);
        }
      })
      .catch(() => {
        if (active) {
          setQrDataUrl(null);
          setQrError(true);
        }
      });
    return () => {
      active = false;
    };
  }, [setupData?.otpauthUri]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const filteredUsers = useMemo<AdminManagedUser[]>(() => {
    const list = overview?.users ?? [];
    const q = userSearch.trim().toLowerCase();
    return list.filter((u) => {
      if (userFilter === 'PREMIUM' && !u.premiumActive) return false;
      if (userFilter === 'PENDING' && u.premiumActive) return false;
      if (!q) return true;
      return (
        u.username.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.phoneMasked.toLowerCase().includes(q)
      );
    });
  }, [overview?.users, userSearch, userFilter]);

  const filteredCodes = useMemo<AdminManagedAccessCode[]>(() => {
    const list = overview?.accessCodes ?? [];
    if (codeFilter === 'ALL') return list;
    return list.filter((c) => c.status === codeFilter);
  }, [overview?.accessCodes, codeFilter]);

  if (!open || !user?.isAdmin) return null;

  const copyToClipboard = async (text: string, onDone: () => void) => {
    try {
      await navigator.clipboard.writeText(text);
      onDone();
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleConfirm2FASetup = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    const cleaned = setupCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMsg('Enter the 6-digit code shown in your authenticator app.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await AuthService.confirmAdminTwoFactorSetup(token, cleaned);
      setSetupCode('');
      setSetupData(null);
      setTwoFactorEnabled(true);
      onTwoFactorStatusChangeRef.current(true);
      onAdminTokenChangeRef.current(res.adminToken);
      setRecoveryCodesToSave(res.recoveryCodes);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to confirm 2FA code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerify2FA = async (e: FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setErrorMsg(null);
    const trimmed = verifyCode.trim();
    if (!trimmed) {
      setErrorMsg(
        useRecoveryMode
          ? 'Enter a one-time recovery code.'
          : 'Enter the 6-digit code from your authenticator app.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await AuthService.verifyAdminTwoFactor(token, trimmed);
      setVerifyCode('');
      onAdminTokenChangeRef.current(res.adminToken);
      await loadOverview(token, res.adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid verification code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGenerateCodes = async (countOverride?: number) => {
    if (!token || !adminToken) return;
    setErrorMsg(null);
    setGeneratingCodes(true);
    try {
      const res = await AuthService.generateAccessCodes(token, adminToken, {
        count: countOverride ?? codeCount,
        note: codeNote.trim(),
      });
      setFreshCodes((prev) => [...res.generated, ...prev]);
      setCodeNote('');
      await loadOverview(token, adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate Access Codes.');
    } finally {
      setGeneratingCodes(false);
    }
  };

  const handleRevokeCode = async (codeId: string) => {
    if (!token || !adminToken) return;
    setErrorMsg(null);
    setRevokingCodeId(codeId);
    try {
      await AuthService.revokeAccessCode(token, adminToken, codeId);
      await loadOverview(token, adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to revoke Access Code.');
    } finally {
      setRevokingCodeId(null);
    }
  };

  const handleToggleUserPremium = async (target: AdminManagedUser) => {
    if (!token || !adminToken || target.isAdmin) return;
    setBusyUserId(target.id);
    setErrorMsg(null);
    try {
      await AuthService.setUserPremiumAccess(token, adminToken, target.id, !target.premiumActive);
      await loadOverview(token, adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update user access.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (targetId: string) => {
    if (!token || !adminToken) return;
    setBusyUserId(targetId);
    setErrorMsg(null);
    try {
      await AuthService.deleteUserAccount(token, adminToken, targetId);
      setConfirmDeleteId(null);
      await loadOverview(token, adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete user.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleRegenerateRecovery = async () => {
    if (!token || !adminToken) return;
    setErrorMsg(null);
    const cleaned = securityCodeInput.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMsg('Enter your current 6-digit authenticator code first.');
      return;
    }
    setSecurityBusy(true);
    try {
      const res = await AuthService.regenerateAdminRecoveryCodes(token, adminToken, cleaned);
      setSecurityCodeInput('');
      setRecoveryCodesToSave(res.recoveryCodes);
      await loadOverview(token, adminToken);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to regenerate recovery codes.');
    } finally {
      setSecurityBusy(false);
    }
  };

  const handleReset2FA = async () => {
    if (!token || !adminToken) return;
    setErrorMsg(null);
    const cleaned = securityCodeInput.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setErrorMsg('Enter your current 6-digit authenticator code to reset 2FA.');
      return;
    }
    setSecurityBusy(true);
    try {
      const res = await AuthService.resetAdminTwoFactor(token, adminToken, cleaned);
      setSecurityCodeInput('');
      setConfirmReset2FA(false);
      setTwoFactorEnabled(false);
      onTwoFactorStatusChangeRef.current(false);
      onAdminTokenChangeRef.current(null);
      setOverview(null);
      setFreshCodes([]);
      setSetupData({
        secretBase32: res.secretBase32,
        otpauthUri: res.otpauthUri,
        accountLabel: res.accountLabel,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reset 2FA.');
    } finally {
      setSecurityBusy(false);
    }
  };

  const isConsoleUnlocked = Boolean(twoFactorEnabled && adminToken && !recoveryCodesToSave);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#F4F6F9] text-slate-900 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-admin-title"
    >
      <div className="max-w-7xl mx-auto p-3 sm:p-5 space-y-4">
        {/* Top Console Header */}
        <header className="h-14 px-4 slab-surface rounded-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
            <span
              id="secret-admin-title"
              className="font-display font-bold text-sm sm:text-base text-slate-900 whitespace-nowrap"
            >
              BLACKMONEY
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-sm font-medium text-slate-600 whitespace-nowrap">
              Admin
            </span>
            {isConsoleUnlocked && (
              <>
                <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                  /
                </span>
                <span className="hidden sm:inline text-xs sm:text-sm font-semibold text-slate-900 whitespace-nowrap">
                  {PAGE_LABELS[activePage]}
                </span>
              </>
            )}
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500">
            <span>{user.username}</span>
            <span aria-hidden="true">·</span>
            <span>
              {!twoFactorEnabled
                ? 'One-Time 2FA Setup'
                : adminToken
                ? '2FA Verified'
                : '2FA Verification Required'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {adminToken && (
              <button
                type="button"
                onClick={() => {
                  onAdminTokenChangeRef.current(null);
                  setOverview(null);
                  setFreshCodes([]);
                  setSecurityCodeInput('');
                  setConfirmDeleteId(null);
                  setConfirmReset2FA(false);
                }}
                className="tactile-key px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 hover:text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Lock</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="tactile-key px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-800 hover:text-slate-950 flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span>Return to Chart</span>
            </button>
          </div>
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-3"
          >
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-600 hover:text-rose-900 font-semibold cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Loading State */}
        {statusLoading ? (
          <div className="slab-surface rounded-xl p-10 text-center text-xs font-mono text-slate-500">
            Verifying administrator security status...
          </div>
        ) : recoveryCodesToSave ? (
          /* One-Time Recovery Codes Backup Screen */
          <section className="max-w-lg mx-auto slab-surface rounded-xl p-6 space-y-4">
            <div className="space-y-1">
              <h2 className="font-display font-bold text-base text-slate-900">
                Save Your Backup Recovery Codes
              </h2>
              <p className="text-xs text-slate-600 leading-relaxed">
                Two-Factor Authentication is active. Store these 6 one-time recovery codes in a
                safe place — each code can unlock the Admin Console once if your authenticator app
                is unavailable.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 p-3.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs tabular-nums text-slate-900">
              {recoveryCodesToSave.map((code) => (
                <div
                  key={code}
                  className="px-2.5 py-1.5 rounded bg-white border border-slate-200/80 text-center"
                >
                  {code}
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  void copyToClipboard(recoveryCodesToSave.join('\n'), () => {
                    setCopiedRecovery(true);
                    window.setTimeout(() => setCopiedRecovery(false), 2000);
                  })
                }
                className="tactile-key px-4 py-2 rounded-lg text-xs font-medium text-slate-800 flex items-center gap-1.5 cursor-pointer"
              >
                {copiedRecovery ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Copied Codes</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy All Codes</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setRecoveryCodesToSave(null);
                  if (token && adminToken) {
                    void loadOverview(token, adminToken);
                  }
                }}
                className="flex-1 py-2 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                Continue to Admin Console
              </button>
            </div>
          </section>
        ) : !twoFactorEnabled ? (
          /* One-Time 2FA Enrollment */
          <section className="max-w-2xl mx-auto slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80">
            <div className="px-5 py-4 bg-slate-50/70 space-y-1">
              <h2 className="font-display font-bold text-base text-slate-900">
                One-Time 2FA Setup
              </h2>
              <p className="text-xs text-slate-600">
                Set up your authenticator app once using the QR code or secret key below. After
                this setup, the Admin Console will only ask for a 6-digit code to unlock.
              </p>
            </div>

            <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div className="flex flex-col items-center justify-center p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="BLACKMONEY Admin 2FA QR Code"
                    className="w-44 h-44 rounded-lg"
                  />
                ) : (
                  <div className="w-44 h-44 flex flex-col items-center justify-center gap-2 bg-slate-100 rounded-lg p-3 text-center">
                    <span className="text-xs text-slate-500">
                      {!setupData
                        ? 'Setup key unavailable'
                        : qrError
                        ? 'QR unavailable — use key below'
                        : 'Generating QR...'}
                    </span>
                    {!setupData && (
                      <button
                        type="button"
                        onClick={() => void initializePanel()}
                        className="tactile-key px-3 py-1.5 rounded-md text-[11px] font-medium text-slate-800 cursor-pointer"
                      >
                        Retry 2FA Setup
                      </button>
                    )}
                  </div>
                )}
                {setupData && (
                  <div className="w-full space-y-1.5 text-center">
                    <div className="text-[11px] text-slate-500">Secret Setup Key</div>
                    <div className="px-2.5 py-1.5 rounded bg-slate-50 border border-slate-200 font-mono text-[11px] text-slate-800 break-all select-all">
                      {formatSecretBlocks(setupData.secretBase32)}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void copyToClipboard(setupData.secretBase32, () => {
                          setCopiedSecret(true);
                          window.setTimeout(() => setCopiedSecret(false), 2000);
                        })
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-700 hover:text-sky-900 cursor-pointer"
                    >
                      {copiedSecret ? (
                        <>
                          <Check className="w-3 h-3 text-emerald-600" />
                          <span>Copied Key</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Secret Key</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              <form onSubmit={handleConfirm2FASetup} className="space-y-4">
                <div className="space-y-1">
                  <div className="text-xs font-semibold text-slate-900">
                    Confirm Authenticator Code
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Scan the QR code or enter the secret key in Google Authenticator or Authy, then
                    submit the 6-digit code shown.
                  </p>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="bm-admin-setup-code"
                    className="block text-xs font-medium text-slate-700"
                  >
                    6-Digit Verification Code
                  </label>
                  <input
                    id="bm-admin-setup-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={setupCode}
                    onChange={(e) => setSetupCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="w-full px-3 py-2.5 text-center text-base font-mono tracking-[0.35em] text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                    required
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting || !setupData}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Verifying...' : 'Verify & Complete 2FA Setup'}
                </button>
              </form>
            </div>
          </section>
        ) : !adminToken ? (
          /* 2FA Challenge Gate */
          <section className="max-w-md mx-auto slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80">
            <div className="px-5 py-4 bg-slate-50/70 space-y-1">
              <div className="flex items-center gap-2">
                <Lock className="w-4 h-4 text-sky-600 shrink-0" />
                <h2 className="font-display font-bold text-base text-slate-900">
                  Admin 2FA Verification
                </h2>
              </div>
              <p className="text-xs text-slate-600">
                Enter your 6-digit authenticator code to open the Admin Console.
              </p>
            </div>

            <form onSubmit={handleVerify2FA} className="p-5 space-y-4">
              <div className="space-y-1">
                <label
                  htmlFor="bm-admin-verify-code"
                  className="block text-xs font-medium text-slate-700"
                >
                  {useRecoveryMode ? 'One-Time Recovery Code' : '6-Digit Authenticator Code'}
                </label>
                <input
                  id="bm-admin-verify-code"
                  type="text"
                  inputMode={useRecoveryMode ? 'text' : 'numeric'}
                  maxLength={useRecoveryMode ? 24 : 6}
                  autoComplete="one-time-code"
                  value={verifyCode}
                  onChange={(e) =>
                    setVerifyCode(
                      useRecoveryMode
                        ? e.target.value.toUpperCase()
                        : e.target.value.replace(/\D/g, '').slice(0, 6)
                    )
                  }
                  placeholder={useRecoveryMode ? 'BM-XXXX-XXXX' : '000000'}
                  className={`w-full px-3 py-2.5 text-center font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500 ${
                    useRecoveryMode ? 'text-sm tracking-wider' : 'text-base tracking-[0.35em]'
                  }`}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Unlocking...' : 'Unlock Admin Console'}
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setUseRecoveryMode((v) => !v);
                    setVerifyCode('');
                    setErrorMsg(null);
                  }}
                  className="text-xs font-medium text-sky-700 hover:text-sky-900 cursor-pointer"
                >
                  {useRecoveryMode
                    ? 'Use 6-digit authenticator code instead'
                    : 'Use a backup recovery code'}
                </button>
              </div>
            </form>
          </section>
        ) : (
          /* Multi-Page Sidebar Admin Console */
          <div className="flex flex-col lg:flex-row gap-4 items-start">
            {/* Sidebar Navigation (240px on Desktop, Horizontal Tab Bar on Mobile) */}
            <aside className="w-full lg:w-60 shrink-0 slab-surface rounded-xl overflow-hidden flex flex-col">
              <nav
                aria-label="Admin Console Pages"
                className="p-2 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1"
              >
                {(
                  [
                    {
                      id: 'OVERVIEW' as const,
                      label: 'Overview',
                      Icon: LayoutDashboard,
                      count: null,
                    },
                    {
                      id: 'CODES' as const,
                      label: 'Access Codes',
                      Icon: KeyRound,
                      count: overview?.stats.unusedCodes ?? null,
                    },
                    {
                      id: 'USERS' as const,
                      label: 'Users',
                      Icon: Users,
                      count: overview?.stats.totalUsers ?? null,
                    },
                    {
                      id: 'SECURITY' as const,
                      label: 'Security & 2FA',
                      Icon: ShieldCheck,
                      count: null,
                    },
                  ]
                ).map(({ id, label, Icon, count }) => {
                  const active = activePage === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setActivePage(id)}
                      className={`px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 transition-all cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-slate-900 text-white font-semibold'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{label}</span>
                      </span>
                      {count !== null && (
                        <span
                          className={`font-mono tabular-nums text-[11px] ${
                            active ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="hidden lg:block px-4 py-3 border-t border-slate-200/80 bg-slate-50/60 space-y-0.5 text-[11px]">
                <div className="font-semibold text-slate-800">
                  {overview?.stats.adminUsername ?? 'Bilawal'} · Primary Admin
                </div>
                <div className="font-mono tabular-nums text-slate-500">
                  {overview?.stats.adminPhone ?? '+923166695606'}
                </div>
              </div>
            </aside>

            {/* Active Admin Page Viewport */}
            <main className="flex-1 min-w-0 w-full space-y-4">
              {activePage === 'OVERVIEW' && (
                <div className="space-y-4">
                  {/* 4-Column Summary Strip */}
                  <section className="slab-surface rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Total Users</div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                        {overview ? overview.stats.totalUsers : '—'}
                      </div>
                    </div>
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Advance Active</div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-emerald-700">
                        {overview ? overview.stats.premiumUsers : '—'}
                      </div>
                    </div>
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Unused Codes</div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-sky-700">
                        {overview ? overview.stats.unusedCodes : '—'}
                      </div>
                    </div>
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Redeemed Codes</div>
                      <div className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900">
                        {overview ? overview.stats.redeemedCodes : '—'}
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {/* Quick Single-Use Code Generator */}
                    <section className="slab-surface rounded-xl p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <h2 className="font-display font-semibold text-sm text-slate-900">
                            Quick Generate Member Code
                          </h2>
                          <p className="text-xs text-slate-500">
                            Issue a single-use code to upgrade one new member to Advance Mode.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setActivePage('CODES')}
                          className="text-xs font-medium text-sky-700 hover:text-sky-900 whitespace-nowrap cursor-pointer"
                        >
                          All Codes
                        </button>
                      </div>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={codeNote}
                          onChange={(e) => setCodeNote(e.target.value)}
                          placeholder="Optional member note (e.g. Ali)"
                          maxLength={60}
                          className="flex-1 px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                        />
                        <button
                          type="button"
                          disabled={generatingCodes}
                          onClick={() => void handleGenerateCodes(1)}
                          className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{generatingCodes ? 'Generating...' : 'Generate Code'}</span>
                        </button>
                      </div>

                      {freshCodes.length > 0 && (
                        <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-[11px] text-slate-500">Latest Generated Code</div>
                            <div className="font-mono text-sm font-bold text-slate-900 tracking-wider">
                              {freshCodes[0].plaintextCode}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void copyToClipboard(freshCodes[0].plaintextCode, () => {
                                setCopiedCodeId(freshCodes[0].id);
                                window.setTimeout(() => setCopiedCodeId(null), 2000);
                              })
                            }
                            className="tactile-key px-3 py-1.5 rounded-md text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedCodeId === freshCodes[0].id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </section>

                    {/* Recent Registered Members */}
                    <section className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80">
                      <div className="px-5 py-3.5 flex items-center justify-between gap-2">
                        <h2 className="font-display font-semibold text-sm text-slate-900">
                          Recent Users
                        </h2>
                        <button
                          type="button"
                          onClick={() => setActivePage('USERS')}
                          className="text-xs font-medium text-sky-700 hover:text-sky-900 cursor-pointer"
                        >
                          Manage Users
                        </button>
                      </div>
                      <div className="divide-y divide-slate-200/70">
                        {(overview?.users ?? []).slice(0, 5).map((u) => (
                          <div
                            key={u.id}
                            className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">
                                {u.username}
                              </div>
                              <div className="font-mono tabular-nums text-[11px] text-slate-500">
                                {u.phone}
                              </div>
                            </div>
                            <div className="text-right whitespace-nowrap">
                              <div
                                className={
                                  u.premiumActive
                                    ? 'font-medium text-emerald-700'
                                    : 'font-medium text-amber-700'
                                }
                              >
                                {u.isAdmin
                                  ? 'Admin · Advance'
                                  : u.premiumActive
                                  ? 'Advance Active'
                                  : 'Public Only'}
                              </div>
                              <div className="font-mono tabular-nums text-[10px] text-slate-400">
                                {formatTimestampUTC(u.createdAt)}
                              </div>
                            </div>
                          </div>
                        ))}
                        {(!overview || overview.users.length === 0) && (
                          <div className="px-5 py-6 text-center text-xs text-slate-500">
                            No registered users yet.
                          </div>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              )}

              {activePage === 'CODES' && (
                <div className="space-y-4">
                  {/* Generator Panel */}
                  <section className="slab-surface rounded-xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h2 className="font-display font-semibold text-sm text-slate-900">
                          Generate Single-Use Advance Access Codes
                        </h2>
                        <p className="text-xs text-slate-500">
                          Each generated code activates one member account and expires immediately
                          after redemption.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => token && adminToken && void loadOverview(token, adminToken)}
                        disabled={loadingOverview}
                        className="tactile-key px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 flex items-center gap-1.5 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`}
                        />
                        <span>Refresh</span>
                      </button>
                    </div>

                    <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                      <input
                        type="text"
                        value={codeNote}
                        onChange={(e) => setCodeNote(e.target.value)}
                        placeholder="Optional label (e.g. Member name or batch note)"
                        maxLength={60}
                        className="flex-1 px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      />

                      <div className="flex items-center recessed-well p-1 rounded-lg shrink-0">
                        {[1, 3, 5].map((qty) => (
                          <button
                            key={qty}
                            type="button"
                            onClick={() => setCodeCount(qty)}
                            className={`px-3 py-1 text-xs font-mono tabular-nums font-medium rounded-md cursor-pointer ${
                              codeCount === qty
                                ? 'tactile-key text-slate-900 font-semibold'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            {qty}x
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={generatingCodes}
                        onClick={() => void handleGenerateCodes()}
                        className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>
                          {generatingCodes
                            ? 'Generating...'
                            : codeCount === 1
                            ? 'Generate Code'
                            : `Generate ${codeCount} Codes`}
                        </span>
                      </button>
                    </div>

                    {overview?.accessCodeConfig.envOverrideActive && (
                      <div className="text-[11px] text-slate-500">
                        Note: Environment secret ADVANCE_ACCESS_CODE is also active alongside
                        single-use codes.
                      </div>
                    )}

                    {/* Freshly Generated Codes Ready to Copy */}
                    {freshCodes.length > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-xs font-semibold text-slate-900">
                              Ready to Share ({freshCodes.length})
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Copy and send these plaintext codes now — only masked prefixes are
                              retained in the log below.
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  freshCodes.map((c) => c.plaintextCode).join('\n'),
                                  () => {
                                    setCopiedAllFresh(true);
                                    window.setTimeout(() => setCopiedAllFresh(false), 2000);
                                  }
                                )
                              }
                              className="tactile-key px-3 py-1.5 rounded-lg text-xs font-medium text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedAllFresh ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Copied All</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy All</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setFreshCodes([])}
                              className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {freshCodes.map((item) => (
                            <div
                              key={item.id}
                              className="px-3 py-2 rounded-lg bg-white border border-slate-200 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <div className="font-mono text-xs font-bold text-slate-900 tracking-wider">
                                  {item.plaintextCode}
                                </div>
                                {item.note && (
                                  <div className="text-[11px] text-slate-500 truncate">
                                    {item.note}
                                  </div>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void copyToClipboard(item.plaintextCode, () => {
                                    setCopiedCodeId(item.id);
                                    window.setTimeout(() => setCopiedCodeId(null), 2000);
                                  })
                                }
                                aria-label={`Copy ${item.plaintextCode}`}
                                className="p-1.5 rounded text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer shrink-0"
                              >
                                {copiedCodeId === item.id ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Access Codes Audit Table */}
                  <section className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80">
                    <div className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
                      <h3 className="font-display font-semibold text-sm text-slate-900">
                        Issued Access Codes
                      </h3>
                      <div className="flex items-center recessed-well p-1 rounded-lg">
                        {(
                          [
                            ['ALL', 'All'],
                            ['UNUSED', 'Unused'],
                            ['REDEEMED', 'Redeemed'],
                            ['REVOKED', 'Revoked'],
                          ] as Array<[CodeFilter, string]>
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setCodeFilter(key)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-all ${
                              codeFilter === key
                                ? 'tactile-key text-slate-900 font-semibold'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500">
                            <th className="py-2.5 px-4 font-medium">Code</th>
                            <th className="py-2.5 px-4 font-medium">Label</th>
                            <th className="py-2.5 px-4 font-medium">Status</th>
                            <th className="py-2.5 px-4 font-medium">Redeemed By</th>
                            <th className="py-2.5 px-4 font-medium">Created</th>
                            <th className="py-2.5 px-4 font-medium text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/70">
                          {filteredCodes.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-8 text-center text-slate-500">
                                No Access Codes in this filter yet. Generate one above to get
                                started.
                              </td>
                            </tr>
                          ) : (
                            filteredCodes.map((code) => (
                              <tr key={code.id} className="hover:bg-slate-50/70 transition-colors">
                                <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                                  {code.maskedCode}
                                </td>
                                <td className="py-2.5 px-4 text-slate-600 max-w-[180px] truncate">
                                  {code.note || '—'}
                                </td>
                                <td className="py-2.5 px-4 whitespace-nowrap font-medium">
                                  {code.status === 'UNUSED' ? (
                                    <span className="text-sky-700">Unused</span>
                                  ) : code.status === 'REDEEMED' ? (
                                    <span className="text-emerald-700">Redeemed</span>
                                  ) : (
                                    <span className="text-rose-700">Revoked</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                                  {code.redeemedByUsername ? (
                                    <span>
                                      {code.redeemedByUsername} ·{' '}
                                      <span className="font-mono text-slate-500">
                                        {code.redeemedByPhone}
                                      </span>
                                    </span>
                                  ) : (
                                    '—'
                                  )}
                                </td>
                                <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                  {formatTimestampUTC(code.createdAt)}
                                </td>
                                <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                  {code.status === 'UNUSED' ? (
                                    <button
                                      type="button"
                                      disabled={revokingCodeId === code.id}
                                      onClick={() => void handleRevokeCode(code.id)}
                                      className="tactile-key px-2.5 py-1 rounded-md text-[11px] font-medium text-rose-700 hover:text-rose-900 inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      <span>Revoke</span>
                                    </button>
                                  ) : (
                                    <span className="text-[11px] text-slate-400">Closed</span>
                                  )}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {activePage === 'USERS' && (
                <section className="slab-surface rounded-xl overflow-hidden divide-y divide-slate-200/80">
                  <div className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display font-semibold text-sm text-slate-900">
                        Registered Users
                      </h2>
                      <p className="text-xs text-slate-500">
                        Visible exclusively to Bilawal (+923166695606).
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search user or phone..."
                          className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                        />
                      </div>

                      <div className="flex items-center recessed-well p-1 rounded-lg">
                        {(
                          [
                            ['ALL', 'All'],
                            ['PREMIUM', 'Advance'],
                            ['PENDING', 'Pending'],
                          ] as Array<[UserFilter, string]>
                        ).map(([key, label]) => (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setUserFilter(key)}
                            className={`px-2.5 py-1 text-xs font-medium rounded-md cursor-pointer transition-all ${
                              userFilter === key
                                ? 'tactile-key text-slate-900 font-semibold'
                                : 'text-slate-500 hover:text-slate-900'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => token && adminToken && void loadOverview(token, adminToken)}
                        disabled={loadingOverview}
                        aria-label="Refresh users"
                        className="tactile-key p-1.5 rounded-lg text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`}
                        />
                      </button>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200/80 bg-slate-50/70 text-slate-500">
                          <th className="py-2.5 px-4 font-medium">Username</th>
                          <th className="py-2.5 px-4 font-medium">Phone Number</th>
                          <th className="py-2.5 px-4 font-medium">Role</th>
                          <th className="py-2.5 px-4 font-medium">Access</th>
                          <th className="py-2.5 px-4 font-medium">Registered</th>
                          <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200/70">
                        {loadingOverview && !overview ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-500 font-mono">
                              Loading accounts...
                            </td>
                          </tr>
                        ) : filteredUsers.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-6 text-center text-slate-500">
                              No matching user accounts found.
                            </td>
                          </tr>
                        ) : (
                          filteredUsers.map((account) => (
                            <tr
                              key={account.id}
                              className="hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                                {account.username}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                {account.phone}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                {account.isAdmin ? (
                                  <span className="font-semibold text-sky-700">Primary Admin</span>
                                ) : (
                                  <span className="text-slate-600">Member</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                {account.premiumActive ? (
                                  <span className="font-medium text-emerald-700">
                                    Advance Active
                                  </span>
                                ) : (
                                  <span className="font-medium text-amber-700">Public Only</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                {formatTimestampUTC(account.createdAt)}
                              </td>
                              <td className="py-2.5 px-4 text-right whitespace-nowrap">
                                {account.isAdmin ? (
                                  <span className="text-[11px] text-slate-400">Protected</span>
                                ) : (
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      disabled={busyUserId === account.id}
                                      onClick={() => void handleToggleUserPremium(account)}
                                      className={`tactile-key px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ${
                                        account.premiumActive
                                          ? 'text-amber-700 hover:text-amber-900'
                                          : 'text-emerald-700 hover:text-emerald-900'
                                      }`}
                                    >
                                      {account.premiumActive ? (
                                        <>
                                          <UserX className="w-3 h-3" />
                                          <span>Revoke</span>
                                        </>
                                      ) : (
                                        <>
                                          <UserCheck className="w-3 h-3" />
                                          <span>Grant Advance</span>
                                        </>
                                      )}
                                    </button>

                                    {confirmDeleteId === account.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={busyUserId === account.id}
                                          onClick={() => void handleDeleteUser(account.id)}
                                          className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer"
                                        >
                                          Confirm
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="px-2 py-1 rounded text-slate-500 hover:text-slate-900 text-[11px] cursor-pointer"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(account.id)}
                                        aria-label={`Remove ${account.username}`}
                                        title="Delete user account"
                                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {activePage === 'SECURITY' && (
                <div className="space-y-4">
                  <section className="slab-surface rounded-xl grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Hardcoded Admin</div>
                      <div className="text-sm font-semibold text-slate-900">
                        {overview?.stats.adminUsername ?? 'Bilawal'} ·{' '}
                        <span className="font-mono font-normal text-slate-600">
                          {overview?.stats.adminPhone ?? '+923166695606'}
                        </span>
                      </div>
                    </div>
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">2FA Protection</div>
                      <div className="text-sm font-semibold text-emerald-700">
                        Enabled (One-Time Setup Completed)
                      </div>
                    </div>
                    <div className="px-5 py-4 space-y-0.5">
                      <div className="text-xs text-slate-500">Backup Recovery Codes</div>
                      <div className="text-sm font-mono tabular-nums font-semibold text-slate-900">
                        {overview ? `${overview.stats.remainingRecoveryCodes} remaining` : '—'}
                      </div>
                    </div>
                  </section>

                  <section className="slab-surface rounded-xl p-5 space-y-3">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-sky-600" />
                      <h2 className="font-display font-semibold text-sm text-slate-900">
                        2FA Recovery &amp; Re-Enrollment
                      </h2>
                    </div>
                    <p className="text-xs text-slate-500">
                      Enter your current 6-digit authenticator code to regenerate backup recovery
                      codes or re-enroll a new authenticator device.
                    </p>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={securityCodeInput}
                        onChange={(e) =>
                          setSecurityCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))
                        }
                        placeholder="Current 6-digit code"
                        className="sm:w-48 px-3 py-2 text-xs font-mono tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40"
                      />
                      <button
                        type="button"
                        disabled={securityBusy}
                        onClick={() => void handleRegenerateRecovery()}
                        className="tactile-key px-3.5 py-2 rounded-lg text-xs font-medium text-slate-800 hover:text-slate-950 cursor-pointer whitespace-nowrap"
                      >
                        Regenerate Recovery Codes
                      </button>
                      {confirmReset2FA ? (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={securityBusy}
                            onClick={() => void handleReset2FA()}
                            className="px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Confirm Reset 2FA
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmReset2FA(false)}
                            className="px-2.5 py-2 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReset2FA(true)}
                          className="px-3.5 py-2 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-medium cursor-pointer whitespace-nowrap"
                        >
                          Re-enroll Authenticator
                        </button>
                      )}
                    </div>
                  </section>
                </div>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}
