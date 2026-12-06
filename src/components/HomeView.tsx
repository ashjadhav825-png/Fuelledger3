import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  Calculator,
  ChevronDown,
  Fuel,
  Gauge,
  Globe,
  Navigation,
  Zap,
} from 'lucide-react';
import {
  CurrencyCode,
  DistanceUnit,
  EfficiencyUnit,
  TripCalculationResult,
  Vehicle,
} from '../types/vehicle';
import {
  convertKmplToDisplay,
  formatCurrency,
  getFuelUnitLabel,
  getMileageLabel,
} from '../utils/fuelCalculations';
import {
  buildMonthlyFuelCurve,
  buildRadarPolygonPoints,
  buildSmoothAreaSvgPaths,
  buildVehicleDonutSegments,
  buildVehicleRadarAxes,
} from '../utils/dashboardMetrics';
import { AnimatedNumber } from './InteractivePrimitives';
import { ActiveTab } from './Header';

export interface CorridorShortcut {
  id: string;
  label: string;
  origin: string;
  destination: string;
  highlight: string;
  distanceKm: number;
  pillColor: string;
  trackOffsetPct: number;
}

export const WEBSITE_CORRIDOR_SHORTCUTS: CorridorShortcut[] = [
  {
    id: 'mumbai-pune',
    label: 'Mumbai → Pune',
    origin: 'Mumbai, Maharashtra, India',
    destination: 'Pune, Maharashtra, India',
    highlight: 'Yashwantrao Chavan Expy · ~148 km · EV & fuel stops',
    distanceKm: 148,
    pillColor: 'bg-[#C4B5FD] text-slate-900',
    trackOffsetPct: 54,
  },
  {
    id: 'delhi-jaipur',
    label: 'Delhi → Jaipur',
    origin: 'New Delhi, Delhi, India',
    destination: 'Jaipur, Rajasthan, India',
    highlight: 'NE 4 / NH 48 · ~280 km · Highway fuel & CNG corridor',
    distanceKm: 280,
    pillColor: 'bg-[#6EE7B7] text-slate-900',
    trackOffsetPct: 36,
  },
  {
    id: 'bengaluru-mysuru',
    label: 'Bengaluru → Mysuru',
    origin: 'Bengaluru, Karnataka, India',
    destination: 'Mysuru, Karnataka, India',
    highlight: 'Bengaluru–Mysuru Expy · ~145 km · Fast chargers',
    distanceKm: 145,
    pillColor: 'bg-[#94A3B8] text-slate-950',
    trackOffsetPct: 24,
  },
  {
    id: 'chennai-puducherry',
    label: 'Chennai → Pondy',
    origin: 'Chennai, Tamil Nadu, India',
    destination: 'Puducherry, India',
    highlight: 'East Coast Rd · ~155 km · Coastal weather advisories',
    distanceKm: 155,
    pillColor: 'bg-[#F43F5E] text-white',
    trackOffsetPct: 8,
  },
];

