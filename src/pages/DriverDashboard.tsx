import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Building2,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  History,
  Info,
  Layers,
  LocateFixed,
  MapPin,
  Navigation,
  QrCode,
  Search,
  Send,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CITY_CENTER, DESTINATIONS } from '../data/geoZones';
import {
  SIMULATED_TRAFFIC_POINTS,
  TRAFFIC_TIME_PRESETS,
  getTrafficHeatPoints,
} from '../data/trafficSimData';
import {
  cancelBooking,
  createBooking,
  createIncidentReport,
} from '../services/dataService';
import type {
  Booking,
  CivicPrimaryCategory,
  IncidentReport,
  IncidentSeverity,
  ParkingSpot,
  TrafficVehicleFilter,
  VehicleType,
} from '../types';
import {
  AVAILABILITY_META,
  CIVIC_PRIMARY_CATEGORIES,
  INCIDENT_CATEGORY_LABELS,
  INCIDENT_CATEGORY_SHORT,
  INCIDENT_GROUP_STYLE,
  INCIDENT_STATUS_META,
  INCIDENT_STATUS_ORDER,
  VEHICLE_LABELS,
  formatDateTime,
  formatDistance,
  formatINR,
  formatTime12,
  getAvailabilityLevel,
  getSpotCounts,
} from '../utils/formatters';
import { externalGoogleNavUrl, haversineMeters } from '../utils/geo';
import { rankParkingSpots } from '../utils/recommendations';
import { SmartCityMap } from '../components/map/SmartCityMap';
import { QrPassModal } from '../components/qr/QrPassModal';
import { HostDashboard } from './HostDashboard';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';

type CitizenSection = 'parking' | 'owners' | 'complaints' | 'heatmaps';

