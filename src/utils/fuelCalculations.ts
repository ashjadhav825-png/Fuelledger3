import {
  CurrencyCode,
  DistanceUnit,
  DrivingMode,
  EfficiencyUnit,
  FuelType,
  TripCalculationInput,
  TripCalculationResult,
  Vehicle,
} from '../types/vehicle';

export const CURRENCY_CONFIG: Record<
  CurrencyCode,
  { symbol: string; label: string; defaultPrices: Record<FuelType, number> }
> = {
  INR: {
    symbol: '₹',
    label: 'INR (₹)',
    defaultPrices: {
      Petrol: 104.5,
      Diesel: 92.2,
      CNG: 76.0,
      Electric: 8.5,
    },
  },
  USD: {
    symbol: '$',
    label: 'USD ($)',
    defaultPrices: {
      Petrol: 0.95,
      Diesel: 1.02,
      CNG: 0.72,
      Electric: 0.16,
    },
  },
  EUR: {
    symbol: '€',
    label: 'EUR (€)',
    defaultPrices: {
      Petrol: 1.78,
      Diesel: 1.68,
      CNG: 1.35,
      Electric: 0.32,
    },
  },
  GBP: {
    symbol: '£',
    label: 'GBP (£)',
    defaultPrices: {
      Petrol: 1.44,
      Diesel: 1.51,
      CNG: 1.2,
      Electric: 0.28,
    },
  },
};

const KM_PER_MILE = 1.60934;
const LITERS_PER_US_GALLON = 3.78541;
const KMPL_TO_MPG_FACTOR = LITERS_PER_US_GALLON / KM_PER_MILE; // ~2.35215

/** kg CO2 emitted per fuel unit (Liter, kg CNG, or kWh grid avg) */
const CO2_KG_PER_UNIT: Record<FuelType, number> = {
  Petrol: 2.31,
  Diesel: 2.68,
  CNG: 2.75,
  Electric: 0.45,
};

export function getFuelUnitLabel(fuelType: FuelType): string {
  switch (fuelType) {
    case 'Electric':
      return 'kWh';
    case 'CNG':
      return 'kg';
    default:
      return 'L';
  }
}

export function getMileageLabel(
  fuelType: FuelType,
  efficiencyUnit: EfficiencyUnit
): string {
  if (fuelType === 'Electric') return 'km/kWh';
  if (fuelType === 'CNG') return 'km/kg';
  switch (efficiencyUnit) {
    case 'mpg':
      return 'MPG (US)';
    case 'l100km':
      return 'L/100km';
    default:
      return 'km/L';
  }
}

export function getVehicleMileageForMode(
  vehicle: Vehicle,
  mode: DrivingMode,
  customMileageKmPerUnit?: number
): number {
  if (mode === 'custom' && customMileageKmPerUnit && customMileageKmPerUnit > 0) {
    return customMileageKmPerUnit;
  }
  switch (mode) {
    case 'city':
      return vehicle.cityMileage;
    case 'highway':
      return vehicle.highwayMileage;
    case 'combined':
    default:
      return vehicle.combinedMileage;
  }
}

export function convertKmplToDisplay(
  kmPerUnit: number,
  fuelType: FuelType,
  efficiencyUnit: EfficiencyUnit
): number {
  if (kmPerUnit <= 0) return 0;
  if (fuelType === 'Electric' || fuelType === 'CNG') {
    return kmPerUnit;
  }
  switch (efficiencyUnit) {
    case 'mpg':
      return kmPerUnit * KMPL_TO_MPG_FACTOR;
    case 'l100km':
      return 100 / kmPerUnit;
    default:
      return kmPerUnit;
  }
}

export function convertDisplayToKmpl(
  displayValue: number,
  fuelType: FuelType,
  efficiencyUnit: EfficiencyUnit
): number {
  if (displayValue <= 0) return 0;
  if (fuelType === 'Electric' || fuelType === 'CNG') {
    return displayValue;
  }
  switch (efficiencyUnit) {
    case 'mpg':
      return displayValue / KMPL_TO_MPG_FACTOR;
    case 'l100km':
      return 100 / displayValue;
    default:
      return displayValue;
  }
}

