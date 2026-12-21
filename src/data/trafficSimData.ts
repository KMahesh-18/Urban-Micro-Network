import type { TrafficCountPoint, TrafficVehicleFilter } from '../types';

/**
 * Simulated road-traffic vehicle counts along real corridors in Bengaluru Central.
 * IMPORTANT: These values are strictly simulated for demonstration and are
 * completely independent of parking bookings or QR check-ins.
 */

interface CorridorSeed {
  id: string;
  corridorName: string;
  zoneId: string;
  lat: number;
  lng: number;
  baseTwoWheeler: number;
  baseFourWheeler: number;
  baseHeavy: number;
  peakProfile: 'cbd' | 'transit' | 'retail' | 'startup' | 'residential';
}

const CORRIDOR_SEEDS: CorridorSeed[] = [
  // MG Road & Brigade Rd (Z-01)
  { id: 'tf-mg-west', corridorName: 'MG Road – Anil Kumble Circle', zoneId: 'zone-cbd', lat: 12.9760, lng: 77.5992, baseTwoWheeler: 290, baseFourWheeler: 210, baseHeavy: 28, peakProfile: 'cbd' },
  { id: 'tf-mg-metro', corridorName: 'MG Road Metro Corridor', zoneId: 'zone-cbd', lat: 12.9754, lng: 77.6064, baseTwoWheeler: 360, baseFourWheeler: 245, baseHeavy: 30, peakProfile: 'transit' },
  { id: 'tf-brigade', corridorName: 'Brigade Road – Rest House Junction', zoneId: 'zone-cbd', lat: 12.9731, lng: 77.6073, baseTwoWheeler: 380, baseFourWheeler: 220, baseHeavy: 18, peakProfile: 'retail' },
  { id: 'tf-residency', corridorName: 'Residency Road East', zoneId: 'zone-cbd', lat: 12.9704, lng: 77.6115, baseTwoWheeler: 270, baseFourWheeler: 230, baseHeavy: 24, peakProfile: 'cbd' },
  { id: 'tf-trinity', corridorName: 'Trinity Circle Approach', zoneId: 'zone-cbd', lat: 12.9730, lng: 77.6172, baseTwoWheeler: 320, baseFourWheeler: 260, baseHeavy: 35, peakProfile: 'transit' },

  // Indiranagar 100ft Rd (Z-02)
  { id: 'tf-ind-100ft-n', corridorName: '100ft Road – 12th Main Signal', zoneId: 'zone-indiranagar', lat: 12.9776, lng: 77.6406, baseTwoWheeler: 340, baseFourWheeler: 205, baseHeavy: 16, peakProfile: 'retail' },
  { id: 'tf-ind-cmh', corridorName: 'CMH Road Metro Junction', zoneId: 'zone-indiranagar', lat: 12.9788, lng: 77.6455, baseTwoWheeler: 315, baseFourWheeler: 185, baseHeavy: 34, peakProfile: 'transit' },
  { id: 'tf-ind-100ft-s', corridorName: '100ft Road – Domlur Link', zoneId: 'zone-indiranagar', lat: 12.9708, lng: 77.6402, baseTwoWheeler: 260, baseFourWheeler: 195, baseHeavy: 22, peakProfile: 'cbd' },
  { id: 'tf-ind-def', corridorName: 'Defence Colony 2nd Cross', zoneId: 'zone-indiranagar', lat: 12.9732, lng: 77.6336, baseTwoWheeler: 115, baseFourWheeler: 75, baseHeavy: 6, peakProfile: 'residential' },

  // Koramangala Startup Belt (Z-03)
  { id: 'tf-kor-nexus', corridorName: 'Hosur Road – Nexus Junction', zoneId: 'zone-koramangala', lat: 12.9344, lng: 77.6128, baseTwoWheeler: 410, baseFourWheeler: 270, baseHeavy: 42, peakProfile: 'startup' },
  { id: 'tf-kor-80ft', corridorName: '80ft Road – 7th Block Corridor', zoneId: 'zone-koramangala', lat: 12.9355, lng: 77.6172, baseTwoWheeler: 330, baseFourWheeler: 190, baseHeavy: 18, peakProfile: 'startup' },
  { id: 'tf-kor-sony', corridorName: 'Sony World Signal (100ft Rd)', zoneId: 'zone-koramangala', lat: 12.9358, lng: 77.6282, baseTwoWheeler: 400, baseFourWheeler: 265, baseHeavy: 32, peakProfile: 'transit' },
  { id: 'tf-kor-1st', corridorName: 'Koramangala 1st Block Feeder', zoneId: 'zone-koramangala', lat: 12.9298, lng: 77.6320, baseTwoWheeler: 140, baseFourWheeler: 82, baseHeavy: 8, peakProfile: 'residential' },

  // Jayanagar Market & Transit (Z-04)
  { id: 'tf-jay-4th', corridorName: 'Jayanagar 4th Block Market Rd', zoneId: 'zone-jayanagar', lat: 12.9295, lng: 77.5835, baseTwoWheeler: 245, baseFourWheeler: 130, baseHeavy: 14, peakProfile: 'retail' },
  { id: 'tf-jay-south', corridorName: 'South End Circle', zoneId: 'zone-jayanagar', lat: 12.9258, lng: 77.5788, baseTwoWheeler: 230, baseFourWheeler: 165, baseHeavy: 26, peakProfile: 'transit' },
  { id: 'tf-jay-11th', corridorName: '11th Main Residential Grid', zoneId: 'zone-jayanagar', lat: 12.9332, lng: 77.5848, baseTwoWheeler: 105, baseFourWheeler: 65, baseHeavy: 5, peakProfile: 'residential' },

  // Shivajinagar & Commercial St (Z-05)
  { id: 'tf-shiv-bus', corridorName: 'Shivajinagar Bus Stand Approach', zoneId: 'zone-shivajinagar', lat: 12.9859, lng: 77.6054, baseTwoWheeler: 355, baseFourWheeler: 175, baseHeavy: 54, peakProfile: 'transit' },
  { id: 'tf-shiv-comm', corridorName: 'Commercial Street Entry Cross', zoneId: 'zone-shivajinagar', lat: 12.9834, lng: 77.6089, baseTwoWheeler: 310, baseFourWheeler: 120, baseHeavy: 10, peakProfile: 'retail' },
  { id: 'tf-shiv-broad', corridorName: 'Broadway Market Corridor', zoneId: 'zone-shivajinagar', lat: 12.9882, lng: 77.6036, baseTwoWheeler: 240, baseFourWheeler: 110, baseHeavy: 22, peakProfile: 'retail' },
];

