import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { KeyRound, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  completeOfficerPasswordChange,
  findDemoOfficerByEmail,
} from '../services/dataService';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import type { OfficerAccount } from '../types';
import { Button } from '../components/ui/Button';

export const OfficerLoginPage: React.FC = () => {
  const { dataMode, switchDemoPersona, setFirebaseUserProfile, notify, logout } = useApp();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  // Forced password change step on first login / after admin reset
  const [pendingOfficer, setPendingOfficer] = useState<{ uid: string; email: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    if (!isFirebaseConfigured || !auth || !db) {
      const demoOfficer = findDemoOfficerByEmail(cleanEmail);
      if (!demoOfficer) {
        notify({
          type: 'error',
          title: 'Officer account not found',
          message: 'Municipal officer accounts are created by the administrator only.',
        });
        return;
      }
      if (!demoOfficer.active) {
        notify({
          type: 'error',
          title: 'Account deactivated',
          message: 'Your municipal officer account has been deactivated by the administrator.',
        });
        return;
      }
      if (demoOfficer.mustChangePassword) {
        setPendingOfficer({ uid: demoOfficer.uid, email: demoOfficer.email });
        switchDemoPersona('municipal', demoOfficer.uid);
        notify({
          type: 'info',
          title: 'Password change required',
          message: 'You must replace your temporary password before continuing.',
        });
        return;
      }
      switchDemoPersona('municipal', demoOfficer.uid);
      notify({ type: 'success', title: `Welcome, ${demoOfficer.name}` });
      navigate('/municipal');
      return;
    }

    setBusy(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await cred.user.getIdTokenResult(true);
      if (token.claims.officer !== true) {
        await logout();
        throw new Error('This login is restricted to municipal officer accounts.');
      }
      const offSnap = await getDoc(doc(db, 'officers', cred.user.uid));
      if (!offSnap.exists()) {
        await logout();
        throw new Error('Officer profile not found. Contact the administrator.');
      }
      const officer = offSnap.data() as OfficerAccount;
      if (!officer.active) {
        await logout();
        throw new Error('Your officer account has been deactivated.');
      }
      setFirebaseUserProfile({
        uid: cred.user.uid,
        name: officer.name,
        email: officer.email,
        role: 'municipal',
        approvalStatus: 'approved',
        active: officer.active,
        mustChangePassword: officer.mustChangePassword,
        permissions: officer.permissions,
        organization: officer.organization,
        employeeId: officer.employeeId,
        department: officer.department,
        createdAt: officer.createdAt,
      });

      if (officer.mustChangePassword) {
        setPendingOfficer({ uid: cred.user.uid, email: officer.email });
        notify({
          type: 'info',
          title: 'Temporary password detected',
          message: 'Set a new permanent password to activate your session.',
        });
        return;
      }
      navigate('/municipal');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Officer sign-in failed',
        message: err instanceof Error ? err.message : 'Invalid credentials.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingOfficer) return;
    if (newPassword.length < 8) {
      notify({ type: 'error', title: 'Password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      notify({ type: 'error', title: 'Passwords do not match.' });
      return;
    }
    setBusy(true);
    try {
      await completeOfficerPasswordChange({ uid: pendingOfficer.uid, newPassword });
      setPendingOfficer(null);
      setNewPassword('');
      setConfirmPassword('');
      notify({
        type: 'success',
        title: 'Password updated',
        message: 'Opening the municipal officer dashboard.',
      });
      navigate('/municipal');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Password update failed',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-14">
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div className="text-center space-y-1.5">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-[#1e334a] text-white dark:bg-[#2c5e92]">
            {pendingOfficer ? <KeyRound className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
          </div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            {pendingOfficer ? 'Change Temporary Password' : 'Municipal Officer Login'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {pendingOfficer
              ? `First-time login security step for ${pendingOfficer.email}.`
              : 'Authorized municipal staff only. Officer accounts are provisioned by the administrator — no public signup.'}
          </p>
        </div>

        {pendingOfficer ? (
          <form onSubmit={handlePasswordChange} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                New Permanent Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <Button type="submit" variant="teal" className="w-full" disabled={busy}>
              {busy ? 'Updating...' : 'Save Password & Continue'}
            </Button>
          </form>
        ) : (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Official Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="officer@municipality.gov"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Password
              </label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password or temporary password"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full" disabled={busy}>
              {busy ? 'Verifying...' : 'Sign In as Municipal Officer'}
            </Button>
          </form>
        )}

        {dataMode === 'demo' && !pendingOfficer && (
          <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-600 space-y-1 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            <p className="font-medium text-slate-700 dark:text-slate-200">Demo Mode Officer Accounts:</p>
            <p>
              Active: <code className="font-mono">officer.demo@ump-network.local</code>
            </p>
            <p>
              First-login reset required: <code className="font-mono">new.officer@ump-network.local</code>
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
