import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeBearingDeg,
  deriveWeatherDrivingAdvisory,
  findClosestPointOnPath,
  findCurrentTurnStepIndex,
  formatCompassCardinal,
  formatDurationMillis,
  formatEvConnectorsSummary,
  getDefaultStationFilterForFuelType,
  getIncludedPrimaryTypes,
  getManeuverKind,
  getRecommendedTravelMode,
  haversineDistanceKm,
  interpolateAlongPath,
  mapWeatherConditionToScene,
  metersToDistanceUnit,
  sampleRouteCheckpoints,
  toLatLngPoint,
} from './weatherRouteUtils';

test('metersToDistanceUnit converts meters accurately to km and mi', () => {
  assert.equal(metersToDistanceUnit(150000, 'km'), 150);
  assert.ok(Math.abs(metersToDistanceUnit(16093.4, 'mi') - 10) < 0.01);
  assert.equal(metersToDistanceUnit(-50, 'km'), 0);
});

test('formatDurationMillis formats minutes and hours cleanly', () => {
  assert.equal(formatDurationMillis(45 * 60000), '45 min');
  assert.equal(formatDurationMillis(120 * 60000), '2h');
  assert.equal(formatDurationMillis(158 * 60000), '2h 38m');
});

test('getRecommendedTravelMode picks TWO_WHEELER for bikes and scooters', () => {
  assert.equal(getRecommendedTravelMode('Bike'), 'TWO_WHEELER');
  assert.equal(getRecommendedTravelMode('Scooter'), 'TWO_WHEELER');
  assert.equal(getRecommendedTravelMode('Car'), 'DRIVING');
  assert.equal(getRecommendedTravelMode('SUV'), 'DRIVING');
});

test('mapWeatherConditionToScene categorizes Google Weather API condition types', () => {
  assert.equal(mapWeatherConditionToScene('CLEAR', true), 'clear-day');
  assert.equal(mapWeatherConditionToScene('CLEAR', false), 'clear-night');
  assert.equal(mapWeatherConditionToScene('LIGHT_RAIN', true), 'rain');
  assert.equal(mapWeatherConditionToScene('THUNDERSTORM', true), 'storm');
  assert.equal(mapWeatherConditionToScene('PARTLY_CLOUDY', true), 'partly-cloudy');
  assert.equal(mapWeatherConditionToScene('MIST', true), 'fog');
});

test('deriveWeatherDrivingAdvisory flags rain and heat advisories appropriately', () => {
  const bikeRain = deriveWeatherDrivingAdvisory(
    {
      isDaytime: true,
      weatherCondition: { type: 'HEAVY_RAIN' },
      precipitation: { probability: { percent: 80 } },
      temperature: { degrees: 26 },
      wind: { speed: { value: 18 } },
      visibility: { distance: 6 },
    },
    'Bike'
  );
  assert.equal(bikeRain.level, 'alert');

  const hotCar = deriveWeatherDrivingAdvisory(
    {
      isDaytime: true,
      weatherCondition: { type: 'CLEAR' },
      precipitation: { probability: { percent: 0 } },
      temperature: { degrees: 41 },
      wind: { speed: { value: 10 } },
      visibility: { distance: 16 },
    },
    'SUV'
  );
  assert.equal(hotCar.level, 'caution');
});

test('interpolateAlongPath returns exact endpoints and midpoint', () => {
  const path = [
    { lat: 19.0, lng: 72.8 },
    { lat: 19.0, lng: 73.8 },
  ];
  assert.deepEqual(interpolateAlongPath(path, 0), { lat: 19.0, lng: 72.8 });
  assert.deepEqual(interpolateAlongPath(path, 1), { lat: 19.0, lng: 73.8 });
  const mid = interpolateAlongPath(path, 0.5);
  assert.ok(mid && Math.abs(mid.lng - 73.3) < 1e-6);
  assert.equal(formatCompassCardinal('NORTH_NORTHWEST'), 'NNW');
});

