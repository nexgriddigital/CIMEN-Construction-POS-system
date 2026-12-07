import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { StaffUser } from '../types/pos';
import { getRoleDisplayLabel } from '../utils/authHelpers';

interface WelcomeTransitionProps {
  user: StaffUser;
  workspaceName: string;
  onComplete: () => void;
}

const WELCOME_HOLD_MS = 1750;
const WELCOME_EXIT_MS = 380;

export function WelcomeTransition({
  user,
  workspaceName,
  onComplete,
}: WelcomeTransitionProps) {
  const [exiting, setExiting] = useState(false);

  const dismissNow = React.useCallback(() => {
    setExiting(true);
  }, []);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReducedMotion ? 750 : WELCOME_HOLD_MS;
    const holdTimer = window.setTimeout(() => {
      setExiting(true);
    }, holdMs);

    return () => {
      window.clearTimeout(holdTimer);
    };
  }, []);

  useEffect(() => {
    if (!exiting) return;
    const exitTimer = window.setTimeout(() => {
      onComplete();
    }, WELCOME_EXIT_MS);
    return () => {
      window.clearTimeout(exitTimer);
    };
  }, [exiting, onComplete]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') {
        e.preventDefault();
        dismissNow();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dismissNow]);

  const roleLabel = getRoleDisplayLabel(user.role);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`Welcome, ${user.name}`}
      className={`cimen-auth-backdrop fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 transition-all duration-[380ms] ease-out ${
        exiting ? 'opacity-0 scale-[1.015] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      <div className="cimen-welcome-stage w-full max-w-lg bg-white/90 backdrop-blur-xl border border-[#D6D8DC] rounded-[24px] px-7 py-10 sm:px-12 sm:py-12 text-center shadow-[0_24px_60px_-15px_rgba(55,58,64,0.16),inset_0_1px_0_0_rgba(255,255,255,0.9)]">
        {/* Architectural Isometric Keystone Mark */}
        <div className="cimen-welcome-mark flex justify-center mb-5">
          <svg
            width="64"
            height="64"
            viewBox="0 0 80 80"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="select-none"
          >
            <path
              d="M40 16 L66 29 L40 42 L14 29 Z"
              fill="#FFFFFF"
              stroke="#373A40"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M14 29 L40 42 L40 66 L14 53 Z"
              fill="#4A4E56"
              stroke="#373A40"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M40 42 L66 29 L66 53 L40 66 Z"
              fill="#373A40"
              stroke="#373A40"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path
              d="M40 22 L56 30 L40 38 L24 30 Z"
              fill="#EEEEEE"
              stroke="#686D76"
              strokeWidth="0.9"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        {/* Quiet Workspace Kicker */}
        <p className="cimen-welcome-word text-xs font-medium text-[#686D76] tracking-wide mb-2">
          {workspaceName}
        </p>

        {/* Hero Greeting */}
        <h1 className="font-display text-3xl sm:text-4xl tracking-tight leading-tight flex flex-wrap items-baseline justify-center gap-x-2.5 gap-y-0.5 text-balance">
          <span className="cimen-welcome-word inline-block font-normal text-[#686D76]">
            Welcome,
          </span>
          <span className="cimen-welcome-name inline-block font-semibold text-[#373A40]">
            {user.name}
          </span>
        </h1>

        {/* Expanding Architectural Datum Line */}
        <div
          className="cimen-welcome-rule w-24 h-[1.5px] bg-[#373A40] mx-auto my-5 rounded-full"
          aria-hidden="true"
        />

        {/* Quiet Metadata & Opening Status */}
        <div className="cimen-welcome-sub flex flex-wrap items-center justify-center gap-2 text-xs text-[#686D76]">
          <span className="font-medium text-[#373A40]">{roleLabel}</span>
          <span aria-hidden="true">·</span>
          <span>Opening POS Terminal</span>
        </div>

        {/* Single-Pass Compositor Progress Datum */}
        <div
          className="mt-6 w-44 h-[2px] bg-[#E5E7EB] mx-auto rounded-full overflow-hidden"
          aria-hidden="true"
        >
          <div className="h-full w-full bg-[#373A40] rounded-full cimen-welcome-progress" />
        </div>

        <button
          type="button"
          onClick={dismissNow}
          className="cimen-welcome-sub mt-6 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#686D76] hover:text-[#373A40] rounded-md transition-colors whitespace-nowrap"
        >
          <span>Enter Workspace</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
