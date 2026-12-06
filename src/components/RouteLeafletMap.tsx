import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import { DistanceUnit } from '../types/vehicle';
import { LatLngPoint, NearbyStation } from '../utils/weatherRouteUtils';
import type { MappedRouteSummary } from './RouteWeatherView';

interface RouteLeafletMapProps {
  route: MappedRouteSummary | null;
  activeStepIndex: number | null;
  fitBoundsSignal: number;
  stations: NearbyStation[];
  selectedStationId: string | null;
  focusedStationCoords: LatLngPoint | null;
  liveVehiclePos: LatLngPoint | null;
  liveVehicleHeading: number;
  followVehicle: boolean;
  distanceUnit: DistanceUnit;
  onMapCenterGetterReady: (getter: (() => LatLngPoint | null) | null) => void;
  onUserPanMap: () => void;
  onSelectStation: (stationId: string | null) => void;
  onAddPitStop: (station: NearbyStation) => void;
  onNavigateToStation: (station: NearbyStation) => void;
}

const INDIA_CENTER: [number, number] = [20.5937, 78.9629];

function createPinIcon(glyph: string, bgClass: string, ringClass = ''): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
    html: `<div class="w-7 h-7 rounded-full ${bgClass} ${ringClass} text-white border-2 border-white shadow-md flex items-center justify-center font-sans text-xs font-bold">${glyph}</div>`,
  });
}

function createTurnIcon(): L.DivIcon {
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    html: `<div class="w-8 h-8 rounded-full bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-white">
      <svg viewBox="0 0 24 24" class="w-4 h-4 fill-white" aria-hidden="true">
        <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z"/>
      </svg>
    </div>`,
  });
}

function createLiveVehicleIcon(headingDeg: number): L.DivIcon {
  const rot = Math.round(headingDeg);
  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    html: `<div data-testid="live-vehicle-marker" class="relative flex items-center justify-center w-11 h-11">
      <span class="absolute inset-0 rounded-full bg-sky-500/25 animate-ping motion-reduce:animate-none"></span>
      <div class="relative w-9 h-9 rounded-full bg-sky-600 border-2 border-white shadow-lg flex items-center justify-center text-white">
        <svg viewBox="0 0 24 24" class="w-5 h-5 fill-white" aria-hidden="true">
          <g transform="rotate(${rot} 12 12)">
            <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z" />
          </g>
        </svg>
      </div>
    </div>`,
  });
}

function createStationIcon(
  kind: 'fuel' | 'ev',
  highlighted: boolean
): L.DivIcon {
  const sizeClass = highlighted
    ? 'w-9 h-9 scale-110 ring-2'
    : 'w-7 h-7 hover:scale-110';
  const colorClass =
    kind === 'ev'
      ? `bg-emerald-600 text-white ${highlighted ? 'ring-emerald-300' : ''}`
      : `bg-amber-600 text-white ${highlighted ? 'ring-amber-300' : ''}`;
  const svgIcon =
    kind === 'ev'
      ? `<svg viewBox="0 0 24 24" class="w-3.5 h-3.5 fill-white" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>`
      : `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="w-3.5 h-3.5" aria-hidden="true"><path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/></svg>`;

  return L.divIcon({
    className: 'bg-transparent border-0',
    iconSize: highlighted ? [36, 36] : [28, 28],
    iconAnchor: highlighted ? [18, 18] : [14, 14],
    html: `<div class="flex items-center justify-center rounded-full border-2 border-white shadow-md transition-transform cursor-pointer ${sizeClass} ${colorClass}">${svgIcon}</div>`,
  });
}

