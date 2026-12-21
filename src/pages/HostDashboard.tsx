import React, { useMemo, useState } from 'react';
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
  Building2,
  CheckCircle2,
  IndianRupee,
  LogIn,
  LogOut,
  MapPin,
  ParkingSquare,
  Pencil,
  Plus,
  Power,
  QrCode,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { CITY_CENTER } from '../data/geoZones';
import {
  calculateConfirmedRevenue,
  createParkingSpot,
  updateParkingSpotDetails,
  updateParkingSpotStatus,
  verifyEntry,
  verifyExitAndConfirmPayment,
} from '../services/dataService';
import type { Booking, ParkingSpot } from '../types';
import {
  VEHICLE_LABELS,
  computeFinalCharge,
  formatDateTime,
  formatINR,
  getSpotCounts,
} from '../utils/formatters';
import { SmartCityMap } from '../components/map/SmartCityMap';
import { QrScannerPanel } from '../components/qr/QrScannerPanel';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { EmptyState } from '../components/ui/EmptyState';
import { Modal } from '../components/ui/Modal';
import { StatCard } from '../components/ui/StatCard';

export const HostDashboard: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { spots, bookings, user, notify, dataMode } = useApp();

  const [tab, setTab] = useState<'overview' | 'verify' | 'properties' | 'analytics'>('overview');
  const [revenueRange, setRevenueRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [lookupBooking, setLookupBooking] = useState<{
    booking: Booking;
    method: 'qr' | 'manual_code';
  } | null>(null);
  const [cashConfirmed, setCashConfirmed] = useState(false);
  const [processing, setProcessing] = useState(false);

  // Add / Edit property modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingSpotId, setEditingSpotId] = useState<string | null>(null);
  const [propName, setPropName] = useState('');
  const [propAddress, setPropAddress] = useState('');
  const [propLat, setPropLat] = useState(CITY_CENTER[0]);
  const [propLng, setPropLng] = useState(CITY_CENTER[1]);
  const [cap2W, setCap2W] = useState(20);
  const [cap4W, setCap4W] = useState(8);
  const [price2W, setPrice2W] = useState(15);
  const [price4W, setPrice4W] = useState(40);
  const [openTime, setOpenTime] = useState('07:00');
  const [closeTime, setCloseTime] = useState('22:00');
  const [surfaceType, setSurfaceType] = useState<ParkingSpot['surfaceType']>('covered');
  const [amenitiesText, setAmenitiesText] = useState('CCTV, Lit Entry, Attendant');

  // Combined Citizen + Parking Slot Owner model: each citizen manages their own listings.
  // In demo mode, the demo citizen owns the seeded sample lots (demo-host-1) alongside any newly created ones.
  const hostId = user.uid;
  const isOwnerMatch = (ownerId: string) =>
    ownerId === hostId || (dataMode === 'demo' && hostId === 'demo-driver-1' && ownerId === 'demo-host-1');

  const mySpots = useMemo(
    () => spots.filter((s) => isOwnerMatch(s.hostId) && s.ownershipType !== 'government'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [spots, hostId, dataMode]
  );

  const myBookings = useMemo(
    () =>
      bookings
        .filter((b) => isOwnerMatch(b.hostId))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bookings, hostId, dataMode]
  );

  const metrics = useMemo(() => {
    let capacity = 0;
    let available = 0;
    let occupied = 0;
    let reserved = 0;
    for (const s of mySpots) {
      const c = getSpotCounts(s);
      capacity += c.capacity;
      available += c.available;
      occupied += c.occupied;
      reserved += c.reserved;
    }
    const activeCount = myBookings.filter((b) => b.status === 'active' || b.status === 'confirmed').length;
    const completed = myBookings.filter((b) => b.status === 'completed');
    // Strictly sum confirmed paid records only
    const rev = calculateConfirmedRevenue(myBookings);
    const earnings = rev.totalRevenue;
    return { capacity, available, occupied, reserved, activeCount, completedCount: completed.length, earnings };
  }, [mySpots, myBookings]);

  const revenueChartData = useMemo(() => {
    const completed = myBookings.filter((b) => b.status === 'completed');
    const baseDaily = [
      { label: '9 AM', sessions: 3, revenue: 140 },
      { label: '12 PM', sessions: 6, revenue: 290 },
      { label: '3 PM', sessions: 4, revenue: 210 },
      { label: '6 PM', sessions: 8, revenue: 420 },
      { label: '9 PM', sessions: 3, revenue: 160 },
    ];
    const baseWeekly = [
      { label: 'Mon', sessions: 14, revenue: 640 },
      { label: 'Tue', sessions: 16, revenue: 720 },
      { label: 'Wed', sessions: 19, revenue: 880 },
      { label: 'Thu', sessions: 18, revenue: 810 },
      { label: 'Fri', sessions: 24, revenue: 1120 },
      { label: 'Sat', sessions: 22, revenue: 1040 },
      { label: 'Sun', sessions: 15, revenue: 680 },
    ];
    const baseMonthly = [
      { label: 'Week 1', sessions: 94, revenue: 4320 },
      { label: 'Week 2', sessions: 108, revenue: 4980 },
      { label: 'Week 3', sessions: 116, revenue: 5410 },
      { label: 'Week 4', sessions: 102 + completed.length, revenue: 4720 + metrics.earnings },
    ];
    if (revenueRange === 'daily') {
      return baseDaily.map((d, idx) =>
        idx === baseDaily.length - 1
          ? { ...d, revenue: d.revenue + Math.round(metrics.earnings * 0.25) }
          : d
      );
    }
    if (revenueRange === 'monthly') return baseMonthly;
    return baseWeekly.map((d, idx) =>
      idx === baseWeekly.length - 1
        ? { ...d, sessions: d.sessions + completed.length, revenue: d.revenue + metrics.earnings }
        : d
    );
  }, [revenueRange, myBookings, metrics.earnings]);

  const handleDecoded = (res: {
    bookingId?: string;
    bookingCode?: string;
    method: 'qr' | 'manual_code';
  }) => {
    const found = bookings.find(
      (b) =>
        (res.bookingId && b.id === res.bookingId) ||
        (res.bookingCode && b.bookingCode.toUpperCase() === res.bookingCode.toUpperCase())
    );
    if (!found) {
      notify({
        type: 'error',
        title: 'Pass not found',
        message: 'No booking matches that QR token or booking code.',
      });
      return;
    }
    setCashConfirmed(false);
    setLookupBooking({ booking: found, method: res.method });
  };

  const handleCheckIn = async () => {
    if (!lookupBooking) return;
    setProcessing(true);
    try {
      const updated = await verifyEntry({
        bookingIdOrCode: lookupBooking.booking.id,
        hostId,
        method: lookupBooking.method,
        isMunicipalOverride: user.role === 'municipal',
      });
      setLookupBooking({ booking: updated, method: lookupBooking.method });
      notify({
        type: 'success',
        title: 'Vehicle checked in',
        message: `${updated.bookingCode} is now active. Slot moved from reserved to occupied.`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Entry verification blocked',
        message: err instanceof Error ? err.message : 'Unable to check in.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleCheckOut = async () => {
    if (!lookupBooking) return;
    setProcessing(true);
    try {
      const res = await verifyExitAndConfirmPayment({
        bookingIdOrCode: lookupBooking.booking.id,
        hostId,
        method: lookupBooking.method,
        cashConfirmed,
        isMunicipalOverride: user.role === 'municipal',
      });
      setLookupBooking(null);
      setCashConfirmed(false);
      notify({
        type: 'success',
        title: 'Session completed & slot released',
        message: `Cash payment ${formatINR(res.finalAmount)} recorded (${res.billableHours} hr).`,
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Exit verification blocked',
        message: err instanceof Error ? err.message : 'Unable to complete exit.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const openEditSpot = (spot: ParkingSpot) => {
    setEditingSpotId(spot.id);
    setPropName(spot.name);
    setPropAddress(spot.address);
    setPropLat(spot.lat);
    setPropLng(spot.lng);
    setCap2W(spot.capacityTwoWheeler);
    setCap4W(spot.capacityFourWheeler);
    setPrice2W(spot.priceTwoWheeler);
    setPrice4W(spot.priceFourWheeler);
    setOpenTime(spot.openTime);
    setCloseTime(spot.closeTime);
    setSurfaceType(spot.surfaceType);
    setAmenitiesText(spot.amenities.join(', '));
    setAddModalOpen(true);
  };

  const handleToggleSpotStatus = async (spot: ParkingSpot) => {
    const next = spot.status === 'open' ? 'closed' : 'open';
    try {
      await updateParkingSpotStatus(spot.id, next, {
        uid: hostId,
        role: user.role,
        approvalStatus: user.approvalStatus,
      });
      notify({
        type: 'info',
        title: `${spot.name} marked ${next}`,
        message:
          next === 'closed'
            ? 'Drivers will no longer be able to book new slots here.'
            : 'Location is now open and visible for bookings.',
      });
    } catch (err) {
      notify({
        type: 'error',
        title: 'Update blocked',
        message: err instanceof Error ? err.message : 'Unable to update status.',
      });
    }
  };

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propName.trim() || !propAddress.trim()) {
      notify({ type: 'error', title: 'Name and address are required.' });
      return;
    }
    try {
      const amenities = amenitiesText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

      if (editingSpotId) {
        await updateParkingSpotDetails(
          editingSpotId,
          {
            name: propName,
            address: propAddress,
            lat: propLat,
            lng: propLng,
            capacityTwoWheeler: cap2W,
            capacityFourWheeler: cap4W,
            priceTwoWheeler: price2W,
            priceFourWheeler: price4W,
            openTime,
            closeTime,
            surfaceType,
            amenities,
          },
          { uid: hostId, role: user.role, approvalStatus: user.approvalStatus }
        );
        notify({ type: 'success', title: 'Parking property updated' });
      } else {
        const created = await createParkingSpot({
          hostId,
          hostName: user.name.replace(/\s*\(Demo.*\)/, ''),
          ownershipType: 'private',
          name: propName,
          address: propAddress,
          lat: propLat,
          lng: propLng,
          capacityTwoWheeler: cap2W,
          capacityFourWheeler: cap4W,
          priceTwoWheeler: price2W,
          priceFourWheeler: price4W,
          openTime,
          closeTime,
          surfaceType,
          amenities,
        });
        notify({
          type: 'success',
          title: 'Parking property registered',
          message: `${created.name} added to ${created.zoneName}.`,
        });
      }
      setAddModalOpen(false);
      setEditingSpotId(null);
      setPropName('');
      setPropAddress('');
    } catch (err) {
      notify({
        type: 'error',
        title: 'Could not save property',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    }
  };

  const lookupCharge = lookupBooking
    ? computeFinalCharge(
        lookupBooking.booking.checkedInAt ?? lookupBooking.booking.createdAt,
        lookupBooking.booking.hourlyRate,
        lookupBooking.booking.durationHours
      )
    : null;

  return (
    <div className={embedded ? 'space-y-4' : 'mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-5'}>
      {/* Header */}
      {embedded ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              My Parking Listings, QR Verification & Earnings
            </h2>
            <p className="text-xs text-slate-500">
              Manage your own spaces, verify driver QR passes, confirm cash payments, and track earnings.
            </p>
          </div>
          <Button variant="teal" size="sm" onClick={() => setAddModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            Add Parking Listing
          </Button>
        </div>
      ) : (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
            Parking Slot Listings
          </p>
          <h1 className="font-display text-2xl font-bold text-navy-900 dark:text-white">
            Operations, QR Verification & Earnings
          </h1>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Manage registered bays, scan driver QR passes, confirm cash settlements, and track utilization.
          </p>
        </div>

        <Button variant="teal" size="md" onClick={() => setAddModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Register Property
        </Button>
      </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard label="Total Capacity" value={metrics.capacity} subtext={`${mySpots.length} properties`} icon={<ParkingSquare className="h-4 w-4" />} accent="navy" />
        <StatCard label="Available Slots" value={metrics.available} subtext="Open right now" icon={<CheckCircle2 className="h-4 w-4" />} accent="green" />
        <StatCard label="Occupied Slots" value={metrics.occupied} subtext={`${metrics.reserved} reserved`} icon={<Building2 className="h-4 w-4" />} accent="orange" />
        <StatCard label="Active Bookings" value={metrics.activeCount} subtext="Confirmed / in-lot" icon={<QrCode className="h-4 w-4" />} accent="teal" />
        <StatCard label="Completed Sessions" value={metrics.completedCount} subtext="Verified exits" icon={<ShieldCheck className="h-4 w-4" />} accent="slate" />
        <StatCard label="Recorded Earnings" value={formatINR(metrics.earnings)} subtext={dataMode === 'demo' ? 'Demo records' : 'Cash confirmed'} icon={<IndianRupee className="h-4 w-4" />} accent="green" />
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900 w-fit">
        {[
          { id: 'overview', label: 'Bookings Queue' },
          { id: 'verify', label: 'QR / Code Verification' },
          { id: 'properties', label: `My Properties (${mySpots.length})` },
          { id: 'analytics', label: 'Occupancy & Revenue' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-medium cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-navy-800 text-white dark:bg-teal-600'
                : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-3">
          {myBookings.length === 0 ? (
            <EmptyState
              icon={<QrCode className="h-5 w-5" />}
              title="No bookings yet"
              description="Incoming reservations for your parking properties will appear here."
            />
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Code</th>
                    <th className="px-4 py-3 font-semibold">Location</th>
                    <th className="px-4 py-3 font-semibold">Driver / Vehicle</th>
                    <th className="px-4 py-3 font-semibold">Schedule</th>
                    <th className="px-4 py-3 font-semibold">Charge</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {myBookings.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-mono font-semibold text-navy-900 dark:text-white">
                        {b.bookingCode}
                      </td>
                      <td className="px-4 py-3">{b.spotName}</td>
                      <td className="px-4 py-3">
                        <span className="font-medium">{b.driverLabel}</span>
                        <span className="block text-[11px] text-slate-500">
                          {VEHICLE_LABELS[b.vehicleType]} • {b.vehicleNumber}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500">
                        {b.bookingDate} • {b.entryTime} ({b.durationHours}h)
                      </td>
                      <td className="px-4 py-3 font-semibold">
                        {formatINR(b.finalAmount ?? b.estimatedAmount)}
                        <span className="block text-[10px] font-normal text-slate-500">
                          {b.paymentStatus === 'paid' ? 'Cash paid' : 'Pending cash'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            b.status === 'active'
                              ? 'teal'
                              : b.status === 'confirmed'
                              ? 'navy'
                              : b.status === 'completed'
                              ? 'success'
                              : 'danger'
                          }
                          className="capitalize text-[10px]"
                        >
                          {b.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        {b.status === 'confirmed' || b.status === 'active' ? (
                          <Button
                            variant={b.status === 'confirmed' ? 'primary' : 'teal'}
                            size="sm"
                            onClick={() => {
                              setCashConfirmed(false);
                              setLookupBooking({ booking: b, method: 'manual_code' });
                            }}
                          >
                            {b.status === 'confirmed' ? (
                              <>
                                <LogIn className="h-3 w-3" /> Check In
                              </>
                            ) : (
                              <>
                                <LogOut className="h-3 w-3" /> Check Out
                              </>
                            )}
                          </Button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {formatDateTime(b.checkedOutAt ?? b.updatedAt)}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'verify' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <QrScannerPanel onDecoded={handleDecoded} />
          </div>
          <div className="lg:col-span-5 space-y-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <h4 className="text-sm font-bold text-navy-900 dark:text-white">
                Quick Demo Test Codes
              </h4>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Click any active reservation below to simulate scanning its QR code instantly.
              </p>
              <div className="mt-3 space-y-2">
                {myBookings
                  .filter((b) => b.status === 'confirmed' || b.status === 'active')
                  .slice(0, 5)
                  .map((b) => (
                    <button
                      key={b.id}
                      onClick={() => handleDecoded({ bookingCode: b.bookingCode, method: 'qr' })}
                      className="flex w-full items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-left text-xs hover:border-teal-400 hover:bg-teal-50/40 dark:border-slate-700 dark:hover:bg-teal-950/30 cursor-pointer"
                    >
                      <div>
                        <span className="font-mono font-bold text-navy-900 dark:text-white">
                          {b.bookingCode}
                        </span>
                        <span className="block text-[11px] text-slate-500">{b.spotName}</span>
                      </div>
                      <Badge variant={b.status === 'active' ? 'teal' : 'navy'} className="text-[10px]">
                        {b.status}
                      </Badge>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {tab === 'properties' && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {mySpots.map((spot) => {
            const c = getSpotCounts(spot);
            return (
              <div
                key={spot.id}
                className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-navy-900 dark:text-white">{spot.name}</h3>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {spot.address}
                    </p>
                  </div>
                  <Badge variant={spot.status === 'open' ? 'success' : 'neutral'} className="capitalize text-[10px]">
                    {spot.status}
                  </Badge>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                    <p className="text-[10px] text-slate-500">Two-Wheeler</p>
                    <p className="font-semibold">
                      {spot.occupiedTwoWheeler} occ / {spot.reservedTwoWheeler} res / {spot.capacityTwoWheeler}
                    </p>
                    <p className="text-[11px] text-teal-700 dark:text-teal-400">₹{spot.priceTwoWheeler}/hr</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
                    <p className="text-[10px] text-slate-500">Four-Wheeler</p>
                    <p className="font-semibold">
                      {spot.occupiedFourWheeler} occ / {spot.reservedFourWheeler} res / {spot.capacityFourWheeler}
                    </p>
                    <p className="text-[11px] text-teal-700 dark:text-teal-400">₹{spot.priceFourWheeler}/hr</p>
                  </div>
                </div>

                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span>Utilization</span>
                    <span className="font-semibold">{c.utilizationPct}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                    <div
                      className={`h-full rounded-full ${
                        c.utilizationPct >= 80
                          ? 'bg-red-500'
                          : c.utilizationPct >= 60
                          ? 'bg-orange-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${Math.min(100, c.utilizationPct)}%` }}
                    />
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500">
                    {spot.openTime} – {spot.closeTime}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => openEditSpot(spot)}>
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleSpotStatus(spot)}
                    >
                      <Power className="h-3 w-3" />
                      {spot.status === 'open' ? 'Pause' : 'Open'}
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-sm font-bold text-navy-900 dark:text-white">
                Revenue & Session Activity ({dataMode === 'demo' ? 'Includes demo baseline' : 'Recorded'})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Track cash parking revenue and completed sessions across time horizons.
              </p>
            </div>
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRevenueRange(r)}
                  className={`rounded-md px-3 py-1 text-xs font-medium capitalize cursor-pointer ${
                    revenueRange === r
                      ? 'bg-white text-navy-900 shadow-xs dark:bg-slate-900 dark:text-teal-300'
                      : 'text-slate-500'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#cbd5e1" opacity={0.4} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number, name: string) =>
                    name === 'revenue' ? [`₹${value}`, 'Revenue'] : [value, 'Sessions']
                  }
                />
                <Bar dataKey="revenue" fill="#0d9488" radius={[6, 6, 0, 0]} />
                <Bar dataKey="sessions" fill="#102a43" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Verification Action Modal */}
      <Modal
        open={Boolean(lookupBooking)}
        onClose={() => setLookupBooking(null)}
        title="Verify Parking Pass"
        subtitle={
          lookupBooking
            ? `Matched via ${lookupBooking.method === 'qr' ? 'QR Code Scan' : 'Manual Booking Code'}`
            : ''
        }
      >
        {lookupBooking && (
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-700 dark:bg-slate-800/60 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono text-base font-bold text-navy-900 dark:text-white">
                  {lookupBooking.booking.bookingCode}
                </span>
                <Badge
                  variant={
                    lookupBooking.booking.status === 'active'
                      ? 'teal'
                      : lookupBooking.booking.status === 'confirmed'
                      ? 'navy'
                      : lookupBooking.booking.status === 'completed'
                      ? 'success'
                      : 'danger'
                  }
                  className="uppercase text-[10px]"
                >
                  {lookupBooking.booking.status}
                </Badge>
              </div>
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                {lookupBooking.booking.spotName}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {lookupBooking.booking.driverLabel} • {VEHICLE_LABELS[lookupBooking.booking.vehicleType]} •{' '}
                {lookupBooking.booking.vehicleNumber}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                Booked: {lookupBooking.booking.bookingDate} at {lookupBooking.booking.entryTime} (
                {lookupBooking.booking.durationHours} hr)
              </p>
            </div>

            {lookupBooking.booking.status === 'confirmed' && (
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setLookupBooking(null)}>
                  Cancel
                </Button>
                <Button variant="primary" disabled={processing} onClick={handleCheckIn}>
                  <LogIn className="h-4 w-4" />
                  {processing ? 'Verifying...' : 'Confirm Entry (Check In)'}
                </Button>
              </div>
            )}

            {lookupBooking.booking.status === 'active' && lookupCharge && (
              <div className="space-y-3">
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs dark:border-teal-800 dark:bg-teal-950/40">
                  <div className="flex items-center justify-between font-semibold text-navy-900 dark:text-white">
                    <span>Final charge ({lookupCharge.billableHours} billable hr)</span>
                    <span className="text-base">{formatINR(lookupCharge.amount)}</span>
                  </div>
                  <p className="mt-1 text-slate-600 dark:text-slate-300">
                    Checked in at {formatDateTime(lookupBooking.booking.checkedInAt)}
                  </p>
                </div>

                <label className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cashConfirmed}
                    onChange={(e) => setCashConfirmed(e.target.checked)}
                    className="h-4 w-4 accent-teal-600"
                  />
                  <Wallet className="h-4 w-4 text-teal-600" />
                  Confirm cash payment of {formatINR(lookupCharge.amount)} received on site
                </label>

                <div className="flex justify-end gap-2">
                  <Button variant="outline" onClick={() => setLookupBooking(null)}>
                    Close
                  </Button>
                  <Button
                    variant="teal"
                    disabled={processing || !cashConfirmed}
                    onClick={handleCheckOut}
                  >
                    <LogOut className="h-4 w-4" />
                    {processing ? 'Completing...' : 'Complete Exit & Release Slot'}
                  </Button>
                </div>
              </div>
            )}

            {(lookupBooking.booking.status === 'completed' ||
              lookupBooking.booking.status === 'cancelled' ||
              lookupBooking.booking.status === 'expired') && (
              <p className="rounded-lg bg-slate-100 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                This booking is already <strong>{lookupBooking.booking.status}</strong>. Duplicate
                entry/exit actions are blocked automatically.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Register / Edit Property Modal */}
      <Modal
        open={addModalOpen}
        onClose={() => {
          setAddModalOpen(false);
          setEditingSpotId(null);
        }}
        title={editingSpotId ? 'Edit Parking Property' : 'Register Parking Property'}
        subtitle="Click on the map to pin your exact entrance coordinates."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreateProperty} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Parking Name
              </label>
              <input
                value={propName}
                onChange={(e) => setPropName(e.target.value)}
                required
                placeholder="e.g., Ashok Nagar Frontage Bays"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Full Address
              </label>
              <input
                value={propAddress}
                onChange={(e) => setPropAddress(e.target.value)}
                required
                placeholder="Street, Landmark, Bengaluru"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <p className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
              <MapPin className="h-3.5 w-3.5 text-teal-600" />
              Click map to place pin ({propLat.toFixed(4)}, {propLng.toFixed(4)})
            </p>
            <SmartCityMap
              spots={spots}
              heightClass="h-[220px]"
              zoom={12}
              pickerPoint={{ lat: propLat, lng: propLng }}
              onMapClick={(lat, lng) => {
                setPropLat(lat);
                setPropLng(lng);
              }}
              layers={{ spots: true, zones: true, heatmap: false, incidents: false, govLand: false }}
              showLegend={false}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                2W Capacity
              </label>
              <input type="number" min={0} value={cap2W} onChange={(e) => setCap2W(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                2W Rate (₹/hr)
              </label>
              <input type="number" min={5} value={price2W} onChange={(e) => setPrice2W(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                4W Capacity
              </label>
              <input type="number" min={0} value={cap4W} onChange={(e) => setCap4W(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
                4W Rate (₹/hr)
              </label>
              <input type="number" min={10} value={price4W} onChange={(e) => setPrice4W(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Open Time</label>
              <input type="time" value={openTime} onChange={(e) => setOpenTime(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Close Time</label>
              <input type="time" value={closeTime} onChange={(e) => setCloseTime(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">Type</label>
              <select value={surfaceType} onChange={(e) => setSurfaceType(e.target.value as ParkingSpot['surfaceType'])} className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white">
                <option value="covered">Covered</option>
                <option value="open">Open Air</option>
                <option value="basement">Basement</option>
                <option value="multi_level">Multi-Level</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-300">
              Amenities (comma separated)
            </label>
            <input value={amenitiesText} onChange={(e) => setAmenitiesText(e.target.value)} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white" />
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAddModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="teal">Save & Publish Location</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
