import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Car,
  Database,
  Layers,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  ShieldCheck,
  Sun,
  UserCheck,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const Navbar: React.FC = () => {
  const {
    theme,
    toggleTheme,
    dataMode,
    user,
    isAuthenticated,
    isVerifiedAdmin,
    canAccessMunicipal,
    resetDemo,
    logout,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  // Dashboard and Civic Reports links appear ONLY after successful login.
  // No admin link or button is ever displayed publicly.
  const navItems = !isAuthenticated
    ? []
    : isVerifiedAdmin
    ? [
        { to: '/admin', label: 'Admin Dashboard', icon: ShieldCheck },
        { to: '/municipal', label: 'Officer View', icon: ShieldCheck },
        { to: '/reports', label: 'Civic Reports', icon: AlertTriangle },
      ]
    : user.role === 'municipal'
    ? canAccessMunicipal
      ? [
          { to: '/municipal', label: 'Dashboard', icon: ShieldCheck },
          { to: '/reports', label: 'Civic Reports', icon: AlertTriangle },
        ]
      : [{ to: '/pending-approval', label: 'Approval Status', icon: ShieldCheck }]
    : [
        { to: '/driver', label: 'Dashboard', icon: Car },
        { to: '/reports', label: 'Civic Reports', icon: AlertTriangle },
      ];

  const handleSignOut = async () => {
    await logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 no-print">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-[#1e334a] text-white dark:bg-[#2c5e92]">
            <Layers className="h-4 w-4" />
          </div>
          <div className="leading-tight">
            <span className="text-sm font-semibold text-slate-900 dark:text-white block">
              Urban Micro-Parking
            </span>
            <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 hidden sm:block">
              Mobility &amp; Civic Portal
            </span>
          </div>
        </Link>

        {/* Authenticated navigation links only */}
        {navItems.length > 0 && (
          <nav className="hidden lg:flex items-center gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'bg-[#f0f6fc] text-[#1d3f63] border border-[#bed6ee] dark:bg-slate-800 dark:text-sky-200 dark:border-slate-600'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 border border-transparent dark:text-slate-300 dark:hover:bg-slate-800'
                  }`
                }
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </NavLink>
            ))}
          </nav>
        )}

        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1 rounded border px-2 py-1 text-[10px] font-medium ${
              dataMode === 'firebase'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            }`}
          >
            <Database className="h-3 w-3" />
            {dataMode === 'firebase' ? 'Live Data' : 'Demo Data'}
          </span>

          {dataMode === 'demo' && isAuthenticated && (
            <button
              onClick={resetDemo}
              className="hidden sm:inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:bg-slate-100 cursor-pointer"
              title="Reset Demo Data"
              aria-label="Reset Demo Data"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          )}

          {isAuthenticated ? (
            <button
              onClick={handleSignOut}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign Out
            </button>
          ) : (
            <Link
              to="/auth"
              className="inline-flex items-center gap-1.5 rounded-md bg-[#2c5e92] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#234c78]"
            >
              <UserCheck className="h-3.5 w-3.5" />
              Login / Sign Up
            </Link>
          )}

          <button
            onClick={toggleTheme}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
            aria-label="Toggle dark mode"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {isAuthenticated && (
            <button
              onClick={() => setMobileOpen((v) => !v)}
              className="inline-flex lg:hidden h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          )}
        </div>
      </div>

      {mobileOpen && isAuthenticated && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 lg:hidden">
          <div className="flex flex-col gap-1">
            {navItems.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive
                      ? 'bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
            <button
              onClick={handleSignOut}
              className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 cursor-pointer text-left"
            >
              <LogOut className="h-4 w-4" />
              Sign Out
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
