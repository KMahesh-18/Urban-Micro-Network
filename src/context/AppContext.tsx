import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { DEMO_USERS } from '../data/seedData';
import {
  getActiveDataMode,
  isAuthorizedOfficer,
  resetDemoData,
  subscribeToAllData,
} from '../services/dataService';
import { auth, db, isFirebaseConfigured } from '../services/firebase';
import type {
  Booking,
  DataSourceMode,
  IncidentReport,
  NotificationToast,
  OccupancyHistoryEntry,
  OfficerAccount,
  OfficerApprovalRequest,
  ParkingSpot,
  UserProfile,
} from '../types';

export type DemoPersonaKey = 'driver' | 'host' | 'municipal' | 'municipal_pending' | 'admin';

interface AppContextValue {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  dataMode: DataSourceMode;
  isFirebaseConfigured: boolean;
  user: UserProfile;
  demoPersona: DemoPersonaKey;
  isAuthenticated: boolean;
  canAccessMunicipal: boolean;
  canApproveOfficers: boolean;
  isVerifiedAdmin: boolean;
  switchDemoPersona: (persona: DemoPersonaKey, officerUid?: string) => void;
  switchDemoRole: (role: 'driver' | 'host' | 'municipal' | 'admin') => void;
  setFirebaseUserProfile: (profile: UserProfile | null) => void;
  logout: () => Promise<void>;
  spots: ParkingSpot[];
  bookings: Booking[];
  history: OccupancyHistoryEntry[];
  incidents: IncidentReport[];
  approvalRequests: OfficerApprovalRequest[];
  officers: OfficerAccount[];
  lastUpdated: string;
  loading: boolean;
  resetDemo: () => void;
  toasts: NotificationToast[];
  notify: (toast: Omit<NotificationToast, 'id'>) => void;
  dismissToast: (id: string) => void;
  guidedDemo: {
    active: boolean;
    step: number;
    reportId: string | null;
    reportCode: string | null;
  };
  setGuidedDemo: React.Dispatch<
    React.SetStateAction<{
      active: boolean;
      step: number;
      reportId: string | null;
      reportCode: string | null;
    }>
  >;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_KEY = 'ump_theme_v2';
const PERSONA_KEY = 'ump_demo_persona_v2';
const OFFICER_UID_KEY = 'ump_demo_officer_uid_v1';
const DEMO_SESSION_KEY = 'ump_demo_signed_in_v1';

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  const [demoPersona, setDemoPersona] = useState<DemoPersonaKey>(() => {
    const saved = localStorage.getItem(PERSONA_KEY);
    if (
      saved === 'driver' ||
      saved === 'host' ||
      saved === 'municipal' ||
      saved === 'municipal_pending' ||
      saved === 'admin'
    ) {
      return saved;
    }
    return 'driver';
  });

  const [demoOfficerUid, setDemoOfficerUid] = useState<string>(
    () => localStorage.getItem(OFFICER_UID_KEY) || 'demo-municipal-1'
  );
  const [demoSignedIn, setDemoSignedIn] = useState<boolean>(
    () => localStorage.getItem(DEMO_SESSION_KEY) === 'true'
  );

