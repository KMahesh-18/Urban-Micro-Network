import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  Flame,
  IndianRupee,
  Info,
  Layers,
  Map as MapIcon,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { MUNICIPAL_ZONES } from '../data/geoZones';
import {
  SIMULATED_TRAFFIC_POINTS,
  TRAFFIC_TIME_PRESETS,
  classifyTrafficBand,
  getTrafficHeatPoints,
  getTrafficVehicleCount,
} from '../data/trafficSimData';
import {
  calculateConfirmedRevenue,
  updateIncidentReview,
  updateParkingSpotDetails,
  updateParkingSpotStatus,
} from '../services/dataService';
import type {
  IncidentCategory,
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
  MunicipalDepartment,
  ParkingSpot,
  TrafficVehicleFilter,
  VehicleType,
} from '../types';
import {
  CIVIC_PRIMARY_CATEGORIES,
  DEFAULT_DEPARTMENT_FOR_CATEGORY,
  INCIDENT_CATEGORY_GROUP,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_CATEGORY_SHORT,
  INCIDENT_GROUP_STYLE,
  INCIDENT_STATUS_META,
  INCIDENT_STATUS_ORDER,
  MUNICIPAL_DEPARTMENTS,
  formatDateTime,
  formatDistance,
  formatINR,
  formatRelativeTime,
  formatTime12,
  getSpotCounts,
} from '../utils/formatters';
import { haversineMeters } from '../utils/geo';
import { assessReportPriority } from '../utils/recommendations';
import { SmartCityMap } from '../components/map/SmartCityMap';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { StatCard } from '../components/ui/StatCard';

type OfficerSection = 'complaints' | 'gov_parking' | 'heatmaps';

