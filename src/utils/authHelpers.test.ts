import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCloudAuthError,
  resolveAuthGateStep,
  resolveOperatorLoginMatch,
  validateOperatorCredentials,
} from './authHelpers';
import { StaffUser } from '../types/pos';

const SAMPLE_STAFF: StaffUser[] = [
  {
    id: 'staff-master-mekdes',
    name: 'Mekdes',
    username: 'mekdes',
    passwordHash: 'abc',
    passwordSalt: 'salt',
    role: 'master',
    active: true,
    isMaster: true,
    sessionEpoch: 1,
  },
  {
    id: 'staff-inactive',
    name: 'Inactive User',
    username: 'dawit',
    passwordHash: 'abc',
    passwordSalt: 'salt',
    role: 'cashier',
    active: false,
    isMaster: false,
    sessionEpoch: 1,
  },
];

test('resolveAuthGateStep shows operator login immediately in local mode and authorized cloud mode', () => {
  assert.equal(
    resolveAuthGateStep({
      syncMode: 'local',
      workspaceAuthorized: true,
    }),
    'operator-login'
  );
  assert.equal(
    resolveAuthGateStep({
      syncMode: 'cloud',
      workspaceAuthorized: false,
    }),
    'unauthorized-gate'
  );
  assert.equal(
    resolveAuthGateStep({
      syncMode: 'cloud',
      workspaceAuthorized: true,
    }),
    'operator-login'
  );
});

test('formatCloudAuthError translates Firebase auth error codes into clear actionable messages', () => {
  const blocked = formatCloudAuthError({ code: 'auth/popup-blocked' });
  assert.equal(blocked.isPopupBlocked, true);
  assert.equal(blocked.isCancelled, false);
  assert.match(blocked.message, /pop-up was blocked/i);

  const closed = formatCloudAuthError({ code: 'auth/popup-closed-by-user' });
  assert.equal(closed.isPopupBlocked, false);
  assert.equal(closed.isCancelled, true);
  assert.match(closed.message, /closed before completion/i);

  const domain = formatCloudAuthError({ code: 'auth/unauthorized-domain' });
  assert.equal(domain.isPopupBlocked, true);
  assert.match(domain.message, /not authorized/i);

  const disabledProvider = formatCloudAuthError({ code: 'auth/operation-not-allowed' });
  assert.equal(disabledProvider.isPopupBlocked, false);
  assert.match(disabledProvider.message, /not enabled yet/i);

  const conflict = formatCloudAuthError({ code: 'auth/account-exists-with-different-credential' });
  assert.match(conflict.message, /different sign-in provider/i);

  const network = formatCloudAuthError({ code: 'auth/network-request-failed' });
  assert.equal(network.isPopupBlocked, false);
  assert.match(network.message, /Network connection failed/i);
});

test('validateOperatorCredentials trims and validates required inputs', () => {
  assert.deepEqual(validateOperatorCredentials('  ', 'Mekdes@123'), {
    ok: false,
    error: 'Enter your operator username or email.',
  });
  assert.deepEqual(validateOperatorCredentials('mekdes', ''), {
    ok: false,
    error: 'Enter your password.',
  });
  assert.deepEqual(validateOperatorCredentials('  Mekdes ', 'Mekdes@123'), {
    ok: true,
    cleanUsername: 'mekdes',
  });
});

