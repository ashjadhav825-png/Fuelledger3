import {
  buildOpenMeteoWeatherResponse,
  formatOsrmStepInstruction,
  OsrmStepInput,
  OverpassElementInput,
  parseNominatimResults,
  parseOverpassStations,
  parsePhotonFeatures,
  PlaceSuggestionItem,
} from '../src/utils/osmMappers.js';
import {
  LatLngPoint,
  NearbyStation,
  sampleRouteCheckpoints,
  StationFilterType,
} from '../src/utils/weatherRouteUtils.js';

export interface ApiRequest {
  method?: string;
  query?: Record<string, unknown>;
  body?: unknown;
}

export interface ApiResponse {
  status: (code: number) => ApiResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string) => void;
  end?: () => void;
}

const WEATHER_TTL_MS = 15 * 60 * 1000;
const CACHE_TTL_MS = 30 * 60 * 1000;
const USER_AGENT = 'FuelLedger/1.0 (Indian Route & Fuel Cost Planner)';

interface CacheEntry<T> {
  expiresAt: number;
  payload: T;
}

const weatherCache = new Map<string, CacheEntry<unknown>>();
const placesCache = new Map<string, CacheEntry<PlaceSuggestionItem[]>>();
const routeCache = new Map<string, CacheEntry<unknown>>();
const stationsCache = new Map<string, CacheEntry<NearbyStation[]>>();

function setBoundedCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string,
  payload: T,
  ttlMs = CACHE_TTL_MS
) {
  if (cache.size >= 120) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, {
    expiresAt: Date.now() + ttlMs,
    payload,
  });
}

function getValidCache<T>(
  cache: Map<string, CacheEntry<T>>,
  key: string
): T | null {
  const entry = cache.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.payload;
  }
  if (entry) cache.delete(key);
  return null;
}

function parseJsonBody<T>(rawBody: unknown): T {
  if (!rawBody) return {} as T;
  if (typeof rawBody === 'string') {
    try {
      return JSON.parse(rawBody) as T;
    } catch {
      return {} as T;
    }
  }
  if (typeof rawBody === 'object') {
    return rawBody as T;
  }
  return {} as T;
}

function getQueryParam(req: ApiRequest, key: string): string {
  const raw = req.query?.[key];
  if (Array.isArray(raw)) return String(raw[0] ?? '');
  return raw !== undefined && raw !== null ? String(raw) : '';
}

async function searchPlacesFree(query: string): Promise<PlaceSuggestionItem[]> {
  const normalized = query.trim();
  if (normalized.length < 2) return [];

  const cacheKey = normalized.toLowerCase();
  const cached = getValidCache(placesCache, cacheKey);
  if (cached) return cached;

  const runPhoton = async (withIndiaBbox: boolean): Promise<PlaceSuggestionItem[]> => {
    const url = new URL('https://photon.komoot.io/api/');
    url.searchParams.set('q', normalized);
    url.searchParams.set('limit', '6');
    url.searchParams.set('lang', 'en');
    if (withIndiaBbox) {
      url.searchParams.set('bbox', '68.1,6.5,97.4,37.1');
    }
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    return parsePhotonFeatures(json);
  };

  let results: PlaceSuggestionItem[] = [];
  try {
    results = await runPhoton(true);
    if (results.length === 0) {
      results = await runPhoton(false);
    }
  } catch {
    results = [];
  }

  if (results.length === 0) {
    try {
      const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
      nomUrl.searchParams.set('q', normalized);
      nomUrl.searchParams.set('format', 'jsonv2');
      nomUrl.searchParams.set('countrycodes', 'in');
      nomUrl.searchParams.set('limit', '6');
      const nomRes = await fetch(nomUrl.toString(), {
        headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
        signal: AbortSignal.timeout(7000),
      });
      if (nomRes.ok) {
        const nomJson = await nomRes.json();
        results = parseNominatimResults(nomJson);
      }
    } catch {
      // Ignore fallback error if upstream unreachable
    }
  }

  if (results.length > 0) {
    setBoundedCache(placesCache, cacheKey, results);
  }
  return results;
}

