import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import { Navbar } from './components/layout/Navbar';
import { Footer } from './components/layout/Footer';
import { GuidedCivicDemoBar } from './components/demo/GuidedCivicDemoBar';
import { ToastContainer } from './components/ui/ToastContainer';
import { LandingPage } from './pages/LandingPage';
import { DriverDashboard } from './pages/DriverDashboard';
import { HostDashboard } from './pages/HostDashboard';
import { MunicipalDashboard } from './pages/MunicipalDashboard';
import { CitizenReportsPage } from './pages/CitizenReportsPage';
import { AuthPage } from './pages/AuthPage';
import { AdminApprovalsPage } from './pages/AdminApprovalsPage';
import { PendingApprovalPage } from './pages/PendingApprovalPage';

const RequireAuth: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated } = useApp();
  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }
  return children;
};

export const App: React.FC = () => {
  return (
    <AppProvider>
      <BrowserRouter>
        <div className="flex min-h-screen flex-col bg-[#f6f7f9] text-slate-800 dark:bg-slate-950 dark:text-slate-100">
          <Navbar />
          <GuidedCivicDemoBar />
          <main className="flex-1">
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/auth" element={<AuthPage />} />
              <Route path="/officer-login" element={<Navigate to="/auth?role=municipal" replace />} />
              <Route path="/driver" element={<RequireAuth><DriverDashboard /></RequireAuth>} />
              <Route path="/host" element={<RequireAuth><HostDashboard /></RequireAuth>} />
              <Route path="/municipal" element={<RequireAuth><MunicipalDashboard /></RequireAuth>} />
              <Route path="/reports" element={<RequireAuth><CitizenReportsPage /></RequireAuth>} />
              <Route path="/admin" element={<RequireAuth><AdminApprovalsPage /></RequireAuth>} />
              <Route path="/pending-approval" element={<RequireAuth><PendingApprovalPage /></RequireAuth>} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
          <Footer />
          <ToastContainer />
        </div>
      </BrowserRouter>
    </AppProvider>
  );
};

export default App;
