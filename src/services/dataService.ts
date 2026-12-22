import {
  collection,
  doc,
  onSnapshot,
  runTransaction,
  setDoc,
  updateDoc,
  query,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from './firebase';
import {
  createSeedApprovalRequests,
  createSeedBookings,
  createSeedHistory,
  createSeedIncidents,
  createSeedOfficerAccounts,
  createSeedSpots,
} from '../data/seedData';
import type {
  ApprovalStatus,
  Booking,
  DataSourceMode,
  IncidentCategory,
  IncidentReport,
  IncidentSeverity,
  IncidentStatus,
  MunicipalDepartment,
  OccupancyHistoryEntry,
  OfficerAccount,
  OfficerApprovalRequest,
  OfficerPermissions,
  ParkingOwnershipType,
  ParkingSpot,
  ParkingStatus,
  StatusHistoryEntry,
  UserProfile,
  UserRole,
  VehicleType,
} from '../types';
import {
  buildOpaqueQrPayload,
  computeFinalCharge,
  generateBookingCode,
  generateReportCode,
  getSpotCounts,
  normalizeIncidentStatus,
} from '../utils/formatters';
import { findNearestZone } from '../utils/geo';

const STORAGE_KEY = 'ump_network_store_v1';

function normalizeIncident(raw: IncidentReport): IncidentReport {
  const status = normalizeIncidentStatus(raw.status as string);
  const reportCode = raw.reportCode || `CIV-${String(raw.id).slice(-4).toUpperCase()}-R`;
  const verificationStatus =
    raw.verificationStatus ?? (status === 'pending_review' ? 'unverified' : 'verified');
  const statusHistory: StatusHistoryEntry[] =
    Array.isArray(raw.statusHistory) && raw.statusHistory.length > 0
      ? raw.statusHistory.map((h) => ({ ...h, status: normalizeIncidentStatus(h.status as string) }))
      : [
          {
            status,
            timestamp: raw.createdAt || new Date().toISOString(),
            note: 'Report logged in system.',
            updatedByLabel: raw.reporterLabel || 'Citizen',
            updatedByRole: raw.reporterRole || 'citizen',
          },
        ];
  return {
    ...raw,
    status,
    reportCode,
    verificationStatus,
    statusHistory,
    reporterLabel: raw.reporterRole === 'municipal' ? 'Municipal Officer' : 'Citizen Report',
  };
}

function normalizeSpot(raw: ParkingSpot): ParkingSpot {
  return {
    ...raw,
    ownershipType: raw.ownershipType === 'government' ? 'government' : 'private',
  };
}

export function isAuthorizedOfficer(role: UserRole, approvalStatus?: ApprovalStatus): boolean {
  if (role === 'admin') return approvalStatus !== 'rejected';
  return role === 'municipal' && approvalStatus === 'approved';
}

export function calculateConfirmedRevenue(
  bookings: Booking[],
  options?: {
    spotIds?: Set<string>;
    ownershipType?: ParkingOwnershipType;
    startDate?: string; // YYYY-MM-DD
    endDate?: string; // YYYY-MM-DD
  }
): {
  totalRevenue: number;
  paidCount: number;
  unpaidCount: number;
  paidBookings: Booking[];
} {
  const paidBookings = bookings.filter((b) => {
    // STRICT: Only confirmed paid records count as revenue.
    if (b.paymentStatus !== 'paid') return false;
    if (options?.spotIds && !options.spotIds.has(b.spotId)) return false;
    if (options?.ownershipType && (b.ownershipType ?? 'private') !== options.ownershipType) {
      return false;
    }
    const txDate = (b.paidAt ?? b.checkedOutAt ?? b.bookingDate ?? b.createdAt).slice(0, 10);
    if (options?.startDate && txDate < options.startDate) return false;
    if (options?.endDate && txDate > options.endDate) return false;
    return true;
  });

  const unpaidCount = bookings.filter((b) => {
    if (b.paymentStatus === 'paid' || b.status === 'cancelled' || b.status === 'expired') return false;
    if (options?.spotIds && !options.spotIds.has(b.spotId)) return false;
    if (options?.ownershipType && (b.ownershipType ?? 'private') !== options.ownershipType) {
      return false;
    }
    const txDate = (b.bookingDate ?? b.createdAt).slice(0, 10);
    if (options?.startDate && txDate < options.startDate) return false;
    if (options?.endDate && txDate > options.endDate) return false;
    return true;
  }).length;

  const totalRevenue = paidBookings.reduce(
    (sum, b) => sum + (typeof b.finalAmount === 'number' ? b.finalAmount : b.estimatedAmount),
    0
  );

  return {
    totalRevenue,
    paidCount: paidBookings.length,
    unpaidCount,
    paidBookings,
  };
}

interface LocalStoreState {
  spots: ParkingSpot[];
  bookings: Booking[];
  history: OccupancyHistoryEntry[];
  incidents: IncidentReport[];
  approvalRequests: OfficerApprovalRequest[];
  officers: OfficerAccount[];
  lastUpdated: string;
}

type Listener = () => void;
const listeners = new Set<Listener>();

function emitLocal() {
  listeners.forEach((fn) => fn());
}

function buildInitialState(): LocalStoreState {
  const spots = createSeedSpots();
  const bookings = createSeedBookings();
  const history = createSeedHistory(spots);
  const incidents = createSeedIncidents();
  const approvalRequests = createSeedApprovalRequests();
  const officers = createSeedOfficerAccounts();
  return {
    spots,
    bookings,
    history,
    incidents,
    approvalRequests,
    officers,
    lastUpdated: new Date().toISOString(),
  };
}

let memoryState: LocalStoreState | null = null;

function readLocalState(): LocalStoreState {
  if (memoryState) return memoryState;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalStoreState;
      if (Array.isArray(parsed.spots) && parsed.spots.length > 0) {
        // Backfill new collections/fields seamlessly without wiping existing data
        const normalizedSpots = parsed.spots.map(normalizeSpot);
        const hasGov = normalizedSpots.some((s) => s.ownershipType === 'government');
        const seedSpots = hasGov ? [] : createSeedSpots().filter((s) => s.ownershipType === 'government');
        const seedGovBookings = hasGov ? [] : createSeedBookings().filter((b) => b.ownershipType === 'government');
        const spotOwnerMap = new Map([...normalizedSpots, ...seedSpots].map((s) => [s.id, s.ownershipType]));
        memoryState = {
          spots: [...normalizedSpots, ...seedSpots],
          bookings: [...parsed.bookings, ...seedGovBookings].map((b) => ({
            ...b,
            ownershipType: b.ownershipType ?? spotOwnerMap.get(b.spotId) ?? 'private',
          })),
          history: parsed.history,
          incidents: parsed.incidents.map(normalizeIncident),
          approvalRequests:
            Array.isArray(parsed.approvalRequests) && parsed.approvalRequests.length > 0
              ? parsed.approvalRequests
              : createSeedApprovalRequests(),
          officers:
            Array.isArray(parsed.officers) && parsed.officers.length > 0
              ? parsed.officers
              : createSeedOfficerAccounts(),
          lastUpdated: parsed.lastUpdated || new Date().toISOString(),
        };
        return memoryState;
      }
    }
  } catch {
    // Fall through to seed
  }
  memoryState = buildInitialState();
  writeLocalState(memoryState);
  return memoryState;
}