function buildStationPopupNode(
  station: NearbyStation,
  isActivePitStop: boolean,
  distanceUnit: DistanceUnit,
  onAddPitStop: (st: NearbyStation) => void,
  onNavigateToStation: (st: NearbyStation) => void
): HTMLElement {
  const isEv = station.kind === 'ev';
  const formatKm = (km: number) =>
    distanceUnit === 'mi' ? (km / 1.60934).toFixed(1) : km.toFixed(1);
  const distanceLabel =
    station.routeOffsetKm !== null && station.routeOffsetKm !== undefined
      ? `At ${formatKm(station.routeOffsetKm)} ${distanceUnit}${
          station.detourKm && station.detourKm >= 0.2
            ? ` · ${formatKm(station.detourKm)} ${distanceUnit} off route`
            : ''
        }`
      : `${formatKm(station.distanceKm)} ${distanceUnit} away`;

  const root = document.createElement('div');
  root.className = 'p-0.5 text-slate-900 space-y-2 min-w-[210px] max-w-[255px] font-sans';

  const header = document.createElement('div');
  header.className = 'space-y-0.5';

  const badgeRow = document.createElement('div');
  badgeRow.className = 'flex items-center gap-1.5 text-[11px] font-semibold';

  const badge = document.createElement('span');
  badge.className = `inline-flex items-center px-1.5 py-0.5 rounded ${
    isEv ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'
  }`;
  badge.textContent = isEv ? 'EV Charger' : 'Fuel Station';

  const distSpan = document.createElement('span');
  distSpan.className = 'text-slate-500';
  distSpan.textContent = distanceLabel;

  badgeRow.appendChild(badge);
  badgeRow.appendChild(distSpan);
  header.appendChild(badgeRow);

  const title = document.createElement('div');
  title.className = 'font-semibold text-sm leading-snug text-slate-900';
  title.textContent = station.name;
  header.appendChild(title);

  if (station.address) {
    const addr = document.createElement('div');
    addr.className = 'text-xs text-slate-600 leading-snug';
    addr.textContent = station.address;
    header.appendChild(addr);
  }

  if (station.connectorSummary) {
    const conn = document.createElement('div');
    conn.className = 'text-[11px] font-medium text-emerald-800 pt-0.5';
    conn.textContent = station.connectorSummary;
    header.appendChild(conn);
  }

  if (station.isOpen === true) {
    const openEl = document.createElement('div');
    openEl.className = 'text-[11px] font-medium text-emerald-700';
    openEl.textContent = 'Open 24/7';
    header.appendChild(openEl);
  }

  root.appendChild(header);

  const actions = document.createElement('div');
  actions.className = 'flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100';

  const pitBtn = document.createElement('button');
  pitBtn.type = 'button';
  pitBtn.className =
    'px-2 py-1 text-[11px] font-semibold bg-teal-800 hover:bg-teal-900 text-white rounded transition-colors cursor-pointer';
  pitBtn.textContent = isActivePitStop ? 'Pit Stop Added' : 'Route via Stop';
  pitBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onAddPitStop(station);
  });

  const navBtn = document.createElement('button');
  navBtn.type = 'button';
  navBtn.className =
    'px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded transition-colors cursor-pointer';
  navBtn.textContent = 'Go Here';
  navBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    onNavigateToStation(station);
  });

  actions.appendChild(pitBtn);
  actions.appendChild(navBtn);

  if (station.googleMapsUri) {
    const osmLink = document.createElement('a');
    osmLink.href = station.googleMapsUri;
    osmLink.target = '_blank';
    osmLink.rel = 'noopener noreferrer';
    osmLink.className = 'px-1.5 py-1 text-[11px] font-medium text-teal-800 hover:underline';
    osmLink.textContent = 'OSM';
    actions.appendChild(osmLink);
  }

  root.appendChild(actions);
  return root;
}

