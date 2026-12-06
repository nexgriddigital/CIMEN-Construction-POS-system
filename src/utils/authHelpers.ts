import { StaffUser } from '../types/pos';

export type AuthGateStep = 'unauthorized-gate' | 'operator-login';

export interface AuthGateResolutionInput {
  syncMode: 'cloud' | 'local';
  workspaceAuthorized: boolean;
}

export interface FormattedCloudAuthError {
  message: string;
  isPopupBlocked: boolean;
  isCancelled: boolean;
}

export function resolveAuthGateStep(
  input: AuthGateResolutionInput
): AuthGateStep {
  if (input.syncMode === 'cloud' && !input.workspaceAuthorized) {
    return 'unauthorized-gate';
  }
  return 'operator-login';
}

export function formatCloudAuthError(err: unknown): FormattedCloudAuthError {
  const code = (err as { code?: string } | null | undefined)?.code ?? '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return {
      message:
        'Google Sign-In pop-up was blocked by your browser or embedded preview. Allow pop-ups for this site or open this POS terminal in a new browser tab to connect Firebase Cloud sync.',
      isPopupBlocked: true,
      isCancelled: false,
    };
  }

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request'
  ) {
    return {
      message:
        'Google Sign-In was closed before completion. Click Sign in with Google to try again.',
      isPopupBlocked: false,
      isCancelled: true,
    };
  }

  if (code === 'auth/unauthorized-domain') {
    return {
      message:
        'This domain is not authorized for Google Sign-In in Firebase Authentication. Open the primary hosted app URL or add this host to Firebase Authorized Domains.',
      isPopupBlocked: true,
      isCancelled: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message:
        'Network connection failed while contacting Google Sign-In. Check your internet connection and retry.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  return {
    message:
      rawMessage.trim() ||
      'Unable to connect Google Sign-In for Firebase Cloud sync. Please try again.',
    isPopupBlocked: false,
    isCancelled: false,
  };
}

export function validateOperatorCredentials(
  username: string,
  password: string
): { ok: true; cleanUsername: string } | { ok: false; error: string } {
  const cleanUsername = username.trim().toLowerCase();
  if (!cleanUsername) {
    return { ok: false, error: 'Enter your operator username.' };
  }
  if (!password) {
    return { ok: false, error: 'Enter your operator password.' };
  }
  return { ok: true, cleanUsername };
}

export function resolveOperatorLoginMatch(
  staffList: readonly StaffUser[],
  cleanUsername: string
): { ok: true; user: StaffUser } | { ok: false; error: string } {
  const user = staffList.find(
    (s) => s.username.trim().toLowerCase() === cleanUsername
  );
  if (!user) {
    return { ok: false, error: 'Invalid username or password.' };
  }
  if (!user.active) {
    return {
      ok: false,
      error: 'This staff account is deactivated. Contact Master Admin.',
    };
  }
  return { ok: true, user };
}
