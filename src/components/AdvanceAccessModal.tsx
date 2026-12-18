import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Phone, ShieldCheck, User, X } from 'lucide-react';
import {
  AuthRequestError,
  AuthService,
  type AuthSessionResponse,
  type PublicAuthUser,
} from '../services/AuthService';

interface AdvanceAccessModalProps {
  open: boolean;
  onClose: () => void;
  user: PublicAuthUser | null;
  token: string | null;
  initialTab?: 'login' | 'signup';
  initialReferralCode?: string;
  onSessionUpdated: (res: AuthSessionResponse) => void;
  onSignOut: () => void;
}

const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,24}$/;
const SIX_DIGIT_REGEX = /^\d{6}$/;

export function AdvanceAccessModal({
  open,
  onClose,
  user,
  token,
  initialTab = 'login',
  initialReferralCode = '',
  onSessionUpdated,
  onSignOut,
}: AdvanceAccessModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>(initialTab);
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [showPassword, setShowPassword] = useState(false);

  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateConflict, setDuplicateConflict] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setAuthTab(initialTab);
      setErrorMsg(null);
      setDuplicateConflict(false);
      if (initialReferralCode) {
        setReferralCode(
          initialReferralCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16)
        );
      }
    } else if (!open && wasOpenRef.current) {
      setAuthTab(initialTab);
      setErrorMsg(null);
      setDuplicateConflict(false);
      setUsernameStatus('idle');
      setPassword('');
      setConfirmPassword('');
      setAccessCode('');
      setShowPassword(false);
      setShowAccessCode(false);
    }
    wasOpenRef.current = open;
  }, [open, initialTab, initialReferralCode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  useEffect(() => {
    if (!open || user || authTab !== 'signup') {
      setUsernameStatus('idle');
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      setUsernameStatus('idle');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = window.setTimeout(() => {
      void AuthService.checkUsernameAvailability(username)
        .then((res) => {
          if (cancelled) return;
          if (!res.valid) {
            setUsernameStatus('idle');
          } else {
            setUsernameStatus(res.available ? 'available' : 'taken');
          }
        })
        .catch(() => {
          if (!cancelled) setUsernameStatus('idle');
        });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, user, authTab, username]);

  if (!open) return null;

  const isStepTwo = Boolean(user && !user.premiumActive);

  const handleDigitPasswordChange = (
    raw: string,
    setter: (val: string) => void
  ) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 6);
    setter(digitsOnly);
  };

  const handlePhoneChange = (raw: string) => {
    const trimmed = raw.trimStart();
    const hasLeadingPlus = trimmed.startsWith('+');
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 15);
    setPhone(hasLeadingPlus ? `+${digitsOnly}` : digitsOnly);
  };

  const handleUsernameChange = (raw: string) => {
    const cleaned = raw
      .replace(/\s+/g, '')
      .replace(/[^a-zA-Z0-9_.-]/g, '')
      .slice(0, 24);
    setUsername(cleaned);
  };

  const switchAuthMode = (nextMode: 'login' | 'signup') => {
    setAuthTab(nextMode);
    setErrorMsg(null);
    setDuplicateConflict(false);
    setUsernameStatus('idle');
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDuplicateConflict(false);

    const cleanedPhone = phone.replace(/[\s()-]/g, '').trim();

    if (/\s/.test(username)) {
      setErrorMsg('Spaces are not allowed in username.');
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      setErrorMsg(
        'Username must be 3–24 characters using letters, numbers, dots, hyphens, or underscores (no spaces).'
      );
      return;
    }
    if (usernameStatus === 'taken') {
      setErrorMsg('This username is already taken. Please choose a unique username.');
      return;
    }
    if (!/^\+?[0-9]{7,15}$/.test(cleanedPhone)) {
      setErrorMsg('Enter a valid phone number with country code (7–15 digits).');
      return;
    }
    if (!SIX_DIGIT_REGEX.test(password)) {
      setErrorMsg('Password must be exactly 6 numeric digits.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg('6-digit passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanedRef = referralCode.trim().toUpperCase();
      const res = await AuthService.signup({
        username,
        phone: cleanedPhone,
        password,
        ...(cleanedRef ? { referralCode: cleanedRef } : {}),
      });
      setPassword('');
      setConfirmPassword('');
      onSessionUpdated(res);
      onClose();
    } catch (err) {
      if (err instanceof AuthRequestError && err.status === 409) {
        setDuplicateConflict(true);
      }
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedId = identifier.trim();
    if (!trimmedId) {
      setErrorMsg('Enter your username or phone number.');
      return;
    }
    if (!SIX_DIGIT_REGEX.test(password)) {
      setErrorMsg('Enter your 6-digit password.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await AuthService.login({
        identifier: trimmedId,
        password,
      });
      setPassword('');
      onSessionUpdated(res);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleActivateSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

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
      if (res.user?.premiumActive) {
        onClose();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid Access Code.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle = isStepTwo
    ? 'Upgrade Advance Mode'
    : authTab === 'login'
      ? 'Sign In'
      : 'Create Account';

  const modalSubtitle = isStepTwo
    ? 'Unlimited access · Overlays · Blackmoney Opportunities · No credits required'
    : authTab === 'login'
      ? 'Access your account, saved setups, and Advance mode'
      : 'Register your account with any international phone number';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="advance-access-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md slab-raised rounded-xl overflow-hidden bg-[#14181F]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#2B3139] flex items-start justify-between gap-3 bg-[#181D25]">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F0B90B] shrink-0" />
              <h2
                id="advance-access-title"
                className="font-display font-bold text-base text-[#EAECEF]"
              >
                {modalTitle}
              </h2>
            </div>
            <p className="text-xs text-[#848E9C]">{modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-[#848E9C] hover:text-[#EAECEF] hover:bg-[#232830] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-lg bg-[#F6465D]/10 border border-[#F6465D]/35 text-xs text-[#FF8A9B] space-y-1.5"
            >
              <div>{errorMsg}</div>
              {duplicateConflict && authTab === 'signup' && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(phone.trim() || username.trim());
                    switchAuthMode('login');
                  }}
                  className="font-semibold text-[#F0B90B] hover:text-[#FCD535] underline cursor-pointer"
                >
                  Sign In with this account
                </button>
              )}
            </div>
          )}

          {!isStepTwo ? (
            authTab === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div className="space-y-1">
                  <label
                    htmlFor="bm-login-identifier"
                    className="block text-xs font-medium text-[#B7BDC6]"
                  >
                    Username or Phone Number
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="desk-input w-full pl-9 pr-3 py-2 text-xs font-mono rounded-lg"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="bm-login-pin"
                      className="block text-xs font-medium text-[#B7BDC6]"
                    >
                      6-Digit Password
                    </label>
                    <span className="text-[10px] font-mono tabular-nums text-[#848E9C]">
                      {password.length}/6
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-login-pin"
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => handleDigitPasswordChange(e.target.value, setPassword)}
                      className="desk-input w-full pl-9 pr-9 py-2 text-xs font-mono tracking-widest rounded-lg"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#848E9C] hover:text-[#EAECEF] cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Signing In...' : 'Sign In'}
                </button>

                <div className="pt-3 border-t border-[#2B3139] text-center text-xs text-[#848E9C]">
                  New to BLACKMONEY?{' '}
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signup')}
                    className="font-semibold text-[#F0B90B] hover:text-[#FCD535] underline underline-offset-2 cursor-pointer"
                  >
                    Create Account
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSignupSubmit} className="space-y-3.5" noValidate>
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bm-signup-username"
                      className="block text-xs font-medium text-[#B7BDC6]"
                    >
                      Username
                    </label>
                    <span
                      className={`text-[10px] font-medium ${
                        usernameStatus === 'available'
                          ? 'text-[#0ECB81]'
                          : usernameStatus === 'taken'
                            ? 'text-[#F6465D]'
                            : 'text-[#848E9C]'
                      }`}
                    >
                      {usernameStatus === 'checking'
                        ? 'Checking...'
                        : usernameStatus === 'available'
                          ? 'Available'
                          : usernameStatus === 'taken'
                            ? 'Already taken'
                            : 'Unique · No spaces'}
                    </span>
                  </div>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-signup-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onKeyDown={(e) => {
                        if (e.key === ' ') e.preventDefault();
                      }}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      className={`desk-input w-full pl-9 pr-3 py-2 text-xs font-mono rounded-lg ${
                        usernameStatus === 'taken'
                          ? '!border-[#F6465D]'
                          : ''
                      }`}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bm-signup-phone"
                      className="block text-xs font-medium text-[#B7BDC6]"
                    >
                      Phone Number
                    </label>
                    <span className="text-[10px] text-[#848E9C]">
                      Any country · + &amp; digits
                    </span>
                  </div>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-signup-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      className="desk-input w-full pl-9 pr-3 py-2 text-xs font-mono tabular-nums rounded-lg"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="bm-signup-pin"
                        className="block text-xs font-medium text-[#B7BDC6]"
                      >
                        6-Digit Password
                      </label>
                      <span className="text-[10px] font-mono tabular-nums text-[#848E9C]">
                        {password.length}/6
                      </span>
                    </div>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bm-signup-pin"
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => handleDigitPasswordChange(e.target.value, setPassword)}
                        className="desk-input w-full pl-9 pr-8 py-2 text-xs font-mono tracking-widest rounded-lg"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#848E9C] hover:text-[#EAECEF] cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="bm-signup-pin-confirm"
                      className="block text-xs font-medium text-[#B7BDC6]"
                    >
                      Confirm 6 Digits
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bm-signup-pin-confirm"
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) =>
                          handleDigitPasswordChange(e.target.value, setConfirmPassword)
                        }
                        className="desk-input w-full pl-9 pr-3 py-2 text-xs font-mono tracking-widest rounded-lg"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bm-signup-referral"
                      className="block text-xs font-medium text-[#B7BDC6]"
                    >
                      Referral Code
                    </label>
                    <span className="text-[10px] text-[#848E9C]">Optional</span>
                  </div>
                  <input
                    id="bm-signup-referral"
                    type="text"
                    value={referralCode}
                    onChange={(e) =>
                      setReferralCode(
                        e.target.value
                          .toUpperCase()
                          .replace(/[^A-Z0-9]/g, '')
                          .slice(0, 16)
                      )
                    }
                    placeholder="e.g. BM7X9K2Q"
                    className="desk-input w-full px-3 py-2 text-xs font-mono tracking-wider rounded-lg"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Creating Account...' : 'Create Account'}
                </button>

                <div className="pt-3 border-t border-[#2B3139] text-center text-xs text-[#848E9C]">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchAuthMode('login')}
                    className="font-semibold text-[#F0B90B] hover:text-[#FCD535] underline underline-offset-2 cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            )
          ) : (
            /* Step 2: Advance Mode Activation */
            <form onSubmit={handleActivateSubmit} className="space-y-3.5" noValidate>
              <div className="px-3.5 py-2.5 rounded-lg bg-[#10141B] border border-[#2B3139] flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-[#EAECEF] truncate">
                    {user?.username} ·{' '}
                    <span className="font-mono font-normal text-[#848E9C]">
                      {user?.phoneMasked}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono font-semibold text-[#F0B90B]">
                    Unlimited Access · Blackmoney Opportunities · Overlays Included
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-[11px] font-medium text-[#848E9C] hover:text-[#EAECEF] whitespace-nowrap cursor-pointer"
                >
                  Switch
                </button>
              </div>

              <div className="grid grid-cols-3 divide-x divide-[#232830] rounded-lg border border-[#2B3139] bg-[#10141B] text-[11px]">
                <div className="px-2.5 py-2">
                  <div className="text-[#848E9C]">Blackmoney</div>
                  <div className="font-semibold text-[#F0B90B]">Unlocked</div>
                </div>
                <div className="px-2.5 py-2">
                  <div className="text-[#848E9C]">Analyze</div>
                  <div className="font-semibold text-[#0ECB81]">Unlimited</div>
                </div>
                <div className="px-2.5 py-2">
                  <div className="text-[#848E9C]">Overlays</div>
                  <div className="font-semibold text-[#EAECEF]">Unlocked</div>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="bm-access-code"
                    className="block text-xs font-medium text-[#B7BDC6]"
                  >
                    Advance Access Code
                  </label>
                  <a
                    href={`https://wa.me/923166698983?text=${encodeURIComponent(
                      `BLACKMONEY Advance Mode Request\nUsername: ${user?.username ?? ''}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-semibold text-[#0ECB81] hover:underline"
                  >
                    Get Code on WhatsApp
                  </a>
                </div>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-[#848E9C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="bm-access-code"
                    type={showAccessCode ? 'text' : 'password'}
                    autoComplete="off"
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
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F0B90B] hover:bg-[#FCD535] disabled:opacity-60 text-[#0B0E11] text-xs font-semibold transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Activating Advance Mode...' : 'Activate Advance Access'}
              </button>

              <div className="pt-3 border-t border-[#2B3139] text-center text-xs text-[#848E9C]">
                <button
                  type="button"
                  onClick={onClose}
                  className="font-medium text-[#B7BDC6] hover:text-[#F0B90B] underline underline-offset-2 cursor-pointer"
                >
                  Continue with Credits
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