function writeLocalState(next: LocalStoreState) {
  next.lastUpdated = new Date().toISOString();
  memoryState = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors (e.g., large optional incident photo)
  }
  emitLocal();
}

export function getActiveDataMode(): DataSourceMode {
  return isFirebaseConfigured && db ? 'firebase' : 'demo';
}

export function resetDemoData(): void {
  memoryState = buildInitialState();
  writeLocalState(memoryState);
}

function recordOccupancySnapshot(spot: ParkingSpot, state: LocalStoreState) {
  const now = new Date();
  const counts = getSpotCounts(spot);
  const entry: OccupancyHistoryEntry = {
    id: `hist-live-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    spotId: spot.id,
    zoneId: spot.zoneId,
    timestamp: now.toISOString(),
    dayOfWeek: now.getDay(),
    hour: now.getHours(),
    vehicleType: 'all',
    occupancyPct: counts.utilizationPct,
    occupiedCount: counts.occupied + counts.reserved,
    capacity: counts.capacity,
    bookingCount: 1,
    dataSource: getActiveDataMode(),
  };
  state.history = [entry, ...state.history].slice(0, 2500);
}

// ---------------------------------------------------------------------------
// Subscriptions (Firestore onSnapshot when configured, Local Demo pub/sub else)
// ---------------------------------------------------------------------------

export function subscribeToAllData(onUpdate: (data: LocalStoreState) => void): () => void {
  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    let state: LocalStoreState = {
      spots: [],
      bookings: [],
      history: [],
      incidents: [],
      approvalRequests: [],
      officers: [],
      lastUpdated: new Date().toISOString(),
    };
    const push = () => onUpdate({ ...state, lastUpdated: new Date().toISOString() });

    const unsubSpots = onSnapshot(collection(firestore, 'parkingSpots'), (snap) => {
      state.spots = snap.docs.map((d) =>
        normalizeSpot({ ...(d.data() as ParkingSpot), id: d.id })
      );
      push();
    });
    const unsubBookings = onSnapshot(
      query(collection(firestore, 'bookings'), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        state.bookings = snap.docs.map((d) => ({ ...(d.data() as Booking), id: d.id }));
        push();
      },
      () => {
        state.bookings = [];
        push();
      }
    );
    const unsubHistory = onSnapshot(
      query(collection(firestore, 'occupancyHistory'), orderBy('timestamp', 'desc'), limit(1200)),
      (snap) => {
        state.history = snap.docs.map((d) => ({
          ...(d.data() as OccupancyHistoryEntry),
          id: d.id,
        }));
        push();
      }
    );
    const unsubIncidents = onSnapshot(
      query(collection(firestore, 'incidentReports'), orderBy('createdAt', 'desc'), limit(150)),
      (snap) => {
        state.incidents = snap.docs.map((d) =>
          normalizeIncident({ ...(d.data() as IncidentReport), id: d.id })
        );
        push();
      }
    );
    const unsubApprovals = onSnapshot(
      collection(firestore, 'officerApprovalRequests'),
      (snap) => {
        state.approvalRequests = snap.docs.map((d) => ({
          ...(d.data() as OfficerApprovalRequest),
          uid: d.id,
        }));
        push();
      },
      () => {
        // Non-admin users are denied access by Firestore rules — keep empty safely
        state.approvalRequests = [];
        push();
      }
    );

    const unsubOfficers = onSnapshot(
      collection(firestore, 'officers'),
      (snap) => {
        state.officers = snap.docs.map((d) => ({ ...(d.data() as OfficerAccount), uid: d.id }));
        push();
      },
      () => {
        state.officers = [];
        push();
      }
    );

    return () => {
      unsubSpots();
      unsubBookings();
      unsubHistory();
      unsubIncidents();
      unsubApprovals();
      unsubOfficers();
    };
  }

  // Local real-time demo mode
  const emit = () => {
    const s = readLocalState();
    onUpdate({
      spots: [...s.spots],
      bookings: [...s.bookings],
      history: [...s.history],
      incidents: s.incidents.map(normalizeIncident),
      approvalRequests: [...s.approvalRequests],
      officers: [...s.officers],
      lastUpdated: s.lastUpdated,
    });
  };
  listeners.add(emit);
  emit();

  // Cross-tab sync
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) {
      memoryState = null;
      emit();
    }
  };
  window.addEventListener('storage', onStorage);

  return () => {
    listeners.delete(emit);
    window.removeEventListener('storage', onStorage);
  };
}

// ---------------------------------------------------------------------------
// Booking Lifecycle (atomic capacity updates preventing overbooking / dupes)
// ---------------------------------------------------------------------------

export interface CreateBookingInput {
  spotId: string;
  driverId: string;
  driverLabel: string;
  vehicleType: VehicleType;
  vehicleNumber: string;
  bookingDate: string;
  entryTime: string;
  durationHours: number;
}

export async function createBooking(input: CreateBookingInput): Promise<Booking> {
  const mode = getActiveDataMode();
  const id = `bk-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const bookingCode = generateBookingCode();
  const now = new Date().toISOString();

  if (mode === 'firebase' && db) {
    const firestore = db;
    return runTransaction(firestore, async (tx) => {
      const spotRef = doc(firestore, 'parkingSpots', input.spotId);
      const spotSnap = await tx.get(spotRef);
      if (!spotSnap.exists()) throw new Error('Parking location not found.');
      const spot = { ...(spotSnap.data() as ParkingSpot), id: spotSnap.id };
      if (spot.status !== 'open') throw new Error('This parking facility is currently closed.');

      const counts = getSpotCounts(spot, input.vehicleType);
      if (counts.available <= 0) {
        throw new Error('No available slots left for the selected vehicle type.');
      }

      const hourlyRate =
        input.vehicleType === 'two_wheeler' ? spot.priceTwoWheeler : spot.priceFourWheeler;
      const booking: Booking = {
        id,
        bookingCode,
        qrPayload: buildOpaqueQrPayload(id, bookingCode, spot.id),
        spotId: spot.id,
        spotName: spot.name,
        zoneId: spot.zoneId,
        zoneName: spot.zoneName,
        driverId: input.driverId,
        driverLabel: input.driverLabel,
        hostId: spot.hostId,
        vehicleType: input.vehicleType,
        vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
        bookingDate: input.bookingDate,
        entryTime: input.entryTime,
        durationHours: input.durationHours,
        hourlyRate,
        estimatedAmount: Math.round(hourlyRate * input.durationHours),
        status: 'confirmed',
        paymentMethod: 'cash_on_site',
        paymentStatus: 'pending_cash',
        dataSource: 'firebase',
        createdAt: now,
        updatedAt: now,
      };

      const reservedField =
        input.vehicleType === 'two_wheeler' ? 'reservedTwoWheeler' : 'reservedFourWheeler';
      tx.update(spotRef, {
        [reservedField]:
          (input.vehicleType === 'two_wheeler'
            ? spot.reservedTwoWheeler
            : spot.reservedFourWheeler) + 1,
        updatedAt: now,
      });
      tx.set(doc(firestore, 'bookings', id), booking);
      return booking;
    });
  }

  // Local transactional update
  const state = readLocalState();
  const idx = state.spots.findIndex((s) => s.id === input.spotId);
  if (idx === -1) throw new Error('Parking location not found.');
  const spot = { ...state.spots[idx] };
  if (spot.status !== 'open') {
    throw new Error('This parking location is temporarily closed or unavailable.');
  }
  const counts = getSpotCounts(spot, input.vehicleType);
  if (counts.available <= 0) {
    throw new Error(
      `All ${input.vehicleType === 'two_wheeler' ? 'two-wheeler' : 'four-wheeler'} slots are full or reserved.`
    );
  }

  if (input.vehicleType === 'two_wheeler') {
    spot.reservedTwoWheeler += 1;
  } else {
    spot.reservedFourWheeler += 1;
  }
  spot.updatedAt = now;

  const hourlyRate =
    input.vehicleType === 'two_wheeler' ? spot.priceTwoWheeler : spot.priceFourWheeler;
  const booking: Booking = {
    id,
    bookingCode,
    qrPayload: buildOpaqueQrPayload(id, bookingCode, spot.id),
    spotId: spot.id,
    spotName: spot.name,
    zoneId: spot.zoneId,
    zoneName: spot.zoneName,
    driverId: input.driverId,
    driverLabel: input.driverLabel,
    hostId: spot.hostId,
    vehicleType: input.vehicleType,
    vehicleNumber: input.vehicleNumber.trim().toUpperCase(),
    bookingDate: input.bookingDate,
    entryTime: input.entryTime,
    durationHours: input.durationHours,
    hourlyRate,
    estimatedAmount: Math.round(hourlyRate * input.durationHours),
    status: 'confirmed',
    paymentMethod: 'cash_on_site',
    paymentStatus: 'pending_cash',
    dataSource: 'demo',
    createdAt: now,
    updatedAt: now,
  };

  const nextSpots = [...state.spots];
  nextSpots[idx] = spot;
  const nextState: LocalStoreState = {
    ...state,
    spots: nextSpots,
    bookings: [booking, ...state.bookings],
  };
  recordOccupancySnapshot(spot, nextState);
  writeLocalState(nextState);
  return booking;
}

export async function cancelBooking(bookingId: string, actorId: string): Promise<Booking> {
  const now = new Date().toISOString();
  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    return runTransaction(firestore, async (tx) => {
      const bRef = doc(firestore, 'bookings', bookingId);
      const bSnap = await tx.get(bRef);
      if (!bSnap.exists()) throw new Error('Booking not found.');
      const booking = bSnap.data() as Booking;
      if (booking.driverId !== actorId && booking.hostId !== actorId) {
        throw new Error('Unauthorized to cancel this booking.');
      }
      if (booking.status !== 'confirmed') {
        throw new Error(`Cannot cancel a booking with status "${booking.status}".`);
      }
      const sRef = doc(firestore, 'parkingSpots', booking.spotId);
      const sSnap = await tx.get(sRef);
      if (sSnap.exists()) {
        const spot = sSnap.data() as ParkingSpot;
        const field =
          booking.vehicleType === 'two_wheeler' ? 'reservedTwoWheeler' : 'reservedFourWheeler';
        tx.update(sRef, {
          [field]: Math.max(0, (spot[field] ?? 0) - 1),
          updatedAt: now,
        });
      }
      const updated = { ...booking, status: 'cancelled' as const, updatedAt: now };
      tx.update(bRef, { status: 'cancelled', updatedAt: now });
      return updated;
    });
  }

  const state = readLocalState();
  const bIdx = state.bookings.findIndex((b) => b.id === bookingId);
  if (bIdx === -1) throw new Error('Booking not found.');
  const booking = { ...state.bookings[bIdx] };
  if (booking.status !== 'confirmed') {
    throw new Error(`Only confirmed bookings can be cancelled (current: ${booking.status}).`);
  }

  booking.status = 'cancelled';
  booking.updatedAt = now;
  const nextBookings = [...state.bookings];
  nextBookings[bIdx] = booking;

  const nextSpots = state.spots.map((s) => {
    if (s.id !== booking.spotId) return s;
    const copy = { ...s, updatedAt: now };
    if (booking.vehicleType === 'two_wheeler') {
      copy.reservedTwoWheeler = Math.max(0, copy.reservedTwoWheeler - 1);
    } else {
      copy.reservedFourWheeler = Math.max(0, copy.reservedFourWheeler - 1);
    }
    return copy;
  });

  writeLocalState({ ...state, spots: nextSpots, bookings: nextBookings });
  return booking;
}

