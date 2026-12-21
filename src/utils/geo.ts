import { MUNICIPAL_ZONES } from '../data/geoZones';
import type { ZoneDefinition } from '../types';

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function pointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const yi = polygon[i][0];
    const xi = polygon[i][1];
    const yj = polygon[j][0];
    const xj = polygon[j][1];
    const intersect =
      yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function findNearestZone(lat: number, lng: number): ZoneDefinition {
  const containing = MUNICIPAL_ZONES.find((z) => pointInPolygon(lat, lng, z.polygon));
  if (containing) return containing;
  let best = MUNICIPAL_ZONES[0];
  let bestDist = Infinity;
  for (const z of MUNICIPAL_ZONES) {
    const d = haversineMeters(lat, lng, z.center[0], z.center[1]);
    if (d < bestDist) {
      bestDist = d;
      best = z;
    }
  }
  return best;
}

export function googleMapsDirectionsUrl(lat: number, lng: number, label?: string): string {
  const q = label ? encodeURIComponent(label) : `${lat},${lng}`;
  return `https://www.openstreetmap.org/directions?to=${lat}%2C${lng}#map=16/${lat}/${lng}&q=${q}`;
}

export function externalGoogleNavUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