async function resolveCoords(
  label: string,
  explicit?: LatLngPoint
): Promise<LatLngPoint | null> {
  if (
    explicit &&
    Number.isFinite(explicit.lat) &&
    Number.isFinite(explicit.lng)
  ) {
    return explicit;
  }
  const matches = await searchPlacesFree(label);
  return matches[0]?.coords ?? null;
}

async function fetchOverpassElements(
  queryBody: string
): Promise<OverpassElementInput[]> {
  const endpoints = [
    'https://overpass.openstreetmap.fr/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ];

  let lastErr: Error | null = null;
  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
        },
        body: new URLSearchParams({ data: queryBody }).toString(),
        signal: AbortSignal.timeout(8500),
      });
      if (!res.ok) {
        lastErr = new Error(`Overpass status ${res.status}`);
        continue;
      }
      const rawText = await res.text();
      if (!rawText.trim().startsWith('{')) {
        lastErr = new Error('Overpass returned non-JSON payload');
        continue;
      }
      const json = JSON.parse(rawText) as { elements?: OverpassElementInput[] };
      if (Array.isArray(json.elements)) {
        return json.elements;
      }
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error('Overpass request failed');
    }
  }

  throw lastErr || new Error('Unable to reach OpenStreetMap Overpass mirrors.');
}

async function fetchNominatimStationsFallback(
  checkpoints: LatLngPoint[]
): Promise<OverpassElementInput[]> {
  const lats = checkpoints.map((c) => c.lat);
  const lngs = checkpoints.map((c) => c.lng);
  const padDeg = 0.14;
  const minLng = Math.min(...lngs) - padDeg;
  const maxLng = Math.max(...lngs) + padDeg;
  const minLat = Math.min(...lats) - padDeg;
  const maxLat = Math.max(...lats) + padDeg;
  const viewbox = `${minLng.toFixed(4)},${maxLat.toFixed(4)},${maxLng.toFixed(4)},${minLat.toFixed(4)}`;

  const runNom = async (amenity: 'fuel' | 'charging_station') => {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('q', `[${amenity}]`);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('bounded', '1');
    url.searchParams.set('viewbox', viewbox);
    url.searchParams.set('limit', '25');
    url.searchParams.set('extratags', '1');
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(7500),
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{
      osm_type?: string;
      osm_id?: number;
      lat?: string;
      lon?: string;
      name?: string;
      display_name?: string;
      extratags?: Record<string, string>;
    }>;
    return rows.map((row): OverpassElementInput => ({
      type: row.osm_type || 'node',
      id: row.osm_id,
      lat: Number(row.lat),
      lon: Number(row.lon),
      tags: {
        ...(row.extratags || {}),
        amenity,
        name:
          row.name ||
          (row.display_name ? row.display_name.split(',')[0] : amenity),
      },
    }));
  };

  const [fuelEls, evEls] = await Promise.all([
    runNom('fuel').catch(() => []),
    runNom('charging_station').catch(() => []),
  ]);
  return [...fuelEls, ...evEls];
}

function readEnv(name: string): string {
  const proc = (
    globalThis as {
      process?: { env?: Record<string, string | undefined> };
    }
  ).process;
  return (proc?.env?.[name] || '').trim();
}

export function handleHealth(_req: ApiRequest, res: ApiResponse) {
  const hasMapsKey = Boolean(
    readEnv('VITE_GOOGLE_MAPS_API_KEY') || readEnv('GOOGLE_MAPS_API_KEY')
  );
  res.status(200).json({
    ok: true,
    provider: hasMapsKey ? 'google-maps-platform' : 'osm-free-stack',
  });
}

export async function handlePlaces(req: ApiRequest, res: ApiResponse) {
  const q = getQueryParam(req, 'q').trim();
  if (q.length < 2) {
    res.status(200).json({ suggestions: [] });
    return;
  }

  try {
    const suggestions = await searchPlacesFree(q);
    res.status(200).json({ suggestions });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to search places.',
    });
  }
}