export async function verifyEntry(params: {
  bookingIdOrCode: string;
  hostId: string;
  method: 'qr' | 'manual_code';
  isMunicipalOverride?: boolean;
}): Promise<Booking> {
  const key = params.bookingIdOrCode.trim();
  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    // In Firestore mode we locate booking by ID (QR passes exact bookingId)
    return runTransaction(firestore, async (tx) => {
      const bRef = doc(firestore, 'bookings', key);
      const bSnap = await tx.get(bRef);
      if (!bSnap.exists()) throw new Error('Booking not found. Check the QR pass or booking ID.');
      const booking = bSnap.data() as Booking;
      if (!params.isMunicipalOverride && booking.hostId !== params.hostId) {
        throw new Error('Unauthorized: This booking belongs to another parking host.');
      }
      if (booking.status === 'active') throw new Error('Duplicate entry blocked: vehicle already checked in.');
      if (booking.status === 'completed') throw new Error('This parking session is already completed.');
      if (booking.status === 'cancelled' || booking.status === 'expired') {
        throw new Error(`Entry blocked: booking is ${booking.status}.`);
      }

      const sRef = doc(firestore, 'parkingSpots', booking.spotId);
      const sSnap = await tx.get(sRef);
      if (sSnap.exists()) {
        const spot = sSnap.data() as ParkingSpot;
        const rField =
          booking.vehicleType === 'two_wheeler' ? 'reservedTwoWheeler' : 'reservedFourWheeler';
        const oField =
          booking.vehicleType === 'two_wheeler' ? 'occupiedTwoWheeler' : 'occupiedFourWheeler';
        tx.update(sRef, {
          [rField]: Math.max(0, (spot[rField] ?? 0) - 1),
          [oField]: (spot[oField] ?? 0) + 1,
          updatedAt: now,
        });
      }

      const patch = {
        status: 'active' as const,
        checkedInAt: now,
        verifiedBy: params.hostId,
        verificationMethod: params.method,
        updatedAt: now,
      };
      tx.update(bRef, patch);
      return { ...booking, ...patch };
    });
  }

  const state = readLocalState();
  const bIdx = state.bookings.findIndex(
    (b) => b.id === key || b.bookingCode.toUpperCase() === key.toUpperCase()
  );
  if (bIdx === -1) {
    throw new Error('Booking pass not found. Verify the QR code or booking code.');
  }
  const booking = { ...state.bookings[bIdx] };
  if (!params.isMunicipalOverride && booking.hostId !== params.hostId) {
    throw new Error('Unauthorized QR verification: this booking belongs to a different parking host.');
  }
  if (booking.status === 'active') {
    throw new Error('Duplicate entry prevented: this booking is already checked in.');
  }
  if (booking.status === 'completed') {
    throw new Error('This booking has already been completed and closed.');
  }
  if (booking.status === 'cancelled' || booking.status === 'expired') {
    throw new Error(`Entry denied: booking status is "${booking.status}".`);
  }

  const sIdx = state.spots.findIndex((s) => s.id === booking.spotId);
  const nextSpots = [...state.spots];
  if (sIdx !== -1) {
    const spot = { ...nextSpots[sIdx], updatedAt: now };
    if (booking.vehicleType === 'two_wheeler') {
      spot.reservedTwoWheeler = Math.max(0, spot.reservedTwoWheeler - 1);
      spot.occupiedTwoWheeler = Math.min(spot.capacityTwoWheeler, spot.occupiedTwoWheeler + 1);
    } else {
      spot.reservedFourWheeler = Math.max(0, spot.reservedFourWheeler - 1);
      spot.occupiedFourWheeler = Math.min(spot.capacityFourWheeler, spot.occupiedFourWheeler + 1);
    }
    nextSpots[sIdx] = spot;
  }

  booking.status = 'active';
  booking.checkedInAt = now;
  booking.verifiedBy = params.hostId;
  booking.verificationMethod = params.method;
  booking.updatedAt = now;

  const nextBookings = [...state.bookings];
  nextBookings[bIdx] = booking;
  const nextState: LocalStoreState = { ...state, spots: nextSpots, bookings: nextBookings };
  if (sIdx !== -1) recordOccupancySnapshot(nextSpots[sIdx], nextState);
  writeLocalState(nextState);
  return booking;
}

