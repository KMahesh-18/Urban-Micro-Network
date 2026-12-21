import React from 'react';
import { Link } from 'react-router-dom';
import { Layers } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const Footer: React.FC = () => {
  const { dataMode, isAuthenticated } = useApp();
  return (
    <footer className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-950 no-print">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          <div>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-800 text-teal-400 dark:bg-teal-600 dark:text-white">
                <Layers className="h-4 w-4" />
              </div>
              <span className="font-display text-sm font-bold text-navy-900 dark:text-white">
                Urban Micro-Parking Network
              </span>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Geospatial Intelligence for Smart Urban Mobility. Built to support traffic movement,
              geospatial monitoring, and urban parking-resource planning under Problem Statement #3.
            </p>
            <p className="mt-2 text-[11px] font-medium text-teal-700 dark:text-teal-400">
              Find Parking. Reduce Traffic. Optimize Cities.
            </p>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Platform Modules
            </h4>
            <ul className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              {isAuthenticated ? (
                <>
                  <li>
                    <Link to="/driver" className="hover:text-[#2c5e92]">
                      Dashboard (Book &amp; List Parking)
                    </Link>
                  </li>
                  <li>
                    <Link to="/reports" className="hover:text-[#2c5e92]">
                      Civic Issue Reporting
                    </Link>
                  </li>
                </>
              ) : (
                <li>
                  <Link to="/auth" className="hover:text-[#2c5e92]">
                    Login / Sign Up
                  </Link>
                </li>
              )}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-slate-100">
              Transparency & Scope
            </h4>
            <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              This platform addresses parking-search mobility, geospatial monitoring, and urban
              resource planning. It does not claim to solve every municipal service domain (such as
              waste collection or stormwater infrastructure).
            </p>
            <p className="mt-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
              Active data source:{' '}
              <strong className="text-slate-900 dark:text-white">
                {dataMode === 'firebase'
                  ? 'Live Cloud Firestore'
                  : 'Demonstration dataset (localStorage)'}
              </strong>
              . Open-source Leaflet + OpenStreetMap tiles.
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-2 border-t border-slate-200 pt-6 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:flex-row">
          <span>Urban Micro-Parking Network • Smart Cities & Geospatial Monitoring</span>
          <span>Zero paid APIs • Explainable statistical forecasting • Privacy-safe QR passes</span>
        </div>
      </div>
    </footer>
  );
};