function multiplierForHour(hour: number, profile: CorridorSeed['peakProfile']): number {
  const morning = Math.exp(-Math.pow((hour - 9.5) / 2.0, 2));
  const evening = Math.exp(-Math.pow((hour - 18.5) / 2.2, 2));
  const midday = Math.exp(-Math.pow((hour - 13.5) / 2.8, 2));

  switch (profile) {
    case 'cbd':
      return 0.28 + morning * 0.72 + evening * 0.78 + midday * 0.34;
    case 'transit':
      return 0.36 + morning * 0.74 + evening * 0.8 + midday * 0.4;
    case 'retail':
      return 0.22 + morning * 0.38 + evening * 0.88 + midday * 0.5;
    case 'startup':
      return 0.3 + morning * 0.82 + evening * 0.86 + midday * 0.32;
    case 'residential':
      return 0.2 + morning * 0.45 + evening * 0.5 + midday * 0.18;
  }
}

export const SIMULATED_TRAFFIC_POINTS: TrafficCountPoint[] = CORRIDOR_SEEDS.map((seed, idx) => {
  const hourlyCounts: TrafficCountPoint['hourlyCounts'] = {};
  for (let h = 6; h <= 23; h++) {
    const m = multiplierForHour(h, seed.peakProfile);
    // Deterministic slight variance per point/hour
    const jitter = 0.94 + (((idx * 17 + h * 13) % 13) / 100);
    hourlyCounts[h] = {
      two_wheeler: Math.round(seed.baseTwoWheeler * m * jitter),
      four_wheeler: Math.round(seed.baseFourWheeler * m * jitter),
      heavy: Math.round(seed.baseHeavy * m * jitter),
    };
  }
  return {
    id: seed.id,
    corridorName: seed.corridorName,
    zoneId: seed.zoneId,
    lat: seed.lat,
    lng: seed.lng,
    hourlyCounts,
    dataSource: 'simulated_demo',
  };
});

export function getTrafficVehicleCount(
  point: TrafficCountPoint,
  hour: number,
  vehicleFilter: TrafficVehicleFilter
): number {
  const safeHour = Math.min(23, Math.max(6, hour));
  const row = point.hourlyCounts[safeHour];
  if (!row) return 0;
  if (vehicleFilter === 'two_wheeler') return row.two_wheeler;
  if (vehicleFilter === 'four_wheeler') return row.four_wheeler;
  if (vehicleFilter === 'heavy') return row.heavy;
  return row.two_wheeler + row.four_wheeler + row.heavy;
}

export function getTrafficHeatPoints(params: {
  points: TrafficCountPoint[];
  hour: number;
  vehicleFilter: TrafficVehicleFilter;
  zoneId?: string;
}): [number, number, number][] {
  const filtered =
    params.zoneId && params.zoneId !== 'all'
      ? params.points.filter((p) => p.zoneId === params.zoneId)
      : params.points;

  const withCounts = filtered.map((p) => ({
    point: p,
    count: getTrafficVehicleCount(p, params.hour, params.vehicleFilter),
  }));

  // Normalize against the citywide ceiling for this vehicle class at peak so Low/Med/High stay honest
  const globalMax = Math.max(
    ...params.points.map((p) => getTrafficVehicleCount(p, 18, params.vehicleFilter)),
    1
  );

  return withCounts.map(({ point, count }) => [
    point.lat,
    point.lng,
    Math.max(0.08, Math.min(1, count / globalMax)),
  ]);
}

export function classifyTrafficBand(count: number, vehicleFilter: TrafficVehicleFilter): 'low' | 'medium' | 'high' {
  const thresholdHigh =
    vehicleFilter === 'heavy' ? 35 : vehicleFilter === 'four_wheeler' ? 210 : vehicleFilter === 'two_wheeler' ? 320 : 540;
  const thresholdMed = Math.round(thresholdHigh * 0.56);
  if (count >= thresholdHigh) return 'high';
  if (count >= thresholdMed) return 'medium';
  return 'low';
}

export const TRAFFIC_TIME_PRESETS = [
  { id: 'morning', label: 'Morning Peak (9 AM)', hour: 9 },
  { id: 'midday', label: 'Midday (1 PM)', hour: 13 },
  { id: 'evening', label: 'Evening Peak (6 PM)', hour: 18 },
  { id: 'night', label: 'Night (10 PM)', hour: 22 },
] as const;
