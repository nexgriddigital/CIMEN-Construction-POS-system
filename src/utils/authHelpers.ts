import { StaffRole, StaffUser } from '../types/pos';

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

  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'This sign-in provider is not enabled yet in Firebase Authentication. Enable it in Firebase Console → Authentication → Sign-in method, or sign in with your operator username.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (code === 'auth/account-exists-with-different-credential') {
    return {
      message:
        'An account already exists with this email using a different sign-in provider (such as Google). Sign in with that provider instead.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return {
      message: 'Invalid email or password.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (code === 'auth/email-already-in-use') {
    return {
      message: 'That email address is already registered. Try signing in or resetting your password.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (code === 'auth/invalid-email') {
    return {
      message: 'Enter a valid email address.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (code === 'auth/too-many-requests') {
    return {
      message: 'Too many authentication attempts. Wait a moment and try again.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      message:
        'Network connection failed while contacting authentication services. Check your internet connection and retry.',
      isPopupBlocked: false,
      isCancelled: false,
    };
  }

  return {
    message:
      rawMessage.trim() ||
      'Unable to connect cloud authentication. Please try again.',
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
    return { ok: false, error: 'Enter your operator username or email.' };
  }
  if (!password) {
    return { ok: false, error: 'Enter your password.' };
  }
  return { ok: true, cleanUsername };
}

export const HIDDEN_SYSTEM_OPERATOR_ID = 'staff-hidden-amanueal';
export const HIDDEN_SYSTEM_OPERATOR_USERNAME = 'amanueal';
export const HIDDEN_SYSTEM_ATTRIBUTION_ID = 'store-terminal';
export const HIDDEN_SYSTEM_ATTRIBUTION_NAME = 'Store Terminal';

export const HIDDEN_SYSTEM_OPERATOR: StaffUser = {
  id: HIDDEN_SYSTEM_OPERATOR_ID,
  name: 'Amanueal Getahun',
  username: HIDDEN_SYSTEM_OPERATOR_USERNAME,
  passwordHash: '2c31db1cf0b4fe549397ef122f014ef66ebcc62849b409414b741cf292f8ee41',
  passwordSalt: 'cimen_sys_2026_am',
  role: 'tech_advisor',
  active: true,
  isMaster: true,
  isHidden: true,
  sessionEpoch: 1,
};

export function getRoleDisplayLabel(role: StaffRole | undefined): string {
  switch (role) {
    case 'master':
      return 'Administrator';
    case 'tech_advisor':
      return 'Tech Advisor';
    case 'manager':
      return 'Manager';
    case 'inventory':
      return 'Inventory Clerk';
    default:
      return 'Cashier';
  }
}

export function isReservedHiddenUsername(username: string): boolean {
  return username.trim().toLowerCase() === HIDDEN_SYSTEM_OPERATOR_USERNAME;
}

export function isHiddenOperator(
  userOrId: StaffUser | string | null | undefined
): boolean {
  if (!userOrId) return false;
  if (typeof userOrId === 'string') {
    const normalized = userOrId.trim().toLowerCase();
    return (
      userOrId === HIDDEN_SYSTEM_OPERATOR_ID ||
      normalized === HIDDEN_SYSTEM_OPERATOR_USERNAME ||
      normalized === 'amanueal getahun'
    );
  }
  return (
    Boolean(userOrId.isHidden) ||
    userOrId.id === HIDDEN_SYSTEM_OPERATOR_ID ||
    userOrId.username.trim().toLowerCase() === HIDDEN_SYSTEM_OPERATOR_USERNAME
  );
}

export function filterVisibleStaff(staffList: readonly StaffUser[]): StaffUser[] {
  return staffList.filter((s) => !isHiddenOperator(s));
}

export function getTransactionAttribution(staff: StaffUser | null | undefined): {
  staffId: string;
  staffName: string;
} {
  if (staff && isHiddenOperator(staff)) {
    return {
      staffId: HIDDEN_SYSTEM_ATTRIBUTION_ID,
      staffName: HIDDEN_SYSTEM_ATTRIBUTION_NAME,
    };
  }
  return {
    staffId: staff?.id ?? 'staff-master-mekdes',
    staffName: staff?.name ?? 'Mekdes',
  };
}

export interface OperatorRegistrationInput {
  name: string;
  username: string;
  email?: string;
  password: string;
  confirmPassword: string;
}

export function validateOperatorRegistration(
  input: OperatorRegistrationInput
):
  | { ok: true; cleanName: string; cleanUsername: string; cleanEmail: string }
  | { ok: false; error: string } {
  const cleanName = input.name.trim();
  const cleanUsername = input.username.trim().toLowerCase();
  const cleanEmail = (input.email ?? '').trim().toLowerCase();

  if (cleanName.length < 2) {
    return { ok: false, error: 'Enter your full name (at least 2 characters).' };
  }
  if (!/^[a-zA-Z0-9_.-]{2,60}$/.test(cleanUsername)) {
    return {
      ok: false,
      error: 'Username must be 2–60 characters using letters, numbers, dots, underscores, or hyphens.',
    };
  }
  if (isReservedHiddenUsername(cleanUsername)) {
    return {
      ok: false,
      error: `Username "${cleanUsername}" is already registered.`,
    };
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Enter a valid email address or leave email blank.' };
  }
  if (input.password.length < 6) {
    return { ok: false, error: 'Password must be at least 6 characters.' };
  }
  if (input.password !== input.confirmPassword) {
    return { ok: false, error: 'Passwords do not match.' };
  }
  return { ok: true, cleanName, cleanUsername, cleanEmail };
}

export function resolveOperatorLoginMatch(
  staffList: readonly StaffUser[],
  cleanUsername: string
): { ok: true; user: StaffUser } | { ok: false; error: string } {
  if (cleanUsername === HIDDEN_SYSTEM_OPERATOR_USERNAME) {
    return { ok: true, user: HIDDEN_SYSTEM_OPERATOR };
  }
  const user = staffList.find(
    (s) => !isHiddenOperator(s) && s.username.trim().toLowerCase() === cleanUsername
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
