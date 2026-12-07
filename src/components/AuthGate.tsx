import React, { useState } from 'react';
import {
  AlertCircle,
  Cloud,
  ExternalLink,
  Eye,
  EyeOff,
  Lock,
  LogIn,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { resolveAuthGateStep } from '../utils/authHelpers';
import { CimenLoader } from './CimenLoader';

export function AuthGate() {
  const {
    firebaseUser,
    syncMode,
    workspaceAuthorized,
    cloudError,
    cloudPopupBlocked,
    isConnectingCloud,
    isLoadingData,
    connectCloudSync,
    retryCloudSync,
    disconnectCloudSync,
    loginStaff,
    sessionNotice,
    clearSessionNotice,
  } = usePosStore();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const step = resolveAuthGateStep({
    syncMode,
    workspaceAuthorized,
  });

  const handleUsernameChange = (value: string) => {
    setUsername(value);
    if (error) setError(null);
    if (sessionNotice) clearSessionNotice();
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (error) setError(null);
    if (sessionNotice) clearSessionNotice();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    clearSessionNotice();
    setSubmitting(true);
    try {
      const res = await loginStaff(username, password);
      if (!res.ok) {
        setError(res.error || 'Sign in failed.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currentTabUrl =
    typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div className="min-h-screen bg-[#EEEEEE] text-[#373A40] flex flex-col justify-center items-center p-3 sm:p-6 md:p-8">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
        {/* Left Corporate Identity Panel */}
        <div className="md:col-span-5 bg-[#373A40] text-white p-6 md:p-8 flex flex-col justify-between gap-6 md:gap-8">
          <div className="space-y-3 md:space-y-4">
            <p className="text-xs font-mono tracking-wide text-[#D6D8DC]">
              CIMEN · +251 911 71 54 87
            </p>
            <h1 className="text-xl md:text-2xl font-semibold leading-snug tracking-tight">
              CIMEN Construction &amp; Construction Materials Supply
            </h1>
            <p className="hidden md:block text-sm text-[#D6D8DC] leading-relaxed">
              Point-of-sale billing with 15% VAT invoicing, stock and supplier
              receiving, operating expenses, contractor credit receivables, and
              financial valuation reporting.
            </p>
          </div>

          <div className="border-t border-white/15 pt-4 md:pt-6 space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-medium text-[#EEEEEE]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Multi-Terminal Cloud Workspace</span>
            </div>
            <p className="hidden md:block text-xs text-[#D6D8DC]/85 leading-relaxed">
              Sales, inventory levels, credit balances, and financial reports
              stay synchronized across authorized store terminals.
            </p>
          </div>
        </div>

        {/* Right Panel: Operator Username & Password Login */}
        <div className="md:col-span-7 p-5 sm:p-6 md:p-8 flex flex-col justify-center">
          {step === 'unauthorized-gate' && (
            <div className="max-w-sm w-full mx-auto space-y-5">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-amber-800">
                  <AlertCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Workspace Access Needed</span>
                </div>
                <h2 className="text-xl font-semibold text-[#373A40]">
                  {firebaseUser?.email
                    ? 'Google Account Not Authorized'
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
                  className="p-3 text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-md"
                >
                  {cloudError}
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={isLoadingData || isConnectingCloud}
                  onClick={retryCloudSync}
                  className="w-full py-2.5 px-4 bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-60 text-white text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-2"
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
                  className="w-full py-2 px-4 border border-[#D6D8DC] hover:bg-[#EEEEEE] disabled:opacity-60 text-[#373A40] text-xs font-medium rounded-md transition-colors flex items-center justify-center gap-1.5"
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
              title="Preparing POS Terminal"
              message="Synchronizing inventory catalog, pricing, and operator access..."
            />
          )}

          {step === 'operator-login' && !isLoadingData && (
            <div className="max-w-sm w-full mx-auto space-y-5">
              {syncMode === 'local' && !isConnectingCloud && cloudError && (
                <div className="bg-[#F7F8F9] border border-[#D6D8DC] rounded-md p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-[#373A40]">
                      <Cloud className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Cloud Connection Interrupted</span>
                    </div>
                    <button
                      type="button"
                      onClick={retryCloudSync}
                      className="font-medium text-[#373A40] underline underline-offset-2 hover:text-black"
                    >
                      Reconnect
                    </button>
                  </div>
                  <div role="alert" className="text-xs text-amber-900 space-y-1">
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

              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#686D76]">
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Operator Sign-In</span>
                </div>
                <h2 className="text-xl font-semibold text-[#373A40]">
                  Sign in to POS Terminal
                </h2>
              </div>

              {sessionNotice && (
                <div
                  role="alert"
                  className="p-3 text-xs bg-amber-50 border border-amber-300 text-amber-900 rounded-md"
                >
                  {sessionNotice}
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="p-3 text-xs bg-red-50 border border-red-200 text-red-800 rounded-md"
                >
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-xs font-medium text-[#373A40] mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    autoComplete="username"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => handleUsernameChange(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D6D8DC] rounded-md text-[#373A40] focus:outline-none focus:border-[#373A40]"
                    placeholder="Enter username"
                    required
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-medium text-[#373A40] mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => handlePasswordChange(e.target.value)}
                      className="w-full pl-3 pr-10 py-2 text-sm bg-white border border-[#D6D8DC] rounded-md text-[#373A40] focus:outline-none focus:border-[#373A40]"
                      placeholder="Enter password"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      className="absolute inset-y-0 right-0 px-3 flex items-center text-[#686D76] hover:text-[#373A40]"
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
                  className="w-full py-2.5 px-4 bg-[#373A40] hover:bg-[#2a2d32] disabled:opacity-50 text-white text-sm font-medium rounded-md transition-colors flex items-center justify-center gap-2"
                >
                  {submitting || isLoadingData ? (
                    <CimenLoader variant="inline" className="w-4 h-4" />
                  ) : (
                    <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  )}
                  <span>
                    {submitting
                      ? 'Verifying...'
                      : isLoadingData
                        ? 'Preparing Workspace...'
                        : 'Open POS Terminal'}
                  </span>
                </button>
              </form>

              <div className="pt-4 border-t border-[#E5E7EB] flex flex-wrap items-center justify-between gap-2 text-xs text-[#686D76]">
                <span>Contact your store administrator for account access.</span>
                {syncMode === 'cloud' && (
                  firebaseUser?.email ? (
                    <button
                      type="button"
                      disabled={isConnectingCloud}
                      onClick={() => void disconnectCloudSync()}
                      className="font-medium text-[#373A40] underline underline-offset-2 hover:text-black disabled:opacity-50"
                    >
                      Switch Google Account
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={isConnectingCloud}
                      onClick={() => void connectCloudSync()}
                      className="font-medium text-[#373A40] underline underline-offset-2 hover:text-black disabled:opacity-50"
                    >
                      {isConnectingCloud ? 'Connecting...' : 'Google Sign-In'}
                    </button>
                  )
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
