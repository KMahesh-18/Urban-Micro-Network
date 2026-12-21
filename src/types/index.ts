export type UserRole = 'driver' | 'host' | 'municipal' | 'admin';

export type ApprovalStatus = 'approved' | 'pending' | 'rejected';

export type ParkingOwnershipType = 'private' | 'government';

export type VehicleType = 'two_wheeler' | 'four_wheeler';

export type TrafficVehicleFilter = 'all' | 'two_wheeler' | 'four_wheeler' | 'heavy';

export type ParkingStatus = 'open' | 'closed' | 'maintenance';

export type AvailabilityLevel = 'available' | 'nearly_full' | 'full' | 'closed';

export type BookingStatus = 'confirmed' | 'active' | 'completed' | 'cancelled' | 'expired';

export type PaymentStatus = 'pending_cash' | 'paid';

export type IncidentCategory =
  | 'waste_dumping'
  | 'stormwater_drain'
  | 'waterlogging'
  | 'traffic_obstruction'
  | 'unauthorized_parking'
  | 'other'
  | 'parking_obstruction'
  | 'facility_unavailable'
  | 'incorrect_information';

export type CivicPrimaryCategory =
  | 'waste_dumping'
  | 'stormwater_drain'
  | 'waterlogging'
  | 'traffic_obstruction'
  | 'unauthorized_parking'
  | 'other';

export type IncidentStatus =
  | 'pending_review'
  | 'under_review'
  | 'assigned'
  | 'resolved';

export type IncidentSeverity = 'low' | 'medium' | 'high';

export type MunicipalDepartment =
  | 'Drainage Department'
  | 'Waste Management'
  | 'Traffic & Mobility'
  | 'Parking Enforcement'
  | 'Road Maintenance'
  | 'General Civic Cell';

export type DataSourceMode = 'demo' | 'firebase';

export interface StatusHistoryEntry {
  status: IncidentStatus;
  timestamp: string;
  note?: string;
  department?: MunicipalDepartment;
  updatedByLabel: string;
  updatedByRole: 'citizen' | 'driver' | 'host' | 'municipal' | 'admin';
}

export interface OfficerPermissions {
  reviewComplaints: boolean;
  manageGovParking: boolean;
  viewRevenue: boolean;
  viewHeatmaps: boolean;
}