export async function verifyExitAndConfirmPayment(params: {
  bookingIdOrCode: string;
  hostId: string;
  method: 'qr' | 'manual_code';
  cashConfirmed: boolean;
  isMunicipalOverride?: boolean;
}): Promise<{ booking: Booking; billableHours: number; finalAmount: number }> {
  if (!params.cashConfirmed) {
    throw new Error('Please confirm cash payment received on site before completing the session.');
  }
  const key = params.bookingIdOrCode.trim();
  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    return runTransaction(firestore, async (tx) => {
      const bRef = doc(firestore, 'bookings', key);
      const bSnap = await tx.get(bRef);
      if (!bSnap.exists()) throw new Error('Booking not found.');
      const booking = bSnap.data() as Booking;
      if (!params.isMunicipalOverride && booking.hostId !== params.hostId) {
        throw new Error('Unauthorized: This booking belongs to another parking host.');
      }
      if (booking.status === 'completed') {
        throw new Error('Duplicate exit blocked: this session is already completed.');
      }
      if (booking.status !== 'active') {
        throw new Error(`Exit blocked: vehicle must be checked in first (status: ${booking.status}).`);
      }

      const { billableHours, amount } = computeFinalCharge(
        booking.checkedInAt ?? booking.createdAt,
        booking.hourlyRate,
        booking.durationHours
      );

      const sRef = doc(firestore, 'parkingSpots', booking.spotId);
      const sSnap = await tx.get(sRef);
      if (sSnap.exists()) {
        const spot = sSnap.data() as ParkingSpot;
        const oField =
          booking.vehicleType === 'two_wheeler' ? 'occupiedTwoWheeler' : 'occupiedFourWheeler';
        tx.update(sRef, {
          [oField]: Math.max(0, (spot[oField] ?? 0) - 1),
          updatedAt: now,
        });
      }

      const patch = {
        status: 'completed' as const,
        checkedOutAt: now,
        finalAmount: amount,
        paymentStatus: 'paid' as const,
        paidAt: now,
        verificationMethod: params.method,
        updatedAt: now,
      };
      tx.update(bRef, patch);
      return { booking: { ...booking, ...patch }, billableHours, finalAmount: amount };
    });
  }

  const state = readLocalState();
  const bIdx = state.bookings.findIndex(
    (b) => b.id === key || b.bookingCode.toUpperCase() === key.toUpperCase()
  );
  if (bIdx === -1) throw new Error('Booking pass not found.');
  const booking = { ...state.bookings[bIdx] };
  if (!params.isMunicipalOverride && booking.hostId !== params.hostId) {
    throw new Error('Unauthorized QR verification: this booking belongs to a different parking host.');
  }
  if (booking.status === 'completed') {
    throw new Error('Duplicate exit prevented: session is already completed and paid.');
  }
  if (booking.status !== 'active') {
    throw new Error(`Cannot process exit: booking is "${booking.status}", expected "active".`);
  }

  const { billableHours, amount } = computeFinalCharge(
    booking.checkedInAt ?? booking.createdAt,
    booking.hourlyRate,
    booking.durationHours
  );

  const sIdx = state.spots.findIndex((s) => s.id === booking.spotId);
  const nextSpots = [...state.spots];
  if (sIdx !== -1) {
    const spot = { ...nextSpots[sIdx], updatedAt: now };
    if (booking.vehicleType === 'two_wheeler') {
      spot.occupiedTwoWheeler = Math.max(0, spot.occupiedTwoWheeler - 1);
    } else {
      spot.occupiedFourWheeler = Math.max(0, spot.occupiedFourWheeler - 1);
    }
    nextSpots[sIdx] = spot;
  }

  booking.status = 'completed';
  booking.checkedOutAt = now;
  booking.finalAmount = amount;
  booking.paymentStatus = 'paid';
  booking.paidAt = now;
  booking.verificationMethod = params.method;
  booking.updatedAt = now;

  const nextBookings = [...state.bookings];
  nextBookings[bIdx] = booking;
  const nextState: LocalStoreState = { ...state, spots: nextSpots, bookings: nextBookings };
  if (sIdx !== -1) recordOccupancySnapshot(nextSpots[sIdx], nextState);
  writeLocalState(nextState);
  return { booking, billableHours, finalAmount: amount };
}

