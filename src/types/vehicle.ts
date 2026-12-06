export type VehicleCategory =
  | 'Car'
  | 'SUV'
  | 'Bike'
  | 'Scooter'
  | 'EV & Hybrid'
  | 'Truck & Van';

export type FuelType = 'Petrol' | 'Diesel' | 'CNG' | 'Electric';

export type DrivingMode = 'combined' | 'city' | 'highway' | 'custom';

export type DistanceUnit = 'km' | 'mi';

export type EfficiencyUnit = 'kmpl' | 'mpg' | 'l100km';

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  category: VehicleCategory;
  fuelType: FuelType;
  /** Real-world combined average in km per base fuel unit (km/L, km/kg, or km/kWh) */
  combinedMileage: number;
  /** City traffic average in km per base fuel unit */
  cityMileage: number;
  /** Highway cruising average in km per base fuel unit */
  highwayMileage: number;
  /** Tank capacity in Liters/kg or Battery capacity in kWh */
  tankCapacity: number;
  /** Engine displacement (e.g. "1498 cc", "349 cc", "40.5 kWh") */
  engineSpec: string;
  isCustom?: boolean;
}

export interface TripCalculationInput {
  vehicle: Vehicle;
  distance: number;
  distanceUnit: DistanceUnit;
  isRoundTrip: boolean;
  drivingMode: DrivingMode;
  /** Custom average expressed in km per base fuel unit (km/L, km/kg, or km/kWh) */
  customMileageKmPerUnit?: number;
  /** Price per base fuel unit (per L, per kg, or per kWh) in selected currency */
  fuelPricePerUnit: number;
  passengers: number;
}

export interface TripCalculationResult {
  effectiveDistanceKm: number;
  effectiveDisplayDistance: number;
  effectiveMileageKmPerUnit: number;
  fuelRequiredUnits: number;
  totalCost: number;
  costPerKm: number;
  costPerDisplayUnit: number;
  costPerPassenger: number;
  tankPercentageUsed: number;
  monthlyCommuteCost: number;
  annualCommuteCost: number;
  estimatedCo2Kg: number;
}

export interface SavedTrip {
  id: string;
  name: string;
  createdAt: string;
  vehicleId: string;
  vehicleName: string;
  fuelType: FuelType;
  distance: number;
  distanceUnit: DistanceUnit;
  isRoundTrip: boolean;
  drivingMode: DrivingMode;
  effectiveMileageKmPerUnit: number;
  fuelPricePerUnit: number;
  currency: CurrencyCode;
  passengers: number;
  totalCost: number;
  fuelRequiredUnits: number;
}
