import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { CITY_CENTER, GOVERNMENT_LAND_PARCELS, MUNICIPAL_ZONES } from '../../data/geoZones';

// leaflet.heat expects global window.L when evaluated; load it lazily after attaching L.
let heatPluginPromise: Promise<void> | null = null;
function ensureHeatPlugin(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const win = window as unknown as { L?: typeof L };
  if (!win.L) win.L = L;
  if (typeof (L as unknown as { heatLayer?: unknown }).heatLayer === 'function') {
    return Promise.resolve();
  }
  if (!heatPluginPromise) {
    heatPluginPromise = import('leaflet.heat').then(() => undefined);
  }
  return heatPluginPromise;
}
import type {
  IncidentReport,
  ParkingSpot,
  VehicleType,
  ZoneDefinition,
} from '../../types';
import {
  AVAILABILITY_META,
  INCIDENT_CATEGORY_GROUP,
  INCIDENT_CATEGORY_SHORT,
  INCIDENT_GROUP_STYLE,
  INCIDENT_STATUS_META,
  getAvailabilityLevel,
  getSpotCounts,
} from '../../utils/formatters';

export interface MapLayersState {
  spots: boolean;
  occupancyRings: boolean;
  heatmap: boolean;
  heatmapMode?: 'occupancy' | 'bookings';
  trafficHeatmap?: boolean;
  zones: boolean;
  incidents: boolean;
  wasteReports?: boolean;
  drainageReports?: boolean;
  otherReports?: boolean;
  govLand: boolean;
}

interface SmartCityMapProps {
  spots: ParkingSpot[];
  incidents?: IncidentReport[];
  heatPoints?: [number, number, number][];
  trafficHeatPoints?: [number, number, number][];
  center?: [number, number];
  zoom?: number;
  heightClass?: string;
  vehicleFilter?: VehicleType | 'all';
  selectedSpotId?: string | null;
  selectedIncidentId?: string | null;
  focusPoint?: { lat: number; lng: number; radiusMeters?: number } | null;
  destinationPoint?: { lat: number; lng: number; label: string } | null;
  pickerPoint?: { lat: number; lng: number } | null;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectSpot?: (spot: ParkingSpot) => void;
  onSelectZone?: (zone: ZoneDefinition) => void;
  onSelectIncident?: (incident: IncidentReport) => void;
  layers?: Partial<MapLayersState>;
  interactive?: boolean;
  showLegend?: boolean;
}

const DEFAULT_LAYERS: MapLayersState = {
  spots: true,
  occupancyRings: false,
  heatmap: false,
  heatmapMode: 'occupancy',
  trafficHeatmap: false,
  zones: false,
  incidents: false,
  govLand: false,
};

