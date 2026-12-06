import {
  LatLngPoint,
  NearbyStation,
  RouteWeatherResponse,
  StationFilterType,
  WeatherHourlyItem,
  findClosestPointOnPath,
  haversineDistanceKm,
} from './weatherRouteUtils.js';

export interface PlaceSuggestionItem {
  id: string;
  label: string;
  coords: LatLngPoint;
}

export interface OsrmStepInput {
  distance?: number;
  duration?: number;
  name?: string;
  geometry?: {
    coordinates?: Array<[number, number]>;
  };
  maneuver?: {
    type?: string;
    modifier?: string;
    location?: [number, number];
    exit?: number;
  };
}

export interface OverpassElementInput {
  type?: string;
  id?: number | string;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
}

const CARDINAL_16 = [
  'NORTH',
  'NORTH_NORTHEAST',
  'NORTHEAST',
  'EAST_NORTHEAST',
  'EAST',
  'EAST_SOUTHEAST',
  'SOUTHEAST',
  'SOUTH_SOUTHEAST',
  'SOUTH',
  'SOUTH_SOUTHWEST',
  'SOUTHWEST',
  'WEST_SOUTHWEST',
  'WEST',
  'WEST_NORTHWEST',
  'NORTHWEST',
  'NORTH_NORTHWEST',
] as const;

export function degreesToCardinal(deg?: number | null): string {
  if (deg === null || deg === undefined || !Number.isFinite(deg)) {
    return 'NORTH';
  }
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 22.5) % 16;
  return CARDINAL_16[index];
}

export function mapWmoCodeToCondition(code?: number | null): {
  type: string;
  text: string;
} {
  if (code === null || code === undefined || !Number.isFinite(code)) {
    return { type: 'CLEAR', text: 'Clear Sky' };
  }
  if (code === 0) return { type: 'CLEAR', text: 'Clear Sky' };
  if (code === 1) return { type: 'MOSTLY_CLEAR', text: 'Mainly Clear' };
  if (code === 2) return { type: 'PARTLY_CLOUDY', text: 'Partly Cloudy' };
  if (code === 3) return { type: 'OVERCAST', text: 'Overcast' };
  if (code === 45 || code === 48) return { type: 'FOG', text: 'Fog / Mist' };
  if (code === 51 || code === 53 || code === 55 || code === 56 || code === 57) {
    return { type: 'LIGHT_RAIN', text: 'Light Drizzle' };
  }
  if (code === 61 || code === 80) {
    return { type: 'LIGHT_RAIN', text: 'Light Rain' };
  }
  if (code === 63 || code === 66 || code === 81) {
    return { type: 'RAIN', text: 'Moderate Rain' };
  }
  if (code === 65 || code === 67 || code === 82) {
    return { type: 'HEAVY_RAIN', text: 'Heavy Rain' };
  }
  if (code === 71 || code === 73 || code === 75 || code === 77 || code === 85 || code === 86) {
    return { type: 'SNOW', text: 'Snow / Sleet' };
  }
  if (code === 95 || code === 96 || code === 99) {
    return { type: 'THUNDERSTORM', text: 'Thunderstorm' };
  }
  return { type: 'PARTLY_CLOUDY', text: 'Partly Cloudy' };
}

interface OpenMeteoPayloadShape {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    apparent_temperature?: number;
    relative_humidity_2m?: number;
    is_day?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    precipitation_probability?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    weather_code?: number[];
    visibility?: number[];
  };
}