test('toLatLngPoint normalizes LatLng methods, literals, and latitude/longitude objects', () => {
  assert.deepEqual(
    toLatLngPoint({ lat: () => 19.076, lng: () => 72.8777 }),
    { lat: 19.076, lng: 72.8777 }
  );
  assert.deepEqual(toLatLngPoint({ lat: 18.5204, lng: 73.8567 }), {
    lat: 18.5204,
    lng: 73.8567,
  });
  assert.deepEqual(
    toLatLngPoint({ latitude: 12.9716, longitude: 77.5946 }),
    { lat: 12.9716, lng: 77.5946 }
  );
  assert.equal(toLatLngPoint(null), null);
});

test('haversineDistanceKm calculates realistic distance between Mumbai and Pune', () => {
  const mumbai = { lat: 19.076, lng: 72.8777 };
  const pune = { lat: 18.5204, lng: 73.8567 };
  const d = haversineDistanceKm(mumbai, pune);
  assert.ok(d > 115 && d < 130);
});

test('station filter helpers prioritize EV chargers for Electric vehicles', () => {
  assert.equal(getDefaultStationFilterForFuelType('Electric'), 'ev');
  assert.equal(getDefaultStationFilterForFuelType('Petrol'), 'all');
  assert.deepEqual(getIncludedPrimaryTypes('ev'), [
    'electric_vehicle_charging_station',
  ]);
  assert.deepEqual(getIncludedPrimaryTypes('fuel'), ['gas_station']);
  assert.deepEqual(getIncludedPrimaryTypes('all'), [
    'gas_station',
    'electric_vehicle_charging_station',
  ]);
});

test('formatEvConnectorsSummary formats EV port counts and kW ratings cleanly', () => {
  const res = formatEvConnectorsSummary({
    connectorCount: 4,
    connectorAggregations: [
      { type: 'CCS_COMBO_2', maxChargeRateKw: 60 },
      { type: 'TYPE_2', maxChargeRateKw: 22 },
    ],
  });
  assert.equal(res.connectorCount, 4);
  assert.equal(res.summary, '4 ports · CCS2 60 kW · Type 2 22 kW');
});

test('getManeuverKind classifies common turn-by-turn navigation maneuvers', () => {
  assert.equal(getManeuverKind('TURN_LEFT', 'Turn left onto P D Mello Rd'), 'left');
  assert.equal(getManeuverKind('TURN_RIGHT', 'Turn right onto NH 48'), 'right');
  assert.equal(
    getManeuverKind('ROUNDABOUT_LEFT', 'At the roundabout, take the 4th exit'),
    'roundabout'
  );
  assert.equal(getManeuverKind('MERGE', 'Merge onto Aundh Rd'), 'merge');
  assert.equal(getManeuverKind('RAMP_RIGHT', 'Take exit 4A toward Panvel'), 'ramp');
  assert.equal(getManeuverKind('STRAIGHT', 'Continue straight'), 'straight');
});

test('sampleRouteCheckpoints distributes checkpoints along long routes', () => {
  const mumbai = { lat: 19.076, lng: 72.8777 };
  const pune = { lat: 18.5204, lng: 73.8567 };
  const pts = sampleRouteCheckpoints([mumbai, pune], 4);
  assert.equal(pts.length, 4);
  assert.ok(pts[0].lng > mumbai.lng && pts[3].lng < pune.lng);
  assert.ok(pts[1].lng > pts[0].lng && pts[2].lng > pts[1].lng);
});

test('findClosestPointOnPath measures route progress and off-route detour', () => {
  const route = [
    { lat: 19.0, lng: 72.8 },
    { lat: 19.0, lng: 73.8 },
  ];
  const nearMid = { lat: 19.01, lng: 73.3 };
  const match = findClosestPointOnPath(nearMid, route);
  assert.ok(match !== null);
  assert.ok(Math.abs(match.progress01 - 0.5) < 0.02);
  assert.ok(match.distanceKm > 0.9 && match.distanceKm < 1.3);
});

