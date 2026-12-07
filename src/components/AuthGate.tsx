import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  Mail,
  RefreshCw,
  User,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { resolveAuthGateStep } from '../utils/authHelpers';
import { CimenLoader } from './CimenLoader';
import { SpotlightMascotStage } from './SpotlightMascotStage';

type AuthViewMode = 'signin' | 'forgot';

export function AuthGate() {
  const {
    workspace,
    firebaseUser,
    syncMode,
    workspaceAuthorized,
    cloudError,
    cloudPopupBlocked,
    isConnectingCloud,
    isLoadingData,
    retryCloudSync,
    disconnectCloudSync,
    loginStaff,
    requestPasswordReset,
    sessionNotice,
    clearSessionNotice,
  } = usePosStore();

  const [authView, setAuthView] = useState<AuthViewMode>('signin');
  const [fieldFocused, setFieldFocused] = useState(false);

  // Sign In state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Forgot Password state
  const [resetEmail, setResetEmail] = useState('');

  // Unified inline alerts & busy state
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const step = resolveAuthGateStep({
    syncMode,
    workspaceAuthorized,
  });

  const switchAuthView = (nextView: AuthViewMode) => {
    setAuthView(nextView);
    setError(null);
    setSuccessMessage(null);
    if (sessionNotice) clearSessionNotice();
  };

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    if (error) setError(null);
    if (successMessage) setSuccessMessage(null);
    if (sessionNotice) clearSessionNotice();
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (error) setError(null);
    if (successMessage) setSuccessMessage(null);
    if (sessionNotice) clearSessionNotice();
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    clearSessionNotice();
    setSubmitting(true);
    try {
      const res = await loginStaff(username, password);
      if (!res.ok) {
        setError(res.error || 'Sign in failed.');
      } else if (res.notice) {
        setSuccessMessage(res.notice);
        setUsername('');
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    setSubmitting(true);
    try {
      const res = await requestPasswordReset(resetEmail);
      if (!res.ok) {
        setError(res.error || 'Unable to send password reset email.');
        return;
      }
      setSuccessMessage(res.notice || 'Password reset email sent.');
    } finally {
      setSubmitting(false);
    }
  };

  const currentTabUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  const inputClassName =
    'w-full pl-10 pr-4 py-2.5 text-sm bg-white/90 border border-[#D6D8DC] rounded-xl text-[#373A40] placeholder:text-[#686D76]/75 transition-all duration-200 focus:outline-none focus:bg-white focus:border-[#373A40] focus:ring-2 focus:ring-[#373A40]/12';

  const inputWithToggleClassName =
    'w-full pl-10 pr-11 py-2.5 text-sm bg-white/90 border border-[#D6D8DC] rounded-xl text-[#373A40] placeholder:text-[#686D76]/75 transition-all duration-200 focus:outline-none focus:bg-white focus:border-[#373A40] focus:ring-2 focus:ring-[#373A40]/12';

  const primaryButtonClassName =
    'w-full min-h-[44px] py-2.5 px-5 rounded-xl bg-gradient-to-r from-[#373A40] via-[#2F3237] to-[#23262A] hover:from-[#2C2F35] hover:to-[#181A1D] active:scale-[0.99] disabled:opacity-55 disabled:pointer-events-none text-white text-sm font-semibold tracking-tight shadow-[0_10px_24px_-8px_rgba(55,58,64,0.45)] hover:shadow-[0_14px_28px_-8px_rgba(55,58,64,0.55)] transition-all duration-200 flex items-center justify-center gap-2';

  return (
    <div className="cimen-auth-backdrop min-h-screen text-[#373A40] flex flex-col justify-center items-center p-3 sm:p-6 md:p-8">
      <div className="cimen-auth-card-enter w-full max-w-5xl grid grid-cols-1 md:grid-cols-12 bg-white/85 backdrop-blur-xl border border-[#D6D8DC] rounded-[24px] overflow-hidden shadow-[0_24px_60px_-15px_rgba(55,58,64,0.16),inset_0_1px_0_0_rgba(255,255,255,0.9)]">
        {/* Left Side: Hanging Studio Spotlight + Glowing Robot Mascot + CIMEN Charcoal Identity */}
        <div className="md:col-span-5 flex">
          <SpotlightMascotStage
            workspaceName={workspace.name}
            isInteracting={fieldFocused || submitting || isConnectingCloud}
          />
        </div>

        {/* Right Side: Frosted Corporate Grayscale Authentication Panel */}
        <div className="md:col-span-7 p-5 sm:p-7 md:p-10 flex flex-col justify-center bg-white/75">
          {step === 'unauthorized-gate' && (
            <div className="cimen-panel-fade max-w-md w-full mx-auto space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-amber-800">
                  <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Workspace Access Needed</span>
                </div>
                <h2 className="text-2xl font-semibold text-[#373A40] font-display tracking-tight">
                  {firebaseUser?.email
                    ? 'Account Not Authorized'
                    : 'Cloud Sync Initialization Needed'}
                </h2>
                <p className="text-sm text-[#686D76] leading-relaxed">
                  {firebaseUser?.email ? (
                    <>
                      Signed in as{' '}
                      <span className="font-mono text-[#373A40] break-all">
                        {firebaseUser.email}
                      </span>
                      . Authorize this email under Users &amp; Staff or switch back
                      to automatic device sync.
                    </>
                  ) : (
                    'Cloud session could not read the shared workspace yet. Retry cloud sync below.'
                  )}
                </p>
              </div>

              {cloudError && (
                <div
                  role="alert"
                  className="p-3.5 text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-xl"
                >
                  {cloudError}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isLoadingData || isConnectingCloud}
                  onClick={retryCloudSync}
                  className={primaryButtonClassName}
                >
                  {isLoadingData ? (
                    <CimenLoader variant="inline" className="w-4 h-4" />
                  ) : (
                    <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{isLoadingData ? 'Checking Access...' : 'Retry Cloud Sync'}</span>
                </button>
                <button
                  type="button"
                  disabled={isConnectingCloud}
                  onClick={() => void disconnectCloudSync()}
                  className="w-full min-h-[42px] py-2 px-4 bg-white hover:bg-[#EEEEEE] border border-[#D6D8DC] disabled:opacity-60 text-[#373A40] text-xs font-medium rounded-xl transition-colors flex items-center justify-center gap-1.5"
                >
                  {isConnectingCloud && <CimenLoader variant="inline" className="w-3.5 h-3.5" />}
                  <span>
                    {isConnectingCloud ? 'Switching...' : 'Use Automatic Device Sync'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {step === 'operator-login' && isLoadingData && (
            <CimenLoader
              variant="panel"
              theme="light"
              title="Preparing POS Terminal"
              message="Synchronizing inventory catalog, pricing, and operator access..."
            />
          )}

          {step === 'operator-login' && !isLoadingData && authView === 'signin' && (
            <div key="signin" className="cimen-panel-fade max-w-md w-full mx-auto space-y-5">
              {/* Heading */}
              <div className="space-y-1.5">
                <h2 className="text-2xl sm:text-[28px] font-semibold text-[#373A40] font-display tracking-tight">
                  Welcome <span className="text-[#686D76]">Back</span>
                </h2>
                <p className="text-sm text-[#686D76] leading-relaxed">
                  Sign in to your CIMEN POS workspace to manage billing, inventory, and credit ledgers.
                </p>
              </div>

              {/* Connected Cloud Account Banner */}
              {syncMode === 'cloud' && firebaseUser?.email && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F5F6F7] border border-[#D6D8DC] text-xs text-[#373A40]">
                  <div className="flex items-center gap-2 min-w-0">
                    <Cloud className="w-3.5 h-3.5 text-[#373A40] shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      Cloud connected: <span className="font-mono font-medium">{firebaseUser.email}</span>
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isConnectingCloud}
                    onClick={() => void disconnectCloudSync()}
                    className="font-medium text-[#373A40] hover:text-black underline underline-offset-2 shrink-0 disabled:opacity-50"
                  >
                    Switch Account
                  </button>
                </div>
              )}

              {cloudError && (
                <div className="bg-[#F7F8F9] border border-[#D6D8DC] rounded-xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-[#373A40]">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Cloud Authentication Notice</span>
                    </div>
                    {syncMode === 'local' && !isConnectingCloud && (
                      <button
                        type="button"
                        onClick={retryCloudSync}
                        className="font-medium text-[#373A40] underline underline-offset-2 hover:text-black"
                      >
                        Reconnect
                      </button>
                    )}
                  </div>
                  <div role="alert" className="text-xs text-amber-900 space-y-1.5">
                    <p>{cloudError}</p>
                    {cloudPopupBlocked && (
                      <a
                        href={currentTabUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#373A40] underline underline-offset-2 hover:text-black"
                      >
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        <span>Open POS in New Browser Tab</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {sessionNotice && (
                <div
                  role="alert"
                  className="p-3.5 text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-xl flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{sessionNotice}</span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="p-3.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{successMessage}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form
                onSubmit={handleSignInSubmit}
                onFocus={() => setFieldFocused(true)}
                onBlur={() => setFieldFocused(false)}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-[#373A40] mb-1.5"
                  >
                    Username or Email
                  </label>
                  <div className="relative">
                    <User
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#686D76]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-username"
                      type="text"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      value={username}
                      onChange={(e) => handleUsernameChange(e.target.value)}
                      className={inputClassName}
                      placeholder="Enter username or email"
                      required
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-medium text-[#373A40]"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => switchAuthView('forgot')}
                      className="text-xs font-medium text-[#373A40] hover:text-black underline underline-offset-2 transition-colors"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#686D76]"
                      aria-hidden="true"
                    />
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      className={inputWithToggleClassName}
                      placeholder="Enter your password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 px-3 min-w-[44px] flex items-center justify-center text-[#686D76] hover:text-[#373A40] transition-colors"
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Eye className="w-4 h-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting || isLoadingData}
                  className={primaryButtonClassName}
                >
                  {submitting ? (
                    <CimenLoader variant="inline" className="w-4 h-4" />
                  ) : (
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                </button>
              </form>
            </div>
          )}

          {step === 'operator-login' && !isLoadingData && authView === 'forgot' && (
            <div key="forgot" className="cimen-panel-fade max-w-md w-full mx-auto space-y-5">
              <div className="space-y-1.5">
                <h2 className="text-2xl font-semibold text-[#373A40] font-display tracking-tight">
                  Reset <span className="text-[#686D76]">Password</span>
                </h2>
                <p className="text-sm text-[#686D76] leading-relaxed">
                  Enter the email address registered with your cloud account to receive a password reset link.
                </p>
              </div>

              {successMessage && (
                <div
                  role="status"
                  className="p-3.5 text-xs bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{successMessage}</span>
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3.5 text-xs bg-red-50 border border-red-200 text-red-800 rounded-xl flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form
                onSubmit={handleForgotSubmit}
                onFocus={() => setFieldFocused(true)}
                onBlur={() => setFieldFocused(false)}
                className="space-y-4"
              >
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-medium text-[#373A40] mb-1.5"
                  >
                    Registered Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#686D76]"
                      aria-hidden="true"
                    />
                    <input
                      id="forgot-email"
                      type="email"
                      autoComplete="email"
                      value={resetEmail}
                      onChange={(e) => {
                        setResetEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      className={inputClassName}
                      placeholder="operator@example.com"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className={primaryButtonClassName}
                >
                  {submitting ? (
                    <CimenLoader variant="inline" className="w-4 h-4" />
                  ) : (
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>{submitting ? 'Sending Link...' : 'Send Reset Link'}</span>
                </button>
              </form>

              <div className="p-3.5 rounded-xl bg-[#F7F8F9] border border-[#D6D8DC] text-xs text-[#686D76] leading-relaxed">
                Signing in with a terminal username without an email? Ask the store Master Administrator to reset your PIN/password under{' '}
                <span className="text-[#373A40] font-medium">Users &amp; Staff → Reset Password</span>.
              </div>

              <div className="pt-2 border-t border-[#E5E7EB]">
                <button
                  type="button"
                  onClick={() => switchAuthView('signin')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#373A40] hover:text-black"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