export const DriverDashboard: React.FC = () => {
  const { spots, bookings, history, incidents, user, notify, dataMode } = useApp();

  const [section, setSection] = useState<CitizenSection>('parking');
  const [parkingSubTab, setParkingSubTab] = useState<'discover' | 'bookings'>('discover');

  // Parking search & filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDestId, setSelectedDestId] = useState<string>(DESTINATIONS[0].id);
  const [customLocation, setCustomLocation] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [vehicleType, setVehicleType] = useState<VehicleType>('two_wheeler');
  const [maxDistanceKm, setMaxDistanceKm] = useState<number>(8);
  const [maxPrice, setMaxPrice] = useState<number>(100);
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  const [selectedSpotId, setSelectedSpotId] = useState<string | null>(null);
  const [bookingSpot, setBookingSpot] = useState<ParkingSpot | null>(null);
  const [activePass, setActivePass] = useState<Booking | null>(null);

  // Booking form state
  const [vehicleNumber, setVehicleNumber] = useState('KA-01-AB-1234');
  const [bookingDate, setBookingDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entryTime, setEntryTime] = useState(() => {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String((Math.ceil(d.getMinutes() / 15) * 15) % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  });
  const [durationHours, setDurationHours] = useState(2);
  const [submittingBooking, setSubmittingBooking] = useState(false);
  const [locating, setLocating] = useState(false);

  // Complaints form state
  const [cCategory, setCCategory] = useState<CivicPrimaryCategory>('stormwater_drain');
  const [cSeverity, setCSeverity] = useState<IncidentSeverity>('medium');
  const [cTitle, setCTitle] = useState('');
  const [cDescription, setCDescription] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cLat, setCLat] = useState(CITY_CENTER[0]);
  const [cLng, setCLng] = useState(CITY_CENTER[1]);
  const [cPhoto, setCPhoto] = useState<string | undefined>(undefined);
  const [cLocating, setCLocating] = useState(false);
  const [cSubmitting, setCSubmitting] = useState(false);
  const [lastComplaint, setLastComplaint] = useState<IncidentReport | null>(null);
  const [trackRef, setTrackRef] = useState('');

  // Heatmaps section state
  const [hmParkingAvail, setHmParkingAvail] = useState(true);
  const [hmParkingDemand, setHmParkingDemand] = useState(false);
  const [hmTraffic, setHmTraffic] = useState(true);
  const [hmComplaints, setHmComplaints] = useState(true);
  const [hmDateFilter, setHmDateFilter] = useState<'all' | 'today' | '7d'>('all');
  const [hmTrafficHour, setHmTrafficHour] = useState(18);
  const [hmTrafficVehicle, setHmTrafficVehicle] = useState<TrafficVehicleFilter>('all');

  const activeDestination = useMemo(() => {
    if (customLocation) return customLocation;
    const found = DESTINATIONS.find((d) => d.id === selectedDestId) ?? DESTINATIONS[0];
    return { lat: found.lat, lng: found.lng, label: found.label };
  }, [customLocation, selectedDestId]);

  const rankedSpots = useMemo(() => {
    const ranked = rankParkingSpots({
      spots,
      history,
      destination: activeDestination,
      vehicleType,
      maxDistanceMeters: maxDistanceKm * 1000,
      maxPrice,
      onlyAvailable,
    });
    if (!searchQuery.trim()) return ranked;
    const q = searchQuery.toLowerCase();
    return ranked.filter(
      (r) =>
        r.spot.name.toLowerCase().includes(q) ||
        r.spot.address.toLowerCase().includes(q) ||
        r.spot.zoneName.toLowerCase().includes(q)
    );
  }, [spots, history, activeDestination, vehicleType, maxDistanceKm, maxPrice, onlyAvailable, searchQuery]);

  const selectedSpot = useMemo(
    () => spots.find((s) => s.id === selectedSpotId) ?? null,
    [spots, selectedSpotId]
  );

  const alternatives = useMemo(() => {
    if (!selectedSpot) return [];
    const level = getAvailabilityLevel(selectedSpot, vehicleType);
    if (level !== 'full' && level !== 'closed') return [];
    return spots
      .filter((s) => s.id !== selectedSpot.id && s.status === 'open')
      .filter((s) => getSpotCounts(s, vehicleType).available > 0)
      .map((s) => ({
        spot: s,
        dist: haversineMeters(selectedSpot.lat, selectedSpot.lng, s.lat, s.lng),
        available: getSpotCounts(s, vehicleType).available,
        price: vehicleType === 'two_wheeler' ? s.priceTwoWheeler : s.priceFourWheeler,
      }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 3);
  }, [selectedSpot, spots, vehicleType]);

  const myBookings = useMemo(
    () =>
      bookings
        .filter((b) =>
          dataMode === 'demo'
            ? b.driverId === user.uid || b.driverId === 'demo-driver-1'
            : b.driverId === user.uid
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [bookings, user.uid, dataMode]
  );

  const activeSessions = myBookings.filter((b) => b.status === 'active' || b.status === 'confirmed');
  const pastBookings = myBookings.filter(
    (b) => b.status === 'completed' || b.status === 'cancelled' || b.status === 'expired'
  );

  // Citizen's own complaint history (never exposes other citizens' PII)
  const myComplaints = useMemo(() => {
    const q = trackRef.trim().toUpperCase();
    return incidents.filter((inc) => {
      const isMine =
        inc.reporterId === user.uid || (dataMode === 'demo' && (!inc.reporterId || inc.reporterId === 'demo-driver-1'));
      if (q) {
        return inc.reportCode.toUpperCase().includes(q);
      }
      return isMine;
    });
  }, [incidents, user.uid, dataMode, trackRef]);

  // Heatmap filtered records
  const hmFilteredIncidents = useMemo(() => {
    const now = Date.now();
    const todayStr = new Date().toISOString().slice(0, 10);
    return incidents.filter((inc) => {
      if (hmDateFilter === 'today' && !inc.createdAt.startsWith(todayStr)) return false;
      if (hmDateFilter === '7d' && now - new Date(inc.createdAt).getTime() > 7 * 24 * 3600000) return false;
      return true;
    });
  }, [incidents, hmDateFilter]);

  const parkingHeatPoints = useMemo<[number, number, number][]>(
    () =>
      spots
        .filter((s) => s.status === 'open')
        .map((s) => [s.lat, s.lng, Math.max(0.12, getSpotCounts(s, vehicleType).utilizationPct / 100)]),
    [spots, vehicleType]
  );

  const trafficHeatPoints = useMemo(
    () =>
      getTrafficHeatPoints({
        points: SIMULATED_TRAFFIC_POINTS,
        hour: hmTrafficHour,
        vehicleFilter: hmTrafficVehicle,
      }),
    [hmTrafficHour, hmTrafficVehicle]
  );

  const handleUseLocation = (target: 'parking' | 'complaint') => {
    if (!navigator.geolocation) {
      notify({
        type: 'warning',
        title: 'Location unavailable',
        message: 'Use the destination list or click manually on the map.',
      });
      return;
    }
    if (target === 'parking') setLocating(true);
    else setCLocating(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (target === 'parking') {
          setCustomLocation({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            label: 'My Current Location',
          });
          setLocating(false);
        } else {
          setCLat(Number(pos.coords.latitude.toFixed(6)));
          setCLng(Number(pos.coords.longitude.toFixed(6)));
          setCLocating(false);
        }
        notify({ type: 'success', title: 'Current location detected' });
      },
      () => {
        setLocating(false);
        setCLocating(false);
        notify({
          type: 'warning',
          title: 'Location permission declined',
          message: 'Please choose a location manually on the map.',
        });
      },
      { timeout: 6000 }
    );
  };

  const handleOpenBooking = (spot: ParkingSpot) => {
    if (spot.status !== 'open') {
      notify({ type: 'warning', title: 'Facility closed', message: 'Please pick an open location.' });
      return;
    }
    if (getSpotCounts(spot, vehicleType).available <= 0) {
      notify({
        type: 'warning',
        title: 'No slots available',
        message: 'Choose a nearby alternative or switch vehicle type.',
      });
      return;
    }
    setBookingSpot(spot);
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingSpot) return;
    setSubmittingBooking(true);
    try {
      const booking = await createBooking({
        spotId: bookingSpot.id,
        driverId: user.uid,
        driverLabel: user.name.split(' ')[0] + ' ' + (user.name.split(' ')[1]?.[0] || '') + '.',
        vehicleType,
        vehicleNumber,
        bookingDate,
        entryTime,
        durationHours,
      });
      setBookingSpot(null);
      setActivePass(booking);
      notify({
        type: 'success',
        title: `Slot booked — ${booking.bookingCode}`,
        message: 'Present your QR pass at entry. Pay cash at the parking location.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Booking failed',
        message: err instanceof Error ? err.message : 'Unable to book slot.',
      });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleCancel = async (b: Booking) => {
    try {
      await cancelBooking(b.id, user.uid);
      notify({ type: 'info', title: 'Booking cancelled', message: `Slot released at ${b.spotName}.` });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Cancellation failed',
        message: err instanceof Error ? err.message : 'Could not cancel booking.',
      });
    }
  };

  const handleComplaintSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cTitle.trim() || !cDescription.trim()) {
      notify({ type: 'error', title: 'Please provide a title and description.' });
      return;
    }
    setCSubmitting(true);
    try {
      const created = await createIncidentReport({
        title: cTitle,
        category: cCategory,
        severity: cSeverity,
        description: cDescription,
        lat: cLat,
        lng: cLng,
        address: cAddress || 'Pinned on map',
        reporterId: user.uid,
        reporterLabel: 'Citizen Report',
        reporterRole: 'citizen',
        photoDataUrl: cPhoto,
      });
      setLastComplaint(created);
      setCTitle('');
      setCDescription('');
      setCAddress('');
      setCPhoto(undefined);
      notify({
        type: 'success',
        title: `Complaint submitted — ${created.reportCode}`,
        message: 'Status: Pending review (unverified until officer review).',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Submission failed',
        message: err instanceof Error ? err.message : 'Unable to submit complaint.',
      });
    } finally {
      setCSubmitting(false);
    }
  };

  const selectedSpotCounts = selectedSpot ? getSpotCounts(selectedSpot, vehicleType) : null;
  const selectedSpotLevel = selectedSpot ? getAvailabilityLevel(selectedSpot, vehicleType) : null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#2c5e92] dark:text-sky-300">Citizen Dashboard</p>
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            Parking, Listings, Complaints & City Heatmaps
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
            Find open slots, browse parking owners, submit civic complaints, and explore urban activity layers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dataMode === 'demo' && <Badge variant="warning">Demo Data</Badge>}
        </div>
      </div>

      {/* Four Main Sections */}
      <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1 w-full sm:w-fit dark:border-slate-800 dark:bg-slate-900">
        {[
          { id: 'parking' as const, label: 'Book Parking', icon: Car },
          { id: 'owners' as const, label: 'My Listings & Earnings', icon: Building2 },
          { id: 'complaints' as const, label: 'Raise & Track Complaints', icon: AlertTriangle },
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

      {/* SECTION 1: PARKING */}
      {section === 'parking' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setParkingSubTab('discover')}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                parkingSubTab === 'discover'
                  ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <MapPin className="inline h-3.5 w-3.5 mr-1" />
              Find Nearby Parking
            </button>
            <button
              onClick={() => setParkingSubTab('bookings')}
              className={`rounded-md border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                parkingSubTab === 'bookings'
                  ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                  : 'border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300'
              }`}
            >
              <History className="inline h-3.5 w-3.5 mr-1" />
              QR Passes & History ({myBookings.length})
            </button>
          </div>

          {parkingSubTab === 'discover' ? (
            <>
              <div className="rounded-lg border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                <div className="grid gap-3 md:grid-cols-12 md:items-end">
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Search parking or area
                    </label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                      <input
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="MG Road, Metro..."
                        className="w-full rounded-md border border-slate-300 bg-white py-2 pl-8 pr-2.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      />
                    </div>
                  </div>
                  <div className="md:col-span-3">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Destination
                    </label>
                    <div className="flex gap-1.5">
                      <select
                        value={customLocation ? '__custom__' : selectedDestId}
                        onChange={(e) => {
                          if (e.target.value === '__custom__') return;
                          setCustomLocation(null);
                          setSelectedDestId(e.target.value);
                        }}
                        className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                      >
                        {customLocation && <option value="__custom__">{customLocation.label}</option>}
                        {DESTINATIONS.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.label}
                          </option>
                        ))}
                      </select>
                      <button
                        onClick={() => handleUseLocation('parking')}
                        disabled={locating}
                        title="Use current GPS location"
                        aria-label="Use current GPS location"
                        className="inline-flex shrink-0 items-center justify-center rounded-md border border-slate-300 px-2.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <LocateFixed className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Vehicle Type
                    </label>
                    <div className="grid grid-cols-2 rounded-md border border-slate-300 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-950">
                      <button
                        onClick={() => setVehicleType('two_wheeler')}
                        className={`flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                          vehicleType === 'two_wheeler' ? 'bg-[#2c5e92] text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Bike className="h-3 w-3" /> 2W
                      </button>
                      <button
                        onClick={() => setVehicleType('four_wheeler')}
                        className={`flex items-center justify-center gap-1 rounded py-1 text-[11px] font-medium cursor-pointer ${
                          vehicleType === 'four_wheeler' ? 'bg-[#2c5e92] text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Car className="h-3 w-3" /> 4W
                      </button>
                    </div>
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <span>Max Distance</span>
                      <span>{maxDistanceKm} km</span>
                    </label>
                    <input
                      type="range"
                      min={1}
                      max={10}
                      step={0.5}
                      value={maxDistanceKm}
                      onChange={(e) => setMaxDistanceKm(Number(e.target.value))}
                      className="w-full accent-[#2c5e92]"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="mb-1 flex justify-between text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      <span>Max Price/hr</span>
                      <span>₹{maxPrice}</span>
                    </label>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(Number(e.target.value))}
                      className="w-full accent-[#2c5e92]"
                    />
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 dark:border-slate-800">
                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={onlyAvailable}
                      onChange={(e) => setOnlyAvailable(e.target.checked)}
                      className="accent-[#2c5e92]"
                    />
                    Available slots only
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Click map markers to view details or book.
                  </span>
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7 space-y-3">
                  <SmartCityMap
                    spots={spots}
                    vehicleFilter={vehicleType}
                    selectedSpotId={selectedSpotId}
                    destinationPoint={activeDestination}
                    heightClass="h-[440px] lg:h-[500px]"
                    zoom={13}
                    layers={{ spots: true, zones: true }}
                    onSelectSpot={(s) => setSelectedSpotId(s.id)}
                  />
                  {selectedSpot && selectedSpotCounts && selectedSpotLevel && (
                    <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                              {selectedSpot.name}
                            </h3>
                            <Badge variant={selectedSpot.ownershipType === 'government' ? 'navy' : 'teal'}>
                              {selectedSpot.ownershipType === 'government' ? 'Government' : 'Private Owner'}
                            </Badge>
                            <span
                              className={`rounded border px-2 py-0.5 text-[10px] font-medium ${AVAILABILITY_META[selectedSpotLevel].bg} ${AVAILABILITY_META[selectedSpotLevel].text} ${AVAILABILITY_META[selectedSpotLevel].border}`}
                            >
                              {AVAILABILITY_META[selectedSpotLevel].label}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{selectedSpot.address}</p>
                        </div>
                        <button
                          onClick={() => setSelectedSpotId(null)}
                          className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          Close
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                        <div className="rounded bg-slate-50 p-2 dark:bg-slate-800">
                          <p className="text-[10px] text-slate-500">Available</p>
                          <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                            {selectedSpotCounts.available} / {selectedSpotCounts.capacity}
                          </p>
                        </div>
                        <div className="rounded bg-slate-50 p-2 dark:bg-slate-800">
                          <p className="text-[10px] text-slate-500">Price/hr</p>
                          <p className="font-semibold">
                            {formatINR(vehicleType === 'two_wheeler' ? selectedSpot.priceTwoWheeler : selectedSpot.priceFourWheeler)}
                          </p>
                        </div>
                        <div className="rounded bg-slate-50 p-2 dark:bg-slate-800">
                          <p className="text-[10px] text-slate-500">Hours</p>
                          <p className="font-semibold">{selectedSpot.openTime}–{selectedSpot.closeTime}</p>
                        </div>
                        <div className="rounded bg-slate-50 p-2 dark:bg-slate-800">
                          <p className="text-[10px] text-slate-500">Distance</p>
                          <p className="font-semibold">
                            {formatDistance(
                              haversineMeters(activeDestination.lat, activeDestination.lng, selectedSpot.lat, selectedSpot.lng)
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="teal"
                          size="sm"
                          disabled={selectedSpotLevel === 'full' || selectedSpotLevel === 'closed'}
                          onClick={() => handleOpenBooking(selectedSpot)}
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          {selectedSpotLevel === 'full'
                            ? 'Full'
                            : selectedSpotLevel === 'closed'
                            ? 'Closed'
                            : `Book ${VEHICLE_LABELS[vehicleType]} Slot`}
                        </Button>
                        <a
                          href={externalGoogleNavUrl(selectedSpot.lat, selectedSpot.lng)}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <Button variant="outline" size="sm">
                            <Navigation className="h-3.5 w-3.5" /> Directions <ExternalLink className="h-3 w-3" />
                          </Button>
                        </a>
                      </div>

                      {alternatives.length > 0 && (
                        <div className="rounded border border-amber-200 bg-amber-50 p-2.5 text-xs space-y-1.5 dark:border-amber-900 dark:bg-amber-950/30">
                          <p className="font-semibold text-amber-900 dark:text-amber-200">Nearby Alternatives</p>
                          {alternatives.map((alt) => (
                            <button
                              key={alt.spot.id}
                              onClick={() => setSelectedSpotId(alt.spot.id)}
                              className="flex w-full items-center justify-between rounded bg-white px-2.5 py-1.5 text-left hover:bg-slate-50 dark:bg-slate-900 cursor-pointer"
                            >
                              <span>
                                <strong>{alt.spot.name}</strong> ({formatDistance(alt.dist)} • {alt.available} open)
                              </span>
                              <span className="text-[#2c5e92] font-medium">View</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="lg:col-span-5 space-y-2.5 max-h-[600px] overflow-y-auto pr-1">
                  {rankedSpots.length === 0 ? (
                    <EmptyState
                      icon={<Search className="h-5 w-5" />}
                      title="No matching parking"
                      description="Adjust distance, price, or availability filters."
                    />
                  ) : (
                    rankedSpots.map((item) => {
                      const level = getAvailabilityLevel(item.spot, vehicleType);
                      const meta = AVAILABILITY_META[level];
                      return (
                        <div
                          key={item.spot.id}
                          onClick={() => setSelectedSpotId(item.spot.id)}
                          className={`rounded-lg border p-3.5 cursor-pointer transition-colors ${
                            selectedSpotId === item.spot.id
                              ? 'border-[#2c5e92] bg-[#f0f6fc]/70 dark:bg-slate-800'
                              : 'border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {item.spot.name}
                              </h3>
                              <p className="text-[11px] text-slate-500">
                                {item.spot.ownershipType === 'government' ? 'Government' : 'Private'} •{' '}
                                {formatDistance(item.distanceMeters)} from {activeDestination.label}
                              </p>
                            </div>
                            <span className="text-sm font-semibold text-slate-900 dark:text-white shrink-0">
                              ₹{item.hourlyPrice}/hr
                            </span>
                          </div>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className={`rounded border px-2 py-0.5 font-medium ${meta.bg} ${meta.text} ${meta.border}`}>
                              {item.availableSlots} open
                            </span>
                            <span className="text-slate-500 inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" /> {item.spot.openTime}–{item.spot.closeTime}
                            </span>
                          </div>
                          <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-300 flex items-start gap-1">
                            <Info className="h-3 w-3 mt-0.5 shrink-0 text-[#2c5e92]" />
                            <span>{item.reason}</span>
                          </p>
                          <div className="mt-2.5 flex justify-end">
                            <Button
                              variant={item.availableSlots > 0 ? 'primary' : 'secondary'}
                              size="sm"
                              disabled={item.availableSlots === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenBooking(item.spot);
                              }}
                            >
                              <QrCode className="h-3 w-3" />
                              {item.availableSlots > 0 ? 'Book Slot' : 'Full'}
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="grid gap-3 md:grid-cols-2">
                {activeSessions.length === 0 ? (
                  <div className="md:col-span-2">
                    <EmptyState
                      icon={<QrCode className="h-5 w-5" />}
                      title="No active parking passes"
                      description="Book a slot to generate a QR pass for entry and exit."
                      action={
                        <Button variant="teal" size="sm" onClick={() => setParkingSubTab('discover')}>
                          Browse Parking
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  activeSessions.map((b) => (
                    <div key={b.id} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5 dark:border-slate-800 dark:bg-slate-900">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Badge variant={b.status === 'active' ? 'success' : 'navy'} className="uppercase">
                              {b.status === 'active' ? 'Checked In' : 'Confirmed'}
                            </Badge>
                            <span className="font-mono text-xs font-semibold">{b.bookingCode}</span>
                          </div>
                          <h3 className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-white">{b.spotName}</h3>
                          <p className="text-xs text-slate-500">
                            {VEHICLE_LABELS[b.vehicleType]} ({b.vehicleNumber}) • {b.bookingDate} {b.entryTime}
                          </p>
                        </div>
                        <span className="text-sm font-semibold">{formatINR(b.estimatedAmount)}</span>
                      </div>
                      <div className="flex gap-2">
                        <Button variant="teal" size="sm" onClick={() => setActivePass(b)}>
                          <QrCode className="h-3.5 w-3.5" /> Show QR Pass
                        </Button>
                        {b.status === 'confirmed' && (
                          <Button variant="outline" size="sm" onClick={() => handleCancel(b)}>
                            <XCircle className="h-3.5 w-3.5" /> Cancel
                          </Button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {pastBookings.length > 0 && (
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Code</th>
                        <th className="px-4 py-2.5 font-medium">Parking Location</th>
                        <th className="px-4 py-2.5 font-medium">Date</th>
                        <th className="px-4 py-2.5 font-medium">Amount</th>
                        <th className="px-4 py-2.5 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pastBookings.map((b) => (
                        <tr key={b.id}>
                          <td className="px-4 py-2.5 font-mono">{b.bookingCode}</td>
                          <td className="px-4 py-2.5">{b.spotName}</td>
                          <td className="px-4 py-2.5 text-slate-500">{formatDateTime(b.checkedOutAt ?? b.createdAt)}</td>
                          <td className="px-4 py-2.5 font-medium">{formatINR(b.finalAmount ?? b.estimatedAmount)}</td>
                          <td className="px-4 py-2.5">
                            <Badge variant={b.status === 'completed' ? 'success' : 'danger'} className="capitalize">
                              {b.status}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* SECTION 2: MY LISTINGS & EARNINGS (combined citizen + parking slot owner) */}
      {section === 'owners' && <HostDashboard embedded />}

      {/* SECTION 3: RAISE AND TRACK COMPLAINTS */}
      {section === 'complaints' && (
        <div className="space-y-4">
          {lastComplaint && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <span>
                <CheckCircle2 className="inline h-4 w-4 mr-1" />
                Complaint logged — Reference <strong className="font-mono">{lastComplaint.reportCode}</strong> (Status: Pending review, Unverified).
              </span>
              <button
                onClick={() => setTrackRef(lastComplaint.reportCode)}
                className="font-semibold underline cursor-pointer"
              >
                Track below
              </button>
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-12">
            <form
              onSubmit={handleComplaintSubmit}
              className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900 h-fit"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Raise a Civic Complaint
                </h2>
                <Badge variant="warning">Unverified initially</Badge>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Category</label>
                  <select
                    value={cCategory}
                    onChange={(e) => setCCategory(e.target.value as CivicPrimaryCategory)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    {CIVIC_PRIMARY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {INCIDENT_CATEGORY_SHORT[c]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Severity</label>
                  <select
                    value={cSeverity}
                    onChange={(e) => setCSeverity(e.target.value as IncidentSeverity)}
                    className="w-full rounded-md border border-slate-300 bg-white px-2 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High (Urgent)</option>
                  </select>
                </div>
              </div>
              <input
                value={cTitle}
                onChange={(e) => setCTitle(e.target.value)}
                required
                placeholder="Short title (e.g., Blocked drain causing waterlogging)"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <input
                value={cAddress}
                onChange={(e) => setCAddress(e.target.value)}
                placeholder="Road, signal, or landmark"
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <textarea
                rows={3}
                required
                value={cDescription}
                onChange={(e) => setCDescription(e.target.value)}
                placeholder="Describe the issue clearly..."
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-600 dark:text-slate-300">
                    Pin location ({cLat.toFixed(4)}, {cLng.toFixed(4)})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUseLocation('complaint')}
                    disabled={cLocating}
                    className="font-medium text-[#2c5e92] hover:underline cursor-pointer"
                  >
                    {cLocating ? 'Locating...' : 'Use GPS'}
                  </button>
                </div>
                <SmartCityMap
                  spots={spots}
                  heightClass="h-[180px]"
                  zoom={12}
                  pickerPoint={{ lat: cLat, lng: cLng }}
                  onMapClick={(lat, lng) => {
                    setCLat(lat);
                    setCLng(lng);
                  }}
                  layers={{ spots: false, zones: true }}
                  showLegend={false}
                />
              </div>
              <label className="inline-flex items-center gap-1.5 rounded-md border border-dashed border-slate-300 px-3 py-1.5 text-xs text-slate-600 cursor-pointer">
                <Camera className="h-3.5 w-3.5 text-[#2c5e92]" />
                {cPhoto ? 'Photo attached (replace)' : 'Attach optional photo'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file || file.size > 1_200_000) return;
                    const reader = new FileReader();
                    reader.onload = () => setCPhoto(typeof reader.result === 'string' ? reader.result : undefined);
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
              <Button type="submit" variant="teal" className="w-full" disabled={cSubmitting}>
                <Send className="h-3.5 w-3.5" />
                {cSubmitting ? 'Submitting...' : 'Submit Complaint'}
              </Button>
            </form>

            <div className="lg:col-span-7 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  My Complaint History & Officer Updates
                </h2>
                <input
                  value={trackRef}
                  onChange={(e) => setTrackRef(e.target.value)}
                  placeholder="Lookup by ref (CIV-xxxx)..."
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>
              <p className="text-[11px] text-slate-500">
                Personal details of other citizens are hidden. Only municipal officers can verify or resolve complaints.
              </p>

              {myComplaints.length === 0 ? (
                <EmptyState
                  icon={<AlertTriangle className="h-5 w-5" />}
                  title="No complaints found"
                  description="Submit a complaint on the left or enter a valid reference code."
                />
              ) : (
                <div className="space-y-2.5">
                  {myComplaints.map((inc) => {
                    const meta = INCIDENT_STATUS_META[inc.status];
                    return (
                      <div
                        key={inc.id}
                        className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold">{inc.reportCode}</span>
                            <Badge variant="neutral">{INCIDENT_CATEGORY_LABELS[inc.category]}</Badge>
                            {inc.verificationStatus === 'unverified' && (
                              <Badge variant="warning">Unverified</Badge>
                            )}
                          </div>
                          <span className={`rounded border px-2 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">{inc.title}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{inc.description}</p>
                        <div className="grid grid-cols-4 gap-1">
                          {INCIDENT_STATUS_ORDER.map((st, idx) => (
                            <div
                              key={st}
                              className={`h-1.5 rounded-full ${
                                idx <= meta.stepIndex
                                  ? inc.status === 'resolved'
                                    ? 'bg-emerald-600'
                                    : 'bg-[#2c5e92]'
                                  : 'bg-slate-200 dark:bg-slate-700'
                              }`}
                            />
                          ))}
                        </div>
                        {(inc.assignedDepartment || inc.reviewNote || inc.resolutionNote) && (
                          <div className="rounded bg-slate-50 p-2 text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {inc.assignedDepartment && (
                              <p>
                                <strong>Department:</strong> {inc.assignedDepartment}
                              </p>
                            )}
                            {(inc.resolutionNote || inc.reviewNote) && (
                              <p>
                                <strong>Officer update:</strong> {inc.resolutionNote ?? inc.reviewNote}
                              </p>
                            )}
                          </div>
                        )}
                        <p className="text-[11px] text-slate-500">
                          {inc.zoneName} • Submitted {formatDateTime(inc.createdAt)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4: HEATMAPS */}
      {section === 'heatmaps' && (
        <div className="space-y-3">
          <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 mr-1">
                <Layers className="h-3.5 w-3.5" /> Separate Layers:
              </span>
              {[
                { active: hmParkingAvail, toggle: () => setHmParkingAvail((v) => !v), label: 'Parking Availability', color: 'bg-emerald-600' },
                { active: hmParkingDemand, toggle: () => setHmParkingDemand((v) => !v), label: 'Parking Demand Heatmap', color: 'bg-[#2c5e92]' },
                { active: hmTraffic, toggle: () => setHmTraffic((v) => !v), label: 'Traffic Activity (Simulated)', color: 'bg-amber-500' },
                { active: hmComplaints, toggle: () => setHmComplaints((v) => !v), label: 'Civic Complaint Hotspots', color: 'bg-red-600' },
              ].map((item) => (
                <button
                  key={item.label}
                  onClick={item.toggle}
                  className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                    item.active
                      ? 'border-[#2c5e92] bg-[#f0f6fc] text-[#1d3f63] dark:bg-slate-800 dark:text-sky-200'
                      : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900'
                  }`}
                >
                  <span className={`h-2 w-2 rounded-full ${item.color}`} />
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5 text-xs dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={hmDateFilter}
                  onChange={(e) => setHmDateFilter(e.target.value as typeof hmDateFilter)}
                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="all">Complaints Date: All Time</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                </select>
                {hmTraffic && (
                  <>
                    <select
                      value={hmTrafficVehicle}
                      onChange={(e) => setHmTrafficVehicle(e.target.value as TrafficVehicleFilter)}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      <option value="all">Traffic: All Vehicles</option>
                      <option value="two_wheeler">Two-Wheelers</option>
                      <option value="four_wheeler">Four-Wheelers</option>
                      <option value="heavy">Heavy / Buses</option>
                    </select>
                    <select
                      value={hmTrafficHour}
                      onChange={(e) => setHmTrafficHour(Number(e.target.value))}
                      className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    >
                      {TRAFFIC_TIME_PRESETS.map((p) => (
                        <option key={p.id} value={p.hour}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
              <Badge variant="warning">
                Simulated Traffic + {dataMode === 'demo' ? 'Demo Records' : 'Live Parking/Complaints'}
              </Badge>
            </div>
          </div>

          <SmartCityMap
            spots={spots}
            incidents={hmFilteredIncidents}
            heatPoints={parkingHeatPoints}
            trafficHeatPoints={trafficHeatPoints}
            heightClass="h-[460px] sm:h-[520px]"
            zoom={12}
            layers={{
              spots: hmParkingAvail,
              heatmap: hmParkingDemand,
              trafficHeatmap: hmTraffic,
              wasteReports: hmComplaints,
              drainageReports: hmComplaints,
              otherReports: hmComplaints,
              zones: true,
            }}
          />

          <p className="rounded-md border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            <strong>Data-source transparency:</strong> Road traffic heatmap uses simulated hourly vehicle counts at {formatTime12(hmTrafficHour)} and is completely separate from parking bookings. Complaint markers ({hmFilteredIncidents.length} shown) use distinct icons:{" "}
            <span className="font-semibold" style={{ color: INCIDENT_GROUP_STYLE.waste.color }}>Waste (W)</span>,{" "}
            <span className="font-semibold" style={{ color: INCIDENT_GROUP_STYLE.drainage.color }}>Drainage/Water (D)</span>, and{" "}
            <span className="font-semibold" style={{ color: INCIDENT_GROUP_STYLE.civic.color }}>Traffic/Parking (!)</span>.
          </p>
        </div>
      )}

      {/* Booking Modal */}
      <Modal
        open={Boolean(bookingSpot)}
        onClose={() => setBookingSpot(null)}
        title="Confirm Parking Reservation"
        subtitle={bookingSpot ? `${bookingSpot.name} • ${bookingSpot.zoneName}` : ''}
      >
        {bookingSpot && (
          <form onSubmit={handleConfirmBooking} className="space-y-3.5">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Vehicle Type</label>
                <select
                  value={vehicleType}
                  onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  <option value="two_wheeler">
                    Two-Wheeler (₹{bookingSpot.priceTwoWheeler}/hr • {getSpotCounts(bookingSpot, 'two_wheeler').available} open)
                  </option>
                  <option value="four_wheeler">
                    Four-Wheeler (₹{bookingSpot.priceFourWheeler}/hr • {getSpotCounts(bookingSpot, 'four_wheeler').available} open)
                  </option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Vehicle Number</label>
                <input
                  value={vehicleNumber}
                  onChange={(e) => setVehicleNumber(e.target.value.toUpperCase())}
                  required
                  className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 font-mono text-xs uppercase dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium">Date</label>
                <input
                  type="date"
                  value={bookingDate}
                  onChange={(e) => setBookingDate(e.target.value)}
                  required
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Entry Time</label>
                <input
                  type="time"
                  value={entryTime}
                  onChange={(e) => setEntryTime(e.target.value)}
                  required
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Duration</label>
                <select
                  value={durationHours}
                  onChange={(e) => setDurationHours(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-slate-950"
                >
                  {[1, 2, 3, 4, 6, 8, 12].map((h) => (
                    <option key={h} value={h}>
                      {h} hr{h > 1 ? 's' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="rounded-md border border-slate-200 bg-slate-50 p-3 text-xs space-y-1 dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex justify-between font-semibold text-slate-900 dark:text-white">
                <span>Estimated charge</span>
                <span>
                  {formatINR(
                    (vehicleType === 'two_wheeler' ? bookingSpot.priceTwoWheeler : bookingSpot.priceFourWheeler) *
                      durationHours
                  )}
                </span>
              </div>
              <p className="text-[11px] text-slate-500 flex items-center gap-1">
                <Wallet className="h-3 w-3 text-[#2c5e92]" />
                Pay cash at parking location upon exit.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setBookingSpot(null)}>Cancel</Button>
              <Button type="submit" variant="teal" disabled={submittingBooking}>
                {submittingBooking ? 'Reserving...' : 'Confirm & Get QR Pass'}
              </Button>
            </div>
          </form>
        )}
      </Modal>

      <QrPassModal booking={activePass} onClose={() => setActivePass(null)} />
    </div>
  );
};
