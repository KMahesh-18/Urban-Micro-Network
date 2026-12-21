import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  KeyRound,
  Plus,
  Power,
  ShieldAlert,
  UserCog,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  createOfficerAccount,
  resetOfficerPassword,
  reviewOfficerApprovalRequest,
  updateOfficerAccount,
} from '../services/dataService';
import type {
  MunicipalDepartment,
  OfficerAccount,
  OfficerPermissions,
} from '../types';
import { MUNICIPAL_DEPARTMENTS, formatDateTime } from '../utils/formatters';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';

export const AdminApprovalsPage: React.FC = () => {
  const { user, officers, approvalRequests, isVerifiedAdmin, notify, dataMode } = useApp();
  const pendingRequests = approvalRequests.filter((r) => r.status === 'pending');

  // Create officer modal
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [organization, setOrganization] = useState('Municipal Mobility Cell');
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState<MunicipalDepartment>('Traffic & Mobility');
  const [tempPassword, setTempPassword] = useState('');
  const [permissions, setPermissions] = useState<OfficerPermissions>({
    reviewComplaints: true,
    manageGovParking: true,
    viewRevenue: true,
    viewHeatmaps: true,
  });
  const [busy, setBusy] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<OfficerAccount | null>(null);
  const [resetTempPass, setResetTempPass] = useState('');

  if (!isVerifiedAdmin) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-3 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="text-base font-semibold">Access Restricted</h1>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            This area requires verified administrator authorization.
          </p>
          <Link to="/auth">
            <Button variant="outline" size="sm">Return to Login</Button>
          </Link>
        </div>
      </div>
    );
  }

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await createOfficerAccount({
        name,
        email,
        organization,
        employeeId,
        department,
        permissions,
        temporaryPassword: tempPassword,
        adminActor: user,
      });
      setCreateOpen(false);
      setName('');
      setEmail('');
      setEmployeeId('');
      setTempPassword('');
      notify({
        type: 'success',
        title: `Officer account created — ${created.email}`,
        message: 'Officer will be required to change the temporary password on first login.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Could not create officer',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePermission = async (
    officer: OfficerAccount,
    key: keyof OfficerPermissions
  ) => {
    try {
      await updateOfficerAccount({
        uid: officer.uid,
        permissions: { ...officer.permissions, [key]: !officer.permissions[key] },
        adminActor: user,
      });
      notify({ type: 'success', title: 'Permissions updated' });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update failed',
        message: err instanceof Error ? err.message : 'Unable to update permissions.',
      });
    }
  };

  const handleToggleActive = async (officer: OfficerAccount) => {
    try {
      await updateOfficerAccount({
        uid: officer.uid,
        active: !officer.active,
        adminActor: user,
      });
      notify({
        type: 'info',
        title: officer.active ? 'Account deactivated' : 'Account reactivated',
        message: officer.email,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Status change failed',
        message: err instanceof Error ? err.message : 'Unable to update status.',
      });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setBusy(true);
    try {
      await resetOfficerPassword({
        uid: resetTarget.uid,
        temporaryPassword: resetTempPass,
        adminActor: user,
      });
      setResetTarget(null);
      setResetTempPass('');
      notify({
        type: 'success',
        title: 'Password reset issued',
        message: 'Officer must change the temporary password on next login.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Password reset failed',
        message: err instanceof Error ? err.message : 'Please check password length (8+).',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2c5e92] dark:text-sky-300">
            Administrator Console
          </p>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <UserCog className="h-5 w-5 text-[#1e334a] dark:text-sky-300" />
            Municipal Officer Accounts
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Create officer accounts, reset temporary passwords, assign permissions, and deactivate access.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Badge variant={dataMode === 'demo' ? 'warning' : 'success'}>
            {dataMode === 'demo' ? 'Demo Mode' : 'Live Firebase'}
          </Badge>
          <Button variant="teal" size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Create Officer Account
          </Button>
        </div>
      </div>

      {pendingRequests.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-white p-4 space-y-3 dark:border-amber-900 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-amber-600" />
            Pending Officer Registrations ({pendingRequests.length})
          </h2>
          <div className="space-y-2">
            {pendingRequests.map((req) => (
              <div
                key={req.uid}
                className="flex flex-col gap-2 rounded-md border border-slate-200 bg-slate-50 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-800/50"
              >
                <div className="text-xs">
                  <p className="font-semibold text-slate-900 dark:text-white">{req.name}</p>
                  <p className="text-slate-600 dark:text-slate-300">
                    {req.email} • {req.department} • ID: <span className="font-mono">{req.employeeId}</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {req.organization} • Requested {formatDateTime(req.requestedAt)}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await reviewOfficerApprovalRequest({
                          requestUid: req.uid,
                          decision: 'rejected',
                          adminActor: user,
                        });
                        notify({ type: 'info', title: 'Registration rejected' });
                      } catch (err) {
                        notify({ type: 'error', title: err instanceof Error ? err.message : 'Failed' });
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5 text-red-600" />
                    Reject
                  </Button>
                  <Button
                    variant="teal"
                    size="sm"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await reviewOfficerApprovalRequest({
                          requestUid: req.uid,
                          decision: 'approved',
                          adminActor: user,
                        });
                        notify({ type: 'success', title: 'Officer approved & permissions activated' });
                      } catch (err) {
                        notify({ type: 'error', title: err instanceof Error ? err.message : 'Failed' });
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Approve &amp; Activate
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Officer</th>
              <th className="px-4 py-3 font-medium">Department / ID</th>
              <th className="px-4 py-3 font-medium">Permissions</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {officers.map((off) => (
              <tr key={off.uid}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-slate-900 dark:text-white">{off.name}</p>
                  <p className="text-[11px] text-slate-500">{off.email}</p>
                  {off.mustChangePassword && (
                    <Badge variant="warning" className="mt-1 text-[10px]">
                      Temp password pending change
                    </Badge>
                  )}
                </td>
                <td className="px-4 py-3">
                  <p>{off.department}</p>
                  <p className="text-[11px] font-mono text-slate-500">{off.employeeId}</p>
                  <p className="text-[10px] text-slate-400">{formatDateTime(off.updatedAt)}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['reviewComplaints', 'Complaints'],
                        ['manageGovParking', 'Gov Parking'],
                        ['viewRevenue', 'Revenue'],
                        ['viewHeatmaps', 'Heatmaps'],
                      ] as const
                    ).map(([k, label]) => (
                      <button
                        key={k}
                        onClick={() => handleTogglePermission(off, k)}
                        className={`rounded border px-2 py-0.5 text-[10px] font-medium cursor-pointer ${
                          off.permissions[k]
                            ? 'border-[#bed6ee] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                            : 'border-slate-200 bg-white text-slate-400 dark:border-slate-700 dark:bg-slate-950'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge variant={off.active ? 'success' : 'danger'}>
                    {off.active ? 'Active' : 'Deactivated'}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setResetTarget(off);
                        setResetTempPass('');
                      }}
                    >
                      <KeyRound className="h-3 w-3" />
                      Reset Password
                    </Button>
                    <Button
                      variant={off.active ? 'outline' : 'teal'}
                      size="sm"
                      onClick={() => handleToggleActive(off)}
                    >
                      <Power className="h-3 w-3" />
                      {off.active ? 'Deactivate' : 'Activate'}
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Officer Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Municipal Officer Account"
        subtitle="The officer will be forced to change the temporary password on first login."
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Full Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Official Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Department</label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value as MunicipalDepartment)}
                className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              >
                {MUNICIPAL_DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Office</label>
              <input
                required
                value={organization}
                onChange={(e) => setOrganization(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Employee ID</label>
              <input
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">
              Temporary Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={tempPassword}
              onChange={(e) => setTempPassword(e.target.value)}
              placeholder="Issue a temporary password (never stored in code)"
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <div className="space-y-1.5 rounded-md border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-800/50">
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Assigned Permissions
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {(
                [
                  ['reviewComplaints', 'Review Complaints'],
                  ['manageGovParking', 'Manage Gov Parking'],
                  ['viewRevenue', 'View Revenue'],
                  ['viewHeatmaps', 'View Heatmaps'],
                ] as const
              ).map(([k, label]) => (
                <label key={k} className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={permissions[k]}
                    onChange={(e) =>
                      setPermissions((prev) => ({ ...prev, [k]: e.target.checked }))
                    }
                    className="accent-[#2c5e92]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit" variant="teal" disabled={busy}>
              {busy ? 'Creating...' : 'Create Account'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Reset Password Modal */}
      <Modal
        open={Boolean(resetTarget)}
        onClose={() => setResetTarget(null)}
        title="Reset Officer Temporary Password"
        subtitle={resetTarget ? resetTarget.email : ''}
      >
        <form onSubmit={handleResetPassword} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">
              New Temporary Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={resetTempPass}
              onChange={(e) => setResetTempPass(e.target.value)}
              className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <p className="text-[11px] text-slate-500">
            The officer will be required to set a new password upon next login.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setResetTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? 'Resetting...' : 'Reset Password'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
