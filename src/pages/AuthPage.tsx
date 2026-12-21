import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { Car, KeyRound, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  completeOfficerPasswordChange,
  findDemoApprovalRequestByEmail,
  findDemoOfficerByEmail,
  submitOfficerApprovalRequest,
} from '../services/dataService';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import type { MunicipalDepartment, OfficerAccount, UserProfile } from '../types';
import { MUNICIPAL_DEPARTMENTS } from '../utils/formatters';
import { Button } from '../components/ui/Button';

// Admin identifier used strictly for post-authentication routing.
// No password is ever stored in client code; live mode verifies Firebase custom claim `admin === true`.
const ADMIN_EMAIL_LOWER = 'mahesh@gmail.com';

type AuthAccountTab = 'citizen' | 'officer';

export const AuthPage: React.FC = () => {
  const { dataMode, switchDemoPersona, setFirebaseUserProfile, notify, logout } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [accountTab, setAccountTab] = useState<AuthAccountTab>(
    params.get('role') === 'municipal' ? 'officer' : 'citizen'
  );
  const [mode, setMode] = useState<'login' | 'signup'>(
    params.get('mode') === 'signup' ? 'signup' : 'login'
  );

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [organization, setOrganization] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [department, setDepartment] = useState<MunicipalDepartment>('Traffic & Mobility');
  const [busy, setBusy] = useState(false);

  // Forced password change when an admin-created/reset officer logs in with a temp password
  const [pendingPwChange, setPendingPwChange] = useState<{ uid: string; email: string } | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  useEffect(() => {
    const m = params.get('mode');
    const r = params.get('role');
    if (m === 'signup' || m === 'login') setMode(m);
    if (r === 'municipal') setAccountTab('officer');
    else if (r === 'citizen' || r === 'driver' || r === 'host') setAccountTab('citizen');
  }, [params]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();

    // ----- LOCAL DEMO MODE (no Firebase env vars) -----
    if (!isFirebaseConfigured || !auth || !db) {
      if (accountTab === 'citizen') {
        if (mode === 'login' && cleanEmail === ADMIN_EMAIL_LOWER) {
          if (!password.trim()) {
            notify({ type: 'error', title: 'Password is required' });
            return;
          }
          switchDemoPersona('admin');
          notify({ type: 'success', title: 'Signed in' });
          navigate('/admin');
          return;
        }
        if (mode === 'signup' && cleanEmail === ADMIN_EMAIL_LOWER) {
          notify({ type: 'error', title: 'Cannot register this email address.' });
          return;
        }
        switchDemoPersona('driver');
        notify({
          type: 'success',
          title: mode === 'signup' ? 'Citizen account created (Demo)' : 'Signed in (Demo)',
          message: 'Book parking, manage your own listings, and raise civic complaints.',
        });
        navigate('/driver');
        return;
      }

      // Municipal Officer tab (Demo Mode)
      if (mode === 'signup') {
        if (!name.trim() || !organization.trim() || !employeeId.trim()) {
          notify({ type: 'warning', title: 'Fill in name, office, and employee ID.' });
          return;
        }
        const uid = `req-${Date.now()}`;
        await submitOfficerApprovalRequest({
          uid,
          name: name.trim(),
          email: cleanEmail,
          organization: organization.trim(),
          employeeId: employeeId.trim(),
          department,
        });
        switchDemoPersona('municipal_pending', uid);
        notify({
          type: 'info',
          title: 'Registration submitted (Pending Approval)',
          message: 'An administrator must approve your account before officer access is enabled.',
        });
        navigate('/pending-approval');
        return;
      }

      const demoOff = findDemoOfficerByEmail(cleanEmail);
      if (demoOff) {
        if (!demoOff.active) {
          switchDemoPersona('municipal_pending', demoOff.uid);
          navigate('/pending-approval');
          return;
        }
        if (demoOff.mustChangePassword) {
          setPendingPwChange({ uid: demoOff.uid, email: demoOff.email });
          switchDemoPersona('municipal', demoOff.uid);
          return;
        }
        switchDemoPersona('municipal', demoOff.uid);
        notify({ type: 'success', title: `Welcome, ${demoOff.name}` });
        navigate('/municipal');
        return;
      }

      const pendingReq = findDemoApprovalRequestByEmail(cleanEmail);
      if (pendingReq) {
        switchDemoPersona('municipal_pending', pendingReq.uid);
        navigate('/pending-approval');
        return;
      }

      notify({
        type: 'error',
        title: 'Officer account not found',
        message: 'Register for officer approval or contact the administrator.',
      });
      return;
    }

    // ----- LIVE FIREBASE AUTHENTICATION -----
    setBusy(true);
    try {
      if (accountTab === 'citizen') {
        if (mode === 'signup') {
          const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
          const profile: UserProfile = {
            uid: cred.user.uid,
            name: name.trim() || email.split('@')[0],
            email: email.trim(),
            role: 'driver',
            approvalStatus: 'approved',
            active: true,
            createdAt: new Date().toISOString(),
          };
          await setDoc(doc(db, 'users', cred.user.uid), profile);
          setFirebaseUserProfile(profile);
          notify({ type: 'success', title: 'Citizen account created' });
          navigate('/driver');
          return;
        }

        const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
        const token = await cred.user.getIdTokenResult(true);

        // Secret admin routing verified strictly by Firebase custom claim
        if (token.claims.admin === true && cleanEmail === ADMIN_EMAIL_LOWER) {
          setFirebaseUserProfile({
            uid: cred.user.uid,
            name: cred.user.displayName || 'Administrator',
            email: cred.user.email || '',
            role: 'admin',
            approvalStatus: 'approved',
            active: true,
            createdAt: new Date().toISOString(),
          });
          navigate('/admin');
          return;
        }

        if (token.claims.officer === true) {
          setAccountTab('officer');
          notify({ type: 'info', title: 'Please sign in under the Municipal Officer tab.' });
          return;
        }

        navigate('/driver');
        return;
      }

      // Municipal Officer tab (Live Firebase)
      if (mode === 'signup') {
        if (!organization.trim() || !employeeId.trim()) {
          throw new Error('Municipal office and employee ID are required.');
        }
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        const profile: UserProfile = {
          uid: cred.user.uid,
          name: name.trim() || email.split('@')[0],
          email: email.trim(),
          role: 'municipal',
          approvalStatus: 'pending',
          active: false,
          organization: organization.trim(),
          employeeId: employeeId.trim(),
          department,
          createdAt: new Date().toISOString(),
        };
        await setDoc(doc(db, 'users', cred.user.uid), profile);
        await submitOfficerApprovalRequest({
          uid: cred.user.uid,
          name: profile.name,
          email: profile.email,
          organization: organization.trim(),
          employeeId: employeeId.trim(),
          department,
        });
        setFirebaseUserProfile(profile);
        notify({
          type: 'info',
          title: 'Registration submitted (Pending Approval)',
          message: 'An administrator must approve your account before officer access is granted.',
        });
        navigate('/pending-approval');
        return;
      }

      const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
      const token = await cred.user.getIdTokenResult(true);
      const offSnap = await getDoc(doc(db, 'officers', cred.user.uid));

      if (offSnap.exists()) {
        const o = offSnap.data() as OfficerAccount;
        if (!o.active) {
          await logout();
          throw new Error('Your municipal officer account is not active.');
        }
        setFirebaseUserProfile({
          uid: cred.user.uid,
          name: o.name,
          email: o.email,
          role: 'municipal',
          approvalStatus: 'approved',
          active: o.active,
          mustChangePassword: o.mustChangePassword,
          permissions: o.permissions,
          organization: o.organization,
          employeeId: o.employeeId,
          department: o.department,
          createdAt: o.createdAt,
        });
        if (o.mustChangePassword) {
          setPendingPwChange({ uid: cred.user.uid, email: o.email });
          return;
        }
        navigate('/municipal');
        return;
      }

      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (userSnap.exists() && userSnap.data().role === 'municipal') {
        const u = userSnap.data() as UserProfile;
        setFirebaseUserProfile(u);
        navigate('/pending-approval');
        return;
      }

      if (token.claims.admin === true && cleanEmail === ADMIN_EMAIL_LOWER) {
        await logout();
        throw new Error('Please use the standard login tab.');
      }

      await logout();
      throw new Error('This account does not have municipal officer access.');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Authentication failed',
        message: err instanceof Error ? err.message : 'Please check your credentials.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPwChange) return;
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
      await completeOfficerPasswordChange({ uid: pendingPwChange.uid, newPassword });
      setPendingPwChange(null);
      setNewPassword('');
      setConfirmPassword('');
      notify({ type: 'success', title: 'Password updated' });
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
    <div className="mx-auto max-w-md px-4 py-10 sm:py-12">
      <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900">
        <div className="text-center space-y-1">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-md bg-[#1e334a] text-white dark:bg-[#2c5e92]">
            {pendingPwChange ? (
              <KeyRound className="h-4 w-4" />
            ) : accountTab === 'officer' ? (
              <ShieldCheck className="h-4 w-4" />
            ) : (
              <Car className="h-4 w-4" />
            )}
          </div>
          <h1 className="text-lg font-semibold text-slate-900 dark:text-white">
            {pendingPwChange
              ? 'Change Temporary Password'
              : accountTab === 'officer'
              ? mode === 'signup'
                ? 'Municipal Officer Registration'
                : 'Municipal Officer Login'
              : mode === 'signup'
              ? 'Citizen Sign Up'
              : 'Citizen Login'}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {pendingPwChange
              ? `Update temporary password for ${pendingPwChange.email} before continuing.`
              : accountTab === 'officer'
              ? mode === 'signup'
                ? 'Officer accounts require administrator approval before access is activated.'
                : 'Sign in with your approved municipal officer credentials.'
              : 'Citizens and parking-slot owners share one account to book, list spaces, and report issues.'}
          </p>
        </div>

        {pendingPwChange ? (
          <form onSubmit={handlePasswordChange} className="space-y-3">
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="New password (min 8 characters)"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <input
              type="password"
              required
              minLength={8}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm new password"
              className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <Button type="submit" variant="teal" className="w-full" disabled={busy}>
              {busy ? 'Updating...' : 'Save Password & Open Dashboard'}
            </Button>
          </form>
        ) : (
          <>
            {/* Two public account options ONLY — NO public admin option */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAccountTab('citizen')}
                className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  accountTab === 'citizen'
                    ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <Car className="h-3.5 w-3.5" />
                Citizen
              </button>
              <button
                type="button"
                onClick={() => setAccountTab('officer')}
                className={`flex items-center justify-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium cursor-pointer ${
                  accountTab === 'officer'
                    ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                    : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Municipal Officer
              </button>
            </div>

            <div className="grid grid-cols-2 rounded-md border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`rounded py-1.5 text-xs font-medium cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => setMode('signup')}
                className={`rounded py-1.5 text-xs font-medium cursor-pointer ${
                  mode === 'signup'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] dark:bg-slate-900 dark:text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Full Name
                  </label>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Enter your full name"
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={mode === 'signup' ? 6 : undefined}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                  placeholder="Enter password"
                  className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>

              {mode === 'signup' && accountTab === 'officer' && (
                <div className="space-y-2.5 rounded-md border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      required
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder="Municipal office"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <input
                      required
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder="Employee ID"
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value as MunicipalDepartment)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {MUNICIPAL_DEPARTMENTS.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <Button type="submit" variant="teal" className="w-full" disabled={busy}>
                {busy
                  ? 'Please wait...'
                  : mode === 'signup'
                  ? accountTab === 'officer'
                    ? 'Submit Officer Registration'
                    : 'Create Citizen Account'
                  : 'Sign In'}
              </Button>
            </form>
          </>
        )}

        {dataMode === 'demo' && !pendingPwChange && (
          <p className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
            Demo Mode active. Active officer demo email:{' '}
            <code className="font-mono">officer.demo@ump-network.local</code>
          </p>
        )}
      </div>
    </div>
  );
};
