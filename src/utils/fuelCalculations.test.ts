import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateTripFuelCost,
  convertDisplayToKmpl,
  convertKmplToDisplay,
  getVehicleMileageForMode,
  validateCustomVehicle,
} from './fuelCalculations';
import { VEHICLE_CATALOG } from '../data/vehicles';

const sampleCar = VEHICLE_CATALOG.find((v) => v.id === 'honda-city')!;
const sampleBike = VEHICLE_CATALOG.find((v) => v.id === 're-classic-350')!;
const sampleEv = VEHICLE_CATALOG.find((v) => v.id === 'tata-nexon-ev')!;

test('calculateTripFuelCost computes accurate one-way and round-trip totals', () => {
  const oneWay = calculateTripFuelCost({
    vehicle: sampleBike,
    distance: 70,
    distanceUnit: 'km',
    isRoundTrip: false,
    drivingMode: 'combined', // 35 km/L
    fuelPricePerUnit: 105,
    passengers: 1,
  });

  assert.equal(oneWay.effectiveDistanceKm, 70);
  assert.equal(oneWay.fuelRequiredUnits, 2);
  assert.equal(oneWay.totalCost, 210);
  assert.equal(oneWay.costPerKm, 3);

  const roundTrip = calculateTripFuelCost({
    vehicle: sampleBike,
    distance: 70,
    distanceUnit: 'km',
    isRoundTrip: true,
    drivingMode: 'combined',
    fuelPricePerUnit: 105,
    passengers: 2,
  });

  assert.equal(roundTrip.effectiveDistanceKm, 140);
  assert.equal(roundTrip.fuelRequiredUnits, 4);
  assert.equal(roundTrip.totalCost, 420);
  assert.equal(roundTrip.costPerPassenger, 210);
});

test('driving mode switches between city, highway, combined, and custom mileage', () => {
  assert.equal(getVehicleMileageForMode(sampleCar, 'city'), sampleCar.cityMileage);
  assert.equal(getVehicleMileageForMode(sampleCar, 'highway'), sampleCar.highwayMileage);
  assert.equal(getVehicleMileageForMode(sampleCar, 'combined'), sampleCar.combinedMileage);
  assert.equal(getVehicleMileageForMode(sampleCar, 'custom', 24.5), 24.5);
});

test('miles distance converts cleanly to km for fuel math', () => {
  const res = calculateTripFuelCost({
    vehicle: sampleEv,
    distance: 100,
    distanceUnit: 'mi',
    isRoundTrip: false,
    drivingMode: 'combined',
    fuelPricePerUnit: 10,
    passengers: 1,
  });

  assert.ok(Math.abs(res.effectiveDistanceKm - 160.934) < 0.001);
  assert.ok(Math.abs(res.fuelRequiredUnits - 160.934 / sampleEv.combinedMileage) < 0.001);
});

test('efficiency unit conversions round-trip accurately', () => {
  const mpg = convertKmplToDisplay(20, 'Petrol', 'mpg');
  assert.ok(Math.abs(mpg - 47.043) < 0.05);
  const backToKmpl = convertDisplayToKmpl(mpg, 'Petrol', 'mpg');
  assert.ok(Math.abs(backToKmpl - 20) < 0.01);

  const l100 = convertKmplToDisplay(20, 'Petrol', 'l100km');
  assert.equal(l100, 5);
  assert.equal(convertDisplayToKmpl(l100, 'Petrol', 'l100km'), 20);
});

test('validateCustomVehicle catches empty fields and invalid numbers', () => {
  const invalid = validateCustomVehicle({
    make: '',
    model: '  ',
    combinedMileage: 0,
    tankCapacity: -5,
  });
  assert.ok(invalid.make);
  assert.ok(invalid.model);
  assert.ok(invalid.combinedMileage);
  assert.ok(invalid.tankCapacity);

  const valid = validateCustomVehicle({
    make: 'Ducati',
    model: 'Monster',
    combinedMileage: 19.2,
    tankCapacity: 14,
  });
  assert.equal(Object.keys(valid).length, 0);
});

test('vehicle catalog covers all required categories and has positive mileage values', () => {
  const categories = new Set(VEHICLE_CATALOG.map((v) => v.category));
  for (const required of ['Car', 'SUV', 'Bike', 'Scooter', 'EV & Hybrid', 'Truck & Van'] as const) {
    assert.ok(categories.has(required), `Missing category ${required}`);
  }
  for (const vehicle of VEHICLE_CATALOG) {
    assert.ok(vehicle.combinedMileage > 0, `${vehicle.id} combinedMileage`);
    assert.ok(vehicle.cityMileage > 0, `${vehicle.id} cityMileage`);
    assert.ok(vehicle.highwayMileage > 0, `${vehicle.id} highwayMileage`);
    assert.ok(vehicle.tankCapacity > 0, `${vehicle.id} tankCapacity`);
  }
});
