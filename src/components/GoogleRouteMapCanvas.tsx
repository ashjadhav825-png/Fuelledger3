import React, { useEffect, useImperativeHandle, useRef } from 'react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { DistanceUnit } from '../types/vehicle';
import {
  LatLngPoint,
  NearbyStation,
  computeRoutePathLengthKm,
  findClosestPointOnPath,
  formatEvConnectorsSummary,
  getOption3CheckpointBudget,
  haversineDistanceKm,
  isQuotaExceededError,
  sampleRouteCheckpoints,
  toLatLngPoint,
} from '../utils/weatherRouteUtils';
import type { MappedRouteSummary, RouteStepSummary } from './RouteWeatherView';
import { StationMapMarkers } from './StationMapMarkers';

const GMP_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';
const INDIA_CENTER: google.maps.LatLngLiteral = { lat: 20.5937, lng: 78.9629 };

export interface GoogleRouteEngineHandle {
  isReady: () => boolean;
  computeRoute: (params: {
    originLabel: string;
    destinationLabel: string;
    originCoords?: LatLngPoint;
    destinationCoords?: LatLngPoint;
    pitStop?: NearbyStation | null;
    travelMode: 'DRIVING' | 'TWO_WHEELER';
    avoidTolls: boolean;
    avoidHighways: boolean;
  }) => Promise<Omit<MappedRouteSummary, 'originWeather' | 'destinationWeather'>>;
  searchNearby: (center: LatLngPoint) => Promise<NearbyStation[]>;
  searchAlongRoute: (route: MappedRouteSummary) => Promise<NearbyStation[]>;
}

interface GoogleRouteMapCanvasProps {
  engineRef: React.MutableRefObject<GoogleRouteEngineHandle | null>;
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
  onRoutesLibReady?: () => void;
}

function mapPlaceToStation(
  place: google.maps.places.Place,
  refCoords: LatLngPoint,
  routePath?: LatLngPoint[]
): NearbyStation | null {
  const coords = toLatLngPoint(place.location);
  if (!coords) return null;

  const isEv = place.primaryType === 'electric_vehicle_charging_station';
  const evInfo = isEv ? formatEvConnectorsSummary(place.evChargeOptions) : null;
  const closest =
    routePath && routePath.length >= 2
      ? findClosestPointOnPath(coords, routePath)
      : null;

  return {
    id: place.id || `${coords.lat.toFixed(5)},${coords.lng.toFixed(5)}`,
    name: place.displayName || (isEv ? 'EV Charging Station' : 'Fuel Station'),
    address: place.formattedAddress || '',
    kind: isEv ? 'ev' : 'fuel',
    coords,
    distanceKm: haversineDistanceKm(refCoords, coords),
    routeOffsetKm: closest ? closest.progressKm : null,
    detourKm: closest ? closest.distanceKm : null,
    googleMapsUri: place.googleMapsURI || null,
    isOpen: null,
    connectorCount: evInfo?.connectorCount ?? 0,
    connectorSummary: evInfo?.summary ?? null,
  };
}

