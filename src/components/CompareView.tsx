import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowLeftRight } from 'lucide-react';
import {
  CurrencyCode,
  DistanceUnit,
  DrivingMode,
  EfficiencyUnit,
  FuelType,
  Vehicle,
} from '../types/vehicle';
import { INDIAN_CITY_FUEL_PRESETS } from '../data/vehicles';
import {
  CURRENCY_CONFIG,
  calculateTripFuelCost,
  convertKmplToDisplay,
  formatCurrency,
  getFuelUnitLabel,
  getMileageLabel,
} from '../utils/fuelCalculations';
import { AnimatedNumber } from './InteractivePrimitives';

const QUICK_COMPARE_PAIRS = [
  {
    label: 'Swift Petrol vs WagonR CNG',
    aId: 'maruti-swift',
    bId: 'maruti-wagonr-cng',
  },
  {
    label: 'Creta Petrol vs Creta Diesel',
    aId: 'hyundai-creta-petrol',
    bId: 'hyundai-creta-diesel',
  },
  {
    label: 'Activa 6G vs Ather 450X EV',
    aId: 'honda-activa-6g',
    bId: 'ather-450x',
  },
  {
    label: 'Nexon Petrol vs Nexon.ev 45',
    aId: 'tata-nexon-petrol',
    bId: 'tata-nexon-ev',
  },
  {
    label: 'Classic 350 vs Splendor Plus',
    aId: 're-classic-350',
    bId: 'hero-splendor',
  },
];

interface CompareViewProps {
  vehicles: Vehicle[];
  vehicleAId: string;
  vehicleBId: string;
  onChangeVehicleA: (id: string) => void;
  onChangeVehicleB: (id: string) => void;
  distance: number;
  onDistanceChange: (distance: number) => void;
  distanceUnit: DistanceUnit;
  isRoundTrip: boolean;
  onRoundTripChange: (roundTrip: boolean) => void;
  drivingMode: DrivingMode;
  efficiencyUnit: EfficiencyUnit;
  currency: CurrencyCode;
  selectedCity: string;
  passengers: number;
}