  const [fbProfile, setFbProfile] = useState<UserProfile | null>(null);
  const [spots, setSpots] = useState<ParkingSpot[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [history, setHistory] = useState<OccupancyHistoryEntry[]>([]);
  const [incidents, setIncidents] = useState<IncidentReport[]>([]);
  const [approvalRequests, setApprovalRequests] = useState<OfficerApprovalRequest[]>([]);
  const [officers, setOfficers] = useState<OfficerAccount[]>([]);
  const [lastUpdated, setLastUpdated] = useState<string>(new Date().toISOString());
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const [guidedDemo, setGuidedDemo] = useState<{
    active: boolean;
    step: number;
    reportId: string | null;
    reportCode: string | null;
  }>({ active: false, step: 0, reportId: null, reportCode: null });

  const dataMode = getActiveDataMode();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const unsub = subscribeToAllData((data) => {
      setSpots(data.spots);
      setBookings(data.bookings);
      setHistory(data.history);
      setIncidents(data.incidents);
      setApprovalRequests(data.approvalRequests);
      setOfficers(data.officers);
      setLastUpdated(data.lastUpdated);
      setLoading(false);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) return;
    const firestore = db;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setFbProfile(null);
        return;
      }
      try {
        // Verify role strictly using Firebase Auth custom claims
        const token = await fbUser.getIdTokenResult(true);
        const isAdminClaim = token.claims.admin === true;
        const isOfficerClaim = token.claims.officer === true;

        if (isAdminClaim) {
          setFbProfile({
            uid: fbUser.uid,
            name: fbUser.displayName || 'Administrator',
            email: fbUser.email || '',
            role: 'admin',
            approvalStatus: 'approved',
            active: true,
            createdAt: new Date().toISOString(),
          });
          return;
        }

        if (isOfficerClaim) {
          const offSnap = await getDoc(doc(firestore, 'officers', fbUser.uid));
          if (offSnap.exists()) {
            const o = offSnap.data() as OfficerAccount;
            setFbProfile({
              uid: fbUser.uid,
              name: o.name,
              email: o.email,
              role: 'municipal',
              approvalStatus: o.active ? 'approved' : 'rejected',
              active: o.active,
              mustChangePassword: o.mustChangePassword,
              permissions: o.permissions,
              organization: o.organization,
              employeeId: o.employeeId,
              department: o.department,
              createdAt: o.createdAt,
            });
            return;
          }
        }

        const snap = await getDoc(doc(firestore, 'users', fbUser.uid));
        if (snap.exists()) {
          const d = snap.data() as Partial<UserProfile>;
          setFbProfile({
            uid: fbUser.uid,
            name: d.name || fbUser.displayName || fbUser.email?.split('@')[0] || 'Citizen',
            email: d.email || fbUser.email || '',
            role: d.role === 'municipal' ? 'municipal' : 'driver',
            approvalStatus: d.approvalStatus || (d.role === 'municipal' ? 'pending' : 'approved'),
            active: d.active ?? d.role !== 'municipal',
            organization: d.organization,
            employeeId: d.employeeId,
            department: d.department,
            phone: d.phone,
            createdAt: d.createdAt || new Date().toISOString(),
          });
        } else {
          setFbProfile({
            uid: fbUser.uid,
            name: fbUser.displayName || fbUser.email?.split('@')[0] || 'Citizen',
            email: fbUser.email || '',
            role: 'driver',
            approvalStatus: 'approved',
            active: true,
            createdAt: new Date().toISOString(),
          });
        }
      } catch {
        setFbProfile(null);
      }
    });
    return unsub;
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const switchDemoPersona = useCallback((persona: DemoPersonaKey, officerUid?: string) => {
    setDemoPersona(persona);
    setDemoSignedIn(true);
    localStorage.setItem(PERSONA_KEY, persona);
    localStorage.setItem(DEMO_SESSION_KEY, 'true');
    if (officerUid) {
      setDemoOfficerUid(officerUid);
      localStorage.setItem(OFFICER_UID_KEY, officerUid);
    }
  }, []);

  const switchDemoRole = useCallback(
    (role: 'driver' | 'host' | 'municipal' | 'admin') => {
      switchDemoPersona(role === 'host' ? 'driver' : role);
    },
    [switchDemoPersona]
  );

  const logout = useCallback(async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
      setFbProfile(null);
    }
    setDemoSignedIn(false);
    setDemoPersona('driver');
    localStorage.removeItem(DEMO_SESSION_KEY);
    localStorage.setItem(PERSONA_KEY, 'driver');
  }, []);

  const notify = useCallback((toast: Omit<NotificationToast, 'id'>) => {
    const id = `t-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    setToasts((prev) => [...prev, { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleResetDemo = useCallback(() => {
    resetDemoData();
    notify({
      type: 'info',
      title: 'Demo dataset restored',
      message: 'All parking lots, bookings, complaints, and demo officer records were reset.',
    });
  }, [notify]);

  const user = useMemo<UserProfile>(() => {
    if (fbProfile) return fbProfile;
    if (demoPersona === 'municipal' || demoPersona === 'municipal_pending') {
      const targetUid =
        demoPersona === 'municipal_pending' ? demoOfficerUid : demoOfficerUid;
      const off = officers.find((o) => o.uid === targetUid);
      if (off) {
        return {
          uid: off.uid,
          name: off.name,
          email: off.email,
          role: 'municipal',
          approvalStatus: off.active ? 'approved' : 'pending',
          active: off.active,
          mustChangePassword: off.mustChangePassword,
          permissions: off.permissions,
          organization: off.organization,
          employeeId: off.employeeId,
          department: off.department,
          createdAt: off.createdAt,
        };
      }
      const req = approvalRequests.find((r) => r.uid === demoOfficerUid);
      if (req) {
        return {
          uid: req.uid,
          name: req.name,
          email: req.email,
          role: 'municipal',
          approvalStatus: req.status,
          active: req.status === 'approved',
          organization: req.organization,
          employeeId: req.employeeId,
          department: req.department,
          approvalNote: req.note,
          createdAt: req.requestedAt,
        };
      }
    }
    return DEMO_USERS[demoPersona];
  }, [fbProfile, demoPersona, demoOfficerUid, officers, approvalRequests]);

  const isAuthenticated = dataMode === 'firebase' ? Boolean(fbProfile) : demoSignedIn;
  const isVerifiedAdmin =
    isAuthenticated && user.role === 'admin' && user.approvalStatus === 'approved' && user.active !== false;
  const canAccessMunicipal =
    isAuthenticated &&
    (isVerifiedAdmin ||
      (isAuthorizedOfficer(user.role, user.approvalStatus) &&
        user.active !== false &&
        !user.mustChangePassword));
  const canApproveOfficers = isVerifiedAdmin;

  const value = useMemo<AppContextValue>(
    () => ({
      theme,
      toggleTheme,
      dataMode,
      isFirebaseConfigured,
      user,
      demoPersona,
      isAuthenticated,
      canAccessMunicipal,
      canApproveOfficers,
      isVerifiedAdmin,
      switchDemoPersona,
      switchDemoRole,
      setFirebaseUserProfile: setFbProfile,
      logout,
      spots,
      bookings,
      history,
      incidents,
      approvalRequests,
      officers,
      lastUpdated,
      loading,
      resetDemo: handleResetDemo,
      toasts,
      notify,
      dismissToast,
      guidedDemo,
      setGuidedDemo,
    }),
    [
      theme,
      toggleTheme,
      dataMode,
      user,
      demoPersona,
      isAuthenticated,
      canAccessMunicipal,
      canApproveOfficers,
      isVerifiedAdmin,
      switchDemoPersona,
      switchDemoRole,
      logout,
      spots,
      bookings,
      history,
      incidents,
      approvalRequests,
      officers,
      lastUpdated,
      loading,
      handleResetDemo,
      toasts,
      notify,
      dismissToast,
      guidedDemo,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