// ---------------------------------------------------------------------------
// Host Parking Spot Management
// ---------------------------------------------------------------------------

export interface CreateSpotInput {
  hostId: string;
  hostName: string;
  ownershipType?: ParkingOwnershipType;
  managingAuthority?: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  capacityTwoWheeler: number;
  capacityFourWheeler: number;
  priceTwoWheeler: number;
  priceFourWheeler: number;
  openTime: string;
  closeTime: string;
  surfaceType: ParkingSpot['surfaceType'];
  amenities: string[];
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): T {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) cleaned[k] = v;
  }
  return cleaned as T;
}

export async function createParkingSpot(input: CreateSpotInput): Promise<ParkingSpot> {
  const zone = findNearestZone(input.lat, input.lng);
  const now = new Date().toISOString();
  const id = `spot-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const spot: ParkingSpot = {
    id,
    hostId: input.hostId,
    hostName: input.hostName,
    ownershipType: input.ownershipType ?? 'private',
    ...(input.managingAuthority ? { managingAuthority: input.managingAuthority } : {}),
    name: input.name.trim(),
    address: input.address.trim(),
    zoneId: zone.id,
    zoneName: zone.name,
    lat: input.lat,
    lng: input.lng,
    capacityTwoWheeler: Math.max(0, Math.floor(input.capacityTwoWheeler)),
    occupiedTwoWheeler: 0,
    reservedTwoWheeler: 0,
    capacityFourWheeler: Math.max(0, Math.floor(input.capacityFourWheeler)),
    occupiedFourWheeler: 0,
    reservedFourWheeler: 0,
    priceTwoWheeler: Math.max(5, Math.floor(input.priceTwoWheeler)),
    priceFourWheeler: Math.max(10, Math.floor(input.priceFourWheeler)),
    openTime: input.openTime,
    closeTime: input.closeTime,
    status: 'open',
    verified: input.ownershipType === 'government',
    amenities: input.amenities,
    surfaceType: input.surfaceType,
    dataSource: getActiveDataMode(),
    createdAt: now,
    updatedAt: now,
  };

  if (getActiveDataMode() === 'firebase' && db) {
    await setDoc(doc(db, 'parkingSpots', id), stripUndefined(spot as unknown as Record<string, unknown>));
    return spot;
  }

  const state = readLocalState();
  writeLocalState({ ...state, spots: [spot, ...state.spots] });
  return spot;
}

export async function updateParkingSpotStatus(
  spotId: string,
  status: ParkingStatus,
  actor?: { uid: string; role: UserRole; approvalStatus?: ApprovalStatus }
): Promise<void> {
  const now = new Date().toISOString();
  const state = readLocalState();
  if (actor) {
    const existing = state.spots.find((s) => s.id === spotId);
    if (existing && existing.hostId !== actor.uid && !isAuthorizedOfficer(actor.role, actor.approvalStatus)) {
      throw new Error('Unauthorized: You may only manage your own parking properties.');
    }
  }
  if (getActiveDataMode() === 'firebase' && db) {
    await updateDoc(doc(db, 'parkingSpots', spotId), { status, updatedAt: now });
    return;
  }
  const nextSpots = state.spots.map((s) =>
    s.id === spotId ? { ...s, status, updatedAt: now } : s
  );
  writeLocalState({ ...state, spots: nextSpots });
}

export async function updateParkingSpotDetails(
  spotId: string,
  patch: Partial<
    Pick<
      ParkingSpot,
      | 'name'
      | 'address'
      | 'lat'
      | 'lng'
      | 'capacityTwoWheeler'
      | 'capacityFourWheeler'
      | 'priceTwoWheeler'
      | 'priceFourWheeler'
      | 'openTime'
      | 'closeTime'
      | 'surfaceType'
      | 'amenities'
      | 'status'
    >
  >,
  actor?: { uid: string; role: UserRole; approvalStatus?: ApprovalStatus }
): Promise<void> {
  const now = new Date().toISOString();
  const state = readLocalState();
  if (actor) {
    const existing = state.spots.find((s) => s.id === spotId);
    if (existing && existing.hostId !== actor.uid && !isAuthorizedOfficer(actor.role, actor.approvalStatus)) {
      throw new Error('Unauthorized: Owners may only edit their own parking properties.');
    }
  }
  const zonePatch =
    typeof patch.lat === 'number' && typeof patch.lng === 'number'
      ? (() => {
          const z = findNearestZone(patch.lat, patch.lng);
          return { zoneId: z.id, zoneName: z.name };
        })()
      : {};
  if (getActiveDataMode() === 'firebase' && db) {
    await updateDoc(doc(db, 'parkingSpots', spotId), stripUndefined({ ...patch, ...zonePatch, updatedAt: now }));
    return;
  }
  const nextSpots = state.spots.map((s) =>
    s.id === spotId ? { ...s, ...patch, ...zonePatch, updatedAt: now } : s
  );
  writeLocalState({ ...state, spots: nextSpots });
}

// ---------------------------------------------------------------------------
// Citizen Incident Reporting
// ---------------------------------------------------------------------------

export interface CreateIncidentInput {
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  description: string;
  lat: number;
  lng: number;
  address: string;
  spotId?: string;
  spotName?: string;
  reporterId?: string;
  reporterLabel: string;
  reporterRole: IncidentReport['reporterRole'];
  photoDataUrl?: string;
  isDemoScenario?: boolean;
}

export async function createIncidentReport(input: CreateIncidentInput): Promise<IncidentReport> {
  const zone = findNearestZone(input.lat, input.lng);
  const now = new Date().toISOString();
  const id = `inc-${Date.now()}-${Math.floor(Math.random() * 900)}`;
  const reportCode = generateReportCode();
  const initialHistory: StatusHistoryEntry = {
    status: 'pending_review',
    timestamp: now,
    note: input.isDemoScenario
      ? 'Guided demo scenario report submitted (unverified). Awaiting municipal review.'
      : 'Submitted by citizen (unverified). Awaiting municipal review.',
    updatedByLabel: input.reporterRole === 'municipal' ? 'Municipal Officer' : 'Citizen',
    updatedByRole: input.reporterRole,
  };
  const report: IncidentReport = {
    id,
    reportCode,
    title: input.title.trim(),
    category: input.category,
    severity: input.severity,
    status: 'pending_review',
    verificationStatus: 'unverified',
    description: input.description.trim(),
    lat: input.lat,
    lng: input.lng,
    zoneId: zone.id,
    zoneName: zone.name,
    spotId: input.spotId,
    spotName: input.spotName,
    address: input.address.trim() || zone.name,
    reporterId: input.reporterId,
    // Keep public-facing label non-PII
    reporterLabel: 'Citizen Report',
    reporterRole: input.reporterRole,
    photoDataUrl: input.photoDataUrl,
    statusHistory: [initialHistory],
    isDemoScenario: input.isDemoScenario,
    dataSource: input.isDemoScenario ? 'demo' : getActiveDataMode(),
    createdAt: now,
    updatedAt: now,
  };

  if (getActiveDataMode() === 'firebase' && db && !input.isDemoScenario) {
    await setDoc(doc(db, 'incidentReports', id), stripUndefined(report as unknown as Record<string, unknown>));
    return report;
  }

  const state = readLocalState();
  writeLocalState({ ...state, incidents: [report, ...state.incidents] });
  return report;
}

export interface UpdateIncidentReviewInput {
  incidentId: string;
  status: IncidentStatus;
  actorRole: UserRole;
  actorApprovalStatus?: ApprovalStatus;
  actorLabel?: string;
  note?: string;
  assignedDepartment?: MunicipalDepartment;
  verificationStatus?: 'unverified' | 'verified';
}

export async function updateIncidentReview(
  input: UpdateIncidentReviewInput
): Promise<IncidentReport> {
  if (!isAuthorizedOfficer(input.actorRole, input.actorApprovalStatus ?? 'approved')) {
    throw new Error('Only approved municipal officers or administrators can update report status or assign departments.');
  }
  if (input.actorRole === 'municipal' && input.actorApprovalStatus !== 'approved') {
    throw new Error('Your municipal officer account is pending administrator approval and cannot perform reviews.');
  }

  const now = new Date().toISOString();
  const historyEntry: StatusHistoryEntry = {
    status: input.status,
    timestamp: now,
    note: input.note?.trim() || undefined,
    department: input.assignedDepartment,
    updatedByLabel: input.actorLabel || 'Municipal Officer',
    updatedByRole: 'municipal',
  };

  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    return runTransaction(firestore, async (tx) => {
      const ref = doc(firestore, 'incidentReports', input.incidentId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Report not found.');
      const current = normalizeIncident({ ...(snap.data() as IncidentReport), id: snap.id });
      const nextVerification =
        input.verificationStatus ?? (input.status !== 'pending_review' ? 'verified' : current.verificationStatus);
      const updated: IncidentReport = {
        ...current,
        status: input.status,
        verificationStatus: nextVerification,
        assignedDepartment: input.assignedDepartment ?? current.assignedDepartment,
        reviewNote: input.status !== 'resolved' && input.note?.trim() ? input.note.trim() : current.reviewNote,
        resolutionNote: input.status === 'resolved' && input.note?.trim() ? input.note.trim() : current.resolutionNote,
        statusHistory: [...current.statusHistory, historyEntry],
        updatedAt: now,
      };
      tx.update(ref, {
        status: updated.status,
        verificationStatus: updated.verificationStatus,
        assignedDepartment: updated.assignedDepartment ?? null,
        reviewNote: updated.reviewNote ?? null,
        resolutionNote: updated.resolutionNote ?? null,
        statusHistory: updated.statusHistory,
        updatedAt: now,
      });
      return updated;
    });
  }

  const state = readLocalState();
  const idx = state.incidents.findIndex((i) => i.id === input.incidentId);
  if (idx === -1) throw new Error('Report not found.');
  const current = normalizeIncident(state.incidents[idx]);
  const nextVerification =
    input.verificationStatus ?? (input.status !== 'pending_review' ? 'verified' : current.verificationStatus);
  const updated: IncidentReport = {
    ...current,
    status: input.status,
    verificationStatus: nextVerification,
    assignedDepartment: input.assignedDepartment ?? current.assignedDepartment,
    reviewNote: input.status !== 'resolved' && input.note?.trim() ? input.note.trim() : current.reviewNote,
    resolutionNote: input.status === 'resolved' && input.note?.trim() ? input.note.trim() : current.resolutionNote,
    statusHistory: [...current.statusHistory, historyEntry],
    updatedAt: now,
  };
  const nextIncidents = [...state.incidents];
  nextIncidents[idx] = updated;
  writeLocalState({ ...state, incidents: nextIncidents });
  return updated;
}

export async function updateIncidentStatus(
  incidentId: string,
  status: IncidentStatus,
  resolutionNote?: string
): Promise<void> {
  await updateIncidentReview({
    incidentId,
    status,
    actorRole: 'municipal',
    note: resolutionNote,
  });
}

export function removeDemoScenarioReports(): void {
  const state = readLocalState();
  writeLocalState({
    ...state,
    incidents: state.incidents.filter((i) => !i.isDemoScenario),
  });
}

// ---------------------------------------------------------------------------
// Municipal Officer Approval Requests (Admin-only approval enforcement)
// ---------------------------------------------------------------------------

export async function submitOfficerApprovalRequest(input: {
  uid: string;
  name: string;
  email: string;
  organization: string;
  employeeId: string;
  department: MunicipalDepartment;
}): Promise<OfficerApprovalRequest> {
  const now = new Date().toISOString();
  const req: OfficerApprovalRequest = {
    uid: input.uid,
    name: input.name.trim(),
    email: input.email.trim(),
    organization: input.organization.trim() || 'Municipal Office',
    employeeId: input.employeeId.trim(),
    department: input.department,
    status: 'pending',
    requestedAt: now,
    dataSource: getActiveDataMode(),
  };

  if (getActiveDataMode() === 'firebase' && db) {
    await setDoc(doc(db, 'officerApprovalRequests', input.uid), req);
    return req;
  }

  const state = readLocalState();
  const filtered = state.approvalRequests.filter((r) => r.uid !== input.uid);
  writeLocalState({ ...state, approvalRequests: [req, ...filtered] });
  return req;
}

export async function reviewOfficerApprovalRequest(input: {
  requestUid: string;
  decision: 'approved' | 'rejected';
  adminActor: UserProfile;
  note?: string;
}): Promise<OfficerApprovalRequest> {
  if (input.adminActor.role !== 'admin' || input.adminActor.approvalStatus !== 'approved') {
    throw new Error('Unauthorized: Only an authorized administrator can approve or reject officer requests.');
  }

  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const firestore = db;
    return runTransaction(firestore, async (tx) => {
      const reqRef = doc(firestore, 'officerApprovalRequests', input.requestUid);
      const userRef = doc(firestore, 'users', input.requestUid);
      const officerRef = doc(firestore, 'officers', input.requestUid);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Approval request not found.');
      const current = reqSnap.data() as OfficerApprovalRequest;
      const updated: OfficerApprovalRequest = {
        ...current,
        status: input.decision,
        note: input.note?.trim() || undefined,
        reviewedAt: now,
        reviewedBy: input.adminActor.uid,
      };
      tx.update(reqRef, {
        status: updated.status,
        note: updated.note ?? null,
        reviewedAt: now,
        reviewedBy: input.adminActor.uid,
      });
      tx.update(userRef, {
        approvalStatus: input.decision,
        active: input.decision === 'approved',
        approvalNote: updated.note ?? null,
        reviewedAt: now,
        reviewedBy: input.adminActor.uid,
      });
      if (input.decision === 'approved') {
        tx.set(
          officerRef,
          {
            uid: current.uid,
            name: current.name,
            email: current.email,
            organization: current.organization,
            employeeId: current.employeeId,
            department: current.department,
            permissions: {
              reviewComplaints: true,
              manageGovParking: true,
              viewRevenue: true,
              viewHeatmaps: true,
            },
            active: true,
            mustChangePassword: false,
            createdAt: current.requestedAt,
            updatedAt: now,
            createdBy: input.adminActor.uid,
            dataSource: 'firebase',
          },
          { merge: true }
        );
      }
      return updated;
    });
  }

  const state = readLocalState();
  const idx = state.approvalRequests.findIndex((r) => r.uid === input.requestUid);
  if (idx === -1) throw new Error('Approval request not found.');
  const current = state.approvalRequests[idx];
  const updated: OfficerApprovalRequest = {
    ...current,
    status: input.decision,
    note: input.note?.trim() || undefined,
    reviewedAt: now,
    reviewedBy: input.adminActor.uid,
  };
  const nextReqs = [...state.approvalRequests];
  nextReqs[idx] = updated;

  // Activate an officer record when approved by admin so permissions & dashboard access unlock.
  let nextOfficers = [...state.officers];
  if (input.decision === 'approved') {
    const existingIdx = nextOfficers.findIndex((o) => o.uid === current.uid);
    const activeOfficer: OfficerAccount = {
      uid: current.uid,
      name: current.name,
      email: current.email,
      organization: current.organization,
      employeeId: current.employeeId,
      department: current.department,
      permissions:
        existingIdx !== -1
          ? nextOfficers[existingIdx].permissions
          : {
              reviewComplaints: true,
              manageGovParking: true,
              viewRevenue: true,
              viewHeatmaps: true,
            },
      active: true,
      mustChangePassword: false,
      createdAt: current.requestedAt,
      updatedAt: now,
      createdBy: input.adminActor.uid,
      dataSource: 'demo',
    };
    if (existingIdx !== -1) nextOfficers[existingIdx] = activeOfficer;
    else nextOfficers = [activeOfficer, ...nextOfficers];
  } else {
    nextOfficers = nextOfficers.map((o) =>
      o.uid === current.uid ? { ...o, active: false, updatedAt: now } : o
    );
  }

  writeLocalState({ ...state, approvalRequests: nextReqs, officers: nextOfficers });
  return updated;
}

// ---------------------------------------------------------------------------
// Admin-only Municipal Officer Account Management
// ---------------------------------------------------------------------------

function assertAdminActor(actor: UserProfile) {
  if (actor.role !== 'admin' || actor.approvalStatus !== 'approved') {
    throw new Error('Unauthorized: Only the verified administrator can manage officer accounts.');
  }
}

export async function createOfficerAccount(input: {
  name: string;
  email: string;
  organization: string;
  employeeId: string;
  department: MunicipalDepartment;
  permissions: OfficerPermissions;
  temporaryPassword: string;
  adminActor: UserProfile;
}): Promise<OfficerAccount> {
  assertAdminActor(input.adminActor);
  if (!input.temporaryPassword || input.temporaryPassword.length < 8) {
    throw new Error('Temporary password must be at least 8 characters.');
  }
  const email = input.email.trim().toLowerCase();
  const now = new Date().toISOString();
  const uid = `off-${Date.now()}-${Math.floor(Math.random() * 900)}`;

  if (getActiveDataMode() === 'firebase' && db) {
    // Call Cloud Function (adminCreateOfficer) in production Firebase mode
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const fn = httpsCallable(getFunctions(), 'adminCreateOfficer');
    const res = await fn({
      name: input.name.trim(),
      email,
      organization: input.organization.trim(),
      employeeId: input.employeeId.trim(),
      department: input.department,
      permissions: input.permissions,
      temporaryPassword: input.temporaryPassword,
    });
    return res.data as OfficerAccount;
  }

  const state = readLocalState();
  if (state.officers.some((o) => o.email.toLowerCase() === email)) {
    throw new Error('An officer account with this email already exists.');
  }
  const officer: OfficerAccount = {
    uid,
    name: input.name.trim(),
    email,
    organization: input.organization.trim() || 'Municipal Office',
    employeeId: input.employeeId.trim(),
    department: input.department,
    permissions: input.permissions,
    active: true,
    mustChangePassword: true,
    tempPasswordHint: 'Temporary password issued (change required on first login)',
    createdAt: now,
    updatedAt: now,
    createdBy: input.adminActor.uid,
    dataSource: 'demo',
  };
  writeLocalState({ ...state, officers: [officer, ...state.officers] });
  return officer;
}

export async function updateOfficerAccount(input: {
  uid: string;
  permissions?: OfficerPermissions;
  active?: boolean;
  department?: MunicipalDepartment;
  organization?: string;
  adminActor: UserProfile;
}): Promise<OfficerAccount> {
  assertAdminActor(input.adminActor);
  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const fn = httpsCallable(getFunctions(), 'adminUpdateOfficer');
    await fn({
      uid: input.uid,
      permissions: input.permissions,
      active: input.active,
      department: input.department,
      organization: input.organization,
    });
    const state = readLocalState();
    const existing = state.officers.find((o) => o.uid === input.uid);
    return {
      ...(existing as OfficerAccount),
      ...(input.permissions ? { permissions: input.permissions } : {}),
      ...(typeof input.active === 'boolean' ? { active: input.active } : {}),
      updatedAt: now,
    };
  }

  const state = readLocalState();
  const idx = state.officers.findIndex((o) => o.uid === input.uid);
  if (idx === -1) throw new Error('Officer account not found.');
  const updated: OfficerAccount = {
    ...state.officers[idx],
    ...(input.permissions ? { permissions: input.permissions } : {}),
    ...(typeof input.active === 'boolean' ? { active: input.active } : {}),
    ...(input.department ? { department: input.department } : {}),
    ...(input.organization ? { organization: input.organization } : {}),
    updatedAt: now,
  };
  const next = [...state.officers];
  next[idx] = updated;
  writeLocalState({ ...state, officers: next });
  return updated;
}

export async function resetOfficerPassword(input: {
  uid: string;
  temporaryPassword: string;
  adminActor: UserProfile;
}): Promise<void> {
  assertAdminActor(input.adminActor);
  if (!input.temporaryPassword || input.temporaryPassword.length < 8) {
    throw new Error('New temporary password must be at least 8 characters.');
  }
  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const { getFunctions, httpsCallable } = await import('firebase/functions');
    const fn = httpsCallable(getFunctions(), 'adminResetOfficerPassword');
    await fn({ uid: input.uid, temporaryPassword: input.temporaryPassword });
    return;
  }

  const state = readLocalState();
  const idx = state.officers.findIndex((o) => o.uid === input.uid);
  if (idx === -1) throw new Error('Officer account not found.');
  const next = [...state.officers];
  next[idx] = {
    ...next[idx],
    mustChangePassword: true,
    tempPasswordHint: 'Password reset by admin (change required on next login)',
    updatedAt: now,
  };
  writeLocalState({ ...state, officers: next });
}

export async function completeOfficerPasswordChange(input: {
  uid: string;
  newPassword: string;
}): Promise<void> {
  if (!input.newPassword || input.newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters.');
  }
  const now = new Date().toISOString();

  if (getActiveDataMode() === 'firebase' && db) {
    const { updatePassword } = await import('firebase/auth');
    const { auth: fbAuth } = await import('./firebase');
    if (fbAuth?.currentUser) {
      await updatePassword(fbAuth.currentUser, input.newPassword);
    }
    await updateDoc(doc(db, 'officers', input.uid), {
      mustChangePassword: false,
      passwordLastChangedAt: now,
      updatedAt: now,
    });
    return;
  }

  const state = readLocalState();
  const idx = state.officers.findIndex((o) => o.uid === input.uid);
  if (idx === -1) throw new Error('Officer account not found.');
  const next = [...state.officers];
  next[idx] = {
    ...next[idx],
    mustChangePassword: false,
    tempPasswordHint: undefined,
    passwordLastChangedAt: now,
    updatedAt: now,
  };
  writeLocalState({ ...state, officers: next });
}

export function findDemoOfficerByEmail(email: string): OfficerAccount | null {
  const clean = email.trim().toLowerCase();
  const state = readLocalState();
  return state.officers.find((o) => o.email.toLowerCase() === clean) ?? null;
}

export function findDemoApprovalRequestByEmail(email: string): OfficerApprovalRequest | null {
  const clean = email.trim().toLowerCase();
  const state = readLocalState();
  return state.approvalRequests.find((r) => r.email.toLowerCase() === clean) ?? null;
}