export async function handleWeather(req: ApiRequest, res: ApiResponse) {
  const lat = Number(getQueryParam(req, 'lat'));
  const lng = Number(getQueryParam(req, 'lng'));

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    res.status(400).json({ error: 'Invalid latitude or longitude.' });
    return;
  }

  const serverMapsKey =
    readEnv('VITE_GOOGLE_MAPS_API_KEY') || readEnv('GOOGLE_MAPS_API_KEY');

  const cacheKey = `${serverMapsKey ? 'gmp' : 'osm'}:${lat.toFixed(2)},${lng.toFixed(2)}`;
  const cached = getValidCache(weatherCache, cacheKey);
  if (cached) {
    res.status(200).json(cached);
    return;
  }

  if (serverMapsKey) {
    try {
      const currentUrl = new URL(
        'https://weather.googleapis.com/v1/currentConditions:lookup'
      );
      currentUrl.searchParams.set('key', serverMapsKey);
      currentUrl.searchParams.set('location.latitude', lat.toFixed(5));
      currentUrl.searchParams.set('location.longitude', lng.toFixed(5));

      const hourlyUrl = new URL(
        'https://weather.googleapis.com/v1/forecast/hours:lookup'
      );
      hourlyUrl.searchParams.set('key', serverMapsKey);
      hourlyUrl.searchParams.set('location.latitude', lat.toFixed(5));
      hourlyUrl.searchParams.set('location.longitude', lng.toFixed(5));
      hourlyUrl.searchParams.set('hours', '8');
      hourlyUrl.searchParams.set('pageSize', '8');

      const headers = {
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      };

      const [currentRes, hourlyRes] = await Promise.all([
        fetch(currentUrl.toString(), { headers, signal: AbortSignal.timeout(7000) }),
        fetch(hourlyUrl.toString(), { headers, signal: AbortSignal.timeout(7000) }),
      ]);

      if (currentRes.status === 429 || hourlyRes.status === 429) {
        const errBody = await (
          currentRes.status === 429 ? currentRes : hourlyRes
        ).json();
        res.status(429).json(errBody);
        return;
      }

      if (currentRes.ok) {
        const currentJson = (await currentRes.json()) as {
          timeZone?: { id?: string };
          [key: string]: unknown;
        };
        let forecastHours: unknown[] = [];
        if (hourlyRes.ok) {
          const hourlyJson = (await hourlyRes.json()) as {
            forecastHours?: unknown[];
          };
          forecastHours = Array.isArray(hourlyJson.forecastHours)
            ? hourlyJson.forecastHours
            : [];
        }
        const payload = {
          current: currentJson,
          hourly: forecastHours,
          timeZone: currentJson.timeZone?.id,
        };
        setBoundedCache(weatherCache, cacheKey, payload, WEATHER_TTL_MS);
        res.status(200).json(payload);
        return;
      }
    } catch {
      // Fall through to Open-Meteo if Google Weather API is unreachable
    }
  }

  try {
    const url = new URL('https://api.open-meteo.com/v1/forecast');
    url.searchParams.set('latitude', lat.toFixed(4));
    url.searchParams.set('longitude', lng.toFixed(4));
    url.searchParams.set(
      'current',
      'temperature_2m,apparent_temperature,relative_humidity_2m,is_day,weather_code,wind_speed_10m,wind_direction_10m,precipitation_probability'
    );
    url.searchParams.set(
      'hourly',
      'temperature_2m,precipitation_probability,weather_code,visibility'
    );
    url.searchParams.set('forecast_days', '1');
    url.searchParams.set('timezone', 'auto');

    const response = await fetch(url.toString(), {
      headers: { 'User-Agent': USER_AGENT },
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) {
      res.status(response.status).json({
        error: `Open-Meteo weather error (${response.status})`,
      });
      return;
    }

    const rawJson = await response.json();
    const payload = buildOpenMeteoWeatherResponse(rawJson);
    setBoundedCache(weatherCache, cacheKey, payload, WEATHER_TTL_MS);
    res.status(200).json(payload);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach Weather API.',
    });
  }
}

