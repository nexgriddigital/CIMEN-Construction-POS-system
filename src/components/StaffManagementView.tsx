import React, { useState } from 'react';
import {
  Cloud,
  KeyRound,
  MonitorOff,
  Pencil,
  Shield,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { usePosStore } from '../context/PosStoreContext';
import { StaffRole, StaffUser } from '../types/pos';
import { getRoleDisplayLabel } from '../utils/authHelpers';

export function StaffManagementView() {
  const {
    workspace,
    staff,
    deviceSessions,
    authorizedEmails,
    activeStaff,
    currentSessionId,
    createStaffUser,
    updateStaffUser,
    resetStaffPassword,
    deleteStaffUser,
    removeStaffFromAllDevices,
    deleteDeviceSession,
    clearInactiveDeviceSessions,
    addAuthorizedEmail,
    removeAuthorizedEmail,
  } = usePosStore();

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<StaffRole>('cashier');
  const [newStaffGoogleEmail, setNewStaffGoogleEmail] = useState('');

  // Edit modal
  const [editingUser, setEditingUser] = useState<StaffUser | null>(null);
  const [editName, setEditName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editRole, setEditRole] = useState<StaffRole>('cashier');
  const [editActive, setEditActive] = useState(true);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<StaffUser | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  // Authorized Google sync email form
  const [newGoogleEmail, setNewGoogleEmail] = useState('');
  const [newGoogleLabel, setNewGoogleLabel] = useState('');

  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const openEdit = (u: StaffUser) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditUsername(u.username);
    setEditRole(u.role);
    setEditActive(u.active);
    setFeedback(null);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    try {
      const res = await createStaffUser({
        name: newName,
        username: newUsername,
        password: newPassword,
        role: newRole,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Could not create user.' });
        return;
      }

      const trimmedGoogleEmail = newStaffGoogleEmail.trim().toLowerCase();
      let emailNotice = '';
      if (trimmedGoogleEmail) {
        const alreadyAllowed = workspace.allowedEmails.includes(trimmedGoogleEmail);
        if (!alreadyAllowed) {
          const authRes = await addAuthorizedEmail(
            trimmedGoogleEmail,
            newName.trim() || newUsername.trim()
          );
          if (!authRes.ok) {
            setCreateOpen(false);
            setNewName('');
            setNewUsername('');
            setNewPassword('');
            setNewRole('cashier');
            setNewStaffGoogleEmail('');
            setFeedback({
              type: 'err',
              text: `Staff user created, but Google email authorization failed: ${authRes.error}`,
            });
            return;
          }
          emailNotice = ` and ${trimmedGoogleEmail} authorized for cross-device cloud sync`;
        }
      }

      setCreateOpen(false);
      setNewName('');
      setNewUsername('');
      setNewPassword('');
      setNewRole('cashier');
      setNewStaffGoogleEmail('');
      setFeedback({
        type: 'ok',
        text: `Staff user created and synced${emailNotice}.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await updateStaffUser({
        id: editingUser.id,
        name: editName,
        username: editUsername,
        role: editRole,
        active: editActive,
      });
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Could not update user.' });
        return;
      }
      setEditingUser(null);
      setFeedback({ type: 'ok', text: 'User credentials updated.' });
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setFeedback(null);
    setBusy(true);
    try {
      const res = await resetStaffPassword(resetTarget.id, resetPwd);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Could not reset password.' });
        return;
      }
      setResetTarget(null);
      setResetPwd('');
      setFeedback({
        type: 'ok',
        text: `Password reset for ${resetTarget.name}. Active sessions on other devices were invalidated.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveFromAllDevices = async (u: StaffUser) => {
    setBusy(true);
    setFeedback(null);
    try {
      await removeStaffFromAllDevices(u.id);
      setFeedback({
        type: 'ok',
        text: `${u.name} has been removed from all active devices.`,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (u: StaffUser) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await deleteStaffUser(u.id);
      if (!res.ok) {
        setFeedback({ type: 'err', text: res.error || 'Cannot delete user.' });
      } else {
        setFeedback({ type: 'ok', text: `Deleted user ${u.name}.` });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddGoogleEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const res = await addAuthorizedEmail(newGoogleEmail, newGoogleLabel);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.error || 'Failed to add email.' });
      return;
    }
    setNewGoogleEmail('');
    setNewGoogleLabel('');
    setFeedback({ type: 'ok', text: 'Authorized device email added for cross-device sync.' });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#373A40]">
            Users &amp; Staff Management
          </h1>
          <p className="text-sm text-[#686D76]">
            Manage operator accounts, reset passwords, and control terminal access across connected store devices.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setCreateOpen(true);
          }}
          className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white hover:bg-[#2a2d32] rounded-md transition-colors flex items-center gap-2 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <UserPlus className="w-4 h-4" aria-hidden="true" />
          <span>Create User</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`p-3 text-xs rounded-md border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Staff Accounts Table */}
      <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#373A40]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#373A40]">
              Master &amp; Staff Accounts ({staff.length})
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8F9FA] border-b border-[#D6D8DC] text-xs font-medium text-[#686D76]">
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Username</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEEEEE]">
              {staff.map((u) => (
                <tr key={u.id} className="hover:bg-[#FAFAFA]">
                  <td className="py-3 px-4">
                    <div className="font-medium text-[#373A40]">
                      {u.name}
                      {activeStaff?.id === u.id && (
                        <span className="ml-2 text-xs text-[#686D76]">(You)</span>
                      )}
                    </div>
                    {u.isMaster && (
                      <div className="text-xs text-[#686D76]">Primary Administrator</div>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#373A40] whitespace-nowrap">
                    {u.username}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#686D76] whitespace-nowrap">
                    {getRoleDisplayLabel(u.role)}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                    {u.active ? (
                      <span className="text-emerald-800">Active</span>
                    ) : (
                      <span className="text-red-700">Disabled</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        type="button"
                        aria-label={`Edit ${u.name}`}
                        onClick={() => openEdit(u)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-[#D6D8DC] rounded hover:bg-[#EEEEEE] flex items-center gap-1"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Reset password for ${u.name}`}
                        onClick={() => {
                          setResetTarget(u);
                          setResetPwd('');
                          setFeedback(null);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium border border-[#D6D8DC] rounded hover:bg-[#EEEEEE] flex items-center gap-1"
                      >
                        <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reset Password</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Remove ${u.name} from all devices`}
                        onClick={() => void handleRemoveFromAllDevices(u)}
                        className="px-2.5 py-1.5 text-xs font-medium border border-[#D6D8DC] rounded hover:bg-[#EEEEEE] flex items-center gap-1 text-[#373A40]"
                      >
                        <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove from all devices</span>
                      </button>
                      {!u.isMaster && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Delete ${u.name}`}
                          onClick={() => void handleDeleteUser(u)}
                          className="p-1.5 text-[#686D76] hover:text-red-700 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Device Sessions & Cross-Device Google Emails */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-[#D6D8DC] rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-[#EEEEEE] flex items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#373A40]">
                Connected Terminals ({deviceSessions.length})
              </h2>
              <p className="text-xs text-[#686D76] mt-0.5">
                Removing a staff member from all devices signs out their terminals immediately.
              </p>
            </div>
            {deviceSessions.some((ds) => ds.revoked && ds.id !== currentSessionId) && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setFeedback(null);
                  try {
                    await clearInactiveDeviceSessions();
                    setFeedback({ type: 'ok', text: 'Cleared signed-out terminal records.' });
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-2.5 py-1.5 text-xs font-medium border border-[#D6D8DC] rounded hover:bg-[#EEEEEE] text-[#373A40] whitespace-nowrap shrink-0"
              >
                Clear Signed-Out
              </button>
            )}
          </div>
          <div className="divide-y divide-[#EEEEEE] max-h-80 overflow-y-auto">
            {deviceSessions.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#686D76]">
                No connected terminals recorded.
              </div>
            ) : (
              deviceSessions.map((ds) => {
                const isCurrent = ds.id === currentSessionId;
                const activityDate = ds.updatedAtIso ? ds.updatedAtIso.slice(0, 10) : 'Terminal access';
                return (
                  <div key={ds.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[#373A40] truncate">
                        {ds.staffName} · {ds.deviceLabel}
                        {isCurrent && (
                          <span className="ml-1.5 text-[#686D76] font-normal">(This Device)</span>
                        )}
                      </div>
                      <div className="text-[#686D76]">
                        {activityDate}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={ds.revoked ? 'text-red-700 font-medium' : 'text-emerald-800 font-medium'}>
                        {ds.revoked ? 'Signed Out' : 'Active'}
                      </span>
                      {!isCurrent && (
                        <button
                          type="button"
                          disabled={busy}
                          aria-label={`Remove terminal ${ds.staffName} ${ds.deviceLabel}`}
                          onClick={async () => {
                            setBusy(true);
                            setFeedback(null);
                            try {
                              await deleteDeviceSession(ds.id);
                              setFeedback({ type: 'ok', text: 'Terminal record removed.' });
                            } finally {
                              setBusy(false);
                            }
                          }}
                          className="p-1 text-[#686D76] hover:text-red-700 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="bg-white border border-[#D6D8DC] rounded-lg p-5 space-y-4">
          <div className="flex items-start gap-2.5 border-b border-[#EEEEEE] pb-3">
            <Cloud className="w-4 h-4 text-[#373A40] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-base font-semibold text-[#373A40]">
                Authorized Cloud Accounts
              </h2>
              <p className="text-xs text-[#686D76] mt-0.5">
                Google accounts authorized here synchronize Inventory, Sales, Purchases, Expenses, Credit Sales, and Staff records across store devices.
              </p>
            </div>
          </div>

          <form onSubmit={handleAddGoogleEmail} className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              aria-label="Authorized Google email"
              value={newGoogleEmail}
              onChange={(e) => setNewGoogleEmail(e.target.value)}
              placeholder="branch-tablet@gmail.com"
              className="flex-1 px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
              required
            />
            <input
              type="text"
              aria-label="Device label"
              value={newGoogleLabel}
              onChange={(e) => setNewGoogleLabel(e.target.value)}
              placeholder="Counter Tablet"
              className="sm:w-36 px-3 py-2 text-xs border border-[#D6D8DC] rounded-md"
            />
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32] whitespace-nowrap"
            >
              Authorize Email
            </button>
          </form>

          <div className="divide-y divide-[#EEEEEE]">
            {authorizedEmails.map((rec) => (
              <div key={rec.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-[#373A40]">{rec.email}</div>
                  {rec.label && <div className="text-[#686D76]">{rec.label}</div>}
                </div>
                {rec.email !== 'nexgriddigital@gmail.com' ? (
                  <button
                    type="button"
                    aria-label={`Revoke sync email ${rec.email}`}
                    onClick={() => void removeAuthorizedEmail(rec.id, rec.email)}
                    className="text-red-700 hover:underline"
                  >
                    Revoke
                  </button>
                ) : (
                  <span className="text-[#686D76]">Workspace Owner</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-3">
              <h2 id="create-user-title" className="text-base font-semibold text-[#373A40]">
                Create Staff User
              </h2>
              <button
                type="button"
                aria-label="Close create user modal"
                onClick={() => setCreateOpen(false)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div>
                <label htmlFor="new-staff-name" className="block text-xs font-medium text-[#373A40] mb-1">
                  Full Name *
                </label>
                <input
                  id="new-staff-name"
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div>
                <label htmlFor="new-staff-username" className="block text-xs font-medium text-[#373A40] mb-1">
                  Username *
                </label>
                <input
                  id="new-staff-username"
                  type="text"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div>
                <label htmlFor="new-staff-role" className="block text-xs font-medium text-[#373A40] mb-1">
                  Role
                </label>
                <select
                  id="new-staff-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
                >
                  <option value="cashier">Cashier</option>
                  <option value="inventory">Inventory Clerk</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
              <div>
                <label htmlFor="new-staff-password" className="block text-xs font-medium text-[#373A40] mb-1">
                  Initial Password *
                </label>
                <input
                  id="new-staff-password"
                  type="password"
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div>
                <label htmlFor="new-staff-google-email" className="block text-xs font-medium text-[#373A40] mb-1">
                  Google Email for Cross-Device Sync (Optional)
                </label>
                <input
                  id="new-staff-google-email"
                  type="email"
                  value={newStaffGoogleEmail}
                  onChange={(e) => setNewStaffGoogleEmail(e.target.value)}
                  placeholder="staff-device@gmail.com"
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                />
                <p className="text-[11px] text-[#686D76] mt-1">
                  Automatically authorizes this email to sync store data on their phone or counter tablet.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#D6D8DC] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
                >
                  Create User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-3">
              <h2 id="edit-user-title" className="text-base font-semibold text-[#373A40]">
                Edit User · {editingUser.name}
              </h2>
              <button
                type="button"
                aria-label="Close edit user modal"
                onClick={() => setEditingUser(null)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEdit} className="space-y-3">
              <div>
                <label htmlFor="edit-staff-name" className="block text-xs font-medium text-[#373A40] mb-1">
                  Display Name *
                </label>
                <input
                  id="edit-staff-name"
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div>
                <label htmlFor="edit-staff-username" className="block text-xs font-medium text-[#373A40] mb-1">
                  Username *
                </label>
                <input
                  id="edit-staff-username"
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              {!editingUser.isMaster && (
                <>
                  <div>
                    <label htmlFor="edit-staff-role" className="block text-xs font-medium text-[#373A40] mb-1">
                      Role
                    </label>
                    <select
                      id="edit-staff-role"
                      value={editRole}
                      onChange={(e) => setEditRole(e.target.value as StaffRole)}
                      className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md bg-white"
                    >
                      <option value="cashier">Cashier</option>
                      <option value="inventory">Inventory Clerk</option>
                      <option value="manager">Manager</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#373A40]">
                    <input
                      type="checkbox"
                      checked={editActive}
                      onChange={(e) => setEditActive(e.target.checked)}
                      className="h-4 w-4 accent-[#373A40]"
                    />
                    <span>Account Active</span>
                  </label>
                </>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#D6D8DC] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-pwd-title"
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
        >
          <div className="bg-white border border-[#D6D8DC] rounded-lg max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EEEEEE] pb-3">
              <h2 id="reset-pwd-title" className="text-base font-semibold text-[#373A40]">
                Reset Password · {resetTarget.name}
              </h2>
              <button
                type="button"
                aria-label="Close reset password modal"
                onClick={() => setResetTarget(null)}
                className="p-1 text-[#686D76] hover:text-[#373A40]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label htmlFor="reset-new-pwd" className="block text-xs font-medium text-[#373A40] mb-1">
                  New Password (min 6 characters) *
                </label>
                <input
                  id="reset-new-pwd"
                  type="password"
                  minLength={6}
                  value={resetPwd}
                  onChange={(e) => setResetPwd(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-[#D6D8DC] rounded-md"
                  required
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 text-xs font-medium border border-[#D6D8DC] rounded-md"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-medium bg-[#373A40] text-white rounded-md hover:bg-[#2a2d32]"
                >
                  Update Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