export const MunicipalDashboard: React.FC = () => {
  const {
    spots,
    bookings,
    history,
    incidents,
    user,
    canAccessMunicipal,
    lastUpdated,
    dataMode,
    notify,
    guidedDemo,
    setGuidedDemo,
  } = useApp();

  const canReview = user.role === 'admin' || Boolean(user.permissions?.reviewComplaints);
  const canManageGov = user.role === 'admin' || Boolean(user.permissions?.manageGovParking);
  const canSeeRevenue = user.role === 'admin' || Boolean(user.permissions?.viewRevenue);
  const canSeeHeatmaps = user.role === 'admin' || Boolean(user.permissions?.viewHeatmaps);

  const [section, setSection] = useState<OfficerSection>('complaints');

  // Complaints & reviews filters
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [repCategoryFilter, setRepCategoryFilter] = useState<IncidentCategory | 'all'>('all');
  const [repStatusFilter, setRepStatusFilter] = useState<IncidentStatus | 'all'>('all');
  const [repSeverityFilter, setRepSeverityFilter] = useState<IncidentSeverity | 'all'>('all');
  const [repDeptFilter, setRepDeptFilter] = useState<MunicipalDepartment | 'all'>('all');
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [reviewDepartment, setReviewDepartment] = useState<MunicipalDepartment>('Drainage Department');
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Government parking & revenue filters
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultStartStr = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const [revStartDate, setRevStartDate] = useState<string>(defaultStartStr);
  const [revEndDate, setRevEndDate] = useState<string>(todayStr);
  const [selectedGovSpotId, setSelectedGovSpotId] = useState<string | null>(null);

  // Heatmaps filters & independent layers
  const [hmZone, setHmZone] = useState<string>('all');
  const [hmDate, setHmDate] = useState<'all' | 'today' | '7d'>('all');
  const [hmHour, setHmHour] = useState<number>(18);
  const [hmParkingVehicle, setHmParkingVehicle] = useState<VehicleType | 'all'>('all');
  const [hmTrafficVehicle, setHmTrafficVehicle] = useState<TrafficVehicleFilter>('all');

  const [layerParkingOcc, setLayerParkingOcc] = useState(true);
  const [layerParkingDemand, setLayerParkingDemand] = useState(false);
  const [layerTraffic, setLayerTraffic] = useState(true);
  const [layerWaste, setLayerWaste] = useState(true);
  const [layerDrainage, setLayerDrainage] = useState(true);
  const [layerOtherCivic, setLayerOtherCivic] = useState(true);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? null,
    [incidents, selectedIncidentId]
  );

  useEffect(() => {
    if (selectedIncident) {
      setReviewDepartment(
        selectedIncident.assignedDepartment ??
          DEFAULT_DEPARTMENT_FOR_CATEGORY[selectedIncident.category]
      );
      setReviewNote('');
    }
  }, [selectedIncident?.id]);

  // Guided demo integration
  useEffect(() => {
    if (!guidedDemo.active || !guidedDemo.reportId) return;
    if (guidedDemo.step === 2 || guidedDemo.step === 4 || guidedDemo.step === 6) {
      setSection('complaints');
      setSelectedIncidentId(guidedDemo.reportId);
    } else if (guidedDemo.step === 3) {
      setSection('heatmaps');
      setLayerTraffic(true);
      setLayerDrainage(true);
      setHmHour(18);
    }
  }, [guidedDemo.active, guidedDemo.step, guidedDemo.reportId]);

  const filteredIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      if (zoneFilter !== 'all' && inc.zoneId !== zoneFilter) return false;
      if (repCategoryFilter !== 'all' && inc.category !== repCategoryFilter) return false;
      if (repStatusFilter !== 'all' && inc.status !== repStatusFilter) return false;
      if (repSeverityFilter !== 'all' && inc.severity !== repSeverityFilter) return false;
      if (repDeptFilter !== 'all' && (inc.assignedDepartment ?? '') !== repDeptFilter) return false;
      return true;
    });
  }, [incidents, zoneFilter, repCategoryFilter, repStatusFilter, repSeverityFilter, repDeptFilter]);

  const selectedContext = useMemo(() => {
    if (!selectedIncident) return null;
    const nearbyTraffic = SIMULATED_TRAFFIC_POINTS.map((p) => ({
      point: p,
      dist: haversineMeters(selectedIncident.lat, selectedIncident.lng, p.lat, p.lng),
      count: getTrafficVehicleCount(p, hmHour, hmTrafficVehicle),
    }))
      .map((item) => ({ ...item, band: classifyTrafficBand(item.count, hmTrafficVehicle) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);
    const priority = assessReportPriority({
      report: selectedIncident,
      trafficHour: hmHour,
      vehicleFilter: hmTrafficVehicle,
    });
    return { nearbyTraffic, priority };
  }, [selectedIncident, hmHour, hmTrafficVehicle]);

  // Government parking facilities — strictly separate from private parking owners
  const govSpots = useMemo<ParkingSpot[]>(
    () => spots.filter((s) => s.ownershipType === 'government'),
    [spots]
  );
  const govSpotIds = useMemo(() => new Set(govSpots.map((s) => s.id)), [govSpots]);
  const govBookings = useMemo(
    () => bookings.filter((b) => govSpotIds.has(b.spotId) || b.ownershipType === 'government'),
    [bookings, govSpotIds]
  );

  const govSummary = useMemo(() => {
    let capacity = 0;
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    for (const s of govSpots) {
      const c = getSpotCounts(s);
      capacity += c.capacity;
      available += c.available;
      occupied += c.occupied;
      reserved += c.reserved;
    }
    const activeCount = govBookings.filter((b) => b.status === 'active' || b.status === 'confirmed').length;
    const completedCount = govBookings.filter((b) => b.status === 'completed').length;
    const rev = calculateConfirmedRevenue(govBookings, {
      spotIds: govSpotIds,
      startDate: revStartDate,
      endDate: revEndDate,
    });
    return {
      capacity,
      available,
      occupied,
      reserved,
      activeCount,
      completedCount,
      confirmedRevenue: rev.totalRevenue,
      paidCount: rev.paidCount,
      unpaidCount: rev.unpaidCount,
    };
  }, [govSpots, govBookings, govSpotIds, revStartDate, revEndDate]);

  const govFacilityRows = useMemo(() => {
    return govSpots.map((spot) => {
      const counts = getSpotCounts(spot);
      const rev = calculateConfirmedRevenue(govBookings, {
        spotIds: new Set([spot.id]),
        startDate: revStartDate,
        endDate: revEndDate,
      });
      const spotBookings = govBookings.filter((b) => b.spotId === spot.id);
      return {
        spot,
        counts,
        revenue: rev.totalRevenue,
        paidCount: rev.paidCount,
        unpaidCount: rev.unpaidCount,
        activeCount: spotBookings.filter((b) => b.status === 'active' || b.status === 'confirmed').length,
        completedCount: spotBookings.filter((b) => b.status === 'completed').length,
        paidBookings: rev.paidBookings,
        allBookings: spotBookings,
      };
    });
  }, [govSpots, govBookings, revStartDate, revEndDate]);

  const selectedGovRow = useMemo(
    () => govFacilityRows.find((r) => r.spot.id === selectedGovSpotId) ?? govFacilityRows[0] ?? null,
    [govFacilityRows, selectedGovSpotId]
  );

  // Heatmaps filtered datasets
  const hmSpots = useMemo(
    () => (hmZone === 'all' ? spots : spots.filter((s) => s.zoneId === hmZone)),
    [spots, hmZone]
  );

  const hmIncidents = useMemo(() => {
    const now = Date.now();
    return incidents.filter((inc) => {
      if (hmZone !== 'all' && inc.zoneId !== hmZone) return false;
      if (hmDate === 'today' && !inc.createdAt.startsWith(todayStr)) return false;
      if (hmDate === '7d' && now - new Date(inc.createdAt).getTime() > 7 * 86400000) return false;
      return true;
    });
  }, [incidents, hmZone, hmDate, todayStr]);

  const parkingDemandHeat = useMemo<[number, number, number][]>(() => {
    const counts = new Map<string, number>();
    for (const b of bookings) {
      if (hmParkingVehicle !== 'all' && b.vehicleType !== hmParkingVehicle) continue;
      counts.set(b.spotId, (counts.get(b.spotId) ?? 0) + 2);
    }
    for (const h of history) {
      if (h.hour !== hmHour) continue;
      counts.set(h.spotId, (counts.get(h.spotId) ?? 0) + h.bookingCount * 0.15);
    }
    const maxVal = Math.max(...Array.from(counts.values()), 1);
    return hmSpots
      .filter((s) => s.status === 'open')
      .map((s) => [s.lat, s.lng, Math.max(0.12, (counts.get(s.id) ?? 0) / maxVal)]);
  }, [hmSpots, bookings, history, hmParkingVehicle, hmHour]);

  const trafficHeat = useMemo(
    () =>
      getTrafficHeatPoints({
        points: SIMULATED_TRAFFIC_POINTS,
        hour: hmHour,
        vehicleFilter: hmTrafficVehicle,
        zoneId: hmZone,
      }),
    [hmHour, hmTrafficVehicle, hmZone]
  );

  const handleReviewAction = async (inc: IncidentReport, nextStatus: IncidentStatus) => {
    setReviewBusy(true);
    try {
      await updateIncidentReview({
        incidentId: inc.id,
        status: nextStatus,
        actorRole: user.role,
        actorApprovalStatus: user.approvalStatus,
        actorLabel: user.name.replace(/\s*\(.*\)/, '') || 'Municipal Officer',
        assignedDepartment:
          nextStatus === 'assigned' || nextStatus === 'resolved'
            ? reviewDepartment
            : inc.assignedDepartment,
        note:
          reviewNote.trim() ||
          (nextStatus === 'assigned'
            ? `Assigned to ${reviewDepartment}.`
            : nextStatus === 'under_review'
            ? 'Picked up for municipal review.'
            : 'Inspection complete — marked resolved.'),
        verificationStatus: 'verified',
      });
      setReviewNote('');
      notify({
        type: 'success',
        title: `Complaint updated → ${INCIDENT_STATUS_META[nextStatus].label}`,
        message: `${inc.reportCode} status history saved.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Access denied',
        message: err instanceof Error ? err.message : 'Unable to update complaint.',
      });
    } finally {
      setReviewBusy(false);
    }
  };

  // STRICT GATE: Deactivated, temporary-password-pending, or unauthorized accounts cannot view officer data
  if (!canAccessMunicipal) {
    const needsPassChange = user.role === 'municipal' && user.mustChangePassword;
    const isDeactivated = user.role === 'municipal' && user.active === false;
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <div className="rounded-lg border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-start gap-3">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md ${needsPassChange ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'}`}>
              {needsPassChange ? <Clock className="h-5 w-5" /> : <ShieldAlert className="h-5 w-5" />}
            </div>
            <div>
              <Badge variant={needsPassChange ? 'warning' : 'danger'} className="mb-1">
                {needsPassChange
                  ? 'Password Change Required'
                  : isDeactivated
                  ? 'Account Deactivated'
                  : 'Authorized Staff Only'}
              </Badge>
              <h1 className="text-base font-semibold text-slate-900 dark:text-white">
                Municipal Officer Dashboard Locked
              </h1>
            </div>
          </div>
          <p className="text-xs sm:text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {needsPassChange
              ? 'You must change your temporary password on the officer login page before accessing municipal records.'
              : isDeactivated
              ? 'Your municipal officer account has been deactivated by the administrator.'
              : 'This portal is restricted to active municipal officers created by the administrator. There is no public signup.'}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link to={user.role === 'municipal' && user.approvalStatus === 'pending' ? '/pending-approval' : '/auth?role=municipal'}>
              <Button variant="primary" size="sm">
                {user.role === 'municipal' && user.approvalStatus === 'pending' ? 'View Approval Status' : 'Go to Login'}
              </Button>
            </Link>
            <Link to="/driver">
              <Button variant="outline" size="sm">Citizen Dashboard</Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2c5e92] dark:text-sky-300">
            Municipal Officer Portal
          </p>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            Complaints, Government Parking & City Heatmaps
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Review civic complaints, monitor confirmed government parking revenue, and inspect geospatial heatmaps.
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
            <Play className="h-3.5 w-3.5 text-[#2c5e92]" />
            Guided Civic Demo
          </Button>
          <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <RefreshCw className="h-3 w-3 text-[#2c5e92]" />
            {formatRelativeTime(lastUpdated)} • {dataMode === 'demo' ? 'Demo Data' : 'Live Data'}
          </span>
        </div>
      </div>

      {/* Three Main Sections */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 w-full sm:w-fit dark:border-slate-800 dark:bg-slate-900">
        {[
          {
            id: 'complaints' as const,
            label: `Complaints & Reviews (${incidents.filter((i) => i.status !== 'resolved').length})`,
            icon: AlertTriangle,
          },
          { id: 'gov_parking' as const, label: 'Government Parking & Revenue', icon: Building2 },
          { id: 'heatmaps' as const, label: 'Heatmaps', icon: Flame },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setSection(id)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              section === id
                ? 'bg-[#1e334a] text-white dark:bg-[#2c5e92]'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* SECTION 1: COMPLAINTS AND REVIEWS */}
      {section === 'complaints' && (
        <div className="space-y-4">
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <select
              value={repCategoryFilter}
              onChange={(e) => setRepCategoryFilter(e.target.value as IncidentCategory | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">Category: All</option>
              {CIVIC_PRIMARY_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {INCIDENT_CATEGORY_SHORT[c]}
                </option>
              ))}
            </select>
            <select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">Location / Zone: All</option>
              {MUNICIPAL_ZONES.map((z) => (
                <option key={z.id} value={z.id}>
                  {z.code} • {z.name}
                </option>
              ))}
            </select>
            <select
              value={repSeverityFilter}
              onChange={(e) => setRepSeverityFilter(e.target.value as IncidentSeverity | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">Severity: All</option>
              <option value="high">High (Urgent)</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
            <select
              value={repDeptFilter}
              onChange={(e) => setRepDeptFilter(e.target.value as MunicipalDepartment | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">Department: All</option>
              {MUNICIPAL_DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
            <select
              value={repStatusFilter}
              onChange={(e) => setRepStatusFilter(e.target.value as IncidentStatus | 'all')}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">Status: All</option>
              {INCIDENT_STATUS_ORDER.map((st) => (
                <option key={st} value={st}>
                  {INCIDENT_STATUS_META[st].label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            {/* Map + List */}
            <div className="lg:col-span-7 space-y-4">
              <SmartCityMap
                spots={spots}
                incidents={filteredIncidents}
                heightClass="h-[400px]"
                zoom={zoneFilter === 'all' ? 12 : 14}
                selectedIncidentId={selectedIncidentId}
                focusPoint={
                  selectedIncident
                    ? { lat: selectedIncident.lat, lng: selectedIncident.lng, radiusMeters: 600 }
                    : null
                }
                layers={{
                  spots: false,
                  wasteReports: true,
                  drainageReports: true,
                  otherReports: true,
                  zones: true,
                }}
                onSelectIncident={(inc) => setSelectedIncidentId(inc.id)}
              />

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Complaints ({filteredIncidents.length}) — citizen submissions remain Unverified until reviewed
                </p>
                {filteredIncidents.length === 0 ? (
                  <EmptyState
                    icon={<CheckCircle2 className="h-5 w-5" />}
                    title="No complaints match these filters"
                    description="Adjust category, zone, severity, department, or status filters."
                  />
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {filteredIncidents.map((inc) => (
                      <button
                        key={inc.id}
                        onClick={() => setSelectedIncidentId(inc.id)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                          selectedIncidentId === inc.id
                            ? 'border-[#2c5e92] bg-[#f0f6fc]/80 dark:bg-slate-800'
                            : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                              {inc.reportCode}
                            </span>
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                              style={{
                                backgroundColor:
                                  INCIDENT_GROUP_STYLE[INCIDENT_CATEGORY_GROUP[inc.category]].color,
                              }}
                            >
                              {INCIDENT_CATEGORY_SHORT[inc.category]}
                            </span>
                            {inc.verificationStatus === 'unverified' && (
                              <Badge variant="warning" className="text-[10px]">
                                Unverified
                              </Badge>
                            )}
                          </div>
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-medium ${INCIDENT_STATUS_META[inc.status].badgeClass}`}
                          >
                            {INCIDENT_STATUS_META[inc.status].label}
                          </span>
                        </div>
                        <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-white">
                          {inc.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {inc.zoneName} • Severity: <strong className="uppercase">{inc.severity}</strong>
                          {inc.assignedDepartment ? ` • ${inc.assignedDepartment}` : ''}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Complaint Detail & Review Panel */}
            <div className="lg:col-span-5">
              {selectedIncident && selectedContext ? (
                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900 sticky top-16">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-semibold">{selectedIncident.reportCode}</span>
                        <Badge variant={selectedIncident.verificationStatus === 'unverified' ? 'warning' : 'success'}>
                          {selectedIncident.verificationStatus === 'unverified' ? 'Unverified' : 'Verified'}
                        </Badge>
                        <span
                          className={`rounded border px-2 py-0.5 text-[10px] font-medium ${INCIDENT_STATUS_META[selectedIncident.status].badgeClass}`}
                        >
                          {INCIDENT_STATUS_META[selectedIncident.status].label}
                        </span>
                      </div>
                      <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {selectedIncident.title}
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        {INCIDENT_CATEGORY_LABELS[selectedIncident.category]} • {selectedIncident.address}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    {selectedIncident.description}
                  </p>

                  {selectedIncident.photoDataUrl && (
                    <img
                      src={selectedIncident.photoDataUrl}
                      alt={selectedIncident.title}
                      className="max-h-40 w-full rounded-md object-cover border border-slate-200 dark:border-slate-700"
                    />
                  )}

                  <div className="rounded-md border border-amber-200 bg-amber-50/70 p-2.5 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                    <strong>Suggested Priority: {selectedContext.priority.level.toUpperCase()} ({selectedContext.priority.score}/100)</strong>
                    <p className="mt-0.5">{selectedContext.priority.explanation}</p>
                  </div>

                  <div className="space-y-1 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                    <p className="font-semibold text-slate-600 dark:text-slate-300">
                      Nearby Simulated Traffic ({formatTime12(hmHour)})
                    </p>
                    {selectedContext.nearbyTraffic.map((t) => (
                      <div key={t.point.id} className="flex justify-between rounded bg-slate-50 px-2 py-1 dark:bg-slate-800">
                        <span className="truncate pr-2">
                          {t.point.corridorName} ({formatDistance(t.dist)})
                        </span>
                        <span className="font-semibold shrink-0">{t.count} veh/hr</span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2 border-t border-slate-200 pt-3 dark:border-slate-700">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Assign Department & Update Status
                    </p>
                    <select
                      value={reviewDepartment}
                      onChange={(e) => setReviewDepartment(e.target.value as MunicipalDepartment)}
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {MUNICIPAL_DEPARTMENTS.map((dept) => (
                        <option key={dept} value={dept}>
                          {dept}
                        </option>
                      ))}
                    </select>
                    <textarea
                      rows={2}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="Add officer review notes or inspection outcome..."
                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={reviewBusy || !canReview}
                        onClick={() => handleReviewAction(selectedIncident, 'under_review')}
                      >
                        Under Review
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={reviewBusy || !canReview}
                        onClick={() => handleReviewAction(selectedIncident, 'assigned')}
                      >
                        Assign
                      </Button>
                      <Button
                        variant="teal"
                        size="sm"
                        disabled={reviewBusy || !canReview}
                        onClick={() => handleReviewAction(selectedIncident, 'resolved')}
                      >
                        Resolve
                      </Button>
                    </div>
                    {!canReview && (
                      <p className="text-[11px] text-amber-700">
                        Your account does not have complaint review permission.
                      </p>
                    )}
                  </div>

                  <div className="border-t border-slate-100 pt-2.5 dark:border-slate-800 space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-600 flex items-center gap-1">
                      <Clock className="h-3 w-3" /> Timestamped Status History
                    </p>
                    <ol className="space-y-1.5 border-l-2 border-[#2c5e92]/35 pl-2.5 max-h-40 overflow-y-auto">
                      {selectedIncident.statusHistory.map((h, i) => (
                        <li key={i} className="text-[11px]">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {INCIDENT_STATUS_META[h.status].label}
                            {h.department ? ` • ${h.department}` : ''}
                          </span>
                          <span className="block text-[10px] text-slate-400">
                            {formatDateTime(h.timestamp)}
                          </span>
                          {h.note && <span className="text-slate-600 dark:text-slate-300">{h.note}</span>}
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={<MapIcon className="h-5 w-5" />}
                  title="Select a complaint"
                  description="Click any marker on the map or item in the list to review details, assign a department, and update status."
                />
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 2: GOVERNMENT PARKING & REVENUE */}
      {section === 'gov_parking' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Registered Government Parking Facilities ({govSpots.length})
              </h2>
              <p className="text-xs text-slate-500">
                Strictly separated from private owner listings. Revenue includes confirmed paid bookings only — unpaid bookings ({govSummary.unpaidCount}) are excluded.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="flex items-center gap-1.5">
                <span className="text-slate-500">From</span>
                <input
                  type="date"
                  value={revStartDate}
                  onChange={(e) => setRevStartDate(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span className="text-slate-500">To</span>
                <input
                  type="date"
                  value={revEndDate}
                  onChange={(e) => setRevEndDate(e.target.value)}
                  className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <StatCard label="Total Capacity" value={govSummary.capacity} subtext={`${govSpots.length} gov lots`} icon={<Building2 className="h-4 w-4" />} accent="navy" />
            <StatCard label="Available Slots" value={govSummary.available} subtext="Open now" icon={<CheckCircle2 className="h-4 w-4" />} accent="green" />
            <StatCard label="Occupied Slots" value={govSummary.occupied} subtext={`${govSummary.reserved} reserved`} icon={<Car className="h-4 w-4" />} accent="orange" />
            <StatCard label="Active Bookings" value={govSummary.activeCount} subtext="Confirmed / in-lot" icon={<Clock className="h-4 w-4" />} accent="teal" />
            <StatCard label="Completed" value={govSummary.completedCount} subtext="Verified exits" icon={<ShieldCheck className="h-4 w-4" />} accent="slate" />
            <StatCard
              label="Confirmed Revenue"
              value={formatINR(govSummary.confirmedRevenue)}
              subtext={`${govSummary.paidCount} paid • ${govSummary.unpaidCount} unpaid excl.`}
              icon={<IndianRupee className="h-4 w-4" />}
              accent="green"
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Facility</th>
                      <th className="px-4 py-2.5 font-medium">Occupancy</th>
                      <th className="px-4 py-2.5 font-medium">Active / Done</th>
                      <th className="px-4 py-2.5 font-medium text-right">Confirmed Rev.</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {govFacilityRows.map((row) => (
                      <tr
                        key={row.spot.id}
                        onClick={() => setSelectedGovSpotId(row.spot.id)}
                        className={`cursor-pointer transition-colors ${
                          selectedGovRow?.spot.id === row.spot.id
                            ? 'bg-[#f0f6fc] dark:bg-slate-800'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{row.spot.name}</p>
                          <p className="text-[11px] text-slate-500">{row.spot.managingAuthority ?? row.spot.zoneName}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="font-medium">{row.counts.occupied}/{row.counts.capacity}</span>
                          <span className="block text-[10px] text-emerald-700 dark:text-emerald-400">
                            {row.counts.available} available
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          {row.activeCount} active / {row.completedCount} done
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-white">
                          {formatINR(row.revenue)}
                          <span className="block text-[10px] font-normal text-slate-500">
                            {row.paidCount} paid
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-3">
                  Confirmed Revenue by Government Facility ({revStartDate} to {revEndDate})
                </h3>
                <div className="h-[220px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={govFacilityRows.map((r) => ({
                        name: r.spot.name.split(' ').slice(0, 2).join(' '),
                        revenue: r.revenue,
                      }))}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(v: number) => [`₹${v}`, 'Confirmed Revenue']} />
                      <Bar dataKey="revenue" fill="#2c5e92" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              {selectedGovRow && (
                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
                  <div>
                    <Badge variant="navy" className="mb-1">Government Facility Summary</Badge>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedGovRow.spot.name}
                    </h3>
                    <p className="text-xs text-slate-500">{selectedGovRow.spot.address}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-500">Confirmed Revenue</p>
                      <p className="text-base font-semibold text-emerald-700 dark:text-emerald-400">
                        {canSeeRevenue ? formatINR(selectedGovRow.revenue) : 'Restricted'}
                      </p>
                    </div>
                    <div className="rounded bg-slate-50 p-2.5 dark:bg-slate-800">
                      <p className="text-[10px] text-slate-500">Unpaid Excluded</p>
                      <p className="text-base font-semibold text-amber-700 dark:text-amber-400">
                        {selectedGovRow.unpaidCount} booking(s)
                      </p>
                    </div>
                  </div>

                  {canManageGov && (
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5 space-y-2 text-xs dark:border-slate-700 dark:bg-slate-800/60">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-100">
                          Manage Government Slot Status
                        </span>
                        <Badge variant={selectedGovRow.spot.status === 'open' ? 'success' : 'neutral'} className="capitalize">
                          {selectedGovRow.spot.status}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            const next = selectedGovRow.spot.status === 'open' ? 'closed' : 'open';
                            await updateParkingSpotStatus(selectedGovRow.spot.id, next, {
                              uid: user.uid,
                              role: user.role,
                              approvalStatus: user.approvalStatus,
                            });
                            notify({ type: 'info', title: `${selectedGovRow.spot.name} marked ${next}` });
                          }}
                        >
                          {selectedGovRow.spot.status === 'open' ? 'Close Facility' : 'Reopen Facility'}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            await updateParkingSpotDetails(
                              selectedGovRow.spot.id,
                              { capacityTwoWheeler: selectedGovRow.spot.capacityTwoWheeler + 5 },
                              { uid: user.uid, role: user.role, approvalStatus: user.approvalStatus }
                            );
                            notify({ type: 'success', title: 'Added +5 two-wheeler bays' });
                          }}
                        >
                          +5 2W Slots
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={async () => {
                            await updateParkingSpotDetails(
                              selectedGovRow.spot.id,
                              { capacityFourWheeler: selectedGovRow.spot.capacityFourWheeler + 2 },
                              { uid: user.uid, role: user.role, approvalStatus: user.approvalStatus }
                            );
                            notify({ type: 'success', title: 'Added +2 four-wheeler bays' });
                          }}
                        >
                          +2 4W Slots
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Booking & Payment Records
                    </p>
                    {selectedGovRow.allBookings.length === 0 ? (
                      <p className="text-xs text-slate-500">No bookings recorded yet for this facility.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto">
                        {selectedGovRow.allBookings.map((b) => (
                          <div
                            key={b.id}
                            className="flex items-center justify-between rounded border border-slate-100 px-2.5 py-2 text-xs dark:border-slate-800"
                          >
                            <div>
                              <span className="font-mono font-medium">{b.bookingCode}</span>
                              <span className="block text-[10px] text-slate-500">
                                {(b.paidAt ?? b.bookingDate).slice(0, 10)} • {b.status}
                              </span>
                            </div>
                            <div className="text-right">
                              <span className="font-semibold">
                                {formatINR(b.finalAmount ?? b.estimatedAmount)}
                              </span>
                              <span className="block text-[10px]">
                                {b.paymentStatus === 'paid' ? (
                                  <span className="text-emerald-700 dark:text-emerald-400">Confirmed paid</span>
                                ) : (
                                  <span className="text-amber-700 dark:text-amber-400">Unpaid (excluded)</span>
                                )}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: HEATMAPS */}
      {section === 'heatmaps' && !canSeeHeatmaps && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          Your officer account does not currently have permission to view heatmaps. Contact the administrator.
        </div>
      )}
      {section === 'heatmaps' && canSeeHeatmaps && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-1">
                <Layers className="h-3.5 w-3.5" /> Independent Layers:
              </span>
              {[
                { active: layerParkingOcc, toggle: () => setLayerParkingOcc((v) => !v), label: 'Parking Occupancy', dot: 'bg-emerald-600' },
                { active: layerParkingDemand, toggle: () => setLayerParkingDemand((v) => !v), label: 'Parking Demand Heatmap', dot: 'bg-[#2c5e92]' },
                { active: layerTraffic, toggle: () => setLayerTraffic((v) => !v), label: 'Traffic Activity (Simulated)', dot: 'bg-amber-500' },
                { active: layerWaste, toggle: () => setLayerWaste((v) => !v), label: 'Waste Complaints', dot: 'bg-purple-600' },
                { active: layerDrainage, toggle: () => setLayerDrainage((v) => !v), label: 'Drainage & Waterlogging', dot: 'bg-sky-600' },
                { active: layerOtherCivic, toggle: () => setLayerOtherCivic((v) => !v), label: 'Traffic / Parking Issues', dot: 'bg-red-600' },
              ].map((l) => (
                <button
                  key={l.label}
                  onClick={l.toggle}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    l.active
                      ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${l.dot}`} />
                  {l.label}
                </button>
              ))}
            </div>

            <div className="grid gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-2 lg:grid-cols-5 dark:border-slate-800">
              <select
                value={hmZone}
                onChange={(e) => setHmZone(e.target.value)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">Zone: All</option>
                {MUNICIPAL_ZONES.map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.code} • {z.name}
                  </option>
                ))}
              </select>
              <select
                value={hmDate}
                onChange={(e) => setHmDate(e.target.value as typeof hmDate)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">Date: All Time</option>
                <option value="today">Today</option>
                <option value="7d">Last 7 Days</option>
              </select>
              <select
                value={hmHour}
                onChange={(e) => setHmHour(Number(e.target.value))}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {TRAFFIC_TIME_PRESETS.map((p) => (
                  <option key={p.id} value={p.hour}>
                    {p.label}
                  </option>
                ))}
              </select>
              <select
                value={hmParkingVehicle}
                onChange={(e) => setHmParkingVehicle(e.target.value as VehicleType | 'all')}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">Parking Vehicle: All</option>
                <option value="two_wheeler">Two-Wheelers</option>
                <option value="four_wheeler">Four-Wheelers</option>
              </select>
              <select
                value={hmTrafficVehicle}
                onChange={(e) => setHmTrafficVehicle(e.target.value as TrafficVehicleFilter)}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="all">Traffic Vehicle: All</option>
                <option value="two_wheeler">Two-Wheelers</option>
                <option value="four_wheeler">Four-Wheelers</option>
                <option value="heavy">Heavy / Buses</option>
              </select>
            </div>
          </div>

          <SmartCityMap
            spots={hmSpots}
            incidents={hmIncidents}
            heatPoints={parkingDemandHeat}
            trafficHeatPoints={trafficHeat}
            vehicleFilter={hmParkingVehicle}
            heightClass="h-[460px] sm:h-[520px]"
            zoom={hmZone === 'all' ? 12 : 14}
            layers={{
              spots: layerParkingOcc,
              occupancyRings: layerParkingOcc,
              heatmap: layerParkingDemand,
              trafficHeatmap: layerTraffic,
              wasteReports: layerWaste,
              drainageReports: layerDrainage,
              otherReports: layerOtherCivic,
              zones: true,
            }}
            onSelectIncident={(inc) => {
              setSelectedIncidentId(inc.id);
              setSection('complaints');
            }}
          />

          <div className="rounded-md border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <p>
              <strong>Layer transparency:</strong> Road traffic intensity is calculated from{' '}
              <strong>simulated hourly vehicle counts</strong> ({formatTime12(hmHour)}) — not parking bookings or live municipal sensors. Parking demand is derived separately from booking records. Waste (purple <strong>W</strong>) and drainage/waterlogging (blue <strong>D</strong>) markers reflect {dataMode === 'demo' ? 'demonstration' : 'submitted'} complaints.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