export async function handleRoute(req: ApiRequest, res: ApiResponse) {
  try {
    const {
      originText = '',
      destinationText = '',
      originCoords: rawOrig,
      destinationCoords: rawDest,
      pitStopCoords,
      avoidTolls = false,
      avoidHighways = false,
    } = parseJsonBody<{
      originText?: string;
      destinationText?: string;
      originCoords?: LatLngPoint;
      destinationCoords?: LatLngPoint;
      pitStopCoords?: LatLngPoint | null;
      avoidTolls?: boolean;
      avoidHighways?: boolean;
    }>(req.body);

    const [originCoords, destinationCoords] = await Promise.all([
      resolveCoords(originText, rawOrig),
      resolveCoords(destinationText, rawDest),
    ]);

    if (!originCoords) {
      res.status(400).json({
        error: `Could not locate starting point "${originText}". Pick a suggestion or enter a city name.`,
      });
      return;
    }
    if (!destinationCoords) {
      res.status(400).json({
        error: `Could not locate destination "${destinationText}". Pick a suggestion or enter a city name.`,
      });
      return;
    }

    const waypoints: LatLngPoint[] = [originCoords];
    if (
      pitStopCoords &&
      Number.isFinite(pitStopCoords.lat) &&
      Number.isFinite(pitStopCoords.lng)
    ) {
      waypoints.push(pitStopCoords);
    }
    waypoints.push(destinationCoords);

    const routeKey = `${waypoints
      .map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`)
      .join(';')}|${Boolean(avoidTolls)}|${Boolean(avoidHighways)}`;

    const cachedRoute = getValidCache(routeCache, routeKey);
    if (cachedRoute) {
      res.status(200).json(cachedRoute);
      return;
    }

    const coordParam = waypoints
      .map((p) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`)
      .join(';');

    const fetchOsrm = async (withExcludes: boolean) => {
      const osrmUrl = new URL(
        `https://router.project-osrm.org/route/v1/driving/${coordParam}`
      );
      osrmUrl.searchParams.set('overview', 'full');
      osrmUrl.searchParams.set('geometries', 'geojson');
      osrmUrl.searchParams.set('steps', 'true');
      if (withExcludes) {
        const excludes: string[] = [];
        if (avoidTolls) excludes.push('toll');
        if (avoidHighways) excludes.push('motorway');
        if (excludes.length > 0) {
          osrmUrl.searchParams.set('exclude', excludes.join(','));
        }
      }
      return fetch(osrmUrl.toString(), {
        headers: { 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(9000),
      });
    };

    const wantExclude = Boolean(avoidTolls || avoidHighways);
    let osrmRes = await fetchOsrm(wantExclude);
    if (!osrmRes.ok && wantExclude) {
      osrmRes = await fetchOsrm(false);
    }

    if (!osrmRes.ok) {
      res.status(502).json({
        error: `Routing engine error (${osrmRes.status}). Please retry.`,
      });
      return;
    }

    const osrmJson = (await osrmRes.json()) as {
      code?: string;
      routes?: Array<{
        distance?: number;
        duration?: number;
        geometry?: { coordinates?: Array<[number, number]> };
        legs?: Array<{ steps?: OsrmStepInput[] }>;
      }>;
    };

    const primary = osrmJson.routes?.[0];
    if (!primary || osrmJson.code !== 'Ok') {
      res.status(404).json({
        error: 'No drivable route found between these two locations.',
      });
      return;
    }

    const pathPoints: LatLngPoint[] = (primary.geometry?.coordinates || []).map(
      ([lng, lat]) => ({ lat, lng })
    );

    const rawSteps = (primary.legs || []).flatMap((leg) => leg.steps || []);
    const steps = rawSteps.map((st) => {
      const stepPath: LatLngPoint[] = (st.geometry?.coordinates || []).map(
        ([lng, lat]) => ({ lat, lng })
      );
      const maneuverLoc = st.maneuver?.location;
      const startCoords =
        maneuverLoc && maneuverLoc.length >= 2
          ? { lat: maneuverLoc[1], lng: maneuverLoc[0] }
          : stepPath[0] || null;
      const formatted = formatOsrmStepInstruction(st);

      return {
        instruction: formatted.instruction,
        maneuver: formatted.maneuver,
        distanceMeters: Math.round(st.distance ?? 0),
        durationMillis: Math.round((st.duration ?? 0) * 1000),
        startCoords,
        pathPoints: stepPath,
      };
    });

    const payload = {
      distanceMeters: Math.round(primary.distance ?? 0),
      durationMillis: Math.round((primary.duration ?? 0) * 1000),
      originCoords: pathPoints[0] || originCoords,
      destinationCoords: pathPoints[pathPoints.length - 1] || destinationCoords,
      pathPoints,
      steps,
    };

    setBoundedCache(routeCache, routeKey, payload);
    res.status(200).json(payload);
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to calculate route via OSRM.',
    });
  }
}

