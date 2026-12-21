import { MUNICIPAL_ZONES } from '../data/geoZones';
import {
  SIMULATED_TRAFFIC_POINTS,
  classifyTrafficBand,
  getTrafficVehicleCount,
} from '../data/trafficSimData';
import type {
  IncidentReport,
  OccupancyHistoryEntry,
  ParkingSpot,
  PlanningRecommendation,
  ReportPriorityAssessment,
  SmartRecommendation,
  TrafficVehicleFilter,
  VehicleType,
} from '../types';
import { INCIDENT_CATEGORY_SHORT, formatDistance, getSpotCounts } from './formatters';
import { calculateDemandForecast } from './forecasting';
import { haversineMeters } from './geo';

/**
 * Transparent weighted scoring algorithm (non-AI) for ranking parking locations.
 * Weights: Distance 30% | Available Capacity 25% | Hourly Price 20% | Expected Availability 25%
 */
export function rankParkingSpots(params: {
  spots: ParkingSpot[];
  history: OccupancyHistoryEntry[];
  destination: { lat: number; lng: number };
  vehicleType: VehicleType;
  maxDistanceMeters?: number;
  maxPrice?: number;
  onlyAvailable?: boolean;
}): SmartRecommendation[] {
  const candidates = params.spots
    .filter((spot) => spot.status === 'open')
    .map((spot) => {
      const counts = getSpotCounts(spot, params.vehicleType);
      const distanceMeters = haversineMeters(
        params.destination.lat,
        params.destination.lng,
        spot.lat,
        spot.lng
      );
      const hourlyPrice =
        params.vehicleType === 'two_wheeler' ? spot.priceTwoWheeler : spot.priceFourWheeler;
      return { spot, counts, distanceMeters, hourlyPrice };
    })
    .filter((c) => c.counts.capacity > 0)
    .filter((c) => !params.maxDistanceMeters || c.distanceMeters <= params.maxDistanceMeters)
    .filter((c) => !params.maxPrice || c.hourlyPrice <= params.maxPrice)
    .filter((c) => !params.onlyAvailable || c.counts.available > 0);

  if (candidates.length === 0) return [];

  const maxPriceSeen = Math.max(...candidates.map((c) => c.hourlyPrice), 1);
  const minPriceSeen = Math.min(...candidates.map((c) => c.hourlyPrice), 0);
  const maxDistSeen = Math.max(...candidates.map((c) => c.distanceMeters), 500);

  const ranked: SmartRecommendation[] = candidates.map((c) => {
    const forecast = calculateDemandForecast({
      history: params.history,
      spots: [c.spot],
      spotId: c.spot.id,
      vehicleType: params.vehicleType,
    });

    const distanceScore = Math.max(0, 100 - (c.distanceMeters / Math.max(maxDistSeen, 2000)) * 100);
    const capacityScore =
      c.counts.available === 0
        ? 0
        : Math.min(100, 35 + (c.counts.available / Math.max(c.counts.capacity, 1)) * 65);
    const priceRange = Math.max(maxPriceSeen - minPriceSeen, 10);
    const priceScore = Math.max(0, 100 - ((c.hourlyPrice - minPriceSeen) / priceRange) * 75);
    const expectedOcc = forecast.insufficientData
      ? c.counts.utilizationPct
      : forecast.predictedOccupancyPct;
    const forecastScore = Math.max(0, 100 - expectedOcc);

    // Weighted total score (0..100)
    const rawScore =
      distanceScore * 0.3 + capacityScore * 0.25 + priceScore * 0.2 + forecastScore * 0.25;
    const score = c.counts.available === 0 ? Math.min(rawScore, 22) : Math.round(rawScore);

    const vLabel = params.vehicleType === 'two_wheeler' ? 'two-wheeler' : 'four-wheeler';
    let reason: string;
    if (c.counts.available === 0) {
      reason = `Currently full for ${vLabel}s (${formatDistance(c.distanceMeters)} away). Check alternatives below.`;
    } else if (c.distanceMeters <= 900 && c.counts.available >= 6) {
      reason = `Recommended because it is ${formatDistance(c.distanceMeters)} from your destination and has ${c.counts.available} available ${vLabel} slots at ₹${c.hourlyPrice}/hr.`;
    } else if (priceScore >= 80) {
      reason = `Good value option (${formatDistance(c.distanceMeters)} away) with ${c.counts.available} open ${vLabel} slots at a lower rate of ₹${c.hourlyPrice}/hr.`;
    } else {
      reason = `${formatDistance(c.distanceMeters)} from destination with ${c.counts.available} open ${vLabel} slots and ${
        forecast.insufficientData ? 'live' : 'estimated'
      } ${expectedOcc}% occupancy.`;
    }

    return {
      spot: c.spot,
      distanceMeters: c.distanceMeters,
      availableSlots: c.counts.available,
      hourlyPrice: c.hourlyPrice,
      predictedOccupancyPct: forecast.insufficientData ? null : forecast.predictedOccupancyPct,
      score,
      breakdown: {
        distanceScore: Math.round(distanceScore),
        capacityScore: Math.round(capacityScore),
        priceScore: Math.round(priceScore),
        forecastScore: Math.round(forecastScore),
      },
      reason,
    };
  });

  return ranked.sort((a, b) => b.score - a.score);
}