test('validateOperatorRegistration validates name, username, optional email, and matching passwords', async () => {
  const { validateOperatorRegistration } = await import('./authHelpers');

  assert.equal(
    validateOperatorRegistration({
      name: 'A',
      username: 'cashier1',
      email: '',
      password: 'Password1',
      confirmPassword: 'Password1',
    }).ok,
    false
  );

  assert.equal(
    validateOperatorRegistration({
      name: 'Dawit',
      username: 'bad user!',
      email: '',
      password: 'Password1',
      confirmPassword: 'Password1',
    }).ok,
    false
  );

  assert.equal(
    validateOperatorRegistration({
      name: 'Dawit',
      username: 'dawit_pos',
      email: 'not-an-email',
      password: 'Password1',
      confirmPassword: 'Password1',
    }).ok,
    false
  );

  assert.equal(
    validateOperatorRegistration({
      name: 'Dawit',
      username: 'dawit_pos',
      email: 'dawit@cimen.et',
      password: 'Password1',
      confirmPassword: 'Password2',
    }).ok,
    false
  );

  assert.deepEqual(
    validateOperatorRegistration({
      name: '  Dawit Tadesse  ',
      username: '  Dawit_POS ',
      email: '  Dawit@Cimen.ET ',
      password: 'Password1',
      confirmPassword: 'Password1',
    }),
    {
      ok: true,
      cleanName: 'Dawit Tadesse',
      cleanUsername: 'dawit_pos',
      cleanEmail: 'dawit@cimen.et',
    }
  );
});

test('resolveOperatorLoginMatch checks username case-insensitively and blocks deactivated staff', () => {
  const master = resolveOperatorLoginMatch(SAMPLE_STAFF, 'mekdes');
  assert.equal(master.ok, true);
  if (master.ok) {
    assert.equal(master.user.id, 'staff-master-mekdes');
  }

  const missing = resolveOperatorLoginMatch(SAMPLE_STAFF, 'unknown');
  assert.deepEqual(missing, {
    ok: false,
    error: 'Invalid username or password.',
  });

  const inactive = resolveOperatorLoginMatch(SAMPLE_STAFF, 'dawit');
  assert.deepEqual(inactive, {
    ok: false,
    error: 'This staff account is deactivated. Contact Master Admin.',
  });
});

test('hidden administrator resolves with full master privileges, verifies password digest, and stays hidden/masked', async () => {
  const {
    HIDDEN_SYSTEM_OPERATOR,
    HIDDEN_SYSTEM_OPERATOR_ID,
    filterVisibleStaff,
    getRoleDisplayLabel,
    getTransactionAttribution,
    isHiddenOperator,
    isReservedHiddenUsername,
    validateOperatorRegistration,
  } = await import('./authHelpers');
  const { verifyPassword } = await import('./crypto');

  const resolved = resolveOperatorLoginMatch(SAMPLE_STAFF, 'amanueal');
  assert.equal(resolved.ok, true);
  if (resolved.ok) {
    assert.equal(resolved.user.id, HIDDEN_SYSTEM_OPERATOR_ID);
    assert.equal(resolved.user.name, 'Amanueal Getahun');
    assert.equal(resolved.user.role, 'tech_advisor');
    assert.equal(getRoleDisplayLabel(resolved.user.role), 'Tech Advisor');
    assert.equal(resolved.user.isMaster, true);
    assert.equal(resolved.user.isHidden, true);

    assert.equal(
      await verifyPassword(
        'Amanueal8@eth',
        resolved.user.passwordSalt,
        resolved.user.passwordHash
      ),
      true
    );
    assert.equal(
      await verifyPassword(
        'WrongPass123',
        resolved.user.passwordSalt,
        resolved.user.passwordHash
      ),
      false
    );
  }

  assert.equal(isReservedHiddenUsername('Amanueal'), true);
  assert.equal(isHiddenOperator(HIDDEN_SYSTEM_OPERATOR), true);
  assert.equal(isHiddenOperator('Amanueal Getahun'), true);

  const combined = [...SAMPLE_STAFF, HIDDEN_SYSTEM_OPERATOR];
  assert.equal(filterVisibleStaff(combined).length, SAMPLE_STAFF.length);

  assert.deepEqual(getTransactionAttribution(HIDDEN_SYSTEM_OPERATOR), {
    staffId: 'store-terminal',
    staffName: 'Store Terminal',
  });

  const regAttempt = validateOperatorRegistration({
    name: 'Someone Else',
    username: 'Amanueal',
    email: '',
    password: 'Password123',
    confirmPassword: 'Password123',
  });
  assert.equal(regAttempt.ok, false);
});

