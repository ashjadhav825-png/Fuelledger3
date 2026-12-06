import { DistanceUnit, VehicleCategory } from '../types/vehicle.js';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export function toLatLngPoint(pt: unknown): LatLngPoint | null {
  if (!pt || typeof pt !== 'object') return null;
  const obj = pt as Record<string, unknown>;
  const rawLat = obj.lat ?? obj.latitude;
  const rawLng = obj.lng ?? obj.longitude;
  const lat = typeof rawLat === 'function' ? Number((rawLat as () => number).call(pt)) : Number(rawLat);
  const lng = typeof rawLng === 'function' ? Number((rawLng as () => number).call(pt)) : Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

export type WeatherSceneType =
  | 'clear-day'
  | 'clear-night'
  | 'partly-cloudy'
  | 'cloudy'
  | 'rain'
  | 'storm'
  | 'fog'
  | 'wind';

export interface WeatherCurrentCondition {
  currentTime?: string;
  isDaytime?: boolean;
  weatherCondition?: {
    type?: string;
    description?: { text?: string };
    iconBaseUri?: string;
  };
  temperature?: { degrees?: number; unit?: string };
  feelsLikeTemperature?: { degrees?: number; unit?: string };
  relativeHumidity?: number;
  uvIndex?: number;
  precipitation?: {
    probability?: { percent?: number; type?: string };
    qpf?: { quantity?: number; unit?: string };
  };
  thunderstormProbability?: number;
  wind?: {
    direction?: { degrees?: number; cardinal?: string };
    speed?: { value?: number; unit?: string };
    gust?: { value?: number; unit?: string };
  };
  visibility?: { distance?: number; unit?: string };
  cloudCover?: number;
}

export interface WeatherHourlyItem {
  interval?: { startTime?: string; endTime?: string };
  displayDateTime?: { hours?: number; day?: number; month?: number };
  isDaytime?: boolean;
  weatherCondition?: {
    type?: string;
    description?: { text?: string };
  };
  temperature?: { degrees?: number };
  precipitation?: { probability?: { percent?: number } };
  wind?: { speed?: { value?: number } };
}

export interface RouteWeatherResponse {
  current: WeatherCurrentCondition;
  hourly: WeatherHourlyItem[];
  timeZone?: string;
}

export interface DrivingWeatherAdvisory {
  level: 'good' | 'caution' | 'alert';
  headline: string;
  detail: string;
  mileageNote: string;
}

export function metersToDistanceUnit(meters: number, unit: DistanceUnit): number {
  if (!Number.isFinite(meters) || meters <= 0) return 0;
  const km = meters / 1000;
  return unit === 'mi' ? km / 1.60934 : km;
}

export function formatDurationMillis(durationMs: number): string {
  if (!Number.isFinite(durationMs) || durationMs <= 0) return '0 min';
  const totalMinutes = Math.round(durationMs / 60000);
  if (totalMinutes < 60) {
    return `${Math.max(1, totalMinutes)} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
}

export function getRecommendedTravelMode(
  category: VehicleCategory
): 'DRIVING' | 'TWO_WHEELER' {
  return category === 'Bike' || category === 'Scooter' ? 'TWO_WHEELER' : 'DRIVING';
}

export function mapWeatherConditionToScene(
  conditionType?: string,
  isDaytime = true
): WeatherSceneType {
  const code = (conditionType || '').toUpperCase();
  if (code.includes('THUNDER') || code.includes('STORM')) return 'storm';
  if (
    code.includes('RAIN') ||
    code.includes('DRIZZLE') ||
    code.includes('SHOWER')
  ) {
    return 'rain';
  }
  if (code.includes('FOG') || code.includes('MIST') || code.includes('HAZE')) {
    return 'fog';
  }
  if (code.includes('WIND') || code.includes('BREEZ')) return 'wind';
  if (code.includes('PARTLY') || code.includes('MOSTLY_CLEAR') || code.includes('SCATTERED')) {
    return 'partly-cloudy';
  }
  if (code.includes('CLOUD') || code.includes('OVERCAST')) return 'cloudy';
  return isDaytime ? 'clear-day' : 'clear-night';
}

export function deriveWeatherDrivingAdvisory(
  weather: WeatherCurrentCondition | null | undefined,
  vehicleCategory: VehicleCategory
): DrivingWeatherAdvisory {
  if (!weather) {
    return {
      level: 'good',
      headline: 'Route weather ready',
      detail: 'Compute a route to load live atmospheric conditions.',
      mileageNote: 'Standard real-world mileage applies.',
    };
  }

  const scene = mapWeatherConditionToScene(
    weather.weatherCondition?.type,
    weather.isDaytime ?? true
  );
  const temp = weather.temperature?.degrees ?? 28;
  const windKmh = weather.wind?.speed?.value ?? 10;
  const visibilityKm = weather.visibility?.distance ?? 10;
  const rainProb = weather.precipitation?.probability?.percent ?? 0;
  const isTwoWheeler = vehicleCategory === 'Bike' || vehicleCategory === 'Scooter';

  if (scene === 'storm' || (scene === 'rain' && rainProb >= 55)) {
    return {
      level: 'alert',
      headline: isTwoWheeler
        ? 'Wet-road & rain alert for two-wheelers'
        : 'Heavy rain & reduced braking grip',
      detail: isTwoWheeler
        ? 'High rain risk along route. Allow extra stopping distance and avoid waterlogged stretches.'
        : 'Wet tarmac and wipers/defogger load increase drag and stop-and-go traffic.',
      mileageNote: 'Expect ~8–12% lower real-world mileage due to rolling resistance & traffic.',
    };
  }

  if (scene === 'fog' || visibilityKm < 3) {
    return {
      level: 'alert',
      headline: `Low visibility (${visibilityKm.toFixed(1)} km)`,
      detail: 'Use low-beam fog lamps and maintain steady speeds on expressways.',
      mileageNote: 'Lower cruising speeds keep fuel burn moderate, though idling delays can add 5%.',
    };
  }

  if (scene === 'rain') {
    return {
      level: 'caution',
      headline: 'Light rain / showers expected',
      detail: 'Watch for slick patches on concrete highways and urban flyovers.',
      mileageNote: 'Expect ~4–7% mileage dip from wet road drag and AC defogging.',
    };
  }

  if (temp >= 37) {
    return {
      level: 'caution',
      headline: `High heat (${temp.toFixed(0)}°C)`,
      detail: isTwoWheeler
        ? 'High ambient heat; plan hydration halts on long highway stretches.'
        : 'Cabin AC compressor runs near peak load in Indian afternoon heat.',
      mileageNote: isTwoWheeler
        ? 'Hot air density slightly trims peak power; stay hydrated.'
        : 'Continuous full-blast AC typically trims 8–12% off highway/city mileage.',
    };
  }

  if (windKmh >= 32) {
    return {
      level: 'caution',
      headline: `Strong crosswinds (${Math.round(windKmh)} km/h)`,
      detail: isTwoWheeler
        ? 'Crosswinds can unsettle lightweight bikes and scooters on open flyovers.'
        : 'Aerodynamic drag increases notably above 70 km/h against headwinds.',
      mileageNote: 'Crosswinds or headwinds can increase fuel consumption by 5–9%.',
    };
  }

  return {
    level: 'good',
    headline: 'Favorable driving conditions',
    detail: `Clear visibility (${visibilityKm.toFixed(0)} km) and mild wind (${Math.round(windKmh)} km/h).`,
    mileageNote: 'Optimal conditions to match or exceed rated combined mileage.',
  };
}

export function interpolateAlongPath(
  path: LatLngPoint[],
  progress01: number
): LatLngPoint | null {
  if (!path || path.length === 0) return null;
  if (path.length === 1 || progress01 <= 0) return path[0];
  if (progress01 >= 1) return path[path.length - 1];

  const segments: number[] = [];
  let totalLength = 0;

  for (let i = 0; i < path.length - 1; i++) {
    const dLat = path[i + 1].lat - path[i].lat;
    const dLng = path[i + 1].lng - path[i].lng;
    const len = Math.hypot(dLat, dLng);
    segments.push(len);
    totalLength += len;
  }

  if (totalLength === 0) return path[0];

  const target = totalLength * progress01;
  let accumulated = 0;

  for (let i = 0; i < segments.length; i++) {
    const segLen = segments[i];
    if (accumulated + segLen >= target && segLen > 0) {
      const localT = (target - accumulated) / segLen;
      return {
        lat: path[i].lat + (path[i + 1].lat - path[i].lat) * localT,
        lng: path[i].lng + (path[i + 1].lng - path[i].lng) * localT,
      };
    }
    accumulated += segLen;
  }

  return path[path.length - 1];
}

export function formatCompassCardinal(cardinal?: string): string {
  if (!cardinal) return 'Calm';
  const map: Record<string, string> = {
    NORTH: 'N',
    NORTH_NORTHEAST: 'NNE',
    NORTHEAST: 'NE',
    EAST_NORTHEAST: 'ENE',
    EAST: 'E',
    EAST_SOUTHEAST: 'ESE',
    SOUTHEAST: 'SE',
    SOUTH_SOUTHEAST: 'SSE',
    SOUTH: 'S',
    SOUTH_SOUTHWEST: 'SSW',
    SOUTHWEST: 'SW',
    WEST_SOUTHWEST: 'WSW',
    WEST: 'W',
    WEST_NORTHWEST: 'WNW',
    NORTHWEST: 'NW',
    NORTH_NORTHWEST: 'NNW',
  };
  return map[cardinal.toUpperCase()] || cardinal;
}

export type StationFilterType = 'all' | 'fuel' | 'ev';
export type StationKind = 'fuel' | 'ev';
export type StationAnchorMode =
  | 'along-route'
  | 'midpoint'
  | 'origin'
  | 'destination'
  | 'custom';

export interface NearbyStation {
  id: string;
  name: string;
  address: string;
  kind: StationKind;
  coords: LatLngPoint;
  distanceKm: number;
  routeOffsetKm?: number | null;
  detourKm?: number | null;
  googleMapsUri?: string | null;
  isOpen?: boolean | null;
  connectorCount?: number;
  connectorSummary?: string | null;
}

export type ManeuverKind =
  | 'left'
  | 'right'
  | 'uturn'
  | 'roundabout'
  | 'merge'
  | 'ramp'
  | 'arrive'
  | 'straight';

export function haversineDistanceKm(a: LatLngPoint, b: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function getDefaultStationFilterForFuelType(
  fuelType: string
): StationFilterType {
  return fuelType === 'Electric' ? 'ev' : 'all';
}

export function getIncludedPrimaryTypes(filter: StationFilterType): string[] {
  if (filter === 'ev') return ['electric_vehicle_charging_station'];
  if (filter === 'fuel') return ['gas_station'];
  return ['gas_station', 'electric_vehicle_charging_station'];
}

export function formatEvConnectorLabel(type?: string | null): string {
  const normalized = (type || '').toUpperCase();
  const labels: Record<string, string> = {
    CCS_COMBO_1: 'CCS1',
    CCS_COMBO_2: 'CCS2',
    CHADEMO: 'CHAdeMO',
    TYPE_2: 'Type 2',
    J1772: 'J1772',
    NACS: 'NACS',
    TESLA: 'Tesla',
    UNSPECIFIED_GB_T: 'GB/T',
    UNSPECIFIED_WALL_OUTLET: 'AC Socket',
  };
  return labels[normalized] || 'EV Port';
}

export function formatEvConnectorsSummary(evChargeOptions?: {
  connectorCount?: number;
  connectorAggregations?: Array<{
    type?: string | null;
    maxChargeRateKw?: number;
    count?: number;
  }>;
} | null): { connectorCount: number; summary: string | null } {
  if (!evChargeOptions) return { connectorCount: 0, summary: null };
  const connectorCount = evChargeOptions.connectorCount || 0;
  const aggs = evChargeOptions.connectorAggregations || [];
  if (aggs.length === 0) {
    return {
      connectorCount,
      summary: connectorCount > 0 ? `${connectorCount} charging ports` : null,
    };
  }
  const top = aggs
    .slice(0, 2)
    .map((agg) => {
      const label = formatEvConnectorLabel(agg.type);
      const kw = agg.maxChargeRateKw ? ` ${Math.round(agg.maxChargeRateKw)} kW` : '';
      return `${label}${kw}`;
    })
    .join(' · ');
  const prefix = connectorCount > 0 ? `${connectorCount} ports · ` : '';
  return { connectorCount, summary: `${prefix}${top}` };
}

export function getManeuverKind(
  maneuver?: string | null,
  instruction?: string | null
): ManeuverKind {
  const m = (maneuver || '').toUpperCase();
  const inst = (instruction || '').toLowerCase();

  if (m.includes('ROUNDABOUT') || inst.includes('roundabout')) return 'roundabout';
  if (m.includes('UTURN') || inst.includes('u-turn')) return 'uturn';
  if (m.includes('RAMP') || inst.includes('exit') || inst.includes('ramp')) {
    return m.includes('LEFT') || inst.includes('left') ? 'left' : 'ramp';
  }
  if (m.includes('MERGE') || inst.includes('merge')) return 'merge';
  if (m.includes('LEFT') || inst.includes('turn left') || inst.includes('keep left')) {
    return 'left';
  }
  if (
    m.includes('RIGHT') ||
    inst.includes('turn right') ||
    inst.includes('keep right')
  ) {
    return 'right';
  }
  if (inst.includes('arrive') || inst.includes('destination')) return 'arrive';
  return 'straight';
}

export function computeRoutePathLengthKm(path: LatLngPoint[]): number {
  if (!path || path.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < path.length - 1; i++) {
    total += haversineDistanceKm(path[i], path[i + 1]);
  }
  return total;
}

export function getOption3CheckpointBudget(routeDistanceKm: number): number {
  if (!Number.isFinite(routeDistanceKm) || routeDistanceKm <= 45) {
    return 1;
  }
  return 2;
}

export function isQuotaExceededError(err: unknown): boolean {
  const text =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
      ? err
      : JSON.stringify(err ?? '');
  const upper = text.toUpperCase();
  return (
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVER_QUERY_LIMIT') ||
    upper.includes('QUOTA EXCEEDED') ||
    upper.includes('429')
  );
}

export function sampleRouteCheckpoints(
  path: LatLngPoint[],
  maxCheckpoints = 4
): LatLngPoint[] {
  if (!path || path.length === 0) return [];
  if (path.length === 1) return [path[0]];

  const totalKm = computeRoutePathLengthKm(path);
  if (totalKm <= 12) {
    return [path[Math.floor(path.length / 2)]];
  }

  let count = 2;
  if (totalKm > 110) count = 4;
  else if (totalKm > 45) count = 3;
  count = Math.min(Math.max(1, maxCheckpoints), count);

  // Sample evenly from ~12% to ~88% so overlapping search radii cover the whole corridor
  const checkpoints: LatLngPoint[] = [];
  for (let c = 0; c < count; c++) {
    const fraction = count === 1 ? 0.5 : 0.12 + (c / (count - 1)) * 0.76;
    const targetKm = totalKm * fraction;
    let walked = 0;
    let picked = path[path.length - 1];

    for (let i = 0; i < path.length - 1; i++) {
      const segKm = haversineDistanceKm(path[i], path[i + 1]);
      if (walked + segKm >= targetKm && segKm > 0) {
        const localT = (targetKm - walked) / segKm;
        picked = {
          lat: path[i].lat + (path[i + 1].lat - path[i].lat) * localT,
          lng: path[i].lng + (path[i + 1].lng - path[i].lng) * localT,
        };
        break;
      }
      walked += segKm;
    }

    checkpoints.push(picked);
  }

  return checkpoints;
}

export interface ClosestPathMatch {
  segmentIndex: number;
  point: LatLngPoint;
  distanceKm: number;
  progressKm: number;
  progress01: number;
}

export function findClosestPointOnPath(
  target: LatLngPoint,
  path: LatLngPoint[]
): ClosestPathMatch | null {
  if (!path || path.length === 0) return null;
  if (path.length === 1) {
    return {
      segmentIndex: 0,
      point: path[0],
      distanceKm: haversineDistanceKm(target, path[0]),
      progressKm: 0,
      progress01: 0,
    };
  }

  const cosLat = Math.cos((target.lat * Math.PI) / 180) || 1;
  let totalKm = 0;
  const segLengths: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const len = haversineDistanceKm(path[i], path[i + 1]);
    segLengths.push(len);
    totalKm += len;
  }

  let bestDistKm = Infinity;
  let bestPoint = path[0];
  let bestSegIdx = 0;
  let bestProgressKm = 0;
  let walkedKm = 0;

  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i];
    const b = path[i + 1];
    const segLen = segLengths[i];

    const ax = a.lng * cosLat;
    const ay = a.lat;
    const bx = b.lng * cosLat;
    const by = b.lat;
    const px = target.lng * cosLat;
    const py = target.lat;

    const abx = bx - ax;
    const aby = by - ay;
    const abLenSq = abx * abx + aby * aby;

    let t = 0;
    if (abLenSq > 0) {
      t = ((px - ax) * abx + (py - ay) * aby) / abLenSq;
      t = Math.max(0, Math.min(1, t));
    }

    const projected: LatLngPoint = {
      lat: a.lat + (b.lat - a.lat) * t,
      lng: a.lng + (b.lng - a.lng) * t,
    };
    const dKm = haversineDistanceKm(target, projected);

    if (dKm < bestDistKm) {
      bestDistKm = dKm;
      bestPoint = projected;
      bestSegIdx = i;
      bestProgressKm = walkedKm + segLen * t;
    }

    walkedKm += segLen;
  }

  return {
    segmentIndex: bestSegIdx,
    point: bestPoint,
    distanceKm: bestDistKm,
    progressKm: bestProgressKm,
    progress01: totalKm > 0 ? Math.min(1, Math.max(0, bestProgressKm / totalKm)) : 0,
  };
}

export function computeBearingDeg(from: LatLngPoint, to: LatLngPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const lat1 = toRad(from.lat);
  const lat2 = toRad(to.lat);
  const dLng = toRad(to.lng - from.lng);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  const brng = toDeg(Math.atan2(y, x));
  return (brng + 360) % 360;
}

export function findCurrentTurnStepIndex(
  vehiclePos: LatLngPoint,
  steps: Array<{ startCoords: LatLngPoint | null; pathPoints: LatLngPoint[] }>
): { stepIndex: number; distanceToStepMeters: number } | null {
  if (!steps || steps.length === 0) return null;

  let bestStepIdx = 0;
  let bestDistKm = Infinity;

  for (let i = 0; i < steps.length; i++) {
    const step = steps[i];
    if (step.pathPoints && step.pathPoints.length >= 2) {
      const match = findClosestPointOnPath(vehiclePos, step.pathPoints);
      if (match && match.distanceKm < bestDistKm) {
        bestDistKm = match.distanceKm;
        bestStepIdx = i;
      }
    } else if (step.startCoords) {
      const d = haversineDistanceKm(vehiclePos, step.startCoords);
      if (d < bestDistKm) {
        bestDistKm = d;
        bestStepIdx = i;
      }
    }
  }

  return {
    stepIndex: bestStepIdx,
    distanceToStepMeters: Math.round(bestDistKm * 1000),
  };
}

export interface LiveRerouteDecisionInput {
  livePos: LatLngPoint;
  routeOrigin: LatLngPoint | null;
  routePath: LatLngPoint[];
  lastReroutePos: LatLngPoint | null;
  lastRerouteAtMs: number;
  nowMs: number;
  hasGpsAnchoredOrigin: boolean;
}

export function shouldRerouteFromLivePosition(
  input: LiveRerouteDecisionInput
): boolean {
  const {
    livePos,
    routeOrigin,
    routePath,
    lastReroutePos,
    lastRerouteAtMs,
    nowMs,
    hasGpsAnchoredOrigin,
  } = input;

  const cooldownPassed =
    lastRerouteAtMs === 0 || nowMs - lastRerouteAtMs >= 12000;
  const movedEnoughSinceReroute =
    !lastReroutePos || haversineDistanceKm(lastReroutePos, livePos) >= 0.15;

  // Initial lock: if route is missing or doesn't start at the live location yet, route from livePos
  if (!hasGpsAnchoredOrigin || routePath.length < 2 || !routeOrigin) {
    if (!cooldownPassed && lastReroutePos && !movedEnoughSinceReroute) {
      return false;
    }
    if (!routeOrigin || routePath.length < 2) return true;
    return haversineDistanceKm(routeOrigin, livePos) > 0.25;
  }

  if (!cooldownPassed || !movedEnoughSinceReroute) {
    return false;
  }

  const closest = findClosestPointOnPath(livePos, routePath);
  if (!closest) return true;

  // Reroute automatically when vehicle goes more than 350 meters off the current route
  return closest.distanceKm > 0.35;
}
