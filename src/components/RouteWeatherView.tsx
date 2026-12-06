import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  ExternalLink,
  Flag,
  Fuel,
  Gauge,
  GitMerge,
  LocateFixed,
  Mic,
  MicOff,
  Navigation,
  Radio,
  RotateCcw,
  Route as RouteIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  DistanceUnit,
  DrivingMode,
  EfficiencyUnit,
  Vehicle,
} from '../types/vehicle';
import {
  calculateTripFuelCost,
  convertKmplToDisplay,
  formatCurrency,
  getFuelUnitLabel,
  getMileageLabel,
} from '../utils/fuelCalculations';
import {
  formatVoiceTurnAnnouncement,
  parseVoiceNavCommand,
} from '../utils/futuristicFeatures';
import {
  LatLngPoint,
  ManeuverKind,
  NearbyStation,
  RouteWeatherResponse,
  StationAnchorMode,
  StationFilterType,
  computeBearingDeg,
  computeRoutePathLengthKm,
  deriveWeatherDrivingAdvisory,
  findCurrentTurnStepIndex,
  formatDurationMillis,
  getDefaultStationFilterForFuelType,
  getManeuverKind,
  getOption3CheckpointBudget,
  getRecommendedTravelMode,
  haversineDistanceKm,
  isQuotaExceededError,
  metersToDistanceUnit,
  shouldRerouteFromLivePosition,
} from '../utils/weatherRouteUtils';
import { safeParseJsonResponse } from '../utils/safeFetchJson';
import {
  GoogleRouteEngineHandle,
  GoogleRouteMapCanvas,
} from './GoogleRouteMapCanvas';
import { AnimatedNumber } from './InteractivePrimitives';
import { NearbyStationsPanel } from './NearbyStationsPanel';
import { PlaceSearchInput, SelectedPlaceValue } from './PlaceSearchInput';
import { RouteLeafletMap } from './RouteLeafletMap';
import { WeatherSceneAnimated } from './WeatherSceneAnimated';

export interface RouteStepSummary {
  instruction: string;
  maneuver: string | null;
  distanceMeters: number;
  durationMillis: number;
  startCoords: LatLngPoint | null;
  pathPoints: LatLngPoint[];
}

export interface MappedRouteSummary {
  originLabel: string;
  destinationLabel: string;
  distanceMeters: number;
  durationMillis: number;
  travelMode: 'DRIVING' | 'TWO_WHEELER';
  originCoords: LatLngPoint;
  destinationCoords: LatLngPoint;
  pathPoints: LatLngPoint[];
  steps: RouteStepSummary[];
  originWeather: RouteWeatherResponse | null;
  destinationWeather: RouteWeatherResponse | null;
  pitStop?: NearbyStation | null;
}

interface RouteWeatherViewProps {
  useGoogleMaps?: boolean;
  vehicles: Vehicle[];
  selectedVehicle: Vehicle;
  onSelectVehicle: (vehicle: Vehicle) => void;
  distanceUnit: DistanceUnit;
  efficiencyUnit: EfficiencyUnit;
  currency: CurrencyCode;
  isRoundTrip: boolean;
  onRoundTripChange: (roundTrip: boolean) => void;
  drivingMode: DrivingMode;
  customMileageKmPerUnit: number;
  fuelPricePerUnit: number;
  passengers: number;
  mappedRoute: MappedRouteSummary | null;
  corridorOverride?: { origin: string; destination: string; key: number } | null;
  onRouteComputed: (route: MappedRouteSummary) => void;
  onGoToCalculator: () => void;
}

const INDIAN_CORRIDOR_PRESETS = [
  {
    label: 'Mumbai → Pune',
    origin: 'Mumbai, Maharashtra, India',
    destination: 'Pune, Maharashtra, India',
    originCoords: { lat: 19.076, lng: 72.8777 },
    destinationCoords: { lat: 18.5204, lng: 73.8567 },
  },
  {
    label: 'Delhi → Jaipur',
    origin: 'New Delhi, Delhi, India',
    destination: 'Jaipur, Rajasthan, India',
    originCoords: { lat: 28.6139, lng: 77.209 },
    destinationCoords: { lat: 26.9124, lng: 75.7873 },
  },
  {
    label: 'Bengaluru → Mysuru',
    origin: 'Bengaluru, Karnataka, India',
    destination: 'Mysuru, Karnataka, India',
    originCoords: { lat: 12.9716, lng: 77.5946 },
    destinationCoords: { lat: 12.2958, lng: 76.6394 },
  },
  {
    label: 'Chennai → Puducherry',
    origin: 'Chennai, Tamil Nadu, India',
    destination: 'Puducherry, India',
    originCoords: { lat: 13.0827, lng: 80.2707 },
    destinationCoords: { lat: 11.9416, lng: 79.8083 },
  },
];

const ManeuverIcon: React.FC<{ kind: ManeuverKind; className?: string }> = ({
  kind,
  className = 'w-4 h-4',
}) => {
  switch (kind) {
    case 'left':
      return <CornerUpLeft className={className} aria-hidden="true" />;
    case 'right':
      return <CornerUpRight className={className} aria-hidden="true" />;
    case 'uturn':
    case 'roundabout':
      return <RotateCcw className={className} aria-hidden="true" />;
    case 'merge':
      return <GitMerge className={className} aria-hidden="true" />;
    case 'ramp':
      return <ArrowRight className={className} aria-hidden="true" />;
    case 'arrive':
      return <Flag className={className} aria-hidden="true" />;
    default:
      return <ArrowUp className={className} aria-hidden="true" />;
  }
};