test('computeBearingDeg computes accurate cardinal directions', () => {
  const origin = { lat: 19.0, lng: 72.8 };
  assert.ok(Math.abs(computeBearingDeg(origin, { lat: 20.0, lng: 72.8 }) - 0) < 1);
  assert.ok(Math.abs(computeBearingDeg(origin, { lat: 19.0, lng: 73.8 }) - 90) < 1);
  assert.ok(Math.abs(computeBearingDeg(origin, { lat: 18.0, lng: 72.8 }) - 180) < 1);
});

test('findCurrentTurnStepIndex matches moving vehicle to closest route step', () => {
  const steps = [
    {
      startCoords: { lat: 19.0, lng: 72.8 },
      pathPoints: [
        { lat: 19.0, lng: 72.8 },
        { lat: 19.0, lng: 73.0 },
      ],
    },
    {
      startCoords: { lat: 19.0, lng: 73.0 },
      pathPoints: [
        { lat: 19.0, lng: 73.0 },
        { lat: 19.0, lng: 73.3 },
      ],
    },
  ];
  const res = findCurrentTurnStepIndex({ lat: 19.002, lng: 73.2 }, steps);
  assert.ok(res !== null);
  assert.equal(res.stepIndex, 1);
});

test('shouldRerouteFromLivePosition reroutes immediately when route origin differs from live GPS', async () => {
  const { shouldRerouteFromLivePosition } = await import('./weatherRouteUtils');
  const routePath = [
    { lat: 18.9388, lng: 72.8354 },
    { lat: 18.5204, lng: 73.8567 },
  ];

  // Driver is in Nashik while default Mumbai->Pune route is shown
  assert.equal(
    shouldRerouteFromLivePosition({
      livePos: { lat: 19.9975, lng: 73.7898 },
      routeOrigin: routePath[0],
      routePath,
      lastReroutePos: null,
      lastRerouteAtMs: 0,
      nowMs: 10000,
      hasGpsAnchoredOrigin: false,
    }),
    true
  );

  // Driver stays on GPS-anchored route -> no unnecessary reroute
  assert.equal(
    shouldRerouteFromLivePosition({
      livePos: { lat: 18.73, lng: 73.345 },
      routeOrigin: routePath[0],
      routePath: [
        { lat: 18.9388, lng: 72.8354 },
        { lat: 18.73, lng: 73.345 },
        { lat: 18.5204, lng: 73.8567 },
      ],
      lastReroutePos: routePath[0],
      lastRerouteAtMs: 1000,
      nowMs: 30000,
      hasGpsAnchoredOrigin: true,
    }),
    false
  );

  // Driver goes > 500m off-route after cooldown -> reroute
  assert.equal(
    shouldRerouteFromLivePosition({
      livePos: { lat: 18.85, lng: 73.35 },
      routeOrigin: routePath[0],
      routePath,
      lastReroutePos: routePath[0],
      lastRerouteAtMs: 1000,
      nowMs: 30000,
      hasGpsAnchoredOrigin: true,
    }),
    true
  );

  // Within 12s cooldown -> throttled
  assert.equal(
    shouldRerouteFromLivePosition({
      livePos: { lat: 18.85, lng: 73.35 },
      routeOrigin: routePath[0],
      routePath,
      lastReroutePos: routePath[0],
      lastRerouteAtMs: 25000,
      nowMs: 30000,
      hasGpsAnchoredOrigin: true,
    }),
    false
  );
});

test('getOption3CheckpointBudget caps station searches at 1-2 calls instead of 3+', async () => {
  const { getOption3CheckpointBudget, isQuotaExceededError } = await import(
    './weatherRouteUtils'
  );
  assert.equal(getOption3CheckpointBudget(18), 1);
  assert.equal(getOption3CheckpointBudget(45), 1);
  assert.equal(getOption3CheckpointBudget(148), 2);
  assert.equal(getOption3CheckpointBudget(600), 2);

  assert.equal(
    isQuotaExceededError(new Error('RESOURCE_EXHAUSTED: SearchNearbyRequest per day')),
    true
  );
  assert.equal(isQuotaExceededError(new Error('OVER_QUERY_LIMIT')), true);
  assert.equal(isQuotaExceededError(new Error('ZERO_RESULTS')), false);
});