export function buildOpenMeteoWeatherResponse(raw: unknown): RouteWeatherResponse {
  const data = (raw && typeof raw === 'object' ? raw : {}) as OpenMeteoPayloadShape;
  const curr = data.current || {};
  const hourlyObj = data.hourly || {};
  const times = Array.isArray(hourlyObj.time) ? hourlyObj.time : [];
  const temps = Array.isArray(hourlyObj.temperature_2m) ? hourlyObj.temperature_2m : [];
  const rainProbs = Array.isArray(hourlyObj.precipitation_probability)
    ? hourlyObj.precipitation_probability
    : [];
  const codes = Array.isArray(hourlyObj.weather_code) ? hourlyObj.weather_code : [];
  const visibilities = Array.isArray(hourlyObj.visibility) ? hourlyObj.visibility : [];

  const currCond = mapWmoCodeToCondition(curr.weather_code);

  // Pick nearest hourly index to current time for visibility and upcoming 6 hours
  let startIdx = 0;
  if (curr.time && times.length > 0) {
    const currHourPrefix = curr.time.slice(0, 13);
    const matchedIdx = times.findIndex((t) => t.startsWith(currHourPrefix));
    if (matchedIdx >= 0) startIdx = matchedIdx;
  }

  const currentVisibilityM = visibilities[startIdx];
  const visibilityKm =
    typeof currentVisibilityM === 'number' && Number.isFinite(currentVisibilityM)
      ? Math.max(0.5, Number((currentVisibilityM / 1000).toFixed(1)))
      : 10;

  const currRainProb =
    typeof curr.precipitation_probability === 'number' &&
    Number.isFinite(curr.precipitation_probability)
      ? curr.precipitation_probability
      : rainProbs[startIdx] ?? 0;

  const hourly: WeatherHourlyItem[] = [];
  for (let i = startIdx; i < Math.min(times.length, startIdx + 6); i++) {
    const tStr = times[i] || '';
    const hourMatch = tStr.match(/T(\d{2}):/);
    const hr = hourMatch ? Number(hourMatch[1]) : undefined;
    const hCond = mapWmoCodeToCondition(codes[i]);

    hourly.push({
      interval: { startTime: tStr },
      displayDateTime: hr !== undefined ? { hours: hr } : undefined,
      isDaytime: hr !== undefined ? hr >= 6 && hr < 19 : true,
      weatherCondition: {
        type: hCond.type,
        description: { text: hCond.text },
      },
      temperature: {
        degrees: typeof temps[i] === 'number' ? temps[i] : curr.temperature_2m ?? 28,
      },
      precipitation: {
        probability: {
          percent: typeof rainProbs[i] === 'number' ? rainProbs[i] : 0,
        },
      },
    });
  }

  return {
    timeZone: data.timezone || 'Asia/Kolkata',
    current: {
      currentTime: curr.time,
      isDaytime: curr.is_day !== 0,
      weatherCondition: {
        type: currCond.type,
        description: { text: currCond.text },
      },
      temperature: {
        degrees: typeof curr.temperature_2m === 'number' ? curr.temperature_2m : 28,
        unit: 'CELSIUS',
      },
      feelsLikeTemperature: {
        degrees:
          typeof curr.apparent_temperature === 'number'
            ? curr.apparent_temperature
            : curr.temperature_2m ?? 28,
        unit: 'CELSIUS',
      },
      relativeHumidity:
        typeof curr.relative_humidity_2m === 'number'
          ? Math.round(curr.relative_humidity_2m)
          : 55,
      precipitation: {
        probability: {
          percent: Math.round(currRainProb),
        },
      },
      wind: {
        direction: {
          degrees: curr.wind_direction_10m ?? 0,
          cardinal: degreesToCardinal(curr.wind_direction_10m),
        },
        speed: {
          value: typeof curr.wind_speed_10m === 'number' ? curr.wind_speed_10m : 8,
          unit: 'KILOMETERS_PER_HOUR',
        },
      },
      visibility: {
        distance: visibilityKm,
        unit: 'KILOMETERS',
      },
    },
    hourly,
  };
}