export interface OfficerAccount {
  uid: string;
  name: string;
  email: string;
  organization: string;
  employeeId: string;
  department: MunicipalDepartment;
  permissions: OfficerPermissions;
  active: boolean;
  mustChangePassword: boolean;
  tempPasswordHint?: string; // Non-secret marker (e.g., "Issued via reset link" or demo-only temp flag)
  passwordLastChangedAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  dataSource: DataSourceMode;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  active?: boolean;
  mustChangePassword?: boolean;
  permissions?: OfficerPermissions;
  phone?: string;
  organization?: string;
  employeeId?: string;
  department?: MunicipalDepartment;
  approvalNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export interface OfficerApprovalRequest {
  uid: string;
  name: string;
  email: string;
  organization: string;
  employeeId: string;
  department: MunicipalDepartment;
  status: ApprovalStatus;
  note?: string;
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  dataSource: DataSourceMode;
}

export interface ParkingSpot {
  id: string;
  hostId: string;
  hostName: string;
  ownershipType: ParkingOwnershipType;
  managingAuthority?: string;
  name: string;
  address: string;
  zoneId: string;
  zoneName: string;
  lat: number;
  lng: number;
  capacityTwoWheeler: number;
  occupiedTwoWheeler: number;
  reservedTwoWheeler: number;
  capacityFourWheeler: number;
  occupiedFourWheeler: number;
  reservedFourWheeler: number;
  priceTwoWheeler: number; // INR per hour
  priceFourWheeler: number; // INR per hour
  openTime: string; // HH:mm
  closeTime: string; // HH:mm
  status: ParkingStatus;
  verified: boolean;
  amenities: string[];
  surfaceType: 'covered' | 'open' | 'basement' | 'multi_level';
  dataSource: DataSourceMode;
  createdAt: string;
  updatedAt: string;
}

export interface Booking {
  id: string;
  bookingCode: string; // e.g., UMP-8492-A
  qrPayload: string; // opaque non-PII JSON token
  spotId: string;
  spotName: string;
  zoneId: string;
  zoneName: string;
  driverId: string;
  driverLabel: string; // display label for host (non-sensitive)
  hostId: string;
  ownershipType?: ParkingOwnershipType;
  vehicleType: VehicleType;
  vehicleNumber: string;
  bookingDate: string; // YYYY-MM-DD
  entryTime: string; // HH:mm planned
  durationHours: number;
  hourlyRate: number;
  estimatedAmount: number;
  finalAmount?: number;
  status: BookingStatus;
  paymentMethod: 'cash_on_site';
  paymentStatus: PaymentStatus;
  paidAt?: string; // Timestamp when cash payment was confirmed
  checkedInAt?: string;
  checkedOutAt?: string;
  verifiedBy?: string;
  verificationMethod?: 'qr' | 'manual_code';
  dataSource: DataSourceMode;
  createdAt: string;
  updatedAt: string;
}

export interface OccupancyHistoryEntry {
  id: string;
  spotId: string;
  zoneId: string;
  timestamp: string; // ISO
  dayOfWeek: number; // 0=Sun..6=Sat
  hour: number; // 0..23
  vehicleType: VehicleType | 'all';
  occupancyPct: number; // 0..100
  occupiedCount: number;
  capacity: number;
  bookingCount: number;
  dataSource: DataSourceMode;
}

export interface IncidentReport {
  id: string;
  reportCode: string; // e.g., CIV-4821-K
  title: string;
  category: IncidentCategory;
  severity: IncidentSeverity;
  status: IncidentStatus;
  verificationStatus: 'unverified' | 'verified';
  description: string;
  lat: number;
  lng: number;
  zoneId: string;
  zoneName: string;
  spotId?: string;
  spotName?: string;
  address: string;
  reporterId?: string;
  reporterLabel: string; // Non-PII public label
  reporterRole: 'citizen' | 'driver' | 'host' | 'municipal';
  photoDataUrl?: string;
  assignedDepartment?: MunicipalDepartment;
  reviewNote?: string;
  resolutionNote?: string;
  statusHistory: StatusHistoryEntry[];
  isDemoScenario?: boolean;
  dataSource: DataSourceMode;
  createdAt: string;
  updatedAt: string;
}

export interface TrafficCountPoint {
  id: string;
  corridorName: string;
  zoneId: string;
  lat: number;
  lng: number;
  hourlyCounts: Record<
    number,
    {
      two_wheeler: number;
      four_wheeler: number;
      heavy: number;
    }
  >;
  dataSource: 'simulated_demo';
}

export interface ZoneDefinition {
  id: string;
  name: string;
  code: string;
  ward: string;
  description: string;
  center: [number, number];
  polygon: [number, number][]; // [lat, lng]
  targetCapacityBenchmark: number;
}

export interface GovernmentLandParcel {
  id: string;
  name: string;
  parcelCode: string;
  landUse: string;
  areaSqm: number;
  authority: string;
  status: 'verified_public' | 'buffer_monitored';
  polygon: [number, number][];
}

export interface ForecastResult {
  spotId?: string;
  zoneId?: string;
  targetHour: number;
  dayOfWeek: number;
  vehicleType: VehicleType | 'all';
  insufficientData: boolean;
  observationsUsed: number;
  predictedOccupancyPct: number;
  currentOccupancyPct: number;
  demandLevel: 'low' | 'medium' | 'high';
  peakHours: number[];
  confidenceNote: string;
  explanation: string;
  hourlySeries: {
    hourLabel: string;
    hour: number;
    historicalAvg: number | null;
    predicted: number | null;
    observations: number;
  }[];
}

export interface SmartRecommendation {
  spot: ParkingSpot;
  distanceMeters: number;
  availableSlots: number;
  hourlyPrice: number;
  predictedOccupancyPct: number | null;
  score: number; // 0..100
  breakdown: {
    distanceScore: number;
    capacityScore: number;
    priceScore: number;
    forecastScore: number;
  };
  reason: string;
}

export interface PlanningRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'info';
  title: string;
  zoneId: string;
  zoneName: string;
  supportingStats: string;
  reason: string;
  suggestedAction: string;
  dataSourceLabel: string;
}

export interface ReportPriorityAssessment {
  level: 'critical' | 'high' | 'medium' | 'low';
  score: number;
  nearbyVehicleCount: number;
  trafficBand: 'low' | 'medium' | 'high';
  explanation: string;
}

export interface NotificationToast {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}