/**
 * Rule-based explainable municipal planning recommendations derived from actual records.
 */
export function generatePlanningRecommendations(params: {
  spots: ParkingSpot[];
  history: OccupancyHistoryEntry[];
  incidents: IncidentReport[];
  dataModeLabel: string;
}): PlanningRecommendation[] {
  const recs: PlanningRecommendation[] = [];

  for (const zone of MUNICIPAL_ZONES) {
    const zoneSpots = params.spots.filter((s) => s.zoneId === zone.id);
    if (zoneSpots.length === 0) continue;

    const total = zoneSpots.reduce((acc, s) => acc + s.capacityTwoWheeler + s.capacityFourWheeler, 0);
    const used = zoneSpots.reduce(
      (acc, s) =>
        acc +
        s.occupiedTwoWheeler +
        s.reservedTwoWheeler +
        s.occupiedFourWheeler +
        s.reservedFourWheeler,
      0
    );
    const occPct = total > 0 ? Math.round((used / total) * 100) : 0;

    const twoCap = zoneSpots.reduce((acc, s) => acc + s.capacityTwoWheeler, 0);
    const twoUsed = zoneSpots.reduce(
      (acc, s) => acc + s.occupiedTwoWheeler + s.reservedTwoWheeler,
      0
    );
    const twoPct = twoCap > 0 ? Math.round((twoUsed / twoCap) * 100) : 0;

    const pendingZoneIncidents = params.incidents.filter(
      (i) => i.zoneId === zone.id && i.status !== 'resolved'
    );

    const lowUtilSpots = zoneSpots.filter((s) => {
      const counts = getSpotCounts(s);
      return s.status === 'open' && counts.utilizationPct <= 45 && counts.available >= 10;
    });

    if (occPct >= 78) {
      recs.push({
        id: `rec-high-${zone.id}`,
        priority: 'high',
        title: `Expand micro-parking supply in ${zone.name}`,
        zoneId: zone.id,
        zoneName: zone.name,
        supportingStats: `${used}/${total} slots utilized (${occPct}%), benchmark ${zone.targetCapacityBenchmark} slots`,
        reason: `${zone.name} is operating above 78% network utilization based on current occupancy and active reservations.`,
        suggestedAction:
          lowUtilSpots.length > 0
            ? `Redirect spillover toward ${lowUtilSpots[0].name} and onboard 1–2 private host lots near ${zone.code}.`
            : `Onboard additional verified private parking hosts or evaluate civic plot micro-parking conversion.`,
        dataSourceLabel: params.dataModeLabel,
      });
    } else if (occPct <= 45 && total >= 40) {
      recs.push({
        id: `rec-under-${zone.id}`,
        priority: 'info',
        title: `Promote underutilized capacity in ${zone.name}`,
        zoneId: zone.id,
        zoneName: zone.name,
        supportingStats: `${total - used} available slots (${occPct}% utilized across ${zoneSpots.length} facilities)`,
        reason: `Available parking capacity in ${zone.name} is substantially below network average and can absorb nearby spillover.`,
        suggestedAction: `Feature these lots as recommended alternatives for adjacent high-demand corridors and review signage visibility.`,
        dataSourceLabel: params.dataModeLabel,
      });
    }

    if (twoPct >= 82) {
      recs.push({
        id: `rec-2w-${zone.id}`,
        priority: 'medium',
        title: `Two-wheeler capacity pressure in ${zone.name}`,
        zoneId: zone.id,
        zoneName: zone.name,
        supportingStats: `Two-wheelers at ${twoPct}% (${twoUsed}/${twoCap} slots)`,
        reason: `Two-wheeler bays are filling faster than overall zone capacity, increasing risk of kerbside overflow.`,
        suggestedAction: `Consider reallocating underused bays or onboarding compact residential frontage hosts for two-wheelers.`,
        dataSourceLabel: params.dataModeLabel,
      });
    }

    if (pendingZoneIncidents.length >= 2) {
      recs.push({
        id: `rec-inc-${zone.id}`,
        priority: 'high',
        title: `Review ${pendingZoneIncidents.length} pending citizen reports in ${zone.name}`,
        zoneId: zone.id,
        zoneName: zone.name,
        supportingStats: `${pendingZoneIncidents.length} unresolved incident(s) logged`,
        reason: `Multiple unresolved parking-related reports are clustered in ${zone.name}.`,
        suggestedAction: `Assign ward field inspection to verify obstructions or unauthorized parking and update report status.`,
        dataSourceLabel: params.dataModeLabel,
      });
    }
  }

  // Flag individual facilities near full capacity repeatedly
  const nearFullSpots = params.spots.filter((s) => {
    const counts = getSpotCounts(s);
    return s.status === 'open' && counts.utilizationPct >= 90;
  });

  for (const spot of nearFullSpots.slice(0, 2)) {
    const counts = getSpotCounts(spot);
    recs.push({
      id: `rec-spot-${spot.id}`,
      priority: 'medium',
      title: `Capacity review for ${spot.name}`,
      zoneId: spot.zoneId,
      zoneName: spot.zoneName,
      supportingStats: `${counts.occupied} occupied, ${counts.reserved} reserved, ${counts.capacity} total (${counts.utilizationPct}%)`,
      reason: `This facility is at or near full capacity, limiting buffer for walk-in and arriving QR-booked drivers.`,
      suggestedAction: `Coordinate with host ${spot.hostName} on dynamic peak guidance and surface nearby alternative slots.`,
      dataSourceLabel: params.dataModeLabel,
    });
  }

  // Deduplicate & order by priority
  const order = { high: 0, medium: 1, info: 2 };
  return recs.sort((a, b) => order[a.priority] - order[b.priority]).slice(0, 8);
}