export function formatOsrmStepInstruction(step: OsrmStepInput): {
  instruction: string;
  maneuver: string;
} {
  const type = (step.maneuver?.type || 'continue').toLowerCase();
  const modifier = (step.maneuver?.modifier || '').toLowerCase();
  const roadName = (step.name || '').trim();
  const exitNum = step.maneuver?.exit;
  const onRoad = roadName ? ` onto ${roadName}` : '';

  const modToDir = (mod: string): string => {
    switch (mod) {
      case 'left':
        return 'left';
      case 'right':
        return 'right';
      case 'sharp left':
        return 'sharp left';
      case 'sharp right':
        return 'sharp right';
      case 'slight left':
        return 'slight left';
      case 'slight right':
        return 'slight right';
      case 'uturn':
        return 'U-turn';
      default:
        return 'straight';
    }
  };

  let maneuver = 'STRAIGHT';
  if (modifier.includes('uturn')) maneuver = 'UTURN';
  else if (type === 'roundabout' || type === 'rotary') maneuver = 'ROUNDABOUT_LEFT';
  else if (type === 'merge') maneuver = 'MERGE';
  else if (type === 'off ramp' || type === 'on ramp') {
    maneuver = modifier.includes('left') ? 'RAMP_LEFT' : 'RAMP_RIGHT';
  } else if (modifier.includes('left')) maneuver = 'TURN_LEFT';
  else if (modifier.includes('right')) maneuver = 'TURN_RIGHT';
  else if (type === 'arrive') maneuver = 'ARRIVE';

  if (type === 'depart') {
    return {
      instruction: roadName ? `Head out on ${roadName}` : 'Start trip along route',
      maneuver: 'STRAIGHT',
    };
  }
  if (type === 'arrive') {
    return {
      instruction: roadName
        ? `Arrive at destination (${roadName})`
        : 'Arrive at destination',
      maneuver: 'ARRIVE',
    };
  }
  if (type === 'roundabout' || type === 'rotary') {
    const exitText = exitNum ? `take exit ${exitNum}` : 'take the exit';
    return {
      instruction: `At the roundabout, ${exitText}${onRoad}`,
      maneuver,
    };
  }
  if (type === 'merge') {
    return {
      instruction: `Merge${modifier ? ` ${modToDir(modifier)}` : ''}${onRoad}`,
      maneuver,
    };
  }
  if (type === 'off ramp') {
    return {
      instruction: `Take exit ramp${modifier ? ` (${modToDir(modifier)})` : ''}${onRoad}`,
      maneuver,
    };
  }
  if (type === 'on ramp') {
    return {
      instruction: `Take ramp${onRoad}`,
      maneuver,
    };
  }
  if (type === 'fork') {
    const side = modifier.includes('left') ? 'left' : 'right';
    return {
      instruction: `Keep ${side} at the fork${onRoad}`,
      maneuver: side === 'left' ? 'TURN_LEFT' : 'TURN_RIGHT',
    };
  }
  if (modifier === 'uturn') {
    return {
      instruction: `Make a U-turn${onRoad}`,
      maneuver: 'UTURN',
    };
  }
  if (type === 'turn' || type === 'end of road' || type === 'new name') {
    if (modifier && modifier !== 'straight') {
      const verb =
        modifier.startsWith('slight')
          ? `Bear ${modifier.replace('slight ', '')}`
          : `Turn ${modToDir(modifier)}`;
      return {
        instruction: `${verb}${onRoad}`,
        maneuver,
      };
    }
    return {
      instruction: roadName ? `Continue onto ${roadName}` : 'Continue straight',
      maneuver: 'STRAIGHT',
    };
  }

  return {
    instruction: roadName ? `Continue on ${roadName}` : 'Continue straight',
    maneuver,
  };
}

export function extractOsmEvSummary(tags: Record<string, string>): {
  connectorCount: number;
  summary: string | null;
} {
  const specs: Array<{ key: string; label: string }> = [
    { key: 'socket:type2_combo', label: 'CCS2' },
    { key: 'socket:ccs', label: 'CCS2' },
    { key: 'socket:type2', label: 'Type 2' },
    { key: 'socket:chademo', label: 'CHAdeMO' },
    { key: 'socket:bharat_dc_001', label: 'Bharat DC' },
    { key: 'socket:bharat_ac_001', label: 'Bharat AC' },
  ];

  let totalPorts = 0;
  const parts: string[] = [];

  for (const spec of specs) {
    const rawCount = tags[spec.key];
    if (!rawCount || rawCount === 'no') continue;
    const countNum = Number(rawCount);
    if (Number.isFinite(countNum) && countNum > 0) {
      totalPorts += countNum;
    }
    const outputTag = tags[`${spec.key}:output`] || tags['maxpower'] || '';
    const kw = outputTag ? ` ${outputTag.replace(/\s*kW/i, '')} kW` : '';
    parts.push(`${spec.label}${kw}`);
  }

  const capacityNum = Number(tags.capacity);
  if (totalPorts === 0 && Number.isFinite(capacityNum) && capacityNum > 0) {
    totalPorts = capacityNum;
  }

  if (parts.length === 0 && totalPorts === 0) {
    return { connectorCount: 0, summary: null };
  }

  const topParts = parts.slice(0, 2).join(' · ');
  if (totalPorts > 0 && topParts) {
    return { connectorCount: totalPorts, summary: `${totalPorts} ports · ${topParts}` };
  }
  if (totalPorts > 0) {
    return { connectorCount: totalPorts, summary: `${totalPorts} charging ports` };
  }
  return { connectorCount: 0, summary: topParts || null };
}