export const RouteLeafletMap: React.FC<RouteLeafletMapProps> = ({
  route,
  activeStepIndex,
  fitBoundsSignal,
  stations,
  selectedStationId,
  focusedStationCoords,
  liveVehiclePos,
  liveVehicleHeading,
  followVehicle,
  distanceUnit,
  onMapCenterGetterReady,
  onUserPanMap,
  onSelectStation,
  onAddPitStop,
  onNavigateToStation,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const stepLayerRef = useRef<L.LayerGroup | null>(null);
  const endpointsLayerRef = useRef<L.LayerGroup | null>(null);
  const stationsLayerRef = useRef<L.LayerGroup | null>(null);
  const stationMarkersByIdRef = useRef<Map<string, L.Marker>>(new Map());
  const vehicleMarkerRef = useRef<L.Marker | null>(null);

  const followVehicleRef = useRef(followVehicle);
  const liveVehiclePosRef = useRef(liveVehiclePos);
  const lastFitSignalRef = useRef(fitBoundsSignal);

  const callbacksRef = useRef({
    onMapCenterGetterReady,
    onUserPanMap,
    onSelectStation,
    onAddPitStop,
    onNavigateToStation,
  });

  useEffect(() => {
    callbacksRef.current = {
      onMapCenterGetterReady,
      onUserPanMap,
      onSelectStation,
      onAddPitStop,
      onNavigateToStation,
    };
  }, [
    onMapCenterGetterReady,
    onUserPanMap,
    onSelectStation,
    onAddPitStop,
    onNavigateToStation,
  ]);

  useEffect(() => {
    followVehicleRef.current = followVehicle;
    liveVehiclePosRef.current = liveVehiclePos;
  }, [followVehicle, liveVehiclePos]);

  // Mount Leaflet map instance once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: INDIA_CENTER,
      zoom: 5,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    routeLayerRef.current = L.layerGroup().addTo(map);
    stepLayerRef.current = L.layerGroup().addTo(map);
    endpointsLayerRef.current = L.layerGroup().addTo(map);
    stationsLayerRef.current = L.layerGroup().addTo(map);

    map.on('dragstart', () => {
      callbacksRef.current.onUserPanMap();
    });

    mapRef.current = map;
    callbacksRef.current.onMapCenterGetterReady(() => {
      const c = map.getCenter();
      return { lat: c.lat, lng: c.lng };
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      callbacksRef.current.onMapCenterGetterReady(null);
      map.remove();
      mapRef.current = null;
      routeLayerRef.current = null;
      stepLayerRef.current = null;
      endpointsLayerRef.current = null;
      stationsLayerRef.current = null;
      vehicleMarkerRef.current = null;
      stationMarkersByIdRef.current.clear();
    };
  }, []);

  // Draw route polyline + A/B/PitStop markers
  useEffect(() => {
    const map = mapRef.current;
    const routeLayer = routeLayerRef.current;
    const endpointsLayer = endpointsLayerRef.current;
    if (!map || !routeLayer || !endpointsLayer) return;

    routeLayer.clearLayers();
    endpointsLayer.clearLayers();

    if (!route || route.pathPoints.length < 2) return;

    const latLngs: L.LatLngExpression[] = route.pathPoints.map((pt) => [
      pt.lat,
      pt.lng,
    ]);

    L.polyline(latLngs, {
      color: '#134e4a',
      opacity: 0.3,
      weight: 9,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(routeLayer);

    L.polyline(latLngs, {
      color: '#0f766e',
      opacity: 0.92,
      weight: 5,
      lineCap: 'round',
      lineJoin: 'round',
    }).addTo(routeLayer);

    L.marker([route.originCoords.lat, route.originCoords.lng], {
      icon: createPinIcon('A', 'bg-teal-700'),
      title: `Origin: ${route.originLabel}`,
      zIndexOffset: 300,
    }).addTo(endpointsLayer);

    L.marker([route.destinationCoords.lat, route.destinationCoords.lng], {
      icon: createPinIcon('B', 'bg-slate-900'),
      title: `Destination: ${route.destinationLabel}`,
      zIndexOffset: 300,
    }).addTo(endpointsLayer);

    if (route.pitStop) {
      L.marker([route.pitStop.coords.lat, route.pitStop.coords.lng], {
        icon: createPinIcon('S', 'bg-amber-600'),
        title: `Pit Stop: ${route.pitStop.name}`,
        zIndexOffset: 400,
      }).addTo(endpointsLayer);
    }

    const fitTriggeredExplicitly = lastFitSignalRef.current !== fitBoundsSignal;
    lastFitSignalRef.current = fitBoundsSignal;

    if (
      fitTriggeredExplicitly ||
      !followVehicleRef.current ||
      !liveVehiclePosRef.current
    ) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [44, 44], animate: true });
    }
  }, [route, fitBoundsSignal]);

  // Highlight active turn segment and marker
  useEffect(() => {
    const map = mapRef.current;
    const stepLayer = stepLayerRef.current;
    if (!map || !stepLayer) return;

    stepLayer.clearLayers();
    if (!route || activeStepIndex === null) return;
    const step = route.steps[activeStepIndex];
    if (!step) return;

    if (step.pathPoints.length >= 2) {
      L.polyline(
        step.pathPoints.map((pt) => [pt.lat, pt.lng] as L.LatLngExpression),
        {
          color: '#f59e0b',
          opacity: 1,
          weight: 7,
          lineCap: 'round',
        }
      ).addTo(stepLayer);
    }

    const focusPoint = step.startCoords || step.pathPoints[0] || null;
    if (focusPoint && !liveVehiclePos) {
      L.marker([focusPoint.lat, focusPoint.lng], {
        icon: createTurnIcon(),
        title: `Turn ${activeStepIndex + 1}: ${step.instruction}`,
        zIndexOffset: 500,
      }).addTo(stepLayer);
    }

    if (focusPoint && (!followVehicle || !liveVehiclePos)) {
      map.setView([focusPoint.lat, focusPoint.lng], Math.max(map.getZoom(), 14), {
        animate: true,
      });
    }
  }, [route, activeStepIndex, followVehicle, liveVehiclePos]);

  // Render and smoothly update moving live GPS vehicle marker
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!liveVehiclePos) {
      if (vehicleMarkerRef.current) {
        vehicleMarkerRef.current.remove();
        vehicleMarkerRef.current = null;
      }
      return;
    }

    const icon = createLiveVehicleIcon(liveVehicleHeading);
    if (!vehicleMarkerRef.current) {
      vehicleMarkerRef.current = L.marker(
        [liveVehiclePos.lat, liveVehiclePos.lng],
        {
          icon,
          title: 'Live GPS Vehicle Navigator',
          zIndexOffset: 1000,
        }
      ).addTo(map);
    } else {
      vehicleMarkerRef.current.setLatLng([liveVehiclePos.lat, liveVehiclePos.lng]);
      vehicleMarkerRef.current.setIcon(icon);
    }

    if (followVehicle) {
      map.setView(
        [liveVehiclePos.lat, liveVehiclePos.lng],
        Math.max(map.getZoom(), 15),
        { animate: true }
      );
    }
  }, [liveVehiclePos, liveVehicleHeading, followVehicle]);

  // Render Fuel & EV Station markers and interactive popups
  useEffect(() => {
    const stationsLayer = stationsLayerRef.current;
    if (!stationsLayer) return;

    stationsLayer.clearLayers();
    stationMarkersByIdRef.current.clear();

    const activePitId = route?.pitStop?.id ?? null;

    for (const st of stations) {
      const isSelected = selectedStationId === st.id;
      const isPitStop = activePitId === st.id;
      const marker = L.marker([st.coords.lat, st.coords.lng], {
        icon: createStationIcon(st.kind, isSelected || isPitStop),
        title: `${st.name} (${st.kind === 'ev' ? 'EV Charging Station' : 'Fuel Station'})`,
        zIndexOffset: isSelected || isPitStop ? 600 : 200,
      });

      const popupEl = buildStationPopupNode(
        st,
        isPitStop,
        distanceUnit,
        (picked) => callbacksRef.current.onAddPitStop(picked),
        (picked) => callbacksRef.current.onNavigateToStation(picked)
      );

      marker.bindPopup(popupEl, { maxWidth: 270 });
      marker.on('click', () => {
        callbacksRef.current.onSelectStation(st.id);
      });
      marker.on('popupclose', () => {
        callbacksRef.current.onSelectStation(null);
      });

      marker.addTo(stationsLayer);
      stationMarkersByIdRef.current.set(st.id, marker);

      if (isSelected) {
        marker.openPopup();
      }
    }
  }, [stations, selectedStationId, route?.pitStop?.id, distanceUnit]);

  // Pan to focused station when clicked in the list
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusedStationCoords) return;
    map.setView(
      [focusedStationCoords.lat, focusedStationCoords.lng],
      Math.max(map.getZoom(), 13),
      { animate: true }
    );
  }, [focusedStationCoords]);

  return (
    <div
      ref={containerRef}
      data-testid="leaflet-map-container"
      className="w-full h-full z-0"
    />
  );
};