export const CompareView: React.FC<CompareViewProps> = ({
  vehicles,
  vehicleAId,
  vehicleBId,
  onChangeVehicleA,
  onChangeVehicleB,
  distance,
  onDistanceChange,
  distanceUnit,
  isRoundTrip,
  onRoundTripChange,
  drivingMode,
  efficiencyUnit,
  currency,
  selectedCity,
  passengers,
}) => {
  const vehicleA =
    vehicles.find((v) => v.id === vehicleAId) || vehicles[0];
  const vehicleB =
    vehicles.find((v) => v.id === vehicleBId) || vehicles[1] || vehicles[0];

  const cityPreset =
    INDIAN_CITY_FUEL_PRESETS.find((c) => c.city === selectedCity) ||
    INDIAN_CITY_FUEL_PRESETS[0];

  const getRate = (fuelType: FuelType): number => {
    if (currency === 'INR') return cityPreset[fuelType];
    return CURRENCY_CONFIG[currency].defaultPrices[fuelType];
  };

  const effectiveMode: DrivingMode =
    drivingMode === 'custom' ? 'combined' : drivingMode;

  const resultA = useMemo(
    () =>
      calculateTripFuelCost({
        vehicle: vehicleA,
        distance,
        distanceUnit,
        isRoundTrip,
        drivingMode: effectiveMode,
        fuelPricePerUnit: getRate(vehicleA.fuelType),
        passengers,
      }),
    [vehicleA, distance, distanceUnit, isRoundTrip, effectiveMode, currency, selectedCity, passengers]
  );

  const resultB = useMemo(
    () =>
      calculateTripFuelCost({
        vehicle: vehicleB,
        distance,
        distanceUnit,
        isRoundTrip,
        drivingMode: effectiveMode,
        fuelPricePerUnit: getRate(vehicleB.fuelType),
        passengers,
      }),
    [vehicleB, distance, distanceUnit, isRoundTrip, effectiveMode, currency, selectedCity, passengers]
  );

  const tripDiff = Math.abs(resultA.totalCost - resultB.totalCost);
  const annualDiff = Math.abs(
    resultA.annualCommuteCost - resultB.annualCommuteCost
  );
  const cheaperVehicle =
    resultA.totalCost < resultB.totalCost
      ? vehicleA
      : resultB.totalCost < resultA.totalCost
        ? vehicleB
        : null;

  const maxTripCost = Math.max(0.01, resultA.totalCost, resultB.totalCost);
  const ratioA = Math.max(0.06, Math.min(1, resultA.totalCost / maxTripCost));
  const ratioB = Math.max(0.06, Math.min(1, resultB.totalCost / maxTripCost));

  const handleSwapVehicles = () => {
    const prevA = vehicleA.id;
    const prevB = vehicleB.id;
    onChangeVehicleA(prevB);
    onChangeVehicleB(prevA);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Side-by-Side Vehicle Fuel Comparison
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 font-mono-nums">
            Comparing on {resultA.effectiveDisplayDistance.toFixed(0)} {distanceUnit}{' '}
            ({isRoundTrip ? 'Round Trip' : 'One-Way'}) · {effectiveMode} driving ·{' '}
            {currency === 'INR' ? `${cityPreset.city} fuel rates` : CURRENCY_CONFIG[currency].label}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="compare-distance-input"
              className="text-xs font-medium text-slate-500 dark:text-slate-400"
            >
              One-Way ({distanceUnit})
            </label>
            <input
              id="compare-distance-input"
              type="number"
              min="1"
              value={distance || ''}
              onChange={(e) => {
                const val = parseFloat(e.target.value);
                onDistanceChange(Number.isNaN(val) ? 0 : Math.max(0, val));
              }}
              className="w-24 h-9 px-2.5 font-mono-nums text-xs font-medium bg-white dark:bg-[#243038] border border-slate-300 dark:border-white/12 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
            />
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isRoundTrip}
            onClick={() => onRoundTripChange(!isRoundTrip)}
            className={`h-9 px-3 rounded-xl border text-xs font-medium transition-colors whitespace-nowrap ${
              isRoundTrip
                ? 'bg-teal-50 dark:bg-[#6EE7B7]/15 border-teal-700 dark:border-[#6EE7B7]/50 text-teal-900 dark:text-[#6EE7B7]'
                : 'bg-white dark:bg-[#243038] border-slate-300 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/6'
            }`}
          >
            Round Trip: {isRoundTrip ? 'ON' : 'OFF'}
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.96 }}
            onClick={handleSwapVehicles}
            className="h-9 px-3 rounded-xl border border-slate-300 dark:border-white/12 bg-white dark:bg-[#243038] hover:bg-slate-50 dark:hover:bg-white/6 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <ArrowLeftRight
              className="w-3.5 h-3.5 text-teal-800 dark:text-[#6EE7B7]"
              aria-hidden="true"
            />
            <span>Swap A ↔ B</span>
          </motion.button>
        </div>
      </div>

      {/* Quick Comparison Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 mr-1">
          Popular comparisons:
        </span>
        {QUICK_COMPARE_PAIRS.map((pair) => {
          const isPairActive =
            vehicleA.id === pair.aId && vehicleB.id === pair.bId;
          return (
            <motion.button
              key={pair.label}
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={() => {
                onChangeVehicleA(pair.aId);
                onChangeVehicleB(pair.bId);
              }}
              className={`px-3 py-1.5 text-xs font-medium border rounded-xl transition-colors whitespace-nowrap ${
                isPairActive
                  ? 'bg-teal-50 dark:bg-[#6EE7B7]/15 border-teal-700 dark:border-[#6EE7B7]/50 text-teal-900 dark:text-[#6EE7B7]'
                  : 'bg-white dark:bg-[#243038] border-slate-200 dark:border-white/10 hover:border-teal-700 dark:hover:border-[#6EE7B7]/50 text-slate-700 dark:text-slate-200'
              }`}
            >
              {pair.label}
            </motion.button>
          );
        })}
      </div>

      {/* Animated Cost Comparison Outcome & Duel Bars */}
      <div className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Cost Comparison Outcome
            </div>
            {cheaperVehicle ? (
              <p className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                {cheaperVehicle.make} {cheaperVehicle.model} saves{' '}
                <AnimatedNumber
                  value={tripDiff}
                  format={(n) => formatCurrency(n, currency)}
                  className="font-mono-nums text-teal-800 dark:text-[#6EE7B7]"
                />{' '}
                per trip
              </p>
            ) : (
              <p className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                Both vehicles have the exact same fuel cost for this trip.
              </p>
            )}
          </div>
          {cheaperVehicle && (
            <div className="sm:text-right">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Annual Commute Savings (260 days)
              </div>
              <div className="font-mono-nums text-xl font-semibold text-teal-800 dark:text-[#6EE7B7]">
                <AnimatedNumber
                  value={annualDiff}
                  format={(n) => `${formatCurrency(n, currency, 0)} / year`}
                />
              </div>
            </div>
          )}
        </div>

        {/* Visual Trip Cost Duel Bars */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 dark:border-white/8">
          {[
            {
              label: `${vehicleA.make} ${vehicleA.model}`,
              cost: resultA.totalCost,
              ratio: ratioA,
              isWinner: cheaperVehicle?.id === vehicleA.id,
            },
            {
              label: `${vehicleB.make} ${vehicleB.model}`,
              cost: resultB.totalCost,
              ratio: ratioB,
              isWinner: cheaperVehicle?.id === vehicleB.id,
            },
          ].map((item, idx) => (
            <div key={idx} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs gap-2">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                  {item.label}
                </span>
                <AnimatedNumber
                  value={item.cost}
                  format={(n) => formatCurrency(n, currency)}
                  className={`font-mono-nums font-semibold shrink-0 ${
                    item.isWinner
                      ? 'text-teal-800 dark:text-[#6EE7B7]'
                      : 'text-slate-700 dark:text-slate-300'
                  }`}
                />
              </div>
              <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#1B2329] overflow-hidden">
                <motion.div
                  initial={false}
                  animate={{ scaleX: item.ratio }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  style={{ originX: 0 }}
                  className={`h-full rounded-full ${
                    item.isWinner
                      ? 'bg-teal-700 dark:bg-[#6EE7B7]'
                      : 'bg-slate-400 dark:bg-slate-500'
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Two-Column Vehicle Selectors + Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {[
          {
            slot: 'Vehicle A',
            vehicle: vehicleA,
            result: resultA,
            onChange: onChangeVehicleA,
            isCheaper: cheaperVehicle?.id === vehicleA.id,
          },
          {
            slot: 'Vehicle B',
            vehicle: vehicleB,
            result: resultB,
            onChange: onChangeVehicleB,
            isCheaper: cheaperVehicle?.id === vehicleB.id,
          },
        ].map(({ slot, vehicle, result, onChange, isCheaper }) => {
          const fuelUnit = getFuelUnitLabel(vehicle.fuelType);
          const mileageLabel = getMileageLabel(vehicle.fuelType, efficiencyUnit);
          const avgDisplay = convertKmplToDisplay(
            result.effectiveMileageKmPerUnit,
            vehicle.fuelType,
            efficiencyUnit
          ).toFixed(1);
          const rate = getRate(vehicle.fuelType);

          return (
            <div
              key={slot}
              className={`bg-white dark:bg-[#243038] border rounded-2xl p-5 sm:p-6 space-y-5 transition-colors ${
                isCheaper
                  ? 'border-teal-600/60 dark:border-[#6EE7B7]/45'
                  : 'border-slate-200 dark:border-white/8'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor={`compare-select-${slot}`}
                    className="text-xs font-medium text-slate-500 dark:text-slate-400"
                  >
                    {slot}
                  </label>
                  {isCheaper && (
                    <span className="text-xs font-semibold text-teal-800 dark:text-[#6EE7B7]">
                      Lower Cost Option
                    </span>
                  )}
                </div>
                <select
                  id={`compare-select-${slot}`}
                  value={vehicle.id}
                  onChange={(e) => onChange(e.target.value)}
                  className="w-full h-11 px-3 text-sm font-medium bg-white dark:bg-[#1B2329] border border-slate-300 dark:border-white/12 rounded-xl text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                >
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.make} {v.model} ({v.category} · {v.fuelType})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {vehicle.category} · {vehicle.fuelType} · {vehicle.engineSpec}
                </p>
              </div>

              <div className="pt-3 border-t border-slate-100 dark:border-white/8">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  Trip Fuel Cost
                </div>
                <div className="mt-1 font-mono-nums text-3xl font-semibold text-slate-900 dark:text-white">
                  <AnimatedNumber
                    value={result.totalCost}
                    format={(n) => formatCurrency(n, currency)}
                  />
                </div>
              </div>

              <dl className="divide-y divide-slate-100 dark:divide-white/8 border-t border-slate-200 dark:border-white/10 text-sm">
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Mileage Average
                  </dt>
                  <dd className="font-mono-nums font-medium text-slate-900 dark:text-white">
                    {avgDisplay} {mileageLabel}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">Fuel Rate</dt>
                  <dd className="font-mono-nums text-slate-800 dark:text-slate-200">
                    {formatCurrency(rate, currency)} / {fuelUnit}
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">Fuel Needed</dt>
                  <dd className="font-mono-nums text-slate-900 dark:text-white">
                    <AnimatedNumber
                      value={result.fuelRequiredUnits}
                      format={(n) => `${n.toFixed(2)} ${fuelUnit}`}
                    />
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Cost per {distanceUnit}
                  </dt>
                  <dd className="font-mono-nums font-medium text-slate-900 dark:text-white">
                    <AnimatedNumber
                      value={result.costPerDisplayUnit}
                      format={(n) => formatCurrency(n, currency)}
                    />
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Monthly Commute (22d)
                  </dt>
                  <dd className="font-mono-nums font-medium text-slate-900 dark:text-white">
                    <AnimatedNumber
                      value={result.monthlyCommuteCost}
                      format={(n) => formatCurrency(n, currency, 0)}
                    />
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Annual Commute (260d)
                  </dt>
                  <dd className="font-mono-nums font-semibold text-slate-900 dark:text-white">
                    <AnimatedNumber
                      value={result.annualCommuteCost}
                      format={(n) => formatCurrency(n, currency, 0)}
                    />
                  </dd>
                </div>
                <div className="py-2.5 flex justify-between">
                  <dt className="text-slate-600 dark:text-slate-300">
                    Est. CO₂ Emissions
                  </dt>
                  <dd className="font-mono-nums text-slate-700 dark:text-slate-300">
                    <AnimatedNumber
                      value={result.estimatedCo2Kg}
                      format={(n) => `${n.toFixed(1)} kg`}
                    />
                  </dd>
                </div>
              </dl>
            </div>
          );
        })}
      </div>
    </div>
  );
};