interface HomeViewProps {
  vehicles: Vehicle[];
  selectedVehicle: Vehicle;
  onSelectVehicle: (vehicle: Vehicle) => void;
  calculation: TripCalculationResult;
  currency: CurrencyCode;
  distanceUnit: DistanceUnit;
  efficiencyUnit: EfficiencyUnit;
  isRoundTrip: boolean;
  onRoundTripChange: (roundTrip: boolean) => void;
  vehicleCount: number;
  savedTripsCount: number;
  onNavigateTab: (tab: ActiveTab) => void;
  onLaunchCorridor: (corridor: CorridorShortcut) => void;
  onOpenCustomVehicleModal: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  vehicles,
  selectedVehicle,
  onSelectVehicle,
  calculation,
  currency,
  distanceUnit,
  efficiencyUnit,
  isRoundTrip,
  onRoundTripChange,
  onNavigateTab,
  onLaunchCorridor,
}) => {
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);

  const fuelUnit = getFuelUnitLabel(selectedVehicle.fuelType);
  const mileageLabel = getMileageLabel(selectedVehicle.fuelType, efficiencyUnit);
  const isEv = selectedVehicle.fuelType === 'Electric';

  const cityMileage = convertKmplToDisplay(
    selectedVehicle.cityMileage,
    selectedVehicle.fuelType,
    efficiencyUnit
  ).toFixed(1);
  const combinedMileage = convertKmplToDisplay(
    selectedVehicle.combinedMileage,
    selectedVehicle.fuelType,
    efficiencyUnit
  ).toFixed(1);
  const highwayMileage = convertKmplToDisplay(
    selectedVehicle.highwayMileage,
    selectedVehicle.fuelType,
    efficiencyUnit
  ).toFixed(1);

  const fullTankRangeDisplay =
    selectedVehicle.tankCapacity *
    calculation.effectiveMileageKmPerUnit *
    (distanceUnit === 'mi' ? 1 / 1.60934 : 1);

  const monthlyCurve = useMemo(
    () => buildMonthlyFuelCurve(calculation.monthlyCommuteCost),
    [calculation.monthlyCommuteCost]
  );

  const spline = useMemo(
    () => buildSmoothAreaSvgPaths(monthlyCurve, 560, 195),
    [monthlyCurve]
  );

  const donutSegments = useMemo(
    () => buildVehicleDonutSegments(selectedVehicle, calculation),
    [selectedVehicle, calculation]
  );

  const radarAxes = useMemo(
    () => buildVehicleRadarAxes(selectedVehicle),
    [selectedVehicle]
  );

  const radarDataPoints = useMemo(
    () => buildRadarPolygonPoints(radarAxes, 120, 102, 62),
    [radarAxes]
  );

  const donutRadius = 46;
  const donutStroke = 8.5;
  const donutCircumference = 2 * Math.PI * donutRadius;

  let cumulativeFraction = 0;

  return (
    <div className="space-y-5" data-testid="dashboard-bento-grid">
      {/* Row 1: Crisp White Spotlight Card + Smooth Area Spline Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Top-Left Intentional Crisp White Spotlight Card (matches mockup "Short information") */}
        <section
          aria-labelledby="spotlight-card-heading"
          className="lg:col-span-4 bg-white text-slate-900 rounded-2xl p-6 shadow-lg border border-slate-200/80 flex flex-col justify-between gap-5"
        >
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="spotlight-card-heading"
                className="font-display text-base font-bold text-slate-900 text-center flex-1"
              >
                Active vehicle
              </h2>
            </div>

            {/* Quick Vehicle Switcher inside Spotlight Card */}
            <div className="relative">
              <label htmlFor="home-spotlight-vehicle" className="sr-only">
                Select active vehicle
              </label>
              <select
                id="home-spotlight-vehicle"
                value={selectedVehicle.id}
                onChange={(e) => {
                  const found = vehicles.find((v) => v.id === e.target.value);
                  if (found) onSelectVehicle(found);
                }}
                className="w-full h-9 pl-3 pr-8 text-xs font-semibold bg-slate-100 hover:bg-slate-200/70 border border-slate-200 rounded-xl text-slate-900 appearance-none cursor-pointer focus:outline-none focus:ring-2 focus:ring-slate-900"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id} className="bg-white text-slate-900">
                    {v.make} {v.model} ({v.fuelType})
                  </option>
                ))}
              </select>
              <ChevronDown
                className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
            </div>

            {/* Key-Value Details matching mockup layout */}
            <dl className="grid grid-cols-[84px_1fr] gap-y-2.5 text-xs sm:text-[13px] pt-1">
              <dt className="text-slate-400 font-medium">Vehicle</dt>
              <dd className="font-semibold text-slate-900 leading-snug">
                {selectedVehicle.make} {selectedVehicle.model}
              </dd>

              <dt className="text-slate-400 font-medium">Powertrain</dt>
              <dd className="font-semibold text-slate-900">
                {selectedVehicle.category} · {selectedVehicle.fuelType}
              </dd>

              <dt className="text-slate-400 font-medium">City / Hwy</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                {cityMileage} / {highwayMileage} {mileageLabel}
              </dd>

              <dt className="text-slate-400 font-medium">Trip Est.</dt>
              <dd className="font-mono-nums font-semibold text-slate-900">
                <AnimatedNumber
                  value={calculation.totalCost}
                  format={(n) => formatCurrency(n, currency)}
                />{' '}
                <span className="text-slate-400 font-normal">
                  ({calculation.effectiveDisplayDistance.toFixed(0)} {distanceUnit})
                </span>
              </dd>
            </dl>
          </div>

          {/* Signature Mint Bar + Rose Circular Arc Indicator Pair */}
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
              <div className="flex items-center gap-2.5">
                {isEv ? (
                  <Zap className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                ) : (
                  <Gauge className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                )}
                <span
                  className="w-1.5 h-9 rounded-full bg-[#6EE7B7] shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <div className="font-mono-nums text-sm font-bold text-slate-900">
                    {combinedMileage} {mileageLabel}
                  </div>
                  <div className="text-[11px] text-slate-400">Combined Avg</div>
                </div>
              </div>

              <div className="flex items-center gap-2.5">
                <div className="relative w-12 h-12 flex items-center justify-center">
                  <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      fill="none"
                      stroke="#F1F5F9"
                      strokeWidth="3.5"
                    />
                    <circle
                      cx="24"
                      cy="24"
                      r="19"
                      fill="none"
                      stroke="#F43F5E"
                      strokeWidth="3.5"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 19}
                      strokeDashoffset={
                        2 *
                        Math.PI *
                        19 *
                        (1 - Math.min(0.9, Math.max(0.25, calculation.tankPercentageUsed / 100)))
                      }
                      transform="rotate(-110 24 24)"
                    />
                  </svg>
                  <span className="absolute font-mono-nums text-[11px] font-bold text-slate-900">
                    {selectedVehicle.tankCapacity} {fuelUnit}
                  </span>
                </div>
                <Fuel className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('route')}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-xl transition-colors whitespace-nowrap"
              >
                <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Live Route</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('calculator')}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors whitespace-nowrap"
              >
                <Calculator className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Calculator</span>
              </button>
            </div>
          </div>
        </section>

        {/* Top-Right Smooth Lavender Area Spline Chart Card */}
        <section
          aria-labelledby="annual-curve-heading"
          className="lg:col-span-8 bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-6 flex flex-col justify-between gap-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="annual-curve-heading"
                className="font-display text-base font-semibold text-slate-900 dark:text-white"
              >
                Monthly fuel spend curve
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums mt-0.5">
                Projected annual commute:{' '}
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {formatCurrency(calculation.annualCommuteCost, currency, 0)}
                </span>{' '}
                · {selectedVehicle.make} {selectedVehicle.model}
              </p>
            </div>

            <div className="flex items-center gap-2">
              {hoveredMonthIdx !== null && spline.coords[hoveredMonthIdx] && (
                <span className="px-2.5 py-1 rounded-lg text-xs font-mono-nums font-semibold bg-[#C4B5FD]/25 text-indigo-900 dark:text-[#C4B5FD]">
                  {spline.coords[hoveredMonthIdx].month}:{' '}
                  {formatCurrency(spline.coords[hoveredMonthIdx].cost, currency, 0)}
                </span>
              )}
              <button
                type="button"
                onClick={() => onRoundTripChange(!isRoundTrip)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#1C262E] hover:bg-slate-200 dark:hover:bg-[#2C3A45] transition-colors"
              >
                <span>{isRoundTrip ? 'Round Trip ×2' : 'One-Way Daily'}</span>
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="w-full">
            <svg
              viewBox="0 0 560 195"
              className="w-full h-48 sm:h-52 overflow-visible"
              role="img"
              aria-label="12-month projected commute fuel spend area chart"
            >
              <defs>
                <linearGradient id="fuelCurveFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#B4B7F5" stopOpacity="0.48" />
                  <stop offset="100%" stopColor="#B4B7F5" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Subtle Horizontal Grid Lines + Y-Axis Cost Labels */}
              {spline.yTicks.map((tick, idx) => (
                <g key={idx}>
                  <line
                    x1="44"
                    y1={tick.y}
                    x2="546"
                    y2={tick.y}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-white/7"
                    strokeWidth="1"
                  />
                  <text
                    x="38"
                    y={tick.y + 3}
                    textAnchor="end"
                    className="fill-slate-400 dark:fill-slate-400 text-[9px] font-mono-nums"
                  >
                    {formatCurrency(tick.value, currency, 0)}
                  </text>
                </g>
              ))}

              {/* Smooth Area Fill + Lavender Curve */}
              {spline.areaPath && (
                <path d={spline.areaPath} fill="url(#fuelCurveFill)" />
              )}
              {spline.linePath && (
                <motion.path
                  initial={{ pathLength: 0.6, opacity: 0.7 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                  d={spline.linePath}
                  fill="none"
                  stroke="#B4B7F5"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              )}

              {/* Month Labels & Interactive Hover Nodes */}
              {spline.coords.map((pt, idx) => {
                const isHovered = hoveredMonthIdx === idx;
                return (
                  <g
                    key={pt.month}
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                    className="cursor-pointer"
                  >
                    <text
                      x={pt.x}
                      y="189"
                      textAnchor="middle"
                      className={`text-[10px] ${
                        isHovered
                          ? 'fill-slate-900 dark:fill-white font-semibold'
                          : 'fill-slate-400 dark:fill-slate-400'
                      }`}
                    >
                      {pt.month}
                    </text>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isHovered ? 4.5 : 2.2}
                      fill={isHovered ? '#F43F5E' : '#B4B7F5'}
                      stroke="#243038"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={pt.x - 18}
                      y="16"
                      width="36"
                      height="170"
                      fill="transparent"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Row 2: Three Dark Bento Cards (Donut + Radar + Corridor Timeline) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Multi-Segment Range & Reserve Donut Chart */}
        <section
          aria-labelledby="donut-card-heading"
          className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="donut-card-heading"
              className="font-display text-sm font-semibold text-slate-900 dark:text-white"
            >
              Tank &amp; range split
            </h2>
            <span className="text-[11px] font-mono-nums text-slate-400">
              {selectedVehicle.tankCapacity} {fuelUnit}
            </span>
          </div>

          <div className="flex items-center justify-between gap-4 my-auto">
            <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
              <svg width="112" height="112" viewBox="0 0 112 112" className="-rotate-90">
                <circle
                  cx="56"
                  cy="56"
                  r={donutRadius}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-100 dark:text-white/6"
                  strokeWidth={donutStroke}
                />
                {donutSegments.map((seg) => {
                  const gap = 0.025;
                  const visibleShare = Math.max(0.02, seg.share - gap);
                  const dashLen = visibleShare * donutCircumference;
                  const dashOffset = -cumulativeFraction * donutCircumference;
                  cumulativeFraction += seg.share;

                  return (
                    <circle
                      key={seg.id}
                      cx="56"
                      cy="56"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={donutStroke}
                      strokeLinecap="round"
                      strokeDasharray={`${dashLen.toFixed(1)} ${donutCircumference.toFixed(1)}`}
                      strokeDashoffset={dashOffset.toFixed(1)}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] text-slate-400">Full range</span>
                <span className="font-mono-nums text-sm font-bold text-slate-900 dark:text-white">
                  {Math.round(fullTankRangeDisplay)} {distanceUnit}
                </span>
              </div>
            </div>

            <div className="flex-1 space-y-2.5 min-w-0">
              {donutSegments.map((seg) => (
                <div key={seg.id} className="flex items-start gap-2">
                  <span
                    className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                    style={{ backgroundColor: seg.color }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-700 dark:text-slate-200 truncate">
                      {seg.label}
                    </div>
                    <div className="text-[11px] font-mono-nums text-slate-400">
                      {seg.valueText}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Card 2: Hexagonal Vehicle Profile Radar Chart */}
        <section
          aria-labelledby="radar-card-heading"
          className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 flex flex-col justify-between gap-2 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Globe
                className="w-4 h-4 text-slate-400"
                aria-hidden="true"
              />
              <h2
                id="radar-card-heading"
                className="font-display text-sm font-semibold text-slate-900 dark:text-white"
              >
                Efficiency profile
              </h2>
            </div>
            <span className="text-[11px] font-mono-nums text-slate-400">
              {selectedVehicle.fuelType}
            </span>
          </div>

          <div className="flex items-center justify-center">
            <svg
              viewBox="0 0 240 204"
              className="w-full max-w-[235px] h-44"
              role="img"
              aria-label="Vehicle 6-axis efficiency radar chart"
            >
              {/* Concentric Hexagon Rings */}
              {[1, 0.72, 0.44].map((scale, idx) => (
                <polygon
                  key={idx}
                  points={buildRadarPolygonPoints(
                    radarAxes.map((a) => ({ ...a, score: 100 })),
                    120,
                    102,
                    62,
                    scale
                  )}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-white/10"
                  strokeWidth="1"
                />
              ))}

              {/* Radial Spokes */}
              {radarAxes.map((axis, idx) => {
                const angle = (Math.PI * 2 * idx) / radarAxes.length - Math.PI / 2;
                const x2 = 120 + 62 * Math.cos(angle);
                const y2 = 102 + 62 * Math.sin(angle);
                const lx = 120 + 82 * Math.cos(angle);
                const ly = 102 + 80 * Math.sin(angle);
                return (
                  <g key={axis.label}>
                    <line
                      x1="120"
                      y1="102"
                      x2={x2}
                      y2={y2}
                      stroke="currentColor"
                      className="text-slate-200 dark:text-white/10"
                      strokeWidth="1"
                    />
                    <text
                      x={lx}
                      y={ly - 3}
                      textAnchor="middle"
                      className="fill-slate-500 dark:fill-slate-400 text-[9px] font-medium"
                    >
                      {axis.label}
                    </text>
                    <text
                      x={lx}
                      y={ly + 8}
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-200 text-[9px] font-mono-nums font-semibold"
                    >
                      {axis.displayPct}
                    </text>
                  </g>
                );
              })}

              {/* Vehicle Radar Polygon */}
              <polygon
                points={radarDataPoints}
                fill="rgba(244, 63, 94, 0.24)"
                stroke="#F43F5E"
                strokeWidth="1.6"
              />
            </svg>
          </div>
        </section>

        {/* Card 3: Horizontal Corridor Timeline Bars (matches mockup "Workplace") */}
        <section
          aria-labelledby="corridors-timeline-heading"
          className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 flex flex-col justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="corridors-timeline-heading"
              className="font-display text-sm font-semibold text-slate-900 dark:text-white"
            >
              Highway corridors
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('route')}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-[#6EE7B7] hover:underline"
            >
              <span>Map</span>
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3.5 my-auto">
            {WEBSITE_CORRIDOR_SHORTCUTS.map((corridor) => (
              <div
                key={corridor.id}
                className="grid grid-cols-[108px_1fr] items-center gap-3"
              >
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                  {corridor.label}
                </span>
                <div className="relative h-6 flex items-center">
                  <div
                    className="w-full h-px bg-slate-200 dark:bg-white/10"
                    aria-hidden="true"
                  />
                  <button
                    type="button"
                    onClick={() => onLaunchCorridor(corridor)}
                    style={{ left: `${corridor.trackOffsetPct}%` }}
                    title={corridor.highlight}
                    className={`absolute px-2.5 py-0.5 rounded-md text-[10px] font-semibold font-mono-nums shadow-xs transition-transform hover:scale-105 cursor-pointer whitespace-nowrap ${corridor.pillColor}`}
                  >
                    {corridor.distanceKm} km
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[108px_1fr] items-center gap-3 pt-1">
            <span />
            <div className="flex items-center justify-between text-[10px] font-mono-nums text-slate-400">
              <span>100km</span>
              <span>150km</span>
              <span>200km</span>
              <span>250km</span>
              <span>300km</span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