const GoogleRouteBridge: React.FC<GoogleRouteMapCanvasProps> = ({
  engineRef,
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
  onRoutesLibReady,
}) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const placesLib = useMapsLibrary('places');

  const routePolylinesRef = useRef<google.maps.Polyline[]>([]);
  const stepPolylineRef = useRef<google.maps.Polyline | null>(null);
  const lastFitSignalRef = useRef(fitBoundsSignal);

  useEffect(() => {
    if (routesLib) {
      onRoutesLibReady?.();
    }
  }, [routesLib, onRoutesLibReady]);

  useEffect(() => {
    if (!map) {
      onMapCenterGetterReady(null);
      return;
    }
    onMapCenterGetterReady(() => {
      const c = map.getCenter();
      return c ? { lat: c.lat(), lng: c.lng() } : null;
    });
    return () => onMapCenterGetterReady(null);
  }, [map, onMapCenterGetterReady]);

  useImperativeHandle(
    engineRef,
    () => ({
      isReady: () => Boolean(routesLib),
      async computeRoute({
        originLabel,
        destinationLabel,
        originCoords,
        destinationCoords,
        pitStop,
        travelMode,
        avoidTolls,
        avoidHighways,
      }) {
        if (!routesLib) {
          throw new Error('Google Routes library is still loading.');
        }

        const request: google.maps.routes.ComputeRoutesRequest = {
          origin: originCoords || originLabel,
          destination: destinationCoords || destinationLabel,
          intermediates: pitStop ? [{ location: pitStop.coords }] : undefined,
          travelMode,
          routeModifiers: {
            avoidTolls,
            avoidHighways,
          },
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport', 'legs'],
          internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
        };

        try {
          const { routes } = await routesLib.Route.computeRoutes(request);
          const primary = routes?.[0];
          if (!primary) {
            throw new Error(
              'No drivable route found between these two locations.'
            );
          }

          const rawPath = primary.path || [];
          const pathPoints: LatLngPoint[] = rawPath
            .map((pt) => toLatLngPoint(pt))
            .filter((pt): pt is LatLngPoint => pt !== null);

          const legs = primary.legs || [];
          const steps: RouteStepSummary[] = legs.flatMap((leg) =>
            (leg.steps || []).map((st) => {
              const stepPath = (st.path || [])
                .map((p) => toLatLngPoint(p))
                .filter((p): p is LatLngPoint => p !== null);
              return {
                instruction: st.instructions || 'Continue on route',
                maneuver: st.maneuver || null,
                distanceMeters: st.distanceMeters ?? 0,
                durationMillis: st.staticDurationMillis ?? 0,
                startCoords:
                  toLatLngPoint(st.startLocation) ||
                  stepPath[0] ||
                  null,
                pathPoints: stepPath,
              };
            })
          );

          const startPt =
            pathPoints[0] ||
            toLatLngPoint(legs[0]?.startLocation) ||
            originCoords;
          const endPt =
            pathPoints[pathPoints.length - 1] ||
            toLatLngPoint(legs[legs.length - 1]?.endLocation) ||
            destinationCoords;

          if (!startPt || !endPt || pathPoints.length < 2) {
            throw new Error('Route coordinates were incomplete.');
          }

          return {
            originLabel,
            destinationLabel,
            distanceMeters: primary.distanceMeters ?? 0,
            durationMillis: primary.durationMillis ?? 0,
            travelMode,
            originCoords: startPt,
            destinationCoords: endPt,
            pathPoints,
            steps,
            pitStop: pitStop ?? null,
          };
        } catch (err) {
          if (isQuotaExceededError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          throw err;
        }
      },

      async searchNearby(center: LatLngPoint) {
        if (!placesLib) {
          throw new Error('Google Places library is still loading.');
        }
        try {
          const { places } = await placesLib.Place.searchNearby({
            fields: [
              'id',
              'displayName',
              'formattedAddress',
              'location',
              'primaryType',
              'googleMapsURI',
              'evChargeOptions',
            ],
            locationRestriction: {
              center,
              radius: 12000,
            },
            includedPrimaryTypes: [
              'gas_station',
              'electric_vehicle_charging_station',
            ],
            maxResultCount: 18,
            rankPreference: 'DISTANCE',
            internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
          });

          return (places || [])
            .map((p) => mapPlaceToStation(p, center))
            .filter((s): s is NearbyStation => s !== null)
            .sort((a, b) => a.distanceKm - b.distanceKm);
        } catch (err) {
          if (isQuotaExceededError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          throw err;
        }
      },

      async searchAlongRoute(activeRoute: MappedRouteSummary) {
        if (!placesLib) {
          throw new Error('Google Places library is still loading.');
        }

        // Option 3: only 1-2 compact searches on user demand instead of 3+ auto-searches
        const routeKm = computeRoutePathLengthKm(activeRoute.pathPoints);
        const checkpointBudget = getOption3CheckpointBudget(routeKm);
        const checkpoints = sampleRouteCheckpoints(
          activeRoute.pathPoints,
          checkpointBudget
        );

        try {
          const batchResults = await Promise.all(
            checkpoints.map((cp) =>
              placesLib.Place.searchNearby({
                fields: [
                  'id',
                  'displayName',
                  'formattedAddress',
                  'location',
                  'primaryType',
                  'googleMapsURI',
                  'evChargeOptions',
                ],
                locationRestriction: {
                  center: cp,
                  radius: 15000,
                },
                includedPrimaryTypes: [
                  'gas_station',
                  'electric_vehicle_charging_station',
                ],
                maxResultCount: 18,
                rankPreference: 'DISTANCE',
                internalUsageAttributionIds: [GMP_ATTRIBUTION_ID],
              })
            )
          );

          const deduped = new Map<string, NearbyStation>();
          for (const res of batchResults) {
            for (const place of res.places || []) {
              const mapped = mapPlaceToStation(
                place,
                activeRoute.originCoords,
                activeRoute.pathPoints
              );
              if (mapped && !deduped.has(mapped.id)) {
                deduped.set(mapped.id, mapped);
              }
            }
          }

          const all = Array.from(deduped.values());
          const corridor = all.filter(
            (st) =>
              st.detourKm === null ||
              st.detourKm === undefined ||
              st.detourKm <= 12
          );
          const list = corridor.length >= 4 ? corridor : all;
          return list.sort(
            (a, b) =>
              (a.routeOffsetKm ?? a.distanceKm) -
              (b.routeOffsetKm ?? b.distanceKm)
          );
        } catch (err) {
          if (isQuotaExceededError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          throw err;
        }
      },
    }),
    [routesLib, placesLib]
  );

  // Draw main route polyline and fit bounds
  useEffect(() => {
    routePolylinesRef.current.forEach((p) => p.setMap(null));
    routePolylinesRef.current = [];

    if (!map || !route || route.pathPoints.length < 2) return;

    const halo = new google.maps.Polyline({
      path: route.pathPoints,
      geodesic: true,
      strokeColor: '#134e4a',
      strokeOpacity: 0.3,
      strokeWeight: 9,
      map,
    });

    const line = new google.maps.Polyline({
      path: route.pathPoints,
      geodesic: true,
      strokeColor: '#0f766e',
      strokeOpacity: 0.94,
      strokeWeight: 5,
      map,
    });

    routePolylinesRef.current = [halo, line];

    const fitTriggered = lastFitSignalRef.current !== fitBoundsSignal;
    lastFitSignalRef.current = fitBoundsSignal;

    if (fitTriggered || !followVehicle || !liveVehiclePos) {
      const bounds = new google.maps.LatLngBounds();
      for (const pt of route.pathPoints) {
        bounds.extend(pt);
      }
      map.fitBounds(bounds, 44);
    }

    return () => {
      routePolylinesRef.current.forEach((p) => p.setMap(null));
      routePolylinesRef.current = [];
    };
  }, [map, route, fitBoundsSignal, followVehicle, liveVehiclePos]);

  // Highlight active navigation turn segment
  useEffect(() => {
    if (stepPolylineRef.current) {
      stepPolylineRef.current.setMap(null);
      stepPolylineRef.current = null;
    }
    if (!map || !route || activeStepIndex === null) return;
    const step = route.steps[activeStepIndex];
    if (!step) return;

    if (step.pathPoints.length >= 2) {
      stepPolylineRef.current = new google.maps.Polyline({
        path: step.pathPoints,
        geodesic: true,
        strokeColor: '#f59e0b',
        strokeOpacity: 1,
        strokeWeight: 7,
        zIndex: 400,
        map,
      });
    }

    const focusPoint = step.startCoords || step.pathPoints[0] || null;
    if (focusPoint && (!followVehicle || !liveVehiclePos)) {
      map.panTo(focusPoint);
      if ((map.getZoom() ?? 0) < 14) {
        map.setZoom(14);
      }
    }

    return () => {
      if (stepPolylineRef.current) {
        stepPolylineRef.current.setMap(null);
        stepPolylineRef.current = null;
      }
    };
  }, [map, route, activeStepIndex, followVehicle, liveVehiclePos]);

  // Follow live vehicle when enabled
  useEffect(() => {
    if (!map || !liveVehiclePos || !followVehicle) return;
    map.panTo(liveVehiclePos);
    if ((map.getZoom() ?? 0) < 15) {
      map.setZoom(15);
    }
  }, [map, liveVehiclePos, followVehicle]);

  // Focus selected station
  useEffect(() => {
    if (!map || !focusedStationCoords) return;
    map.panTo(focusedStationCoords);
    if ((map.getZoom() ?? 0) < 13) {
      map.setZoom(13);
    }
  }, [map, focusedStationCoords]);

  const activeTurnPoint =
    route && activeStepIndex !== null
      ? route.steps[activeStepIndex]?.startCoords ||
        route.steps[activeStepIndex]?.pathPoints[0] ||
        null
      : null;

  return (
    <>
      {route && (
        <>
          <AdvancedMarker
            position={route.originCoords}
            title={`Origin: ${route.originLabel}`}
            zIndex={300}
          >
            <div className="w-7 h-7 rounded-full bg-teal-700 text-white border-2 border-white shadow-md flex items-center justify-center font-sans text-xs font-bold">
              A
            </div>
          </AdvancedMarker>

          <AdvancedMarker
            position={route.destinationCoords}
            title={`Destination: ${route.destinationLabel}`}
            zIndex={300}
          >
            <div className="w-7 h-7 rounded-full bg-slate-900 text-white border-2 border-white shadow-md flex items-center justify-center font-sans text-xs font-bold">
              B
            </div>
          </AdvancedMarker>

          {route.pitStop && (
            <AdvancedMarker
              position={route.pitStop.coords}
              title={`Pit Stop: ${route.pitStop.name}`}
              zIndex={400}
            >
              <div className="w-7 h-7 rounded-full bg-amber-600 text-white border-2 border-white shadow-md flex items-center justify-center font-sans text-xs font-bold">
                S
              </div>
            </AdvancedMarker>
          )}
        </>
      )}

      {activeTurnPoint && !liveVehiclePos && (
        <AdvancedMarker
          position={activeTurnPoint}
          title="Current navigation turn"
          zIndex={500}
        >
          <div className="w-8 h-8 rounded-full bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-white">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white" aria-hidden="true">
              <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z" />
            </svg>
          </div>
        </AdvancedMarker>
      )}

      {liveVehiclePos && (
        <AdvancedMarker
          position={liveVehiclePos}
          title="Live GPS Vehicle Navigator"
          zIndex={1000}
        >
          <div
            data-testid="live-vehicle-marker"
            className="relative flex items-center justify-center w-11 h-11"
          >
            <span className="absolute inset-0 rounded-full bg-sky-500/25 animate-ping motion-reduce:animate-none" />
            <div className="relative w-9 h-9 rounded-full bg-sky-600 border-2 border-white shadow-lg flex items-center justify-center text-white">
              <svg viewBox="0 0 24 24" className="w-5 h-5 fill-white" aria-hidden="true">
                <g transform={`rotate(${Math.round(liveVehicleHeading)} 12 12)`}>
                  <path d="M12 2L4.5 20.29l.71.71L12 18l6.79 3 .71-.71z" />
                </g>
              </svg>
            </div>
          </div>
        </AdvancedMarker>
      )}

      <StationMapMarkers
        stations={stations}
        selectedStationId={selectedStationId}
        activePitStopId={route?.pitStop?.id ?? null}
        distanceUnit={distanceUnit}
        onSelectStation={onSelectStation}
        onAddPitStop={onAddPitStop}
        onNavigateToStation={onNavigateToStation}
      />
    </>
  );
};

export const GoogleRouteMapCanvas: React.FC<GoogleRouteMapCanvasProps> = (
  props
) => {
  return (
    <div
      data-testid="google-map-container"
      className="w-full h-full"
    >
      <GoogleMap
        mapId="DEMO_MAP_ID"
        defaultCenter={INDIA_CENTER}
        defaultZoom={5}
        gestureHandling="greedy"
        mapTypeControl={false}
        streetViewControl={false}
        fullscreenControl={false}
        internalUsageAttributionIds={[GMP_ATTRIBUTION_ID]}
        onDragstart={props.onUserPanMap}
        style={{ width: '100%', height: '100%' }}
      >
        <GoogleRouteBridge {...props} />
      </GoogleMap>
    </div>
  );
};
