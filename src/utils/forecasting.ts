import type {
  ForecastResult,
  OccupancyHistoryEntry,
  ParkingSpot,
  VehicleType,
} from '../types';
import { formatTime12, getSpotCounts } from './formatters';

const MIN_OBSERVATIONS = 3;

export function calculateDemandForecast(params: {
  history: OccupancyHistoryEntry[];
  spots: ParkingSpot[];
  spotId?: string;
  zoneId?: string;
  vehicleType?: VehicleType | 'all';
  targetHour?: number;
  dayOfWeek?: number;
}): ForecastResult {
  const now = new Date();
  const targetHour = params.targetHour ?? (now.getHours() + 1) % 24;
  const dayOfWeek = params.dayOfWeek ?? now.getDay();
  const vehicleType = params.vehicleType ?? 'all';

  const relevantSpots = params.spots.filter((s) => {
    if (params.spotId && s.id !== params.spotId) return false;
    if (params.zoneId && s.zoneId !== params.zoneId) return false;
    return true;
  });

  // Current live utilization across filtered spots
  let liveCapacity = 0;
  let liveUsed = 0;
  for (const s of relevantSpots) {
    const counts = getSpotCounts(s, vehicleType);
    liveCapacity += counts.capacity;
    liveUsed += counts.occupied + counts.reserved;
  }
  const currentOccupancyPct =
    liveCapacity > 0 ? Math.round((liveUsed / liveCapacity) * 100) : 0;

  // Filter historical observations matching spot/zone & vehicle category
  const filteredHistory = params.history.filter((entry) => {
    if (params.spotId && entry.spotId !== params.spotId) return false;
    if (params.zoneId && entry.zoneId !== params.zoneId) return false;
    if (vehicleType !== 'all' && entry.vehicleType !== 'all' && entry.vehicleType !== vehicleType) {
      return false;
    }
    return true;
  });

  // Build hourly series for chart (6 AM to 11 PM)
  const hourlySeries = [];
  for (let h = 6; h <= 23; h++) {
    const sameHourAll = filteredHistory.filter((e) => e.hour === h);
    const sameHourDay = sameHourAll.filter((e) => e.dayOfWeek === dayOfWeek);

    const avgAll =
      sameHourAll.length > 0
        ? sameHourAll.reduce((acc, e) => acc + e.occupancyPct, 0) / sameHourAll.length
        : null;
    const avgDay =
      sameHourDay.length > 0
        ? sameHourDay.reduce((acc, e) => acc + e.occupancyPct, 0) / sameHourDay.length
        : null;

    let predicted: number | null = null;
    if (avgAll !== null) {
      const baseHist = avgDay !== null ? avgDay * 0.68 + avgAll * 0.32 : avgAll;
      // Blend live momentum lightly for near-term hours
      const distanceFromNow = Math.abs(h - now.getHours());
      const liveWeight = distanceFromNow <= 2 ? 0.25 : 0.1;
      predicted = Math.round(
        Math.min(100, Math.max(0, baseHist * (1 - liveWeight) + currentOccupancyPct * liveWeight))
      );
    }

    hourlySeries.push({
      hour: h,
      hourLabel: formatTime12(h).replace(':00 ', ' '),
      historicalAvg: avgAll !== null ? Math.round(avgAll) : null,
      predicted,
      observations: sameHourAll.length,
    });
  }

  // Target-hour specific observations
  const targetSameHour = filteredHistory.filter((e) => e.hour === targetHour);
  const targetSameDayHour = targetSameHour.filter((e) => e.dayOfWeek === dayOfWeek);
  const observationsUsed = filteredHistory.length;

  if (observationsUsed < MIN_OBSERVATIONS || targetSameHour.length === 0) {
    return {
      spotId: params.spotId,
      zoneId: params.zoneId,
      targetHour,
      dayOfWeek,
      vehicleType,
      insufficientData: true,
      observationsUsed,
      predictedOccupancyPct: currentOccupancyPct,
      currentOccupancyPct,
      demandLevel:
        currentOccupancyPct >= 75 ? 'high' : currentOccupancyPct >= 45 ? 'medium' : 'low',
      peakHours: [],
      confidenceNote: 'Insufficient historical observations',
      explanation: `Only ${observationsUsed} historical observation(s) match this selection (${targetSameHour.length} for ${formatTime12(targetHour)}). At least ${MIN_OBSERVATIONS} observations including same-hour records are needed before estimating demand.`,
      hourlySeries,
    };
  }

  const avgSameDayHour =
    targetSameDayHour.length > 0
      ? targetSameDayHour.reduce((sum, e) => sum + e.occupancyPct, 0) / targetSameDayHour.length
      : null;
  const avgSameHourAll =
    targetSameHour.reduce((sum, e) => sum + e.occupancyPct, 0) / targetSameHour.length;

  // Transparent weighted statistical forecast:
  // 55% same day-of-week & hour (falls back to all-day same hour),
  // 25% overall same-hour historical mean,
  // 20% current live occupancy + reservation momentum.
  const weighted =
    avgSameDayHour !== null
      ? avgSameDayHour * 0.55 + avgSameHourAll * 0.25 + currentOccupancyPct * 0.2
      : avgSameHourAll * 0.78 + currentOccupancyPct * 0.22;

  const predictedOccupancyPct = Math.round(Math.min(100, Math.max(0, weighted)));
  const demandLevel: 'low' | 'medium' | 'high' =
    predictedOccupancyPct >= 75 ? 'high' : predictedOccupancyPct >= 45 ? 'medium' : 'low';

  const peakHours = [...hourlySeries]
    .filter((item) => item.predicted !== null)
    .sort((a, b) => (b.predicted ?? 0) - (a.predicted ?? 0))
    .slice(0, 3)
    .map((item) => item.hour)
    .sort((a, b) => a - b);

  const confidenceNote =
    observationsUsed >= 60
      ? 'Higher statistical support'
      : observationsUsed >= 15
      ? 'Moderate statistical support'
      : 'Limited historical sample';

  const explanation =
    avgSameDayHour !== null
      ? `Estimate for ${formatTime12(targetHour)} blends 55% same-weekday/hour avg (${Math.round(avgSameDayHour)}%), 25% all-day same-hour avg (${Math.round(avgSameHourAll)}%), and 20% live occupancy (${currentOccupancyPct}%).`
      : `Estimate for ${formatTime12(targetHour)} blends 78% same-hour historical avg (${Math.round(avgSameHourAll)}%) and 22% live occupancy (${currentOccupancyPct}%).`;

  return {
    spotId: params.spotId,
    zoneId: params.zoneId,
    targetHour,
    dayOfWeek,
    vehicleType,
    insufficientData: false,
    observationsUsed,
    predictedOccupancyPct,
    currentOccupancyPct,
    demandLevel,
    peakHours,
    confidenceNote,
    explanation,
    hourlySeries,
  };
}