export async function handleStations(req: ApiRequest, res: ApiResponse) {
  try {
    const {
      mode = 'nearby',
      pathPoints = [],
      center,
      radiusMeters = 12000,
      filter = 'all',
      maxCheckpoints = 2,
    } = parseJsonBody<{
      mode?: 'along-route' | 'nearby';
      pathPoints?: LatLngPoint[];
      center?: LatLngPoint;
      radiusMeters?: number;
      filter?: StationFilterType;
      maxCheckpoints?: number;
    }>(req.body);

    let checkpoints: LatLngPoint[] = [];
    let refCoords: LatLngPoint | null = null;
    let searchRadius = Math.min(Math.max(3000, Number(radiusMeters) || 12000), 15000);

    if (mode === 'along-route' && Array.isArray(pathPoints) && pathPoints.length >= 2) {
      const clampedMax = Math.min(Math.max(1, Number(maxCheckpoints) || 2), 3);
      checkpoints = sampleRouteCheckpoints(pathPoints, clampedMax);
      refCoords = pathPoints[0];
      searchRadius = 12000;
    } else if (center && Number.isFinite(center.lat) && Number.isFinite(center.lng)) {
      checkpoints = [center];
      refCoords = center;
    }

    if (!refCoords || checkpoints.length === 0) {
      res.status(400).json({ error: 'Provide route pathPoints or a valid center coordinate.' });
      return;
    }

    const rawCacheKey = `${mode}|${checkpoints
      .map((c) => `${c.lat.toFixed(3)},${c.lng.toFixed(3)}`)
      .join(';')}|${searchRadius}`;

    let allParsed = getValidCache(stationsCache, rawCacheKey);
    if (!allParsed) {
      const unionParts = checkpoints
        .map(
          (cp) =>
            `nwr["amenity"="fuel"](around:${searchRadius},${cp.lat.toFixed(5)},${cp.lng.toFixed(5)});\nnwr["amenity"="charging_station"](around:${searchRadius},${cp.lat.toFixed(5)},${cp.lng.toFixed(5)});`
        )
        .join('\n');

      const query = `[out:json][timeout:14];\n(\n${unionParts}\n);\nout center tags 120;`;
      let elements: OverpassElementInput[] = [];
      try {
        elements = await fetchOverpassElements(query);
      } catch {
        elements = await fetchNominatimStationsFallback(checkpoints);
      }

      if (elements.length === 0) {
        elements = await fetchNominatimStationsFallback(checkpoints);
      }

      allParsed = parseOverpassStations(
        elements,
        refCoords,
        mode === 'along-route' ? pathPoints : undefined,
        'all'
      );

      if (mode === 'along-route') {
        const corridorFiltered = allParsed.filter(
          (st) => st.detourKm === null || st.detourKm === undefined || st.detourKm <= 12
        );
        allParsed = (corridorFiltered.length >= 4 ? corridorFiltered : allParsed).sort(
          (a, b) => (a.routeOffsetKm ?? a.distanceKm) - (b.routeOffsetKm ?? b.distanceKm)
        );
      } else {
        allParsed = allParsed.sort((a, b) => a.distanceKm - b.distanceKm);
      }

      setBoundedCache(stationsCache, rawCacheKey, allParsed);
    }

    const filtered =
      filter === 'all' ? allParsed : allParsed.filter((st) => st.kind === filter);
    res.status(200).json({ stations: filtered });
  } catch (err) {
    res.status(502).json({
      error:
        err instanceof Error
          ? err.message
          : 'Unable to reach OpenStreetMap station finder right now.',
    });
  }
}
