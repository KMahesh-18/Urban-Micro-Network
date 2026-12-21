import type {
  AvailabilityLevel,
  CivicPrimaryCategory,
  IncidentCategory,
  IncidentStatus,
  MunicipalDepartment,
  ParkingSpot,
  VehicleType,
} from '../types';

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) {
    return `${Math.round(meters)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function formatTime12(hour: number): string {
  const h = ((hour % 24) + 24) % 24;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const display = h % 12 === 0 ? 12 : h % 12;
  return `${display}:00 ${suffix}`;
}

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function formatDateTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getSpotCounts(spot: ParkingSpot, vehicleType?: VehicleType | 'all') {
  if (vehicleType === 'two_wheeler') {
    const capacity = spot.capacityTwoWheeler;
    const occupied = spot.occupiedTwoWheeler;
    const reserved = spot.reservedTwoWheeler;
    const available = Math.max(0, capacity - occupied - reserved);
    const utilizationPct = capacity > 0 ? Math.round(((occupied + reserved) / capacity) * 100) : 0;
    const physicalPct = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
    return { capacity, occupied, reserved, available, utilizationPct, physicalPct };
  }
  if (vehicleType === 'four_wheeler') {
    const capacity = spot.capacityFourWheeler;
    const occupied = spot.occupiedFourWheeler;
    const reserved = spot.reservedFourWheeler;
    const available = Math.max(0, capacity - occupied - reserved);
    const utilizationPct = capacity > 0 ? Math.round(((occupied + reserved) / capacity) * 100) : 0;
    const physicalPct = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
    return { capacity, occupied, reserved, available, utilizationPct, physicalPct };
  }
  const capacity = spot.capacityTwoWheeler + spot.capacityFourWheeler;
  const occupied = spot.occupiedTwoWheeler + spot.occupiedFourWheeler;
  const reserved = spot.reservedTwoWheeler + spot.reservedFourWheeler;
  const available = Math.max(0, capacity - occupied - reserved);
  const utilizationPct = capacity > 0 ? Math.round(((occupied + reserved) / capacity) * 100) : 0;
  const physicalPct = capacity > 0 ? Math.round((occupied / capacity) * 100) : 0;
  return { capacity, occupied, reserved, available, utilizationPct, physicalPct };
}

export function getAvailabilityLevel(
  spot: ParkingSpot,
  vehicleType?: VehicleType | 'all'
): AvailabilityLevel {
  if (spot.status !== 'open') return 'closed';
  const { capacity, available, utilizationPct } = getSpotCounts(spot, vehicleType);
  if (capacity === 0 || available <= 0) return 'full';
  if (utilizationPct >= 75) return 'nearly_full';
  return 'available';
}

export const AVAILABILITY_META: Record<
  AvailabilityLevel,
  { label: string; color: string; bg: string; text: string; border: string }
> = {
  available: {
    label: 'Available',
    color: '#16a34a',
    bg: 'bg-emerald-50 dark:bg-emerald-950/50',
    text: 'text-emerald-700 dark:text-emerald-300',
    border: 'border-emerald-200 dark:border-emerald-800',
  },
  nearly_full: {
    label: 'Nearly Full',
    color: '#ea580c',
    bg: 'bg-orange-50 dark:bg-orange-950/50',
    text: 'text-orange-700 dark:text-orange-300',
    border: 'border-orange-200 dark:border-orange-800',
  },
  full: {
    label: 'Full',
    color: '#dc2626',
    bg: 'bg-red-50 dark:bg-red-950/50',
    text: 'text-red-700 dark:text-red-300',
    border: 'border-red-200 dark:border-red-800',
  },
  closed: {
    label: 'Closed / Unavailable',
    color: '#64748b',
    bg: 'bg-slate-100 dark:bg-slate-800',
    text: 'text-slate-600 dark:text-slate-300',
    border: 'border-slate-300 dark:border-slate-700',
  },
};

export const VEHICLE_LABELS: Record<VehicleType, string> = {
  two_wheeler: 'Two-Wheeler',
  four_wheeler: 'Four-Wheeler',
};

export const CIVIC_PRIMARY_CATEGORIES: CivicPrimaryCategory[] = [
  'waste_dumping',
  'stormwater_drain',
  'waterlogging',
  'traffic_obstruction',
  'unauthorized_parking',
  'other',
];

export const INCIDENT_CATEGORY_LABELS: Record<IncidentCategory, string> = {
  waste_dumping: 'Waste Accumulation & Illegal Dumping',
  stormwater_drain: 'Blocked or Damaged Stormwater Drain',
  waterlogging: 'Road Waterlogging',
  traffic_obstruction: 'Traffic Obstruction',
  unauthorized_parking: 'Unauthorized Parking',
  other: 'Other Civic Issues',
  // Legacy support
  parking_obstruction: 'Parking Obstruction',
  facility_unavailable: 'Facility Unavailable',
  incorrect_information: 'Incorrect Information',
};

export const INCIDENT_CATEGORY_SHORT: Record<IncidentCategory, string> = {
  waste_dumping: 'Waste / Dumping',
  stormwater_drain: 'Stormwater Drain',
  waterlogging: 'Waterlogging',
  traffic_obstruction: 'Traffic Obstruction',
  unauthorized_parking: 'Unauthorized Parking',
  other: 'Other Civic',
  parking_obstruction: 'Parking Obstruction',
  facility_unavailable: 'Facility Unavailable',
  incorrect_information: 'Incorrect Info',
};

export const INCIDENT_CATEGORY_GROUP: Record<
  IncidentCategory,
  'waste' | 'drainage' | 'civic'
> = {
  waste_dumping: 'waste',
  stormwater_drain: 'drainage',
  waterlogging: 'drainage',
  traffic_obstruction: 'civic',
  unauthorized_parking: 'civic',
  other: 'civic',
  parking_obstruction: 'civic',
  facility_unavailable: 'civic',
  incorrect_information: 'civic',
};

export const INCIDENT_GROUP_STYLE: Record<
  'waste' | 'drainage' | 'civic',
  { color: string; symbol: string; label: string }
> = {
  waste: { color: '#9333ea', symbol: 'W', label: 'Waste Report' },
  drainage: { color: '#0284c7', symbol: 'D', label: 'Drainage / Waterlogging' },
  civic: { color: '#dc2626', symbol: '!', label: 'Traffic / Parking / Other' },
};

export const MUNICIPAL_DEPARTMENTS: MunicipalDepartment[] = [
  'Drainage Department',
  'Waste Management',
  'Traffic & Mobility',
  'Parking Enforcement',
  'Road Maintenance',
  'General Civic Cell',
];

export const DEFAULT_DEPARTMENT_FOR_CATEGORY: Record<IncidentCategory, MunicipalDepartment> = {
  waste_dumping: 'Waste Management',
  stormwater_drain: 'Drainage Department',
  waterlogging: 'Drainage Department',
  traffic_obstruction: 'Traffic & Mobility',
  unauthorized_parking: 'Parking Enforcement',
  other: 'General Civic Cell',
  parking_obstruction: 'Parking Enforcement',
  facility_unavailable: 'Parking Enforcement',
  incorrect_information: 'General Civic Cell',
};

export const INCIDENT_STATUS_ORDER: IncidentStatus[] = [
  'pending_review',
  'under_review',
  'assigned',
  'resolved',
];

export const INCIDENT_STATUS_META: Record<
  IncidentStatus,
  { label: string; badgeClass: string; stepIndex: number }
> = {
  pending_review: {
    label: 'Pending Review',
    badgeClass:
      'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800',
    stepIndex: 0,
  },
  under_review: {
    label: 'Under Review',
    badgeClass:
      'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800',
    stepIndex: 1,
  },
  assigned: {
    label: 'Assigned',
    badgeClass:
      'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800',
    stepIndex: 2,
  },
  resolved: {
    label: 'Resolved',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
    stepIndex: 3,
  },
};

export function normalizeIncidentStatus(raw?: string): IncidentStatus {
  if (raw === 'under_review' || raw === 'assigned' || raw === 'resolved') return raw;
  return 'pending_review';
}

export function generateBookingCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const letter = chars[Math.floor(Math.random() * chars.length)];
  return `UMP-${digits}-${letter}`;
}

export function generateReportCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const letter = chars[Math.floor(Math.random() * chars.length)];
  return `CIV-${digits}-${letter}`;
}

export function buildOpaqueQrPayload(bookingId: string, bookingCode: string, spotId: string): string {
  // Intentionally excludes driver name, email, phone, and vehicle plate from public QR payload
  return JSON.stringify({
    v: 1,
    t: 'ump_pass',
    bid: bookingId,
    code: bookingCode,
    sid: spotId,
  });
}

export function parseQrPayload(raw: string): { bookingId?: string; bookingCode?: string } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { t?: string; bid?: string; code?: string };
      if (parsed.t === 'ump_pass' && (parsed.bid || parsed.code)) {
        return { bookingId: parsed.bid, bookingCode: parsed.code };
      }
    } catch {
      return null;
    }
  }
  // Fallback: direct booking code text
  if (/^UMP-\d{4}-[A-Z]$/i.test(trimmed)) {
    return { bookingCode: trimmed.toUpperCase() };
  }
  return null;
}

export function computeFinalCharge(
  checkedInAtIso: string,
  hourlyRate: number,
  plannedDurationHours: number
): { billableHours: number; amount: number } {
  const elapsedMs = Math.max(0, Date.now() - new Date(checkedInAtIso).getTime());
  const elapsedHours = elapsedMs / 3600000;
  const effectiveHours = Math.max(1, Math.ceil(elapsedHours * 2) / 2);
  const billableHours = elapsedHours < 0.05 ? Math.max(1, plannedDurationHours) : effectiveHours;
  return {
    billableHours,
    amount: Math.round(billableHours * hourlyRate),
  };
}
