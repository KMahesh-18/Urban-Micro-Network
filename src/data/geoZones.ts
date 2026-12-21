import type { GovernmentLandParcel, ZoneDefinition } from '../types';

export const CITY_CENTER: [number, number] = [12.9716, 77.604];
export const CITY_NAME = 'Bengaluru Central Corridor';

export const MUNICIPAL_ZONES: ZoneDefinition[] = [
  {
    id: 'zone-cbd',
    name: 'MG Road & CBD',
    code: 'Z-01',
    ward: 'Ward 111 • Shanthala Nagar',
    description: 'High-density commercial transit hub with metro interchange and retail corridors.',
    center: [12.9752, 77.6067],
    polygon: [
      [12.9825, 77.5965],
      [12.9825, 77.6195],
      [12.9688, 77.6195],
      [12.9688, 77.5965],
    ],
    targetCapacityBenchmark: 220,
  },
  {
    id: 'zone-indiranagar',
    name: 'Indiranagar 100ft Road',
    code: 'Z-02',
    ward: 'Ward 80 • Hoysala Nagar',
    description: 'Mixed residential and commercial dining corridor with strong evening parking peaks.',
    center: [12.9784, 77.6408],
    polygon: [
      [12.9862, 77.6285],
      [12.9862, 77.6515],
      [12.9685, 77.6515],
      [12.9685, 77.6285],
    ],
    targetCapacityBenchmark: 180,
  },
  {
    id: 'zone-koramangala',
    name: 'Koramangala Startup Belt',
    code: 'Z-03',
    ward: 'Ward 151 • Koramangala',
    description: 'Active office, coworking, and retail district experiencing heavy two-wheeler demand.',
    center: [12.9352, 77.6245],
    polygon: [
      [12.9445, 77.6105],
      [12.9445, 77.638],
      [12.9265, 77.638],
      [12.9265, 77.6105],
    ],
    targetCapacityBenchmark: 190,
  },
  {
    id: 'zone-jayanagar',
    name: 'Jayanagar Market & Transit',
    code: 'Z-04',
    ward: 'Ward 168 • Pattabhiram Nagar',
    description: 'Planned neighborhood grid serving shopping complexes, clinics, and bus terminals.',
    center: [12.9279, 77.5838],
    polygon: [
      [12.9365, 77.571],
      [12.9365, 77.5965],
      [12.9185, 77.5965],
      [12.9185, 77.571],
    ],
    targetCapacityBenchmark: 140,
  },
  {
    id: 'zone-shivajinagar',
    name: 'Shivajinagar & Commercial St',
    code: 'Z-05',
    ward: 'Ward 92 • Shivajinagar',
    description: 'Historic dense market area with narrow streets and high turnover demand.',
    center: [12.9857, 77.6057],
    polygon: [
      [12.9935, 77.596],
      [12.9935, 77.617],
      [12.9826, 77.617],
      [12.9826, 77.596],
    ],
    targetCapacityBenchmark: 160,
  },
];

// Demonstration GeoJSON overlay for verified municipal land boundaries
export const GOVERNMENT_LAND_PARCELS: GovernmentLandParcel[] = [
  {
    id: 'gov-01',
    name: 'Cubbon Perimeter Civic Buffer',
    parcelCode: 'BLR-GOV-111-A',
    landUse: 'Protected Civic Green / No-Parking Buffer',
    areaSqm: 14200,
    authority: 'Urban Civic Estates (Demo Boundary)',
    status: 'buffer_monitored',
    polygon: [
      [12.9765, 77.5972],
      [12.9765, 77.6012],
      [12.9722, 77.6012],
      [12.9722, 77.5972],
    ],
  },
  {
    id: 'gov-02',
    name: 'Indiranagar Depot Utility Reserve',
    parcelCode: 'BLR-GOV-080-C',
    landUse: 'Public Transit Utility Plot',
    areaSqm: 6850,
    authority: 'Municipal Mobility Division (Demo Boundary)',
    status: 'verified_public',
    polygon: [
      [12.9815, 77.6375],
      [12.9815, 77.6418],
      [12.9788, 77.6418],
      [12.9788, 77.6375],
    ],
  },
  {
    id: 'gov-03',
    name: 'Koramangala BDA Civic Amenity Plot',
    parcelCode: 'BLR-GOV-151-B',
    landUse: 'Civic Amenity & Potential Micro-Mobility Hub',
    areaSqm: 4120,
    authority: 'City Planning Authority (Demo Boundary)',
    status: 'verified_public',
    polygon: [
      [12.9372, 77.6215],
      [12.9372, 77.6252],
      [12.9348, 77.6252],
      [12.9348, 77.6215],
    ],
  },
  {
    id: 'gov-04',
    name: 'Jayanagar 4th Block Municipal Yard',
    parcelCode: 'BLR-GOV-168-D',
    landUse: 'Authorized Public Parking & Service Yard',
    areaSqm: 5400,
    authority: 'Ward 168 Civic Office (Demo Boundary)',
    status: 'verified_public',
    polygon: [
      [12.9308, 77.5812],
      [12.9308, 77.5855],
      [12.9278, 77.5855],
      [12.9278, 77.5812],
    ],
  },
];

export const DESTINATIONS = [
  { id: 'dest-mg', label: 'MG Road Metro Station', lat: 12.9756, lng: 77.6066 },
  { id: 'dest-commercial', label: 'Commercial Street', lat: 12.9822, lng: 77.6083 },
  { id: 'dest-indiranagar', label: 'Indiranagar 100ft Road', lat: 12.9784, lng: 77.6408 },
  { id: 'dest-forum', label: 'Koramangala Nexus Mall', lat: 12.9345, lng: 77.6114 },
  { id: 'dest-sony', label: 'Koramangala Sony Signal', lat: 12.9354, lng: 77.6282 },
  { id: 'dest-jayanagar', label: 'Jayanagar 4th Block Complex', lat: 12.9293, lng: 77.5829 },
  { id: 'dest-brigade', label: 'Brigade Road Junction', lat: 12.9718, lng: 77.6074 },
  { id: 'dest-shivaji', label: 'Shivajinagar Bus Stand', lat: 12.9857, lng: 77.6057 },
];
