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
  canSetupInitialCode: boolean;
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
  canSetupInitialCode,
  onSessionUpdated,
  onSignOut,
}: AdvanceAccessModalProps) {
  const [authTab, setAuthTab] = useState<'signup' | 'login'>('signup');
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

  useEffect(() => {
    if (!open) {
      setErrorMsg(null);
      setDuplicateConflict(false);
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

  if (!open) return null;

  const isStepTwo = Boolean(user && !user.premiumActive);

  const handleDigitPasswordChange = (
    raw: string,
    setter: (val: string) => void
  ) => {
    const digitsOnly = raw.replace(/\D/g, '').slice(0, 6);
    setter(digitsOnly);
  };

  const handleSignupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setDuplicateConflict(false);

    const trimmedUser = username.trim();
    const cleanedPhone = phone.replace(/[\s()-]/g, '').trim();

    if (!USERNAME_REGEX.test(trimmedUser)) {
      setErrorMsg(
        'Username must be 3–24 characters using letters, numbers, dots, hyphens, or underscores.'
      );
      return;
    }
    if (!/^\+?[0-9]{7,15}$/.test(cleanedPhone)) {
      setErrorMsg('Enter a valid phone number (7–15 digits, optional + prefix).');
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
        username: trimmedUser,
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
      if (res.user?.premiumActive) {
        onClose();
      }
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
                BLACKMONEY Advance Access
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              {isStepTwo
                ? 'Step 2 of 2 · Enter Access Code to activate Premium Mode'
                : 'Step 1 of 2 · Account verification before Access Code activation'}
            </p>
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
                    setAuthTab('login');
                    setIdentifier(phone.trim() || username.trim());
                    setDuplicateConflict(false);
                    setErrorMsg(null);
                  }}
                  className="font-semibold text-sky-700 hover:text-sky-900 underline cursor-pointer"
                >
                  Switch to Sign In with this account
                </button>
              )}
            </div>
          )}

          {!isStepTwo ? (
            <>
              {/* Step 1 Tabs */}
              <div className="grid grid-cols-2 recessed-well p-1 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('signup');
                    setDuplicateConflict(false);
                    setErrorMsg(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                    authTab === 'signup'
                      ? 'tactile-key text-slate-900 font-semibold'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthTab('login');
                    setErrorMsg(null);
                  }}
                  className={`py-1.5 text-xs font-medium rounded-md transition-all cursor-pointer ${
                    authTab === 'login'
                      ? 'tactile-key text-slate-900 font-semibold'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
              </div>

              {authTab === 'signup' ? (
                <form onSubmit={handleSignupSubmit} className="space-y-3.5" noValidate>
                  <div className="space-y-1">
                    <label
                      htmlFor="bm-signup-username"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Username
                    </label>
                    <div className="relative">
                      <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bm-signup-username"
                        type="text"
                        autoComplete="username"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="e.g. trader_alex"
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="bm-signup-phone"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Phone Number
                    </label>
                    <div className="relative">
                      <Phone className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="bm-signup-phone"
                        type="tel"
                        autoComplete="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+1 555 234 5678"
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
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
                          placeholder="••••••"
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
                          placeholder="••••••"
                          className="w-full pl-9 pr-3 py-2 text-xs font-mono tracking-widest text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                          required
                        />
                      </div>
                    </div>
                  </div>

                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Creating an account registers your profile in Public View. You will enter your
                    Access Code on the next step to activate Advance Mode.
                  </p>

                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {isSubmitting ? 'Creating Account...' : 'Continue to Access Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-3.5" noValidate>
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
                        placeholder="Username or +1 555..."
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/40 focus:border-sky-500"
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor="bm-login-pin"
                      className="block text-xs font-medium text-slate-700"
                    >
                      6-Digit Password
                    </label>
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
                        placeholder="••••••"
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
                </form>
              )}
            </>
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
                    placeholder="BM-XXXX-XXXX"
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
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