export const SmartCityMap: React.FC<SmartCityMapProps> = ({
  spots,
  incidents = [],
  heatPoints,
  trafficHeatPoints,
  center = CITY_CENTER,
  zoom = 13,
  heightClass = 'h-[480px]',
  vehicleFilter = 'all',
  selectedSpotId,
  selectedIncidentId,
  focusPoint,
  destinationPoint,
  pickerPoint,
  onMapClick,
  onSelectSpot,
  onSelectZone,
  onSelectIncident,
  layers: layersProp,
  interactive = true,
  showLegend = true,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const spotLayerRef = useRef<L.LayerGroup | null>(null);
  const zoneLayerRef = useRef<L.LayerGroup | null>(null);
  const govLayerRef = useRef<L.LayerGroup | null>(null);
  const incidentLayerRef = useRef<L.LayerGroup | null>(null);
  const miscLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<L.HeatLayer | null>(null);
  const trafficHeatLayerRef = useRef<L.HeatLayer | null>(null);

  const layers: MapLayersState = { ...DEFAULT_LAYERS, ...layersProp };

  const onMapClickRef = useRef(onMapClick);
  const onSelectSpotRef = useRef(onSelectSpot);
  const onSelectZoneRef = useRef(onSelectZone);
  const onSelectIncidentRef = useRef(onSelectIncident);
  onMapClickRef.current = onMapClick;
  onSelectSpotRef.current = onSelectSpot;
  onSelectZoneRef.current = onSelectZone;
  onSelectIncidentRef.current = onSelectIncident;

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom,
      scrollWheelZoom: interactive,
      dragging: interactive,
      doubleClickZoom: interactive,
      zoomControl: interactive,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    zoneLayerRef.current = L.layerGroup().addTo(map);
    govLayerRef.current = L.layerGroup().addTo(map);
    incidentLayerRef.current = L.layerGroup().addTo(map);
    spotLayerRef.current = L.layerGroup().addTo(map);
    miscLayerRef.current = L.layerGroup().addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      onMapClickRef.current?.(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      heatLayerRef.current = null;
      trafficHeatLayerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const t = window.setTimeout(() => map.invalidateSize(), 120);
    return () => window.clearTimeout(t);
  }, [heightClass]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedSpotId) return;
    const target = spots.find((s) => s.id === selectedSpotId);
    if (target) {
      map.panTo([target.lat, target.lng], { animate: true, duration: 0.4 });
    }
  }, [selectedSpotId, spots]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusPoint) return;
    map.setView([focusPoint.lat, focusPoint.lng], Math.max(map.getZoom(), 14), {
      animate: true,
      duration: 0.45,
    });
  }, [focusPoint?.lat, focusPoint?.lng]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !destinationPoint) return;
    map.setView([destinationPoint.lat, destinationPoint.lng], 14, { animate: true });
  }, [destinationPoint?.lat, destinationPoint?.lng]);

  // Municipal zones (GeoJSON polygons)
  useEffect(() => {
    const group = zoneLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.zones) return;

    for (const zone of MUNICIPAL_ZONES) {
      const zSpots = spots.filter((s) => s.zoneId === zone.id);
      const cap = zSpots.reduce((sum, s) => sum + getSpotCounts(s, vehicleFilter).capacity, 0);
      const used = zSpots.reduce((sum, s) => {
        const c = getSpotCounts(s, vehicleFilter);
        return sum + c.occupied + c.reserved;
      }, 0);
      const pct = cap > 0 ? Math.round((used / cap) * 100) : 0;
      const stroke = pct >= 78 ? '#dc2626' : pct >= 55 ? '#ea580c' : '#0d9488';

      const poly = L.polygon(zone.polygon, {
        color: stroke,
        weight: 1.8,
        dashArray: '6 4',
        fillColor: stroke,
        fillOpacity: 0.06,
      });

      poly.bindTooltip(
        `<div style="font-size:12px;line-height:1.35">
          <strong>${zone.code} • ${zone.name}</strong><br/>
          Parking Occupancy: <b>${pct}%</b> (${used}/${cap} slots)
        </div>`,
        { sticky: true }
      );
      poly.on('click', () => onSelectZoneRef.current?.(zone));
      poly.addTo(group);
    }
  }, [layers.zones, spots, vehicleFilter]);

  // Government land boundaries (GeoJSON overlay)
  useEffect(() => {
    const group = govLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.govLand) return;

    for (const parcel of GOVERNMENT_LAND_PARCELS) {
      const color = parcel.status === 'buffer_monitored' ? '#7c3aed' : '#1e3a8a';
      const poly = L.polygon(parcel.polygon, {
        color,
        weight: 2,
        dashArray: '3 5',
        fillColor: color,
        fillOpacity: 0.14,
      });
      poly.bindTooltip(
        `<div style="font-size:11px;line-height:1.35">
          <strong>${parcel.name}</strong><br/>
          Code: ${parcel.parcelCode}<br/>
          Use: ${parcel.landUse}<br/>
          <em>${parcel.authority}</em>
        </div>`,
        { sticky: true }
      );
      poly.addTo(group);
    }
  }, [layers.govLand]);

  // Parking markers + occupancy rings
  useEffect(() => {
    const group = spotLayerRef.current;
    if (!group) return;
    group.clearLayers();
    if (!layers.spots && !layers.occupancyRings) return;

    for (const spot of spots) {
      const level = getAvailabilityLevel(spot, vehicleFilter);
      const meta = AVAILABILITY_META[level];
      const counts = getSpotCounts(spot, vehicleFilter);
      const isSelected = spot.id === selectedSpotId;

      if (layers.occupancyRings && spot.status === 'open') {
        L.circle([spot.lat, spot.lng], {
          radius: 85 + counts.capacity * 2.8,
          color: meta.color,
          weight: 1.5,
          fillColor: meta.color,
          fillOpacity: Math.min(0.28, 0.06 + (counts.utilizationPct / 100) * 0.22),
        }).addTo(group);
      }

      if (layers.spots) {
        const size = isSelected ? 34 : 26;
        const icon = L.divIcon({
          className: 'parking-pin-icon',
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
          html: `
            <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
              ${
                isSelected
                  ? `<span class="marker-ring" style="position:absolute;inset:-4px;border-radius:9999px;border:2px solid ${meta.color};"></span>`
                  : ''
              }
              <div style="
                width:${size}px;
                height:${size}px;
                border-radius:9999px;
                background:${meta.color};
                color:#fff;
                font-weight:700;
                font-size:${isSelected ? 12 : 11}px;
                display:flex;
                align-items:center;
                justify-content:center;
                border:${isSelected ? '3px' : '2px'} solid #fff;
                box-shadow:0 3px 10px rgba(15,23,42,0.32);
                cursor:pointer;
              ">
                ${spot.status === 'open' ? counts.available : '×'}
              </div>
            </div>
          `,
        });

        const marker = L.marker([spot.lat, spot.lng], { icon });
        marker.bindTooltip(
          `<div style="font-size:12px;line-height:1.35">
            <strong>${spot.name}</strong><br/>
            Status: <span style="color:${meta.color};font-weight:600">${meta.label}</span><br/>
            Available: <b>${counts.available}/${counts.capacity}</b> slots
          </div>`,
          { direction: 'top', offset: [0, -14] }
        );
        marker.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          onSelectSpotRef.current?.(spot);
        });
        marker.addTo(group);
      }
    }
  }, [layers.spots, layers.occupancyRings, spots, vehicleFilter, selectedSpotId]);

  // Distinct Civic Incident Markers (Waste = purple square, Drainage/Waterlogging = blue droplet diamond, Civic/Traffic/Parking = red diamond)
  useEffect(() => {
    const group = incidentLayerRef.current;
    if (!group) return;
    group.clearLayers();

    const useGranular =
      layers.wasteReports !== undefined ||
      layers.drainageReports !== undefined ||
      layers.otherReports !== undefined;

    if (!useGranular && !layers.incidents) return;

    for (const inc of incidents) {
      const grp = INCIDENT_CATEGORY_GROUP[inc.category];
      if (useGranular) {
        if (grp === 'waste' && !layers.wasteReports) continue;
        if (grp === 'drainage' && !layers.drainageReports) continue;
        if (grp === 'civic' && !layers.otherReports) continue;
      }

      const style = INCIDENT_GROUP_STYLE[grp];
      const isResolved = inc.status === 'resolved';
      const bg = isResolved ? '#10b981' : style.color;
      const isSelected = inc.id === selectedIncidentId;
      const size = isSelected ? 30 : 24;
      const borderRadius = grp === 'waste' ? '6px' : grp === 'drainage' ? '50% 50% 50% 0' : '5px';
      const rotation = grp === 'drainage' ? '-45deg' : grp === 'civic' ? '45deg' : '0deg';
      const counterRotation = grp === 'drainage' ? '45deg' : grp === 'civic' ? '-45deg' : '0deg';

      const icon = L.divIcon({
        className: 'parking-pin-icon',
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
        html: `
          <div style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;">
            ${
              isSelected
                ? `<span class="marker-ring" style="position:absolute;inset:-6px;border-radius:9999px;border:2.5px solid ${bg};"></span>`
                : ''
            }
            <div style="
              width:${size}px;height:${size}px;border-radius:${borderRadius};
              background:${bg};color:#fff;font-size:${isSelected ? 12 : 10}px;font-weight:800;
              display:flex;align-items:center;justify-content:center;
              border:${isSelected ? '3px' : '2px'} solid #fff;
              box-shadow:0 2px 8px rgba(15,23,42,0.38);
              transform:rotate(${rotation});cursor:pointer;
            "><span style="transform:rotate(${counterRotation});">${isResolved ? '✓' : style.symbol}</span></div>
          </div>
        `,
      });

      const marker = L.marker([inc.lat, inc.lng], { icon });
      marker.bindTooltip(
        `<div style="font-size:11px;line-height:1.35">
          <strong>${INCIDENT_CATEGORY_SHORT[inc.category]}</strong> ${
            inc.verificationStatus === 'unverified' ? '<span style="color:#ea580c">(Unverified)</span>' : ''
          }<br/>
          ${inc.title}<br/>
          Severity: <b style="text-transform:uppercase">${inc.severity}</b> • Status: <b>${INCIDENT_STATUS_META[inc.status].label}</b>
        </div>`,
        { direction: 'top', offset: [0, -12] }
      );
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectIncidentRef.current?.(inc);
      });
      marker.addTo(group);
    }
  }, [
    layers.incidents,
    layers.wasteReports,
    layers.drainageReports,
    layers.otherReports,
    incidents,
    selectedIncidentId,
  ]);

  // Focus ring, destination & picker markers
  useEffect(() => {
    const group = miscLayerRef.current;
    if (!group) return;
    group.clearLayers();

    if (focusPoint) {
      L.circle([focusPoint.lat, focusPoint.lng], {
        radius: focusPoint.radiusMeters ?? 650,
        color: '#0d9488',
        weight: 2,
        dashArray: '5 5',
        fillColor: '#0d9488',
        fillOpacity: 0.06,
      }).addTo(group);
    }

    if (destinationPoint) {
      const icon = L.divIcon({
        className: 'parking-pin-icon',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<div style="
          width:26px;height:26px;border-radius:9999px;
          background:#102a43;color:#2dd4bf;font-size:12px;font-weight:800;
          display:flex;align-items:center;justify-content:center;
          border:3px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.4);
        ">◎</div>`,
      });
      L.marker([destinationPoint.lat, destinationPoint.lng], { icon })
        .bindTooltip(`Destination: ${destinationPoint.label}`, { direction: 'top' })
        .addTo(group);
    }

    if (pickerPoint) {
      const icon = L.divIcon({
        className: 'parking-pin-icon',
        iconSize: [30, 30],
        iconAnchor: [15, 15],
        html: `<div style="
          width:28px;height:28px;border-radius:9999px;
          background:#0d9488;color:#fff;font-size:16px;font-weight:800;
          display:flex;align-items:center;justify-content:center;
          border:3px solid #fff;box-shadow:0 4px 12px rgba(13,148,136,0.5);
        ">+</div>`,
      });
      L.marker([pickerPoint.lat, pickerPoint.lng], { icon })
        .bindTooltip('Selected location', { direction: 'top' })
        .addTo(group);
    }
  }, [focusPoint, destinationPoint, pickerPoint]);

  // Parking Occupancy / Booking Demand Heatmap
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (heatLayerRef.current) {
      map.removeLayer(heatLayerRef.current);
      heatLayerRef.current = null;
    }

    if (!layers.heatmap) return;

    const points: [number, number, number][] =
      heatPoints && heatPoints.length > 0
        ? heatPoints
        : spots
            .filter((s) => s.status === 'open')
            .map((s) => {
              const counts = getSpotCounts(s, vehicleFilter);
              return [s.lat, s.lng, Math.max(0.15, counts.utilizationPct / 100)];
            });

    if (points.length === 0) return;

    let cancelled = false;
    void ensureHeatPlugin().then(() => {
      if (cancelled || !mapRef.current) return;
      if (heatLayerRef.current) {
        mapRef.current.removeLayer(heatLayerRef.current);
      }
      const heat = L.heatLayer(points, {
        radius: 40,
        blur: 26,
        maxZoom: 16,
        max: 1.0,
        minOpacity: 0.22,
        gradient: {
          0.2: '#0d9488',
          0.45: '#22c55e',
          0.68: '#f59e0b',
          0.85: '#ea580c',
          1.0: '#dc2626',
        },
      });
      heat.addTo(mapRef.current);
      heatLayerRef.current = heat;
    });

    return () => {
      cancelled = true;
    };
  }, [layers.heatmap, heatPoints, spots, vehicleFilter]);

  // Simulated Road-Traffic Movement Heatmap (distinct from parking bookings!)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (trafficHeatLayerRef.current) {
      map.removeLayer(trafficHeatLayerRef.current);
      trafficHeatLayerRef.current = null;
    }

    if (!layers.trafficHeatmap || !trafficHeatPoints || trafficHeatPoints.length === 0) return;

    let cancelled = false;
    void ensureHeatPlugin().then(() => {
      if (cancelled || !mapRef.current) return;
      if (trafficHeatLayerRef.current) {
        mapRef.current.removeLayer(trafficHeatLayerRef.current);
      }
      const heat = L.heatLayer(trafficHeatPoints, {
        radius: 46,
        blur: 30,
        maxZoom: 16,
        max: 1.0,
        minOpacity: 0.26,
        gradient: {
          0.2: '#14b8a6',
          0.45: '#eab308',
          0.72: '#f97316',
          1.0: '#b91c1c',
        },
      });
      heat.addTo(mapRef.current);
      trafficHeatLayerRef.current = heat;
    });

    return () => {
      cancelled = true;
    };
  }, [layers.trafficHeatmap, trafficHeatPoints]);

  const showWasteLegend = layers.wasteReports ?? layers.incidents;
  const showDrainLegend = layers.drainageReports ?? layers.incidents;
  const showCivicLegend = layers.otherReports ?? layers.incidents;

  return (
    <div
      className={`relative w-full overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {showLegend && (
        <div className="pointer-events-none absolute bottom-2.5 left-2.5 right-2.5 sm:right-auto z-[400] flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-slate-200/90 bg-white/94 px-2.5 py-1.5 text-[10px] sm:text-[11px] font-medium text-slate-700 shadow-sm backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/94 dark:text-slate-200">
          {layers.spots && (
            <>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" /> Open
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-orange-600" /> Nearly full
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-red-600" /> Full
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Closed
              </span>
            </>
          )}
          {showWasteLegend && (
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-3 w-3 items-center justify-center rounded-[3px] bg-purple-600 text-[8px] font-bold text-white">
                W
              </span>
              Waste
            </span>
          )}
          {showDrainLegend && (
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-3 w-3 items-center justify-center rounded-full bg-sky-600 text-[8px] font-bold text-white">
                D
              </span>
              Drainage/Water
            </span>
          )}
          {showCivicLegend && (
            <span className="inline-flex items-center gap-1">
              <span className="inline-flex h-3 w-3 rotate-45 items-center justify-center rounded-[2px] bg-red-600 text-[8px] font-bold text-white">
                <span className="-rotate-45">!</span>
              </span>
              Traffic/Civic
            </span>
          )}
          {layers.trafficHeatmap && (
            <span className="inline-flex items-center gap-1">
              <span
                className="h-2.5 w-10 rounded-full"
                style={{
                  background: 'linear-gradient(90deg, #14b8a6 0%, #eab308 45%, #f97316 75%, #b91c1c 100%)',
                }}
              />
              Traffic (Sim. Low → High)
            </span>
          )}
          {layers.heatmap && !layers.trafficHeatmap && (
            <span className="inline-flex items-center gap-1">
              <span
                className="h-2.5 w-10 rounded-full"
                style={{
                  background: 'linear-gradient(90deg, #0d9488 0%, #f59e0b 55%, #dc2626 100%)',
                }}
              />
              Parking Demand
            </span>
          )}
          {layers.govLand && (
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-xs border border-blue-900 bg-blue-900/25" /> Civic Land
            </span>
          )}
        </div>
      )}
    </div>
  );
};