export function parseOverpassStations(
  elements: OverpassElementInput[],
  refCoords: LatLngPoint,
  routePath?: LatLngPoint[],
  filter: StationFilterType = 'all'
): NearbyStation[] {
  const results: NearbyStation[] = [];
  const seenCoords = new Set<string>();

  for (const el of elements) {
    const tags = el.tags || {};
    const amenity = tags.amenity;
    if (amenity !== 'fuel' && amenity !== 'charging_station') continue;

    const kind = amenity === 'charging_station' ? 'ev' : 'fuel';
    if (filter === 'fuel' && kind !== 'fuel') continue;
    if (filter === 'ev' && kind !== 'ev') continue;

    const lat = typeof el.lat === 'number' ? el.lat : el.center?.lat;
    const lon = typeof el.lon === 'number' ? el.lon : el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;

    const coords: LatLngPoint = { lat, lng: lon };
    const dedupeCoordKey = `${kind}|${lat.toFixed(4)},${lon.toFixed(4)}`;
    if (seenCoords.has(dedupeCoordKey)) continue;
    seenCoords.add(dedupeCoordKey);

    const rawName =
      tags.name ||
      tags['name:en'] ||
      tags.brand ||
      tags.operator ||
      (kind === 'ev' ? 'EV Charging Station' : 'Fuel Pump');

    const addressParts = [
      tags['addr:housename'],
      tags['addr:street'],
      tags['addr:suburb'] || tags['addr:neighbourhood'],
      tags['addr:city'] || tags['addr:town'] || tags['addr:district'],
      tags['addr:state'],
    ].filter((v): v is string => Boolean(v && v.trim()));

    const fallbackLoc =
      tags.operator && tags.operator !== rawName ? tags.operator : '';
    const address =
      addressParts.length > 0 ? addressParts.join(', ') : fallbackLoc;

    const pathMatch =
      routePath && routePath.length >= 2
        ? findClosestPointOnPath(coords, routePath)
        : null;

    const evInfo = kind === 'ev' ? extractOsmEvSummary(tags) : { connectorCount: 0, summary: null };

    const osmType = el.type === 'way' || el.type === 'relation' ? el.type : 'node';
    const osmUrl =
      el.id !== undefined
        ? `https://www.openstreetmap.org/${osmType}/${el.id}`
        : `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=16/${lat}/${lon}`;

    const isOpen247 = tags.opening_hours === '24/7' ? true : null;

    results.push({
      id: `osm-${osmType}-${el.id ?? dedupeCoordKey}`,
      name: rawName,
      address,
      kind,
      coords,
      distanceKm: haversineDistanceKm(refCoords, coords),
      routeOffsetKm: pathMatch ? pathMatch.progressKm : null,
      detourKm: pathMatch ? pathMatch.distanceKm : null,
      googleMapsUri: osmUrl,
      isOpen: isOpen247,
      connectorCount: evInfo.connectorCount,
      connectorSummary: evInfo.summary,
    });
  }

  return results;
}

interface PhotonFeatureShape {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number;
    name?: string;
    city?: string;
    town?: string;
    village?: string;
    district?: string;
    state?: string;
    country?: string;
  };
}

export function parsePhotonFeatures(raw: unknown): PlaceSuggestionItem[] {
  const features =
    raw &&
    typeof raw === 'object' &&
    Array.isArray((raw as { features?: unknown }).features)
      ? ((raw as { features: PhotonFeatureShape[] }).features)
      : [];

  const items: PlaceSuggestionItem[] = [];
  const seen = new Set<string>();

  for (let i = 0; i < features.length; i++) {
    const feat = features[i];
    const coordsArr = feat.geometry?.coordinates;
    if (!coordsArr || coordsArr.length < 2) continue;
    const lng = Number(coordsArr[0]);
    const lat = Number(coordsArr[1]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    const p = feat.properties || {};
    const locality = p.city || p.town || p.village || p.district;
    const parts = [p.name, locality !== p.name ? locality : undefined, p.state, p.country].filter(
      (v): v is string => Boolean(v && v.trim())
    );
    const label = parts.join(', ');
    if (!label) continue;

    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    items.push({
      id: `photon-${p.osm_id ?? i}-${lat.toFixed(3)}`,
      label,
      coords: { lat, lng },
    });
  }

  return items;
}

interface NominatimItemShape {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
}

export function parseNominatimResults(raw: unknown): PlaceSuggestionItem[] {
  if (!Array.isArray(raw)) return [];
  const items: PlaceSuggestionItem[] = [];
  for (const row of raw as NominatimItemShape[]) {
    const lat = Number(row.lat);
    const lng = Number(row.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !row.display_name) continue;
    items.push({
      id: `nom-${row.place_id ?? `${lat.toFixed(3)},${lng.toFixed(3)}`}`,
      label: row.display_name,
      coords: { lat, lng },
    });
  }
  return items;
}