/**
 * Explainable suggested priority for civic reports.
 * Combines explicit report attributes (severity, category, unresolved age)
 * with nearby SIMULATED traffic vehicle counts (clearly labeled).
 */
export function assessReportPriority(params: {
  report: IncidentReport;
  trafficHour: number;
  vehicleFilter?: TrafficVehicleFilter;
}): ReportPriorityAssessment {
  const { report, trafficHour, vehicleFilter = 'all' } = params;

  const nearestTraffic = SIMULATED_TRAFFIC_POINTS.map((p) => ({
    point: p,
    dist: haversineMeters(report.lat, report.lng, p.lat, p.lng),
    count: getTrafficVehicleCount(p, trafficHour, vehicleFilter),
  })).sort((a, b) => a.dist - b.dist)[0];

  const nearbyCount = nearestTraffic ? nearestTraffic.count : 0;
  const trafficBand = classifyTrafficBand(nearbyCount, vehicleFilter);

  const severityPts = report.severity === 'high' ? 40 : report.severity === 'medium' ? 25 : 10;
  const categoryPts =
    report.category === 'waterlogging' ||
    report.category === 'stormwater_drain' ||
    report.category === 'traffic_obstruction'
      ? 25
      : report.category === 'unauthorized_parking' || report.category === 'waste_dumping'
      ? 18
      : 10;
  const trafficPts = trafficBand === 'high' ? 25 : trafficBand === 'medium' ? 14 : 5;
  const unresolvedAgeHours = Math.max(
    0,
    (Date.now() - new Date(report.createdAt).getTime()) / 3600000
  );
  const agePts = report.status === 'resolved' ? 0 : Math.min(10, Math.round(unresolvedAgeHours / 3));

  const score = report.status === 'resolved' ? 0 : Math.min(100, severityPts + categoryPts + trafficPts + agePts);
  const level: ReportPriorityAssessment['level'] =
    score >= 78 ? 'critical' : score >= 58 ? 'high' : score >= 36 ? 'medium' : 'low';

  const explanation =
    report.status === 'resolved'
      ? 'Resolved report — no active priority.'
      : `Priority "${level.toUpperCase()}" (${score}/100) uses: ${report.severity} severity (+${severityPts}), "${INCIDENT_CATEGORY_SHORT[report.category]}" category (+${categoryPts}), nearby simulated traffic (${nearbyCount} veh/hr at ${nearestTraffic?.point.corridorName ?? 'corridor'}, ${trafficBand} activity, +${trafficPts}), and unresolved age (${Math.round(unresolvedAgeHours)}h, +${agePts}). Simulated traffic is demo data, not live road telemetry.`;

  return {
    level,
    score,
    nearbyVehicleCount: nearbyCount,
    trafficBand,
    explanation,
  };
}