export function convertDistanceToKm(
  distance: number,
  unit: DistanceUnit
): number {
  if (distance <= 0) return 0;
  return unit === 'mi' ? distance * KM_PER_MILE : distance;
}

export function calculateTripFuelCost(
  input: TripCalculationInput
): TripCalculationResult {
  const safeDistance = Math.max(0, Number.isFinite(input.distance) ? input.distance : 0);
  const multiplier = input.isRoundTrip ? 2 : 1;
  const effectiveDisplayDistance = safeDistance * multiplier;
  const effectiveDistanceKm = convertDistanceToKm(
    effectiveDisplayDistance,
    input.distanceUnit
  );

  const effectiveMileageKmPerUnit = Math.max(
    0.1,
    getVehicleMileageForMode(
      input.vehicle,
      input.drivingMode,
      input.customMileageKmPerUnit
    )
  );

  const safePrice = Math.max(
    0,
    Number.isFinite(input.fuelPricePerUnit) ? input.fuelPricePerUnit : 0
  );
  const safePassengers = Math.max(1, Math.round(input.passengers || 1));

  const fuelRequiredUnits = effectiveDistanceKm / effectiveMileageKmPerUnit;
  const totalCost = fuelRequiredUnits * safePrice;
  const costPerKm =
    effectiveDistanceKm > 0 ? totalCost / effectiveDistanceKm : 0;
  const costPerDisplayUnit =
    effectiveDisplayDistance > 0 ? totalCost / effectiveDisplayDistance : 0;
  const costPerPassenger = totalCost / safePassengers;
  const tankPercentageUsed =
    input.vehicle.tankCapacity > 0
      ? (fuelRequiredUnits / input.vehicle.tankCapacity) * 100
      : 0;

  // Projections assume the configured trip represents a daily commute (22 workdays/mo, 260/yr)
  const monthlyCommuteCost = totalCost * 22;
  const annualCommuteCost = totalCost * 260;

  const estimatedCo2Kg =
    fuelRequiredUnits * (CO2_KG_PER_UNIT[input.vehicle.fuelType] ?? 2.31);

  return {
    effectiveDistanceKm,
    effectiveDisplayDistance,
    effectiveMileageKmPerUnit,
    fuelRequiredUnits,
    totalCost,
    costPerKm,
    costPerDisplayUnit,
    costPerPassenger,
    tankPercentageUsed,
    monthlyCommuteCost,
    annualCommuteCost,
    estimatedCo2Kg,
  };
}

export function formatCurrency(
  amount: number,
  currency: CurrencyCode,
  decimals = 2
): string {
  const symbol = CURRENCY_CONFIG[currency].symbol;
  if (!Number.isFinite(amount)) return `${symbol}0.00`;
  const locale = currency === 'INR' ? 'en-IN' : 'en-US';
  return `${symbol}${amount.toLocaleString(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function validateCustomVehicle(fields: {
  make: string;
  model: string;
  combinedMileage: number;
  tankCapacity: number;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!fields.make.trim()) {
    errors.make = 'Enter a brand or make name.';
  }
  if (!fields.model.trim()) {
    errors.model = 'Enter a vehicle model name.';
  }
  if (!Number.isFinite(fields.combinedMileage) || fields.combinedMileage <= 0) {
    errors.combinedMileage = 'Mileage average must be greater than 0.';
  } else if (fields.combinedMileage > 200) {
    errors.combinedMileage = 'Mileage average seems unrealistically high (max 200).';
  }
  if (!Number.isFinite(fields.tankCapacity) || fields.tankCapacity <= 0) {
    errors.tankCapacity = 'Tank or battery capacity must be greater than 0.';
  }
  return errors;
}
