import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Car,
  CheckCircle2,
  Compass,
  Database,
  Flame,
  Layers,
  MapPin,
  QrCode,
  ShieldCheck,
  TrendingUp,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CITY_NAME } from '../data/geoZones';
import { getSpotCounts } from '../utils/formatters';
import { SmartCityMap } from '../components/map/SmartCityMap';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

export const LandingPage: React.FC = () => {
  const { spots, incidents, dataMode } = useApp();
  const navigate = useNavigate();
  const [previewHeat, setPreviewHeat] = useState(true);
  const [previewZones, setPreviewZones] = useState(true);

  const summary = useMemo(() => {
    let totalCap = 0;
    let totalAvail = 0;
    let totalUsed = 0;
    for (const s of spots) {
      const c = getSpotCounts(s);
      totalCap += c.capacity;
      totalAvail += c.available;
      totalUsed += c.occupied + c.reserved;
    }
    const openSpots = spots.filter((s) => s.status === 'open').length;
    const pendingIncidents = incidents.filter(
      (i) => i.status !== 'resolved'
    ).length;
    return {
      openSpots,
      totalCap,
      totalAvail,
      occPct: totalCap > 0 ? Math.round((totalUsed / totalCap) * 100) : 0,
      pendingIncidents,
    };
  }, [spots, incidents]);

  const startDemo = (target: 'driver' | 'host' | 'municipal' = 'driver') => {
    void target;
    navigate('/auth');
  };

  const problemCards = [
    {
      problem: 'Parking search congestion',
      solution: 'Real-time parking discovery',
      desc: 'Drivers locate open slots near their destination before entering crowded corridors.',
      icon: Compass,
    },
    {
      problem: 'Underutilized parking spaces',
      solution: 'Distributed parking-host network',
      desc: 'Private driveways, commercial courtyards, and yards become verified micro-lots.',
      icon: Building2,
    },
    {
      problem: 'Fragmented parking records',
      solution: 'Centralized digital monitoring',
      desc: 'QR check-in/out updates driver, host, and municipal dashboards from one shared record.',
      icon: Database,
    },
    {
      problem: 'Limited planning information',
      solution: 'Geospatial demand analytics',
      desc: 'Heatmaps, zone utilization, and explainable forecasts inform evidence-based planning.',
      icon: BarChart3,
    },
  ];

  const steps = [
    { num: '01', title: 'Discover parking', desc: 'Filter live map availability by vehicle type, price & distance.', icon: MapPin },
    { num: '02', title: 'Book a slot', desc: 'Reserve a bay atomically and receive a privacy-safe QR pass.', icon: Car },
    { num: '03', title: 'Verify QR entry', desc: 'Host scans QR (or enters booking code) to start the session.', icon: QrCode },
    { num: '04', title: 'Update occupancy', desc: 'Reserved & occupied slots stay separated and live across views.', icon: Activity },
    { num: '05', title: 'Analyze city demand', desc: 'Authorities review heatmaps, trends, reports & planning cues.', icon: TrendingUp },
  ];

  const techStack = [
    { label: 'Frontend', value: 'React + TypeScript + Tailwind CSS' },
    { label: 'Geospatial Maps', value: 'Leaflet.js + OpenStreetMap + GeoJSON' },
    { label: 'Heatmaps', value: 'leaflet.heat computed from real records' },
    { label: 'Backend & Sync', value: 'Firebase Auth & Cloud Firestore (Demo fallback)' },
    { label: 'Analytics & Charts', value: 'Recharts + explainable statistical model' },
    { label: 'Verification', value: 'qrcode.react + browser html5-qrcode scanner' },
  ];

  return (
    <div className="bg-slate-50 dark:bg-slate-950">
      {/* HERO */}
      <section className="relative border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-navy-950">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-6 space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="teal">Problem #3 • Integrated Urban Management</Badge>
                <Badge variant="navy">{dataMode === 'firebase' ? 'Live Firestore' : 'Interactive Demo Ready'}</Badge>
              </div>

              <div className="space-y-2">
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-navy-900 sm:text-4xl lg:text-5xl dark:text-white">
                  Urban Micro-Parking Network
                </h1>
                <p className="font-display text-base font-semibold text-teal-700 sm:text-lg dark:text-teal-400">
                  Find Parking. Reduce Traffic. Optimize Cities.
                </p>
              </div>

              <p className="max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-300">
                An intelligent geospatial parking platform connecting drivers, parking hosts and
                municipal authorities through real-time availability, QR-based verification and
                urban mobility analytics.
              </p>

              <div className="flex flex-wrap gap-3 pt-1">
                <Link to="/auth?mode=login">
                  <Button variant="primary" size="lg">
                    <Car className="h-4 w-4" />
                    Login
                  </Button>
                </Link>
                <Link to="/auth?mode=signup&role=citizen">
                  <Button variant="teal" size="lg">
                    Citizen Sign Up
                  </Button>
                </Link>
                <Link to="/auth?mode=signup&role=municipal">
                  <Button variant="outline" size="lg">
                    <ShieldCheck className="h-4 w-4" />
                    Officer Registration
                  </Button>
                </Link>
              </div>

              {/* Live computed metrics strip */}
              <div className="grid grid-cols-2 gap-3 pt-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Active Locations</p>
                  <p className="font-display text-lg font-bold text-navy-900 dark:text-white">
                    {summary.openSpots}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Open Slots</p>
                  <p className="font-display text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {summary.totalAvail}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">City Occupancy</p>
                  <p className="font-display text-lg font-bold text-navy-900 dark:text-white">
                    {summary.occPct}%
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Pending Reports</p>
                  <p className="font-display text-lg font-bold text-orange-600 dark:text-orange-400">
                    {summary.pendingIncidents}
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Metrics computed directly from active {dataMode === 'firebase' ? 'Firestore' : 'demonstration'} records for {CITY_NAME}.
              </p>
            </div>

            {/* Interactive City Map Preview */}
            <div className="lg:col-span-6">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1">
                  <div>
                    <p className="text-xs font-semibold text-navy-900 dark:text-white">
                      Live Geospatial Preview — {CITY_NAME}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Click any marker to inspect availability in real time
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setPreviewHeat((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        previewHeat
                          ? 'border-orange-300 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/60 dark:text-orange-300'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Flame className="h-3 w-3" /> Heatmap
                    </button>
                    <button
                      onClick={() => setPreviewZones((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                        previewZones
                          ? 'border-teal-300 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      <Layers className="h-3 w-3" /> Zones
                    </button>
                  </div>
                </div>

                <SmartCityMap
                  spots={spots}
                  incidents={incidents}
                  heightClass="h-[360px] sm:h-[400px]"
                  zoom={12}
                  layers={{
                    spots: true,
                    heatmap: previewHeat,
                    zones: previewZones,
                    incidents: false,
                    govLand: false,
                  }}
                  onSelectSpot={() => navigate('/auth')}
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* PROBLEM -> SOLUTION */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Problem & Solution
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold text-navy-900 sm:text-3xl dark:text-white">
            Turning fragmented parking into a unified city network
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Focused directly on the traffic movement, geospatial monitoring, and urban resource
            management dimensions of Problem Statement #3.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {problemCards.map(({ problem, solution, desc, icon: Icon }) => (
            <div
              key={problem}
              className="flex flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
                <Icon className="h-4 w-4" />
              </div>
              <p className="mt-4 text-xs font-medium text-red-700 dark:text-red-400">{problem}</p>
              <div className="my-1.5 flex items-center gap-1.5 text-slate-400">
                <ArrowRight className="h-3.5 w-3.5 text-teal-600" />
                <span className="text-[10px] uppercase tracking-wider">Solved with</span>
              </div>
              <h3 className="text-sm font-bold text-navy-900 dark:text-white">{solution}</h3>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="border-y border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-navy-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              End-to-End Lifecycle
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold text-navy-900 dark:text-white">
              How Urban Micro-Parking works
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Five transparent steps keep physical bays, digital reservations, and city planning
              records continuously synchronized.
            </p>
          </div>

          <div className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {steps.map(({ num, title, desc, icon: Icon }) => (
              <div
                key={num}
                className="relative rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400">
                    {num}
                  </span>
                  <Icon className="h-4 w-4 text-navy-700 dark:text-slate-300" />
                </div>
                <h3 className="mt-3 text-sm font-bold text-navy-900 dark:text-white">{title}</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* STAKEHOLDER BENEFITS & INTERACTIVE DEMO LAUNCH */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-3">
          {[
            {
              role: 'driver' as const,
              title: 'For Drivers',
              subtitle: 'Less cruising, predictable parking',
              icon: Car,
              points: [
                'Live two-wheeler & four-wheeler availability',
                'Transparent INR hourly pricing & weighted recommendations',
                'Privacy-safe QR parking pass with cash-on-site settlement',
                'Alternative nearby lots automatically surfaced when full',
              ],
              cta: 'Open Driver View',
            },
            {
              role: 'host' as const,
              title: 'For Parking Hosts',
              subtitle: 'Monetize underutilized private bays',
              icon: Building2,
              points: [
                'Map-pinned listing with custom capacities & rates',
                'Browser QR scanner + manual booking-code fallback',
                'Atomic entry/exit tracking and cash payment confirmation',
                'Daily, weekly & monthly occupancy and revenue charts',
              ],
              cta: 'Open Host Portal',
            },
            {
              role: 'municipal' as const,
              title: 'For Municipal Authorities',
              subtitle: 'Unified geospatial control center',
              icon: ShieldCheck,
              points: [
                'Multi-layer map: spots, heatmap, zones, incidents & civic land',
                'Explainable weighted statistical demand forecasting',
                'Evidence-based planning recommendations with source stats',
                'Geotagged citizen report triage and resolution tracking',
              ],
              cta: 'Open Municipal Control',
            },
          ].map(({ role, title, subtitle, icon: Icon, points, cta }) => (
            <div
              key={role}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-navy-800 text-teal-400 dark:bg-teal-600 dark:text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-navy-900 dark:text-white">{title}</h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
                </div>
              </div>
              <ul className="mt-5 flex-1 space-y-2.5">
                {points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
              <Button
                variant={role === 'municipal' ? 'teal' : 'outline'}
                className="mt-6 w-full"
                onClick={() => startDemo(role)}
              >
                {cta}
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          ))}
        </div>
      </section>

      {/* ARCHITECTURE & PROBLEM ALIGNMENT */}
      <section className="border-t border-slate-200 bg-white py-14 dark:border-slate-800 dark:bg-navy-950/60">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                Technology Architecture
              </p>
              <h2 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
                Lightweight, open-source & zero paid APIs
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Designed for reliability during live municipal demonstrations and easy deployment on
                Firebase Hosting with real-time Firestore sync — or instant local demo mode.
              </p>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {techStack.map((item) => (
                  <div
                    key={item.label}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-700 dark:text-slate-300">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-teal-600" />
                <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                  Problem #3 Scope & Alignment
                </h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                Integrated Urban Management covers multiple civic domains. This solution deliberately
                focuses on the areas where digital micro-parking delivers measurable value:
              </p>
              <div className="mt-4 space-y-2.5 text-xs">
                {[
                  {
                    area: 'Traffic movement & parking search',
                    detail: 'Directs vehicles straight to verified open bays instead of circling.',
                  },
                  {
                    area: 'Geospatial monitoring',
                    detail: 'Combines live lot occupancy, zone polygons, demand heatmaps, and geotagged citizen reports.',
                  },
                  {
                    area: 'Urban resource planning',
                    detail: 'Highlights consistently saturated zones and nearby underutilized facilities using transparent rules.',
                  },
                ].map((row) => (
                  <div
                    key={row.area}
                    className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <p className="font-semibold text-navy-900 dark:text-white">{row.area}</p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-400">{row.detail}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Link to="/auth">
                  <Button variant="outline" size="sm">
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Sign In to Report Issues
                  </Button>
                </Link>
                <Button variant="teal" size="sm" onClick={() => startDemo('municipal')}>
                  Launch Control Center
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
