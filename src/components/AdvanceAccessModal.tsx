import { useEffect, useState, type FormEvent } from 'react';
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
  onSessionUpdated,
  onSignOut,
}: AdvanceAccessModalProps) {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [accessCode, setAccessCode] = useState('');
  const [showAccessCode, setShowAccessCode] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [duplicateConflict, setDuplicateConflict] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken'
  >('idle');

  useEffect(() => {
    if (!open) {
      setAuthTab('login');
      setErrorMsg(null);
      setDuplicateConflict(false);
      setUsernameStatus('idle');
      setPassword('');
      setConfirmPassword('');
      setAccessCode('');
      setShowPassword(false);
      setShowAccessCode(false);
      return;
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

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
      const res = await AuthService.signup({
        username,
        phone: cleanedPhone,
        password,
      });
      setPassword('');
      setConfirmPassword('');
      onSessionUpdated(res);
      if (res.user?.premiumActive) {
        onClose();
      }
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
    ? 'BLACKMONEY Advance Access'
    : authTab === 'login'
      ? 'Sign In'
      : 'Create Account';

  const modalSubtitle = isStepTwo
    ? 'Enter your single-use Access Code to activate Advance Mode'
    : authTab === 'login'
      ? 'Access your account, saved setups, and Advance mode'
      : 'Register your account with any international phone number';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/45 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="advance-access-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md slab-raised rounded-xl overflow-hidden bg-white">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex items-start justify-between gap-3 bg-slate-50/70">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-sky-600 shrink-0" />
              <h2
                id="advance-access-title"
                className="font-display font-bold text-base text-slate-900"
              >
                {modalTitle}
              </h2>
            </div>
            <p className="text-xs text-slate-500">{modalSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="px-3 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 space-y-1.5"
            >
              <div>{errorMsg}</div>
              {duplicateConflict && authTab === 'signup' && (
                <button
                  type="button"
                  onClick={() => {
                    setIdentifier(phone.trim() || username.trim());
                    switchAuthMode('login');
                  }}
                  className="font-semibold text-sky-700 hover:text-sky-900 underline cursor-pointer"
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
                    className="block text-xs font-medium text-slate-700"
                  >
                    Username or Phone Number
                  </label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-login-identifier"
                      type="text"
                      autoComplete="username"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="bm-login-pin"
                      className="block text-xs font-medium text-slate-700"
                    >
                      6-Digit Password
                    </label>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400">
                      {password.length}/6
                    </span>
                  </div>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-login-pin"
                      type={showPassword ? 'text' : 'password'}
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => handleDigitPasswordChange(e.target.value, setPassword)}
                      className="w-full pl-9 pr-9 py-2 text-xs font-mono tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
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
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Signing In...' : 'Sign In'}
                </button>

                <div className="pt-3 border-t border-slate-200/80 text-center text-xs text-slate-500">
                  New to BLACKMONEY?{' '}
                  <button
                    type="button"
                    onClick={() => switchAuthMode('signup')}
                    className="font-semibold text-slate-900 hover:text-sky-700 underline underline-offset-2 cursor-pointer"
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
                      className="block text-xs font-medium text-slate-700"
                    >
                      Username
                    </label>
                    <span
                      className={`text-[10px] font-medium ${
                        usernameStatus === 'available'
                          ? 'text-emerald-600'
                          : usernameStatus === 'taken'
                            ? 'text-rose-600'
                            : 'text-slate-400'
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
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-signup-username"
                      type="text"
                      autoComplete="username"
                      value={username}
                      onKeyDown={(e) => {
                        if (e.key === ' ') e.preventDefault();
                      }}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      className={`w-full pl-9 pr-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border rounded-lg focus:outline-none focus:ring-2 ${
                        usernameStatus === 'taken'
                          ? 'border-rose-300 focus:ring-rose-500/30 focus:border-rose-500'
                          : 'border-slate-200 focus:ring-sky-500/40 focus:border-sky-500'
                      }`}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="bm-signup-phone"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Phone Number
                    </label>
                    <span className="text-[10px] text-slate-400">
                      Any country · + &amp; digits
                    </span>
                  </div>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="bm-signup-phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      value={phone}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 text-xs font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="bm-signup-pin"
                        className="block text-xs font-medium text-slate-700"
                      >
                        6-Digit Password
                      </label>
                      <span className="text-[10px] font-mono tabular-nums text-slate-400">
                        {password.length}/6
                      </span>
                    </div>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bm-signup-pin"
                        type={showPassword ? 'text' : 'password'}
                        inputMode="numeric"
                        pattern="\d{6}"
                        maxLength={6}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => handleDigitPasswordChange(e.target.value, setPassword)}
                        className="w-full pl-9 pr-8 py-2 text-xs font-mono tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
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
                      className="block text-xs font-medium text-slate-700"
                    >
                      Confirm 6 Digits
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Creating Account...' : 'Create Account'}
                </button>

                <div className="pt-3 border-t border-slate-200/80 text-center text-xs text-slate-500">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchAuthMode('login')}
                    className="font-semibold text-slate-900 hover:text-sky-700 underline underline-offset-2 cursor-pointer"
                  >
                    Sign In
                  </button>
                </div>
              </form>
            )
          ) : (
            /* Step 2: Access Code Activation */
            <form onSubmit={handleActivateSubmit} className="space-y-4" noValidate>
              <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 truncate">
                    {user?.username} ·{' '}
                    <span className="font-mono font-normal text-slate-500">
                      {user?.phoneMasked}
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-700">
                    Account ready · Waiting for Access Code activation
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="text-[11px] font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap cursor-pointer"
                >
                  Switch
                </button>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="bm-access-code"
                  className="block text-xs font-medium text-slate-700"
                >
                  Single-Use Advance Access Code
                </label>
                <div className="relative">
                  <KeyRound className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="bm-access-code"
                    type={showAccessCode ? 'text' : 'password'}
                    autoComplete="off"
                    value={accessCode}
                    onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                    className="w-full pl-9 pr-9 py-2 text-xs font-mono tracking-wider text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode((v) => !v)}
                    aria-label={showAccessCode ? 'Hide access code' : 'Show access code'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showAccessCode ? (
                      <EyeOff className="w-3.5 h-3.5" />
                    ) : (
                      <Eye className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <p className="text-[11px] text-slate-500">
                  Enter the single-use Advance code issued by the BLACKMONEY administrator.
                </p>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {isSubmitting ? 'Activating Premium Access...' : 'Activate Advance Access'}
              </button>

              <div className="pt-3 border-t border-slate-200/80 text-center text-xs text-slate-500">
                <button
                  type="button"
                  onClick={onClose}
                  className="font-medium text-slate-700 hover:text-slate-950 underline underline-offset-2 cursor-pointer"
                >
                  Continue in Public View
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
