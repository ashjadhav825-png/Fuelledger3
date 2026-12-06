import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OverpassElementInput,
  buildOpenMeteoWeatherResponse,
  degreesToCardinal,
  extractOsmEvSummary,
  formatOsrmStepInstruction,
  mapWmoCodeToCondition,
  parseNominatimResults,
  parseOverpassStations,
  parsePhotonFeatures,
} from './osmMappers';

test('mapWmoCodeToCondition maps Open-Meteo WMO codes to WeatherScene condition types', () => {
  assert.deepEqual(mapWmoCodeToCondition(0), { type: 'CLEAR', text: 'Clear Sky' });
  assert.deepEqual(mapWmoCodeToCondition(2), {
    type: 'PARTLY_CLOUDY',
    text: 'Partly Cloudy',
  });
  assert.deepEqual(mapWmoCodeToCondition(45), { type: 'FOG', text: 'Fog / Mist' });
  assert.deepEqual(mapWmoCodeToCondition(65), {
    type: 'HEAVY_RAIN',
    text: 'Heavy Rain',
  });
  assert.deepEqual(mapWmoCodeToCondition(95), {
    type: 'THUNDERSTORM',
    text: 'Thunderstorm',
  });
});

test('degreesToCardinal converts wind degrees into 16-point compass strings', () => {
  assert.equal(degreesToCardinal(0), 'NORTH');
  assert.equal(degreesToCardinal(90), 'EAST');
  assert.equal(degreesToCardinal(225), 'SOUTHWEST');
  assert.equal(degreesToCardinal(315), 'NORTHWEST');
});

test('buildOpenMeteoWeatherResponse builds compatible current and hourly weather telemetry', () => {
  const sample = {
    timezone: 'Asia/Kolkata',
    current: {
      time: '2026-06-15T14:00',
      temperature_2m: 31.4,
      apparent_temperature: 34.2,
      relative_humidity_2m: 72,
      is_day: 1,
      weather_code: 63,
      wind_speed_10m: 22.5,
      wind_direction_10m: 225,
      precipitation_probability: 75,
    },
    hourly: {
      time: [
        '2026-06-15T14:00',
        '2026-06-15T15:00',
        '2026-06-15T16:00',
      ],
      temperature_2m: [31.4, 30.8, 29.9],
      precipitation_probability: [75, 60, 40],
      weather_code: [63, 61, 2],
      visibility: [6500, 8000, 12000],
    },
  };

  const mapped = buildOpenMeteoWeatherResponse(sample);
  assert.equal(mapped.timeZone, 'Asia/Kolkata');
  assert.equal(mapped.current.weatherCondition?.type, 'RAIN');
  assert.equal(mapped.current.wind?.direction?.cardinal, 'SOUTHWEST');
  assert.equal(mapped.current.visibility?.distance, 6.5);
  assert.equal(mapped.hourly.length, 3);
  assert.equal(mapped.hourly[1].displayDateTime?.hours, 15);
  assert.equal(mapped.hourly[2].precipitation?.probability?.percent, 40);
});

test('formatOsrmStepInstruction produces readable turn directions and maneuvers', () => {
  assert.deepEqual(
    formatOsrmStepInstruction({
      maneuver: { type: 'depart' },
      name: 'Mumbai - Pune Expy',
    }),
    { instruction: 'Head out on Mumbai - Pune Expy', maneuver: 'STRAIGHT' }
  );

  assert.deepEqual(
    formatOsrmStepInstruction({
      maneuver: { type: 'turn', modifier: 'left' },
      name: 'NH 48',
    }),
    { instruction: 'Turn left onto NH 48', maneuver: 'TURN_LEFT' }
  );

  assert.deepEqual(
    formatOsrmStepInstruction({
      maneuver: { type: 'roundabout', exit: 2 },
      name: 'Baner Rd',
    }),
    {
      instruction: 'At the roundabout, take exit 2 onto Baner Rd',
      maneuver: 'ROUNDABOUT_LEFT',
    }
  );
});

test('extractOsmEvSummary parses EV sockets and kW ratings', () => {
  const res = extractOsmEvSummary({
    'socket:type2_combo': '2',
    'socket:type2_combo:output': '60 kW',
    'socket:type2': '2',
    'socket:type2:output': '22 kW',
  });
  assert.equal(res.connectorCount, 4);
  assert.equal(res.summary, '4 ports · CCS2 60 kW · Type 2 22 kW');
});

test('parseOverpassStations filters, deduplicates, and computes route offsets', () => {
  const route = [
    { lat: 19.0, lng: 72.8 },
    { lat: 19.0, lng: 73.8 },
  ];
  const elements: OverpassElementInput[] = [
    {
      type: 'node',
      id: 101,
      lat: 19.01,
      lon: 73.2,
      tags: {
        amenity: 'fuel',
        name: 'IndianOil Highway Pump',
        'addr:city': 'Lonavala',
        opening_hours: '24/7',
      },
    },
    {
      type: 'way',
      id: 202,
      center: { lat: 19.005, lon: 73.5 },
      tags: {
        amenity: 'charging_station',
        operator: 'Tata Power EZ Charge',
        'socket:ccs': '2',
        'socket:ccs:output': '50',
      },
    },
    {
      type: 'node',
      id: 101,
      lat: 19.01001,
      lon: 73.20001,
      tags: { amenity: 'fuel', name: 'Duplicate Pump' },
    },
  ];

  const allStations = parseOverpassStations(elements, route[0], route, 'all');
  assert.equal(allStations.length, 2);
  assert.equal(allStations[0].kind, 'fuel');
  assert.equal(allStations[0].isOpen, true);
  assert.ok(allStations[0].routeOffsetKm && allStations[0].routeOffsetKm > 35);
  assert.equal(allStations[1].kind, 'ev');
  assert.equal(allStations[1].connectorSummary, '2 ports · CCS2 50 kW');

  const evOnly = parseOverpassStations(elements, route[0], route, 'ev');
  assert.equal(evOnly.length, 1);
  assert.equal(evOnly[0].name, 'Tata Power EZ Charge');
});

test('parsePhotonFeatures and parseNominatimResults extract unique labels & coords', () => {
  const photon = parsePhotonFeatures({
    features: [
      {
        geometry: { coordinates: [73.8567, 18.5204] },
        properties: { osm_id: 1, name: 'Pune', state: 'Maharashtra', country: 'India' },
      },
      {
        geometry: { coordinates: [73.8567, 18.5204] },
        properties: { osm_id: 2, name: 'Pune', state: 'Maharashtra', country: 'India' },
      },
    ],
  });
  assert.equal(photon.length, 1);
  assert.equal(photon[0].label, 'Pune, Maharashtra, India');
  assert.deepEqual(photon[0].coords, { lat: 18.5204, lng: 73.8567 });

  const nominatim = parseNominatimResults([
    { place_id: 99, display_name: 'Mumbai, Maharashtra, India', lat: '19.076', lon: '72.8777' },
  ]);
  assert.equal(nominatim.length, 1);
  assert.deepEqual(nominatim[0].coords, { lat: 19.076, lng: 72.8777 });
});
