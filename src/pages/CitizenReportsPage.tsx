import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Building2,
  Camera,
  CheckCircle2,
  Clock,
  LocateFixed,
  MapPin,
  Play,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CITY_CENTER } from '../data/geoZones';
import { createIncidentReport } from '../services/dataService';
import type {
  CivicPrimaryCategory,
  IncidentCategory,
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
} from '../types';
import {
  CIVIC_PRIMARY_CATEGORIES,
  INCIDENT_CATEGORY_GROUP,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_CATEGORY_SHORT,
  INCIDENT_GROUP_STYLE,
  INCIDENT_STATUS_META,
  INCIDENT_STATUS_ORDER,
  formatDateTime,
} from '../utils/formatters';
import { SmartCityMap } from '../components/map/SmartCityMap';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';

export const CitizenReportsPage: React.FC = () => {
  const { spots, incidents, user, notify, guidedDemo, setGuidedDemo } = useApp();

  const [tab, setTab] = useState<'submit' | 'track'>('submit');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<CivicPrimaryCategory>('stormwater_drain');
  const [severity, setSeverity] = useState<IncidentSeverity>('medium');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [lat, setLat] = useState(CITY_CENTER[0]);
  const [lng, setLng] = useState(CITY_CENTER[1]);
  const [locating, setLocating] = useState(false);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [lastSubmitted, setLastSubmitted] = useState<IncidentReport | null>(null);

  // Tracking & filter state
  const [trackCode, setTrackCode] = useState('');
  const [statusFilter, setStatusFilter] = useState<IncidentStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<IncidentCategory | 'all'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Automatically reveal the guided demo report when stepping to Step 5
  useEffect(() => {
    if (guidedDemo.active && guidedDemo.reportCode && (guidedDemo.step === 5 || guidedDemo.step === 1)) {
      setTab('track');
      setTrackCode(guidedDemo.reportCode);
      if (guidedDemo.reportId) setExpandedId(guidedDemo.reportId);
    }
  }, [guidedDemo.active, guidedDemo.step, guidedDemo.reportCode, guidedDemo.reportId]);

  const filteredReports = useMemo(() => {
    const q = trackCode.trim().toUpperCase();
    return incidents.filter((inc) => {
      if (statusFilter !== 'all' && inc.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && inc.category !== categoryFilter) return false;
      if (q) {
        return (
          inc.reportCode.toUpperCase().includes(q) ||
          inc.title.toLowerCase().includes(q.toLowerCase()) ||
          inc.zoneName.toLowerCase().includes(q.toLowerCase())
        );
      }
      return true;
    });
  }, [incidents, statusFilter, categoryFilter, trackCode]);

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      notify({
        type: 'warning',
        title: 'Geolocation unavailable',
        message: 'Tap directly on the map below to pin the issue location.',
      });
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(Number(pos.coords.latitude.toFixed(6)));
        setLng(Number(pos.coords.longitude.toFixed(6)));
        setLocating(false);
        notify({
          type: 'success',
          title: 'Location detected',
          message: 'You can fine-tune the pin by clicking anywhere on the map.',
        });
      },
      () => {
        setLocating(false);
        notify({
          type: 'warning',
          title: 'Location permission declined',
          message: 'Click manually on the map below to place your report pin.',
        });
      },
      { timeout: 6000 }
    );
  };

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      notify({
        type: 'warning',
        title: 'Image too large',
        message: 'Please attach a photo under 1.2 MB.',
      });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setPhotoDataUrl(typeof reader.result === 'string' ? reader.result : undefined);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) {
      notify({ type: 'error', title: 'Please fill in a short title and description.' });
      return;
    }
    setSubmitting(true);
    try {
      const created = await createIncidentReport({
        title,
        category,
        severity,
        description,
        lat,
        lng,
        address: address || 'Pinned location on city map',
        reporterId: user.uid,
        reporterLabel: 'Citizen Report',
        reporterRole:
          user.role === 'driver' ? 'driver' : user.role === 'host' ? 'host' : 'municipal',
        photoDataUrl,
      });
      setLastSubmitted(created);
      setTitle('');
      setDescription('');
      setAddress('');
      setPhotoDataUrl(undefined);
      notify({
        type: 'success',
        title: `Report submitted — ID ${created.reportCode}`,
        message: 'Logged as Unverified / Pending Review. Track its progress anytime.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Submission failed',
        message: err instanceof Error ? err.message : 'Unable to submit report.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Community & Civic Reports • Problem #3
          </p>
          <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
            Report & Track Civic Issues
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Submit waste, drainage, waterlogging, traffic, or parking issues and track municipal review progress by Report ID.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              setGuidedDemo({ active: true, step: 0, reportId: null, reportCode: null })
            }
          >
            <Play className="h-3.5 w-3.5 text-teal-600" />
            Run Guided Demo
          </Button>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
            <button
              onClick={() => setTab('submit')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'submit'
                  ? 'bg-navy-800 text-white dark:bg-teal-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Submit Report
            </button>
            <button
              onClick={() => setTab('track')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'track'
                  ? 'bg-navy-800 text-white dark:bg-teal-600'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Track Status ({incidents.length})
            </button>
          </div>
        </div>
      </div>

      {/* Confirmation Banner after submission */}
      {lastSubmitted && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 p-4 dark:border-emerald-800 dark:bg-emerald-950/40 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-bold text-emerald-900 dark:text-emerald-200">
                Report submitted as <span className="font-mono">{lastSubmitted.reportCode}</span>
              </p>
              <p className="mt-0.5 text-emerald-800 dark:text-emerald-300">
                Status: <strong>Pending Review</strong> • Marked <strong>Unverified</strong> until
                reviewed by an authorized municipal official. Assigned zone: {lastSubmitted.zoneName}.
              </p>
            </div>
          </div>
          <Button
            variant="teal"
            size="sm"
            onClick={() => {
              setTrackCode(lastSubmitted.reportCode);
              setExpandedId(lastSubmitted.id);
              setTab('track');
            }}
          >
            Track This Report
          </Button>
        </div>
      )}

      {tab === 'submit' ? (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Submission Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-orange-600" />
                <h2 className="text-sm font-bold text-navy-900 dark:text-white">
                  New Civic Issue Report
                </h2>
              </div>
              <Badge variant="warning" className="text-[10px]">
                Starts Unverified
              </Badge>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as CivicPrimaryCategory)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  {CIVIC_PRIMARY_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {INCIDENT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Severity
                </label>
                <select
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value as IncidentSeverity)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High (Urgent Hazard)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Short Issue Title
              </label>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                placeholder="e.g., Blocked drain causing waterlogging at signal"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Landmark / Street Address
              </label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Nearest road, signal, or landmark"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                rows={3}
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe what is happening, how much road/path is affected, and when you noticed it..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer">
                <Camera className="h-3.5 w-3.5 text-teal-600" />
                {photoDataUrl ? 'Replace optional photo' : 'Attach optional photo'}
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
              </label>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Public map hides personal details.
              </span>
            </div>

            {photoDataUrl && (
              <img
                src={photoDataUrl}
                alt="Attached issue preview"
                className="h-28 w-full rounded-lg object-cover border border-slate-200 dark:border-slate-700"
              />
            )}

            <Button type="submit" variant="teal" className="w-full" disabled={submitting}>
              <Send className="h-4 w-4" />
              {submitting ? 'Submitting...' : 'Submit Unverified Civic Report'}
            </Button>
          </form>

          {/* Interactive Map Picker */}
          <div className="lg:col-span-6 space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="flex items-center gap-1.5 text-sm font-bold text-navy-900 dark:text-white">
                    <MapPin className="h-4 w-4 text-teal-600" />
                    Pin Issue Location on Map
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Coordinates: {lat.toFixed(5)}, {lng.toFixed(5)} — click map to adjust manually.
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                >
                  <LocateFixed className={`h-3.5 w-3.5 ${locating ? 'animate-spin text-teal-600' : ''}`} />
                  {locating ? 'Locating...' : 'Use My Location'}
                </Button>
              </div>

              <SmartCityMap
                spots={spots}
                incidents={incidents}
                heightClass="h-[360px]"
                zoom={12}
                pickerPoint={{ lat, lng }}
                onMapClick={(nextLat, nextLng) => {
                  setLat(nextLat);
                  setLng(nextLng);
                }}
                layers={{
                  spots: false,
                  wasteReports: true,
                  drainageReports: true,
                  otherReports: true,
                  zones: true,
                }}
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Existing reports are shown for context so you can avoid submitting duplicates.
              </p>
            </div>
          </div>
        </div>
      ) : (
        /* TRACK STATUS TAB */
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="md:col-span-5 relative">
                <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                <input
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Enter Report ID (e.g., CIV-2035-D) or keyword..."
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-3 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value as IncidentCategory | 'all')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">All Categories</option>
                  {CIVIC_PRIMARY_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {INCIDENT_CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as IncidentStatus | 'all')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">All Statuses</option>
                  {INCIDENT_STATUS_ORDER.map((st) => (
                    <option key={st} value={st}>
                      {INCIDENT_STATUS_META[st].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {user.role !== 'municipal' && (
              <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                <ShieldAlert className="h-3.5 w-3.5 text-teal-600 shrink-0" />
                Only authorized municipal officials can verify, assign departments, or mark reports resolved.{' '}
                <Link to="/municipal" className="font-medium text-teal-700 hover:underline dark:text-teal-400">
                  Open Municipal Control →
                </Link>
              </p>
            )}
          </div>

          {filteredReports.length === 0 ? (
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No matching civic reports"
              description="Clear the search code or adjust your category/status filters."
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {filteredReports.map((inc) => {
                const statusMeta = INCIDENT_STATUS_META[inc.status];
                const grp = INCIDENT_CATEGORY_GROUP[inc.category];
                const isExpanded = expandedId === inc.id;

                return (
                  <div
                    key={inc.id}
                    className={`rounded-xl border bg-white p-4 shadow-xs dark:bg-slate-900 space-y-3 ${
                      inc.id === guidedDemo.reportId
                        ? 'border-teal-500 ring-2 ring-teal-500/20'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-navy-900 dark:text-white">
                          {inc.reportCode}
                        </span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white"
                          style={{ backgroundColor: INCIDENT_GROUP_STYLE[grp].color }}
                        >
                          {INCIDENT_CATEGORY_SHORT[inc.category]}
                        </span>
                        {inc.verificationStatus === 'unverified' ? (
                          <Badge variant="warning" className="text-[10px]">
                            Unverified
                          </Badge>
                        ) : (
                          <Badge variant="success" className="text-[10px]">
                            Verified
                          </Badge>
                        )}
                        {inc.isDemoScenario && (
                          <Badge variant="teal" className="text-[10px]">
                            Demo Scenario
                          </Badge>
                        )}
                      </div>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                        {inc.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                        {inc.description}
                      </p>
                    </div>

                    {/* 4-step workflow progress bar */}
                    <div className="grid grid-cols-4 gap-1 pt-1">
                      {INCIDENT_STATUS_ORDER.map((step, i) => {
                        const done = i <= statusMeta.stepIndex;
                        return (
                          <div key={step} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                done
                                  ? inc.status === 'resolved'
                                    ? 'bg-emerald-500'
                                    : 'bg-teal-600'
                                  : 'bg-slate-200 dark:bg-slate-700'
                              }`}
                            />
                            <p
                              className={`text-[9px] leading-tight ${
                                done
                                  ? 'font-semibold text-slate-800 dark:text-slate-200'
                                  : 'text-slate-400'
                              }`}
                            >
                              {INCIDENT_STATUS_META[step].label.replace(' Review', '')}
                            </p>
                          </div>
                        );
                      })}
                    </div>

                    {inc.assignedDepartment && (
                      <p className="flex items-center gap-1.5 rounded-lg bg-sky-50 px-2.5 py-1.5 text-[11px] font-medium text-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
                        <Building2 className="h-3.5 w-3.5 shrink-0" />
                        Assigned department: <strong>{inc.assignedDepartment}</strong>
                      </p>
                    )}

                    {inc.photoDataUrl && (
                      <img
                        src={inc.photoDataUrl}
                        alt={inc.title}
                        className="max-h-36 w-full rounded-lg object-cover border border-slate-200 dark:border-slate-700"
                      />
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-[11px] text-slate-500 dark:border-slate-800">
                      <span className="truncate">
                        {inc.zoneName} • {inc.address} • {formatDateTime(inc.createdAt)}
                      </span>
                      <button
                        onClick={() => setExpandedId(isExpanded ? null : inc.id)}
                        className="font-semibold text-teal-700 hover:underline dark:text-teal-400 cursor-pointer shrink-0"
                      >
                        {isExpanded ? 'Hide Timeline' : 'View Timeline'}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Clock className="h-3 w-3" /> Status History
                        </p>
                        <ol className="space-y-2 border-l-2 border-teal-500/40 pl-3">
                          {inc.statusHistory.map((h, i) => (
                            <li key={i} className="text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-900 dark:text-white">
                                  {INCIDENT_STATUS_META[h.status].label}
                                  {h.department ? ` • ${h.department}` : ''}
                                </span>
                                <span className="text-[10px] text-slate-500 shrink-0">
                                  {formatDateTime(h.timestamp)}
                                </span>
                              </div>
                              {h.note && (
                                <p className="text-slate-600 dark:text-slate-300 mt-0.5">{h.note}</p>
                              )}
                            </li>
                          ))}
                        </ol>
                        {user.role === 'municipal' && inc.status !== 'resolved' && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                            <Link to="/municipal">
                              <Button variant="teal" size="sm">
                                <ShieldCheck className="h-3 w-3" /> Review & Assign on Municipal Map
                              </Button>
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
