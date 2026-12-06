import test from 'node:test';
import assert from 'node:assert/strict';
import { VEHICLE_CATALOG } from '../data/vehicles';
import { calculateTripFuelCost } from './fuelCalculations';
import {
  buildMonthlyFuelCurve,
  buildRadarPolygonPoints,
  buildSmoothAreaSvgPaths,
  buildVehicleDonutSegments,
  buildVehicleRadarAxes,
} from './dashboardMetrics';

test('buildMonthlyFuelCurve generates 12 monthly points scaled around baseline', () => {
  const curve = buildMonthlyFuelCurve(3000);
  assert.equal(curve.length, 12);
  assert.equal(curve[0].month, 'Jan');
  assert.equal(curve[11].month, 'Dec');
  assert.ok(curve[11].cost > curve[0].cost);
});

test('buildSmoothAreaSvgPaths returns valid SVG path strings and yTicks', () => {
  const curve = buildMonthlyFuelCurve(2500);
  const result = buildSmoothAreaSvgPaths(curve, 520, 190);
  assert.ok(result.linePath.startsWith('M '));
  assert.ok(result.linePath.includes(' C '));
  assert.ok(result.areaPath.endsWith(' Z'));
  assert.equal(result.coords.length, 12);
  assert.equal(result.yTicks.length, 5);
});

test('buildVehicleDonutSegments normalizes shares to 1.0', () => {
  const vehicle = VEHICLE_CATALOG[0];
  const calc = calculateTripFuelCost({
    vehicle,
    distance: 150,
    distanceUnit: 'km',
    isRoundTrip: false,
    drivingMode: 'combined',
    fuelPricePerUnit: 103.44,
    passengers: 1,
  });
  const segments = buildVehicleDonutSegments(vehicle, calc);
  assert.equal(segments.length, 4);
  const sum = segments.reduce((acc, s) => acc + s.share, 0);
  assert.ok(Math.abs(sum - 1) < 0.001);
});

test('buildVehicleRadarAxes and buildRadarPolygonPoints generate 6 hexagon vertices', () => {
  const ev = VEHICLE_CATALOG.find((v) => v.fuelType === 'Electric') || VEHICLE_CATALOG[0];
  const axes = buildVehicleRadarAxes(ev);
  assert.equal(axes.length, 6);
  const poly = buildRadarPolygonPoints(axes, 110, 105, 68);
  assert.equal(poly.split(' ').length, 6);
});