async function fetchRouteEndpointWeather(
  coords: LatLngPoint
): Promise<{ data: RouteWeatherResponse | null; error: string | null }> {
  try {
    const res = await fetch(
      `/api/weather?lat=${encodeURIComponent(coords.lat)}&lng=${encodeURIComponent(coords.lng)}`
    );
    const { data: body } = await safeParseJsonResponse<
      RouteWeatherResponse & { error?: { message?: string } | string }
    >(res);

    if (!res.ok || !body) {
      const msg =
        typeof body?.error === 'string'
          ? body.error
          : body?.error?.message || `Weather unavailable (${res.status})`;
      if (res.status === 429 || isQuotaExceededError(msg)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      return { data: null, error: msg };
    }

    return { data: body, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Unable to reach weather service.',
    };
  }
}

export const RouteWeatherView: React.FC<RouteWeatherViewProps> = ({
  useGoogleMaps = false,
  vehicles,
  selectedVehicle,
  onSelectVehicle,
  distanceUnit,
  efficiencyUnit,
  currency,
  isRoundTrip,
  onRoundTripChange,
  drivingMode,
  customMileageKmPerUnit,
  fuelPricePerUnit,
  passengers,
  mappedRoute,
  corridorOverride,
  onRouteComputed,
  onGoToCalculator,
}) => {
  const prefersReducedMotion = useReducedMotion();

  const [originText, setOriginText] = useState(
    corridorOverride?.origin ||
      mappedRoute?.originLabel ||
      'Mumbai, Maharashtra, India'
  );
  const [destinationText, setDestinationText] = useState(
    corridorOverride?.destination ||
      mappedRoute?.destinationLabel ||
      'Pune, Maharashtra, India'
  );
  const [originCoordsOverride, setOriginCoordsOverride] = useState<
    LatLngPoint | undefined
  >(mappedRoute?.originCoords ?? { lat: 19.076, lng: 72.8777 });
  const [destinationCoordsOverride, setDestinationCoordsOverride] = useState<
    LatLngPoint | undefined
  >(mappedRoute?.destinationCoords ?? { lat: 18.5204, lng: 73.8567 });

  const [travelModePref, setTravelModePref] = useState<
    'AUTO' | 'DRIVING' | 'TWO_WHEELER'
  >('AUTO');
  const [avoidTolls, setAvoidTolls] = useState(false);
  const [avoidHighways, setAvoidHighways] = useState(false);

  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);
  const [weatherFocus, setWeatherFocus] = useState<'destination' | 'origin'>(
    'destination'
  );
  const [showSteps, setShowSteps] = useState(false);

  const [activeStepIndex, setActiveStepIndex] = useState<number | null>(null);
  const [fitBoundsSignal, setFitBoundsSignal] = useState(0);

  // Nearby Fuel & EV Charging Stations state (default: Entire Route)
  const [stationFilter, setStationFilter] = useState<StationFilterType>(() =>
    getDefaultStationFilterForFuelType(selectedVehicle.fuelType)
  );
  const [stationAnchorMode, setStationAnchorMode] =
    useState<StationAnchorMode>('along-route');
  const [customAnchorCoords, setCustomAnchorCoords] =
    useState<LatLngPoint | null>(null);
  const [allStations, setAllStations] = useState<NearbyStation[]>([]);
  const totalFuelCount = useMemo(
    () => allStations.filter((st) => st.kind === 'fuel').length,
    [allStations]
  );
  const totalEvCount = useMemo(
    () => allStations.filter((st) => st.kind === 'ev').length,
    [allStations]
  );
  const stations = useMemo(
    () =>
      stationFilter === 'all'
        ? allStations
        : allStations.filter((st) => st.kind === stationFilter),
    [allStations, stationFilter]
  );
  const [stationsLoading, setStationsLoading] = useState(false);
  const [stationsError, setStationsError] = useState<string | null>(null);
  const [hasSearchedStations, setHasSearchedStations] = useState(false);
  const [googleRoutesReady, setGoogleRoutesReady] = useState(false);
  const [selectedStationId, setSelectedStationId] = useState<string | null>(
    null
  );
  const [focusedStationCoords, setFocusedStationCoords] =
    useState<LatLngPoint | null>(null);
  const [activePitStop, setActivePitStop] = useState<NearbyStation | null>(
    mappedRoute?.pitStop ?? null
  );

  // Live GPS Vehicle Navigator state (uses navigator.geolocation.watchPosition)
  const [isLiveTracking, setIsLiveTracking] = useState(false);
  const [liveGpsPos, setLiveGpsPos] = useState<LatLngPoint | null>(null);
  const [liveHeading, setLiveHeading] = useState(0);
  const [liveSpeedKmh, setLiveSpeedKmh] = useState<number | null>(null);
  const [liveAccuracyM, setLiveAccuracyM] = useState<number | null>(null);
  const [liveGpsError, setLiveGpsError] = useState<string | null>(null);
  const [liveGpsPermissionDenied, setLiveGpsPermissionDenied] = useState(false);
  const [followVehicle, setFollowVehicle] = useState(true);

  // Voice Co-Pilot state (Web Speech API)
  const [voiceGuidanceEnabled, setVoiceGuidanceEnabled] = useState(false);
  const [voiceListening, setVoiceListening] = useState(false);
  const [lastVoiceStatus, setLastVoiceStatus] = useState<string | null>(null);
  const speechRecRef = useRef<{ stop: () => void } | null>(null);

  const isInEmbeddedFrame =
    typeof window !== 'undefined' && window.self !== window.top;
  const speechSynthesisSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;
  const speechRecognitionSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );

  const googleEngineRef = useRef<GoogleRouteEngineHandle | null>(null);
  const mapCenterGetterRef = useRef<(() => LatLngPoint | null) | null>(null);
  const routeCacheRef = useRef<Record<string, MappedRouteSummary>>({});
  const stationCacheRef = useRef<Record<string, NearbyStation[]>>({});
  const lastRouteStationKeyRef = useRef<string | null>(null);
  const autoLoadedRef = useRef(Boolean(mappedRoute));
  const lastFuelTypeRef = useRef(selectedVehicle.fuelType);
  const watchIdRef = useRef<number | null>(null);
  const lastGpsPosRef = useRef<LatLngPoint | null>(null);
  const mappedRouteRef = useRef<MappedRouteSummary | null>(mappedRoute);
  const destinationTextRef = useRef(destinationText);
  const destinationCoordsOverrideRef = useRef(destinationCoordsOverride);
  const gpsOriginAnchoredRef = useRef(false);
  const lastLiveRerouteRef = useRef<{ pos: LatLngPoint; atMs: number } | null>(
    null
  );
  const computeRouteRef = useRef<
    (
      origInput: string,
      destInput: string,
      origCoords?: LatLngPoint,
      destCoords?: LatLngPoint,
      modeOverride?: 'DRIVING' | 'TWO_WHEELER',
      pitStopOverride?: NearbyStation | null,
      options?: { preserveLiveView?: boolean }
    ) => Promise<void>
  >(async () => {});

  useEffect(() => {
    mappedRouteRef.current = mappedRoute;
  }, [mappedRoute]);

  useEffect(() => {
    destinationTextRef.current = destinationText;
    destinationCoordsOverrideRef.current = destinationCoordsOverride;
  }, [destinationText, destinationCoordsOverride]);

  useEffect(() => {
    return () => {
      if (
        watchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  const effectiveTravelMode: 'DRIVING' | 'TWO_WHEELER' =
    travelModePref === 'AUTO'
      ? getRecommendedTravelMode(selectedVehicle.category)
      : travelModePref;

  // Automatically switch to EV Chargers when user chooses an Electric vehicle
  useEffect(() => {
    if (lastFuelTypeRef.current !== selectedVehicle.fuelType) {
      const wasElectric = lastFuelTypeRef.current === 'Electric';
      const isElectric = selectedVehicle.fuelType === 'Electric';
      lastFuelTypeRef.current = selectedVehicle.fuelType;
      if (wasElectric !== isElectric) {
        setStationFilter(
          getDefaultStationFilterForFuelType(selectedVehicle.fuelType)
        );
      }
    }
  }, [selectedVehicle.fuelType]);

  const getRouteStationCacheKey = useCallback(
    (route: MappedRouteSummary) =>
      `${useGoogleMaps ? 'gmp' : 'osm'}|route|${route.originCoords.lat.toFixed(3)},${route.originCoords.lng.toFixed(3)}|${route.destinationCoords.lat.toFixed(3)},${route.destinationCoords.lng.toFixed(3)}|${route.pitStop?.id ?? 'none'}`,
    [useGoogleMaps]
  );

  const readStationCache = useCallback((key: string): NearbyStation[] | null => {
    if (stationCacheRef.current[key]) return stationCacheRef.current[key];
    try {
      const raw = sessionStorage.getItem(`fl_st_v2_${key}`);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as NearbyStation[];
      if (Array.isArray(parsed)) {
        stationCacheRef.current[key] = parsed;
        return parsed;
      }
    } catch {
      // Ignore storage read errors
    }
    return null;
  }, []);

  const writeStationCache = useCallback((key: string, items: NearbyStation[]) => {
    stationCacheRef.current[key] = items;
    try {
      sessionStorage.setItem(`fl_st_v2_${key}`, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const fetchNearbyStations = useCallback(
    async (anchorCoords: LatLngPoint) => {
      const baseKey = `${useGoogleMaps ? 'gmp' : 'osm'}|${anchorCoords.lat.toFixed(3)},${anchorCoords.lng.toFixed(3)}`;
      const allCached = readStationCache(`${baseKey}|all`);
      if (allCached) {
        setHasSearchedStations(true);
        setStationsError(null);
        setAllStations(allCached);
        return;
      }

      setHasSearchedStations(true);
      setStationsLoading(true);
      setStationsError(null);

      try {
        let allItems: NearbyStation[] = [];
        if (useGoogleMaps && googleEngineRef.current) {
          allItems = await googleEngineRef.current.searchNearby(anchorCoords);
        } else {
          const res = await fetch('/api/stations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'nearby',
              center: anchorCoords,
              radiusMeters: 12000,
              filter: 'all',
            }),
          });
          const { data: body } = await safeParseJsonResponse<{
            stations?: NearbyStation[];
            error?: string;
          }>(res);
          if (!res.ok || !body) {
            throw new Error(
              body?.error ||
                `Unable to fetch nearby fuel & EV stations right now (${res.status}).`
            );
          }
          allItems = Array.isArray(body.stations) ? body.stations : [];
        }

        writeStationCache(`${baseKey}|all`, allItems);
        setAllStations(allItems);
        setStationsLoading(false);
      } catch (err: unknown) {
        setStationsLoading(false);
        setStationsError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch nearby fuel & EV stations right now.'
        );
      }
    },
    [useGoogleMaps, readStationCache, writeStationCache]
  );

  const fetchStationsAlongRoute = useCallback(
    async (route: MappedRouteSummary) => {
      if (route.pathPoints.length < 2) return;

      const routeKeyBase = getRouteStationCacheKey(route);
      const allCached = readStationCache(`${routeKeyBase}|all`);
      if (allCached) {
        setHasSearchedStations(true);
        setStationsError(null);
        setAllStations(allCached);
        return;
      }

      setHasSearchedStations(true);
      setStationsLoading(true);
      setStationsError(null);

      try {
        let allItems: NearbyStation[] = [];
        if (useGoogleMaps && googleEngineRef.current) {
          allItems = await googleEngineRef.current.searchAlongRoute(route);
        } else {
          const routeKm = computeRoutePathLengthKm(route.pathPoints);
          const maxCheckpoints = getOption3CheckpointBudget(routeKm);
          const res = await fetch('/api/stations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'along-route',
              pathPoints: route.pathPoints,
              filter: 'all',
              maxCheckpoints,
            }),
          });
          const { data: body } = await safeParseJsonResponse<{
            stations?: NearbyStation[];
            error?: string;
          }>(res);
          if (!res.ok || !body) {
            throw new Error(
              body?.error ||
                `Unable to fetch fuel & EV stations along route (${res.status}).`
            );
          }
          allItems = Array.isArray(body.stations) ? body.stations : [];
        }

        writeStationCache(`${routeKeyBase}|all`, allItems);
        setAllStations(allItems);
        setStationsLoading(false);
      } catch (err: unknown) {
        setStationsLoading(false);
        setStationsError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch fuel & EV stations along route.'
        );
      }
    },
    [useGoogleMaps, getRouteStationCacheKey, readStationCache, writeStationCache]
  );

  const routeMidpointCoords = useMemo(() => {
    if (!mappedRoute || mappedRoute.pathPoints.length === 0) return null;
    const midIdx = Math.floor(mappedRoute.pathPoints.length / 2);
    return mappedRoute.pathPoints[midIdx] || mappedRoute.originCoords;
  }, [mappedRoute]);

  // Option 3: Never auto-fetch stations on route load. Only reset/hydrate when route identity actually changes.
  useEffect(() => {
    const nextRouteKey = mappedRoute ? getRouteStationCacheKey(mappedRoute) : null;
    if (nextRouteKey === lastRouteStationKeyRef.current) {
      return;
    }
    lastRouteStationKeyRef.current = nextRouteKey;

    if (!mappedRoute || !nextRouteKey) {
      setAllStations([]);
      setStationsError(null);
      setHasSearchedStations(false);
      return;
    }

    const cachedAll = readStationCache(`${nextRouteKey}|all`);
    if (cachedAll) {
      setAllStations(cachedAll);
      setStationsError(null);
      setHasSearchedStations(true);
    } else {
      setAllStations([]);
      setStationsError(null);
      setHasSearchedStations(false);
    }
  }, [mappedRoute, getRouteStationCacheKey, readStationCache]);

  const runStationSearchForAnchor = useCallback(
    (anchorMode: StationAnchorMode) => {
      if (anchorMode === 'along-route' && mappedRoute) {
        void fetchStationsAlongRoute(mappedRoute);
        return;
      }

      let anchor: LatLngPoint | null = null;
      if (anchorMode === 'custom') {
        anchor = customAnchorCoords;
      } else if (mappedRoute) {
        if (anchorMode === 'origin') anchor = mappedRoute.originCoords;
        else if (anchorMode === 'destination')
          anchor = mappedRoute.destinationCoords;
        else anchor = routeMidpointCoords;
      }

      if (anchor) {
        void fetchNearbyStations(anchor);
      }
    },
    [
      mappedRoute,
      customAnchorCoords,
      routeMidpointCoords,
      fetchStationsAlongRoute,
      fetchNearbyStations,
    ]
  );

  const handleFindStations = () => {
    runStationSearchForAnchor(stationAnchorMode);
  };

  const handleStationFilterChange = (nextFilter: StationFilterType) => {
    setStationFilter(nextFilter);
  };

  const handleStationAnchorModeChange = (nextMode: StationAnchorMode) => {
    setStationAnchorMode(nextMode);
    runStationSearchForAnchor(nextMode);
  };

  const computeAndApplyRoute = useCallback(
    async (
      origInput: string,
      destInput: string,
      origCoords?: LatLngPoint,
      destCoords?: LatLngPoint,
      modeOverride?: 'DRIVING' | 'TWO_WHEELER',
      pitStopOverride?: NearbyStation | null,
      options?: { preserveLiveView?: boolean }
    ) => {
      const preserveLiveView = Boolean(options?.preserveLiveView);
      const cleanOrig = origInput.trim();
      const cleanDest = destInput.trim();
      if (!cleanOrig || !cleanDest) {
        setRouteError('Enter both a starting location and a destination.');
        return;
      }

      const pitStopToUse =
        pitStopOverride !== undefined ? pitStopOverride : activePitStop;
      const modeToUse = modeOverride || effectiveTravelMode;
      const cacheKey = `${useGoogleMaps ? 'gmp' : 'osm'}|${cleanOrig.toLowerCase()}|${cleanDest.toLowerCase()}|${modeToUse}|${avoidTolls}|${avoidHighways}|${pitStopToUse?.id ?? 'none'}`;

      const cached = routeCacheRef.current[cacheKey];
      if (cached) {
        setRouteError(null);
        setWeatherError(null);
        if (
          preserveLiveView &&
          lastGpsPosRef.current &&
          cached.steps.length > 0
        ) {
          const match = findCurrentTurnStepIndex(
            lastGpsPosRef.current,
            cached.steps
          );
          setActiveStepIndex(match ? match.stepIndex : 0);
        } else {
          setActiveStepIndex(null);
          setFitBoundsSignal((n) => n + 1);
        }
        onRouteComputed(cached);
        return;
      }

      setRouteLoading(true);
      setRouteError(null);
      if (!preserveLiveView) {
        setActiveStepIndex(null);
      }

      try {
        let baseSummary: MappedRouteSummary;

        if (useGoogleMaps && googleEngineRef.current?.isReady()) {
          const computed = await googleEngineRef.current.computeRoute({
            originLabel: cleanOrig,
            destinationLabel: cleanDest,
            originCoords: origCoords,
            destinationCoords: destCoords,
            pitStop: pitStopToUse ?? null,
            travelMode: modeToUse,
            avoidTolls,
            avoidHighways,
          });
          baseSummary = {
            ...computed,
            originWeather: null,
            destinationWeather: null,
          };
        } else {
          const res = await fetch('/api/route', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              originText: cleanOrig,
              destinationText: cleanDest,
              originCoords: origCoords,
              destinationCoords: destCoords,
              pitStopCoords: pitStopToUse ? pitStopToUse.coords : null,
              avoidTolls,
              avoidHighways,
            }),
          });

          const { data } = await safeParseJsonResponse<{
            distanceMeters?: number;
            durationMillis?: number;
            originCoords?: LatLngPoint;
            destinationCoords?: LatLngPoint;
            pathPoints?: LatLngPoint[];
            steps?: RouteStepSummary[];
            error?: string;
          }>(res);

          if (!res.ok || !data?.pathPoints || data.pathPoints.length < 2) {
            setRouteError(
              data?.error ||
                (res.ok
                  ? 'No drivable route found between these two locations.'
                  : `Routing API unavailable (${res.status}). Please redeploy or retry.`)
            );
            setRouteLoading(false);
            return;
          }

          const resolvedOriginCoords = data.originCoords || data.pathPoints[0];
          const resolvedDestinationCoords =
            data.destinationCoords ||
            data.pathPoints[data.pathPoints.length - 1];
          const steps = Array.isArray(data.steps) ? data.steps : [];

          baseSummary = {
            originLabel: cleanOrig,
            destinationLabel: cleanDest,
            distanceMeters: data.distanceMeters ?? 0,
            durationMillis: data.durationMillis ?? 0,
            travelMode: modeToUse,
            originCoords: resolvedOriginCoords,
            destinationCoords: resolvedDestinationCoords,
            pathPoints: data.pathPoints,
            steps,
            originWeather: null,
            destinationWeather: null,
            pitStop: pitStopToUse ?? null,
          };
        }

        setRouteLoading(false);
        setWeatherLoading(true);
        setWeatherError(null);
        if (
          preserveLiveView &&
          lastGpsPosRef.current &&
          baseSummary.steps.length > 0
        ) {
          const match = findCurrentTurnStepIndex(
            lastGpsPosRef.current,
            baseSummary.steps
          );
          setActiveStepIndex(match ? match.stepIndex : 0);
        } else if (!preserveLiveView) {
          setFitBoundsSignal((n) => n + 1);
        }
        onRouteComputed(baseSummary);

        const [origW, destW] = await Promise.all([
          fetchRouteEndpointWeather(baseSummary.originCoords),
          fetchRouteEndpointWeather(baseSummary.destinationCoords),
        ]);

        const enrichedSummary: MappedRouteSummary = {
          ...baseSummary,
          originWeather: origW.data,
          destinationWeather: destW.data,
        };

        if (destW.error && origW.error) {
          setWeatherError(destW.error);
        } else {
          setWeatherError(null);
        }

        routeCacheRef.current[cacheKey] = enrichedSummary;
        onRouteComputed(enrichedSummary);
        setWeatherLoading(false);
      } catch (err: unknown) {
        setRouteLoading(false);
        setWeatherLoading(false);
        setRouteError(
          err instanceof Error
            ? err.message
            : 'Unable to calculate route. Try selecting suggestions from the dropdown.'
        );
      }
    },
    [
      useGoogleMaps,
      effectiveTravelMode,
      avoidTolls,
      avoidHighways,
      activePitStop,
      onRouteComputed,
    ]
  );

  useEffect(() => {
    computeRouteRef.current = computeAndApplyRoute;
  }, [computeAndApplyRoute]);

  const appliedCorridorKeyRef = useRef<number | null>(null);
  useEffect(() => {
    if (useGoogleMaps && !googleRoutesReady) {
      return;
    }

    if (
      corridorOverride &&
      appliedCorridorKeyRef.current !== corridorOverride.key
    ) {
      appliedCorridorKeyRef.current = corridorOverride.key;
      autoLoadedRef.current = true;
      gpsOriginAnchoredRef.current = false;
      const presetMatch = INDIAN_CORRIDOR_PRESETS.find(
        (p) =>
          p.origin === corridorOverride.origin &&
          p.destination === corridorOverride.destination
      );
      setOriginText(corridorOverride.origin);
      setDestinationText(corridorOverride.destination);
      setOriginCoordsOverride(presetMatch?.originCoords);
      setDestinationCoordsOverride(presetMatch?.destinationCoords);
      setActivePitStop(null);
      setSelectedStationId(null);
      void computeAndApplyRoute(
        corridorOverride.origin,
        corridorOverride.destination,
        presetMatch?.originCoords,
        presetMatch?.destinationCoords,
        undefined,
        null
      );
      return;
    }

    if (!autoLoadedRef.current) {
      autoLoadedRef.current = true;
      const defaultPreset = INDIAN_CORRIDOR_PRESETS[0];
      void computeAndApplyRoute(
        defaultPreset.origin,
        defaultPreset.destination,
        defaultPreset.originCoords,
        defaultPreset.destinationCoords,
        undefined,
        null
      );
    }
  }, [useGoogleMaps, googleRoutesReady, corridorOverride, computeAndApplyRoute]);

  const handleSubmitRoute = (e: React.FormEvent) => {
    e.preventDefault();
    void computeAndApplyRoute(
      originText,
      destinationText,
      originCoordsOverride,
      destinationCoordsOverride
    );
  };

  const handleSwapLocations = () => {
    gpsOriginAnchoredRef.current = false;
    setOriginText(destinationText);
    setDestinationText(originText);
    setOriginCoordsOverride(destinationCoordsOverride);
    setDestinationCoordsOverride(originCoordsOverride);
  };

  const handleSelectPreset = (
    preset: (typeof INDIAN_CORRIDOR_PRESETS)[number]
  ) => {
    gpsOriginAnchoredRef.current = false;
    setOriginText(preset.origin);
    setDestinationText(preset.destination);
    setOriginCoordsOverride(preset.originCoords);
    setDestinationCoordsOverride(preset.destinationCoords);
    setActivePitStop(null);
    setSelectedStationId(null);
    if (stationAnchorMode === 'custom') {
      setStationAnchorMode('along-route');
    }
    void computeAndApplyRoute(
      preset.origin,
      preset.destination,
      preset.originCoords,
      preset.destinationCoords,
      undefined,
      null
    );
  };

  const stopLiveGpsTracking = useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    setIsLiveTracking(false);
    setLiveSpeedKmh(null);
  }, []);

  const startLiveGpsTracking = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLiveGpsError('Live GPS is not supported in this browser.');
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    setLiveGpsError(null);
    setLiveGpsPermissionDenied(false);
    setIsLiveTracking(true);
    setFollowVehicle(true);

    const beginWatch = (highAccuracy: boolean, didFallback: boolean) => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }

      watchIdRef.current = navigator.geolocation.watchPosition(
        (pos) => {
          const nextPos: LatLngPoint = {
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
          };

          const prevPos = lastGpsPosRef.current;
          if (
            typeof pos.coords.heading === 'number' &&
            Number.isFinite(pos.coords.heading) &&
            pos.coords.heading >= 0
          ) {
            setLiveHeading(pos.coords.heading);
          } else if (prevPos && haversineDistanceKm(prevPos, nextPos) >= 0.004) {
            setLiveHeading(computeBearingDeg(prevPos, nextPos));
          }

          lastGpsPosRef.current = nextPos;
          setLiveGpsPos(nextPos);
          setLiveAccuracyM(
            typeof pos.coords.accuracy === 'number'
              ? Math.round(pos.coords.accuracy)
              : null
          );
          setLiveSpeedKmh(
            typeof pos.coords.speed === 'number' &&
              Number.isFinite(pos.coords.speed) &&
              pos.coords.speed >= 0
              ? pos.coords.speed * 3.6
              : null
          );
          setLiveGpsError(null);
          setLiveGpsPermissionDenied(false);

          const activeRoute = mappedRouteRef.current;
          const destLabel = destinationTextRef.current.trim();
          const nowMs = Date.now();

          if (
            destLabel &&
            shouldRerouteFromLivePosition({
              livePos: nextPos,
              routeOrigin: activeRoute?.originCoords ?? null,
              routePath: activeRoute?.pathPoints ?? [],
              lastReroutePos: lastLiveRerouteRef.current?.pos ?? null,
              lastRerouteAtMs: lastLiveRerouteRef.current?.atMs ?? 0,
              nowMs,
              hasGpsAnchoredOrigin: gpsOriginAnchoredRef.current,
            })
          ) {
            const originLabel = `My Live Location (${nextPos.lat.toFixed(4)}, ${nextPos.lng.toFixed(4)})`;
            gpsOriginAnchoredRef.current = true;
            lastLiveRerouteRef.current = { pos: nextPos, atMs: nowMs };
            setOriginText(originLabel);
            setOriginCoordsOverride(nextPos);
            void computeRouteRef.current(
              originLabel,
              destLabel,
              nextPos,
              destinationCoordsOverrideRef.current,
              undefined,
              undefined,
              { preserveLiveView: true }
            );
            return;
          }

          if (activeRoute && activeRoute.steps.length > 0) {
            const stepMatch = findCurrentTurnStepIndex(
              nextPos,
              activeRoute.steps
            );
            if (stepMatch) {
              setActiveStepIndex(stepMatch.stepIndex);
            }
          }
        },
        (err) => {
          if (err.code === 1) {
            setLiveGpsPermissionDenied(true);
            setLiveGpsError(
              isInEmbeddedFrame
                ? 'Browser location is blocked inside the embedded preview frame. Open this app in a full browser tab to route from your live location.'
                : 'Location permission denied. Allow location access in your browser address bar to route from your live location.'
            );
            stopLiveGpsTracking();
            return;
          }

          if (highAccuracy && !didFallback) {
            beginWatch(false, true);
            return;
          }

          if (!lastGpsPosRef.current) {
            setLiveGpsError('Waiting for live GPS signal...');
          }
        },
        {
          enableHighAccuracy: highAccuracy,
          maximumAge: highAccuracy ? 2000 : 5000,
          timeout: 15000,
        }
      );
    };

    beginWatch(true, false);
  }, [stopLiveGpsTracking, isInEmbeddedFrame]);

  const handleUseGpsAsOrigin = () => {
    gpsOriginAnchoredRef.current = false;
    lastLiveRerouteRef.current = null;
    startLiveGpsTracking();
  };

  const handleSelectStation = (station: NearbyStation) => {
    setSelectedStationId(station.id);
    setFocusedStationCoords(station.coords);
  };

  const handleAddPitStop = (station: NearbyStation) => {
    setActivePitStop(station);
    setSelectedStationId(station.id);
    void computeAndApplyRoute(
      originText,
      destinationText,
      originCoordsOverride,
      destinationCoordsOverride,
      undefined,
      station
    );
  };

  const handleRemovePitStop = () => {
    setActivePitStop(null);
    void computeAndApplyRoute(
      originText,
      destinationText,
      originCoordsOverride,
      destinationCoordsOverride,
      undefined,
      null
    );
  };

  const handleNavigateToStation = (station: NearbyStation) => {
    const label = station.address
      ? `${station.name}, ${station.address}`
      : station.name;
    setDestinationText(label);
    setDestinationCoordsOverride(station.coords);
    setActivePitStop(null);
    setSelectedStationId(station.id);
    void computeAndApplyRoute(
      originText,
      label,
      originCoordsOverride,
      station.coords,
      undefined,
      null
    );
  };

  const handleSearchMapCenter = () => {
    const center = mapCenterGetterRef.current?.();
    if (!center) return;
    setStationAnchorMode('custom');
    setCustomAnchorCoords(center);
    void fetchNearbyStations(center);
  };

  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStationsError('Geolocation is not supported in this browser.');
      return;
    }
    setStationsLoading(true);
    setStationsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: LatLngPoint = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setStationAnchorMode('custom');
        setCustomAnchorCoords(coords);
        setFocusedStationCoords(coords);
        void fetchNearbyStations(coords);
      },
      () => {
        setStationsLoading(false);
        setStationsError(
          'Location access denied. Pan the map and use Search Map Area instead.'
        );
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleRetryWeather = async () => {
    if (!mappedRoute) return;
    setWeatherLoading(true);
    setWeatherError(null);
    const [origW, destW] = await Promise.all([
      fetchRouteEndpointWeather(mappedRoute.originCoords),
      fetchRouteEndpointWeather(mappedRoute.destinationCoords),
    ]);
    if (destW.error && origW.error) {
      setWeatherError(destW.error);
    }
    onRouteComputed({
      ...mappedRoute,
      originWeather: origW.data,
      destinationWeather: destW.data,
    });
    setWeatherLoading(false);
  };

  const routeDistanceDisplay = mappedRoute
    ? metersToDistanceUnit(mappedRoute.distanceMeters, distanceUnit)
    : 0;

  const routeFuelCalculation = useMemo(
    () =>
      calculateTripFuelCost({
        vehicle: selectedVehicle,
        distance: routeDistanceDisplay,
        distanceUnit,
        isRoundTrip,
        drivingMode,
        customMileageKmPerUnit,
        fuelPricePerUnit,
        passengers,
      }),
    [
      selectedVehicle,
      routeDistanceDisplay,
      distanceUnit,
      isRoundTrip,
      drivingMode,
      customMileageKmPerUnit,
      fuelPricePerUnit,
      passengers,
    ]
  );

  const activeWeather =
    weatherFocus === 'destination'
      ? mappedRoute?.destinationWeather ?? mappedRoute?.originWeather ?? null
      : mappedRoute?.originWeather ?? mappedRoute?.destinationWeather ?? null;

  const activeWeatherLabel =
    weatherFocus === 'destination'
      ? mappedRoute?.destinationLabel || destinationText
      : mappedRoute?.originLabel || originText;

  const weatherAdvisory = useMemo(
    () =>
      deriveWeatherDrivingAdvisory(
        activeWeather?.current,
        selectedVehicle.category
      ),
    [activeWeather, selectedVehicle.category]
  );

  const fuelUnit = getFuelUnitLabel(selectedVehicle.fuelType);
  const mileageLabel = getMileageLabel(selectedVehicle.fuelType, efficiencyUnit);
  const mileageDisplay = convertKmplToDisplay(
    routeFuelCalculation.effectiveMileageKmPerUnit,
    selectedVehicle.fuelType,
    efficiencyUnit
  );

  const activeNavStep =
    mappedRoute && activeStepIndex !== null
      ? mappedRoute.steps[activeStepIndex] ?? null
      : null;

  const speakTurnAnnouncement = useCallback(
    (stepIdx: number) => {
      if (!speechSynthesisSupported || !mappedRoute) return;
      const step = mappedRoute.steps[stepIdx];
      if (!step) return;
      const text = formatVoiceTurnAnnouncement(
        step.instruction,
        step.distanceMeters,
        stepIdx,
        mappedRoute.steps.length,
        distanceUnit
      );
      if (!text) return;
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'en-IN';
        utterance.rate = 1.02;
        window.speechSynthesis.speak(utterance);
      } catch {
        // Ignore speech synthesis restrictions
      }
    },
    [speechSynthesisSupported, mappedRoute, distanceUnit]
  );

  // Automatically announce active turn when Voice Guidance is enabled
  useEffect(() => {
    if (!voiceGuidanceEnabled || activeStepIndex === null) return;
    speakTurnAnnouncement(activeStepIndex);
  }, [voiceGuidanceEnabled, activeStepIndex, speakTurnAnnouncement]);

  useEffect(() => {
    return () => {
      if (speechSynthesisSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore cleanup errors
        }
      }
      speechRecRef.current?.stop();
    };
  }, [speechSynthesisSupported]);

  const toggleVoiceGuidance = () => {
    setVoiceGuidanceEnabled((prev) => {
      const next = !prev;
      if (!next && speechSynthesisSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore errors
        }
      } else if (next && mappedRoute && mappedRoute.steps.length > 0) {
        const idx = activeStepIndex !== null ? activeStepIndex : 0;
        if (activeStepIndex === null) {
          setActiveStepIndex(0);
        } else {
          speakTurnAnnouncement(idx);
        }
      }
      return next;
    });
  };

  const toggleVoiceCommandListening = () => {
    if (voiceListening) {
      speechRecRef.current?.stop();
      speechRecRef.current = null;
      setVoiceListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const RecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!RecCtor) return;

    try {
      const rec = new RecCtor();
      rec.lang = 'en-IN';
      rec.interimResults = false;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        const cmd = parseVoiceNavCommand(transcript);
        setLastVoiceStatus(
          cmd ? `Voice: "${transcript}"` : `Heard "${transcript}" (try "next turn" or "find stations")`
        );
        if (cmd === 'next-turn' && mappedRoute) {
          setActiveStepIndex((prev) =>
            prev === null
              ? 0
              : Math.min(mappedRoute.steps.length - 1, prev + 1)
          );
        } else if (cmd === 'prev-turn') {
          setActiveStepIndex((prev) =>
            prev !== null && prev > 0 ? prev - 1 : 0
          );
        } else if (cmd === 'repeat-turn') {
          speakTurnAnnouncement(activeStepIndex ?? 0);
        } else if (cmd === 'find-stations') {
          handleFindStations();
        } else if (cmd === 'start-gps') {
          startLiveGpsTracking();
        } else if (cmd === 'stop-gps') {
          stopLiveGpsTracking();
        } else if (cmd === 'mute-voice') {
          setVoiceGuidanceEnabled(false);
          if (speechSynthesisSupported) window.speechSynthesis.cancel();
        }
      };
      rec.onerror = () => {
        setVoiceListening(false);
      };
      rec.onend = () => {
        setVoiceListening(false);
      };
      speechRecRef.current = rec;
      setVoiceListening(true);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const externalDirectionsUrl = useMemo(() => {
    if (!mappedRoute) return '';
    if (useGoogleMaps) {
      const origin = `${mappedRoute.originCoords.lat.toFixed(5)},${mappedRoute.originCoords.lng.toFixed(5)}`;
      const destination = `${mappedRoute.destinationCoords.lat.toFixed(5)},${mappedRoute.destinationCoords.lng.toFixed(5)}`;
      const travelmode =
        mappedRoute.travelMode === 'TWO_WHEELER' ? 'two-wheeler' : 'driving';
      const url = new URL('https://www.google.com/maps/dir/');
      url.searchParams.set('api', '1');
      url.searchParams.set('origin', origin);
      url.searchParams.set('destination', destination);
      url.searchParams.set('travelmode', travelmode);
      if (mappedRoute.pitStop) {
        url.searchParams.set(
          'waypoints',
          `${mappedRoute.pitStop.coords.lat.toFixed(5)},${mappedRoute.pitStop.coords.lng.toFixed(5)}`
        );
      }
      return url.toString();
    }

    const points = [
      mappedRoute.originCoords,
      ...(mappedRoute.pitStop ? [mappedRoute.pitStop.coords] : []),
      mappedRoute.destinationCoords,
    ]
      .map((pt) => `${pt.lat.toFixed(5)},${pt.lng.toFixed(5)}`)
      .join(';');
    return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${encodeURIComponent(points)}`;
  }, [mappedRoute, useGoogleMaps]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Route Navigation, Stations &amp; Weather
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Step through turn-by-turn directions, inspect nearby fuel pumps &amp; EV charging stations along your Indian route, monitor weather, and track exact INR trip costs.
          </p>
        </div>

        {/* Active Vehicle Quick Switcher */}
        <div className="w-full lg:w-80 shrink-0">
          <label
            htmlFor="route-vehicle-select"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
          >
            Active Vehicle for Fuel Cost
          </label>
          <select
            id="route-vehicle-select"
            value={selectedVehicle.id}
            onChange={(e) => {
              const found = vehicles.find((v) => v.id === e.target.value);
              if (found) onSelectVehicle(found);
            }}
            className="w-full h-10 px-3 text-xs sm:text-sm font-medium bg-white dark:bg-[#243038] border border-slate-300 dark:border-white/12 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.make} {v.model} · {v.fuelType} ·{' '}
                {convertKmplToDisplay(
                  v.combinedMileage,
                  v.fuelType,
                  efficiencyUnit
                ).toFixed(1)}{' '}
                {mileageLabel}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Route Form + Animated Weather */}
        <div className="lg:col-span-5 space-y-5">
          {/* Route Planner Card */}
          <form
            onSubmit={handleSubmitRoute}
            className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                01. Route Planner
              </h2>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleUseGpsAsOrigin}
                  aria-label="Route from my live location"
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 dark:text-[#6EE7B7] bg-teal-50 dark:bg-[#6EE7B7]/12 hover:bg-teal-100 dark:hover:bg-[#6EE7B7]/22 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Live Location</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwapLocations}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-[#1B2329] hover:bg-slate-200 dark:hover:bg-white/10 rounded-lg transition-colors whitespace-nowrap"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Swap</span>
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <PlaceSearchInput
                id="route-origin-input"
                label="Starting Location"
                placeholder="Search city or landmark (e.g. Mumbai)"
                value={originText}
                useGooglePlaces={useGoogleMaps}
                onChangeText={(text) => {
                  gpsOriginAnchoredRef.current = false;
                  setOriginText(text);
                  setOriginCoordsOverride(undefined);
                }}
                onSelectPlace={(place: SelectedPlaceValue) => {
                  gpsOriginAnchoredRef.current = false;
                  setOriginText(place.label);
                  setOriginCoordsOverride(place.coords);
                }}
                accentColor="teal"
              />

              <PlaceSearchInput
                id="route-destination-input"
                label="Destination"
                placeholder="Search destination (e.g. Pune)"
                value={destinationText}
                useGooglePlaces={useGoogleMaps}
                onChangeText={(text) => {
                  setDestinationText(text);
                  setDestinationCoordsOverride(undefined);
                }}
                onSelectPlace={(place: SelectedPlaceValue) => {
                  setDestinationText(place.label);
                  setDestinationCoordsOverride(place.coords);
                }}
                accentColor="slate"
              />
            </div>

            {/* Travel Mode & Modifiers */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Routing Mode
                </span>
                <div
                  role="group"
                  aria-label="Route travel mode"
                  className="inline-flex p-0.5 bg-slate-100 dark:bg-[#1B2329] rounded-xl text-xs"
                >
                  {(
                    [
                      { id: 'AUTO', label: 'Match Vehicle' },
                      { id: 'DRIVING', label: 'Car / SUV' },
                      { id: 'TWO_WHEELER', label: 'Two-Wheeler' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setTravelModePref(opt.id)}
                      aria-pressed={travelModePref === opt.id}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors whitespace-nowrap ${
                        travelModePref === opt.id
                          ? 'bg-white dark:bg-slate-100 text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 dark:text-slate-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidTolls}
                    onChange={(e) => setAvoidTolls(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-teal-800 focus:ring-emerald-400"
                  />
                  <span>Avoid FASTag Tolls</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={avoidHighways}
                    onChange={(e) => setAvoidHighways(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-teal-800 focus:ring-emerald-400"
                  />
                  <span>Avoid Expressways</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isRoundTrip}
                    onChange={(e) => onRoundTripChange(e.target.checked)}
                    className="rounded border-slate-300 dark:border-slate-600 text-teal-800 focus:ring-emerald-400"
                  />
                  <span>Round Trip (×2)</span>
                </label>
              </div>
            </div>

            {routeError && (
              <div
                role="alert"
                className="p-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/50 rounded-xl flex items-start gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{routeError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={routeLoading}
              className="w-full h-11 px-4 text-sm font-semibold text-white bg-teal-800 hover:bg-teal-900 dark:bg-[#6EE7B7] dark:text-slate-950 dark:hover:bg-emerald-300 disabled:opacity-60 rounded-xl transition-colors inline-flex items-center justify-center gap-2"
            >
              <RouteIcon className="w-4 h-4" aria-hidden="true" />
              <span>
                {routeLoading
                  ? 'Computing Navigation Route...'
                  : 'Compute Route & Weather'}
              </span>
            </button>

            {/* Quick Indian Corridors */}
            <div className="pt-2 border-t border-slate-100 dark:border-white/8">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-2">
                Popular Indian Corridors
              </div>
              <div className="flex flex-wrap gap-1.5">
                {INDIAN_CORRIDOR_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleSelectPreset(preset)}
                    className="px-2.5 py-1 text-xs font-medium bg-slate-100 dark:bg-[#1B2329] hover:bg-slate-200 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </form>

          {/* Animated Weather Section */}
          <section
            aria-labelledby="route-weather-heading"
            className="space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="route-weather-heading"
                className="font-display text-base font-semibold text-slate-900 dark:text-white"
              >
                02. Animated Route Weather
              </h2>

              {mappedRoute && (
                <div
                  role="group"
                  aria-label="Select weather checkpoint"
                  className="inline-flex p-0.5 bg-slate-200/70 dark:bg-[#1B2329] rounded-xl text-xs"
                >
                  <button
                    type="button"
                    onClick={() => setWeatherFocus('origin')}
                    aria-pressed={weatherFocus === 'origin'}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      weatherFocus === 'origin'
                        ? 'bg-white dark:bg-slate-100 text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Origin
                  </button>
                  <button
                    type="button"
                    onClick={() => setWeatherFocus('destination')}
                    aria-pressed={weatherFocus === 'destination'}
                    className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                      weatherFocus === 'destination'
                        ? 'bg-white dark:bg-slate-100 text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Destination
                  </button>
                </div>
              )}
            </div>

            <WeatherSceneAnimated
              locationLabel={activeWeatherLabel}
              weather={activeWeather}
              loading={weatherLoading}
              error={weatherError}
              onRetry={() => void handleRetryWeather()}
            />

            {/* Mileage & Safety Advisory Card */}
            {mappedRoute && (
              <div
                data-testid="weather-driving-advisory"
                className={`rounded-2xl border p-4 space-y-1.5 ${
                  weatherAdvisory.level === 'alert'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-700/50 text-amber-950 dark:text-amber-100'
                    : weatherAdvisory.level === 'caution'
                    ? 'bg-slate-50 dark:bg-[#243038] border-slate-300 dark:border-white/12 text-slate-900 dark:text-slate-100'
                    : 'bg-teal-50/60 dark:bg-[#243038] border-teal-200 dark:border-[#6EE7B7]/25 text-slate-900 dark:text-slate-100'
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Gauge
                    className="w-4 h-4 text-teal-800 dark:text-[#6EE7B7] shrink-0"
                    aria-hidden="true"
                  />
                  <span>{weatherAdvisory.headline}</span>
                </div>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {weatherAdvisory.detail}
                </p>
                <p className="text-xs font-medium text-teal-900 dark:text-[#6EE7B7]">
                  {weatherAdvisory.mileageNote}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Interactive Map, Guided Navigation, Live Telemetry, Stations & Steps */}
        <div className="lg:col-span-7 space-y-5">
          {/* Map Container */}
          <div className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden shadow-xs">
            <div className="relative h-[420px] sm:h-[500px] w-full">
              {useGoogleMaps ? (
                <GoogleRouteMapCanvas
                  engineRef={googleEngineRef}
                  route={mappedRoute}
                  activeStepIndex={activeStepIndex}
                  fitBoundsSignal={fitBoundsSignal}
                  stations={stations}
                  selectedStationId={selectedStationId}
                  focusedStationCoords={focusedStationCoords}
                  liveVehiclePos={liveGpsPos}
                  liveVehicleHeading={liveHeading}
                  followVehicle={followVehicle}
                  distanceUnit={distanceUnit}
                  onMapCenterGetterReady={(getter) => {
                    mapCenterGetterRef.current = getter;
                  }}
                  onUserPanMap={() => setFollowVehicle(false)}
                  onSelectStation={setSelectedStationId}
                  onAddPitStop={handleAddPitStop}
                  onNavigateToStation={handleNavigateToStation}
                  onRoutesLibReady={() => setGoogleRoutesReady(true)}
                />
              ) : (
                <RouteLeafletMap
                  route={mappedRoute}
                  activeStepIndex={activeStepIndex}
                  fitBoundsSignal={fitBoundsSignal}
                  stations={stations}
                  selectedStationId={selectedStationId}
                  focusedStationCoords={focusedStationCoords}
                  liveVehiclePos={liveGpsPos}
                  liveVehicleHeading={liveHeading}
                  followVehicle={followVehicle}
                  distanceUnit={distanceUnit}
                  onMapCenterGetterReady={(getter) => {
                    mapCenterGetterRef.current = getter;
                  }}
                  onUserPanMap={() => setFollowVehicle(false)}
                  onSelectStation={setSelectedStationId}
                  onAddPitStop={handleAddPitStop}
                  onNavigateToStation={handleNavigateToStation}
                />
              )}
            </div>

            {/* Map Legend Strip */}
            <div className="border-t border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-[#1B2329] px-5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600 inline-block" />
                  <span>Fuel Pumps</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                  <span>EV Chargers</span>
                </span>
                {liveGpsPos && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-sky-800 dark:text-sky-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500 inline-block" />
                    <span>Live Vehicle</span>
                  </span>
                )}
                {mappedRoute?.pitStop && (
                  <span className="inline-flex items-center gap-1.5 font-medium text-amber-800 dark:text-amber-300">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 ring-2 ring-amber-200 inline-block" />
                    <span>Pit Stop: {mappedRoute.pitStop.name}</span>
                  </span>
                )}
              </div>
              {mappedRoute && (
                <button
                  type="button"
                  onClick={() => {
                    setFollowVehicle(false);
                    setActiveStepIndex(null);
                    setFitBoundsSignal((n) => n + 1);
                  }}
                  className="inline-flex items-center gap-1 font-medium text-teal-800 dark:text-[#6EE7B7] hover:underline"
                >
                  <LocateFixed className="w-3 h-3" aria-hidden="true" />
                  <span>Fit Full Route</span>
                </button>
              )}
            </div>

            {/* Guided Turn-by-Turn Navigation & Live GPS Control Bar */}
            {mappedRoute && mappedRoute.steps.length > 0 && (
              <div
                data-testid="guided-navigation-bar"
                className="border-t border-slate-800 bg-slate-950 text-white px-5 py-3.5 space-y-2.5"
              >
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <motion.div
                      key={`icon-${activeStepIndex ?? 'idle'}`}
                      initial={prefersReducedMotion ? false : { scale: 0.88, opacity: 0.7 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.16 }}
                      className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center shrink-0 mt-0.5"
                    >
                      <ManeuverIcon
                        kind={getManeuverKind(
                          activeNavStep?.maneuver,
                          activeNavStep?.instruction
                        )}
                        className="w-5 h-5 text-white"
                      />
                    </motion.div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium uppercase tracking-wider text-teal-300">
                        <span>
                          {activeNavStep && activeStepIndex !== null
                            ? `Turn ${activeStepIndex + 1} of ${mappedRoute.steps.length} · ${
                                activeNavStep.distanceMeters >= 1000
                                  ? `${(activeNavStep.distanceMeters / 1000).toFixed(1)} km`
                                  : `${Math.round(activeNavStep.distanceMeters)} m`
                              } (${formatDurationMillis(activeNavStep.durationMillis)})`
                            : `Guided Turn-by-Turn Navigation · ${mappedRoute.steps.length} turns`}
                        </span>
                        {isLiveTracking && (
                          <span
                            data-testid="live-gps-status"
                            className="inline-flex items-center gap-1 text-emerald-300 font-semibold normal-case tracking-normal"
                          >
                            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
                            <span>
                              Live GPS
                              {liveSpeedKmh !== null
                                ? ` · ${Math.round(liveSpeedKmh)} km/h`
                                : ''}
                              {liveAccuracyM !== null
                                ? ` · ±${liveAccuracyM}m`
                                : ''}
                            </span>
                          </span>
                        )}
                      </div>
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`step-text-${activeStepIndex ?? 'idle'}`}
                          initial={prefersReducedMotion ? false : { opacity: 0.65, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
                          className="text-sm font-semibold text-white leading-snug mt-0.5"
                        >
                          {activeNavStep
                            ? activeNavStep.instruction
                            : `${mappedRoute.originLabel.split(',')[0]} → ${mappedRoute.destinationLabel.split(',')[0]}`}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {speechSynthesisSupported && (
                      <motion.button
                        whileTap={{ scale: 0.96 }}
                        type="button"
                        data-testid="voice-guidance-btn"
                        onClick={toggleVoiceGuidance}
                        aria-pressed={voiceGuidanceEnabled}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          voiceGuidanceEnabled
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                            : 'bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {voiceGuidanceEnabled ? (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{voiceGuidanceEnabled ? 'Voice On' : 'Voice Nav'}</span>
                      </motion.button>
                    )}

                    {speechRecognitionSupported && (
                      <button
                        type="button"
                        data-testid="voice-cmd-btn"
                        onClick={toggleVoiceCommandListening}
                        aria-pressed={voiceListening}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          voiceListening
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                        }`}
                      >
                        {voiceListening ? (
                          <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{voiceListening ? 'Listening' : 'Voice Cmd'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        isLiveTracking
                          ? stopLiveGpsTracking()
                          : startLiveGpsTracking()
                      }
                      aria-pressed={isLiveTracking}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        isLiveTracking
                          ? 'bg-sky-600 hover:bg-sky-500 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/40'
                      }`}
                    >
                      <Radio className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{isLiveTracking ? 'Stop Live GPS' : 'Live GPS'}</span>
                    </button>

                    {isLiveTracking && liveGpsPos && !followVehicle && (
                      <button
                        type="button"
                        onClick={() => setFollowVehicle(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-sky-950 hover:bg-sky-900 text-sky-200 border border-sky-700 rounded-md transition-colors"
                      >
                        <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Re-center</span>
                      </button>
                    )}

                    {activeStepIndex === null ? (
                      <button
                        type="button"
                        onClick={() => {
                          setFollowVehicle(false);
                          setActiveStepIndex(0);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-teal-600 hover:bg-teal-500 text-white rounded-md transition-colors"
                      >
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Start Turn-by-Turn</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setFollowVehicle(false);
                            setActiveStepIndex((prev) =>
                              prev !== null && prev > 0 ? prev - 1 : 0
                            );
                          }}
                          disabled={activeStepIndex <= 0}
                          aria-label="Previous turn"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white rounded-md transition-colors"
                        >
                          <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Prev</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setFollowVehicle(false);
                            setActiveStepIndex((prev) =>
                              prev !== null && prev < mappedRoute.steps.length - 1
                                ? prev + 1
                                : mappedRoute.steps.length - 1
                            );
                          }}
                          disabled={activeStepIndex >= mappedRoute.steps.length - 1}
                          aria-label="Next turn"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white rounded-md transition-colors"
                        >
                          <span>Next Turn</span>
                          <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveStepIndex(null);
                            setFitBoundsSignal((n) => n + 1);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-md transition-colors"
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Exit</span>
                        </button>
                      </>
                    )}

                    {externalDirectionsUrl && (
                      <a
                        href={externalDirectionsUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white rounded-md transition-colors"
                      >
                        <span>
                          {useGoogleMaps ? 'Google Maps' : 'OpenStreetMap'}
                        </span>
                        <ExternalLink className="w-3 h-3" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {liveGpsError && (
                  <div
                    role="alert"
                    className="text-xs text-amber-200 bg-amber-950/60 border border-amber-700/60 rounded-md px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{liveGpsError}</span>
                    </div>
                    {liveGpsPermissionDenied &&
                      isInEmbeddedFrame &&
                      typeof window !== 'undefined' && (
                        <a
                          href={window.location.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 rounded shrink-0"
                        >
                          <span>Open in Full Tab</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      )}
                  </div>
                )}

                {lastVoiceStatus && (
                  <div className="text-[11px] text-teal-200 bg-slate-900 border border-slate-700 rounded-md px-3 py-1.5">
                    {lastVoiceStatus}
                  </div>
                )}

                {activeStepIndex !== null && mappedRoute.steps.length > 0 && (
                  <div className="pt-1 space-y-1">
                    <div className="h-1 w-full rounded-full bg-slate-800 overflow-hidden">
                      <motion.div
                        initial={false}
                        animate={{
                          scaleX: Math.min(
                            1,
                            Math.max(
                              0.04,
                              (activeStepIndex + 1) / mappedRoute.steps.length
                            )
                          ),
                        }}
                        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                        style={{ originX: 0 }}
                        className="h-full bg-teal-400 rounded-full"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Live Route + Fuel Cost Telemetry Strip */}
            {mappedRoute && (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25 }}
                className="border-t border-slate-200 dark:border-white/8 p-5 bg-white dark:bg-[#243038] space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-teal-800 dark:text-[#6EE7B7] font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Route distance automatically synced to Calculator ({routeDistanceDisplay.toFixed(1)} {distanceUnit})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onGoToCalculator}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-800 dark:text-[#6EE7B7] hover:underline"
                  >
                    <span>Open Full Breakdown</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 dark:bg-[#1B2329] rounded-xl border border-slate-200/80 dark:border-white/8">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <RouteIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Distance</span>
                    </div>
                    <div
                      data-testid="mapped-route-distance"
                      className="mt-1 font-mono-nums text-lg font-semibold text-slate-900 dark:text-white"
                    >
                      <AnimatedNumber
                        value={routeFuelCalculation.effectiveDisplayDistance}
                        format={(n) => `${n.toFixed(1)} ${distanceUnit}`}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {isRoundTrip ? 'Round trip' : 'One-way'} ·{' '}
                      {mappedRoute.travelMode === 'TWO_WHEELER' ? '2W route' : 'Drive'}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-[#1B2329] rounded-xl border border-slate-200/80 dark:border-white/8">
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Est. Drive Time</span>
                    </div>
                    <div
                      data-testid="mapped-route-duration"
                      className="mt-1 font-mono-nums text-lg font-semibold text-slate-900 dark:text-white"
                    >
                      {formatDurationMillis(
                        mappedRoute.durationMillis * (isRoundTrip ? 2 : 1)
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {useGoogleMaps ? 'Google live traffic ETA' : 'OSRM route ETA'}
                    </div>
                  </div>

                  <div className="p-3 bg-teal-50/70 dark:bg-[#6EE7B7]/12 rounded-xl border border-teal-200 dark:border-[#6EE7B7]/30">
                    <div className="text-xs text-teal-900 dark:text-[#6EE7B7] flex items-center gap-1">
                      <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Trip Fuel Cost</span>
                    </div>
                    <div
                      data-testid="mapped-route-fuel-cost"
                      className="mt-1 font-mono-nums text-lg font-semibold text-teal-900 dark:text-white"
                    >
                      <AnimatedNumber
                        value={routeFuelCalculation.totalCost}
                        format={(n) => formatCurrency(n, currency)}
                      />
                    </div>
                    <div className="text-[11px] text-teal-800 dark:text-[#6EE7B7] font-mono-nums">
                      {routeFuelCalculation.fuelRequiredUnits.toFixed(2)} {fuelUnit}{' '}
                      {selectedVehicle.fuelType}
                    </div>
                  </div>

                  <div className="p-3 bg-slate-50 dark:bg-[#1B2329] rounded-xl border border-slate-200/80 dark:border-white/8">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Vehicle Mileage
                    </div>
                    <div className="mt-1 font-mono-nums text-lg font-semibold text-slate-900 dark:text-white">
                      {mileageDisplay.toFixed(1)} {mileageLabel}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums">
                      {formatCurrency(
                        routeFuelCalculation.costPerPassenger,
                        currency
                      )}{' '}
                      / rider
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </div>

          {/* Nearby Fuel Pumps & EV Charging Stations */}
          <NearbyStationsPanel
            vehicleFuelType={selectedVehicle.fuelType}
            stations={stations}
            totalCount={allStations.length}
            totalFuelCount={totalFuelCount}
            totalEvCount={totalEvCount}
            loading={stationsLoading}
            error={stationsError}
            hasSearchedStations={hasSearchedStations}
            onFindStations={handleFindStations}
            filter={stationFilter}
            onFilterChange={handleStationFilterChange}
            anchorMode={stationAnchorMode}
            onAnchorModeChange={handleStationAnchorModeChange}
            onUseMyLocation={handleUseMyLocation}
            onSearchMapCenter={handleSearchMapCenter}
            selectedStationId={selectedStationId}
            activePitStop={activePitStop}
            onSelectStation={handleSelectStation}
            onAddPitStop={handleAddPitStop}
            onRemovePitStop={handleRemovePitStop}
            onNavigateToStation={handleNavigateToStation}
            distanceUnit={distanceUnit}
            hasRoute={Boolean(mappedRoute)}
          />

          {/* Turn-by-Turn Navigation Steps Drawer */}
          {mappedRoute && mappedRoute.steps.length > 0 && (
            <div className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden">
              <button
                type="button"
                onClick={() => setShowSteps((prev) => !prev)}
                aria-expanded={showSteps}
                className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 transition-colors"
              >
                <span>
                  Turn-by-Turn Navigation Steps ({mappedRoute.steps.length})
                </span>
                {showSteps ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
                )}
              </button>

              {showSteps && (
                <ol className="divide-y divide-slate-100 dark:divide-white/8 border-t border-slate-200 dark:border-white/10 max-h-72 overflow-y-auto">
                  {mappedRoute.steps.map((step, index) => {
                    const isCurrent = activeStepIndex === index;
                    return (
                      <li key={index}>
                        <button
                          type="button"
                          onClick={() => setActiveStepIndex(index)}
                          className={`w-full text-left px-5 py-2.5 flex items-start justify-between gap-4 text-xs sm:text-sm transition-colors ${
                            isCurrent
                              ? 'bg-amber-50/80 dark:bg-amber-500/15 text-slate-900 dark:text-amber-100'
                              : 'hover:bg-slate-50 dark:hover:bg-white/5 text-slate-800 dark:text-slate-200'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`font-mono-nums text-xs font-semibold w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                                isCurrent
                                  ? 'bg-amber-500 text-white'
                                  : 'bg-teal-50 dark:bg-[#1B2329] text-teal-800 dark:text-[#6EE7B7]'
                              }`}
                            >
                              {index + 1}
                            </span>
                            <span className="leading-snug">{step.instruction}</span>
                          </div>
                          <div className="font-mono-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 mt-1">
                            {step.distanceMeters >= 1000
                              ? `${(step.distanceMeters / 1000).toFixed(1)} km`
                              : `${Math.round(step.distanceMeters)} m`}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
