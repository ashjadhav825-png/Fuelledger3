import { TripCalculationResult, Vehicle } from '../types/vehicle';

export interface MonthlySpendPoint {
  month: string;
  cost: number;
}

export interface DonutSegmentMetric {
  id: string;
  label: string;
  valueText: string;
  share: number;
  color: string;
}

export interface RadarAxisMetric {
  label: string;
  score: number; // 0 to 100
  displayPct: string;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

// Seasonal Indian commute & travel multiplier (summer AC load + festive Q4 travel)
const SEASONAL_FACTORS = [
  0.88, 0.92, 0.96, 1.08, 1.12, 1.02, 0.94, 0.95, 1.04, 1.15, 1.14, 1.18,
];

export function buildMonthlyFuelCurve(
  monthlyBaselineCost: number
): MonthlySpendPoint[] {
  const safeBase = Math.max(0, Number.isFinite(monthlyBaselineCost) ? monthlyBaselineCost : 0);
  return MONTHS.map((month, idx) => ({
    month,
    cost: Math.round(safeBase * SEASONAL_FACTORS[idx]),
  }));
}

export function buildSmoothAreaSvgPaths(
  points: MonthlySpendPoint[],
  width: number,
  height: number,
  paddingTop = 18,
  paddingBottom = 26,
  paddingLeft = 44,
  paddingRight = 14
): {
  linePath: string;
  areaPath: string;
  coords: Array<{ x: number; y: number; month: string; cost: number }>;
  yTicks: Array<{ y: number; value: number }>;
} {
  if (points.length === 0) {
    return { linePath: '', areaPath: '', coords: [], yTicks: [] };
  }

  const values = points.map((p) => p.cost);
  const rawMax = Math.max(...values, 100);
  const rawMin = Math.min(...values, 0);
  const minVal = Math.max(0, Math.floor(rawMin * 0.72));
  const maxVal = Math.max(minVal + 100, Math.ceil(rawMax * 1.1));

  const plotW = Math.max(10, width - paddingLeft - paddingRight);
  const plotH = Math.max(10, height - paddingTop - paddingBottom);
  const bottomY = paddingTop + plotH;

  const coords = points.map((pt, idx) => {
    const x =
      points.length === 1
        ? paddingLeft + plotW / 2
        : paddingLeft + (idx / (points.length - 1)) * plotW;
    const norm = (pt.cost - minVal) / (maxVal - minVal);
    const y = bottomY - Math.max(0, Math.min(1, norm)) * plotH;
    return { x, y, month: pt.month, cost: pt.cost };
  });

  // Catmull-Rom to cubic Bezier conversion for smooth spline curves
  let linePath = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[Math.max(0, i - 1)];
    const p1 = coords[i];
    const p2 = coords[i + 1];
    const p3 = coords[Math.min(coords.length - 1, i + 2)];

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = Math.max(paddingTop, Math.min(bottomY, p1.y + (p2.y - p0.y) / 6));
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = Math.max(paddingTop, Math.min(bottomY, p2.y - (p3.y - p1.y) / 6));

    linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const last = coords[coords.length - 1];
  const first = coords[0];
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${bottomY.toFixed(1)} L ${first.x.toFixed(1)} ${bottomY.toFixed(1)} Z`;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
    y: bottomY - t * plotH,
    value: Math.round(minVal + t * (maxVal - minVal)),
  }));

  return { linePath, areaPath, coords, yTicks };
}

export function buildVehicleDonutSegments(
  vehicle: Vehicle,
  calculation: TripCalculationResult
): DonutSegmentMetric[] {
  const tripDrawPct = Math.max(4, Math.min(72, calculation.tankPercentageUsed));
  const reservePct = 15;
  const remainingPct = Math.max(8, 100 - tripDrawPct - reservePct);
  const cityRatio = Math.min(
    0.55,
    Math.max(0.18, vehicle.cityMileage / Math.max(1, vehicle.highwayMileage * 1.4))
  );

  const rawTripFuel = calculation.fuelRequiredUnits;
  const reserveFuel = vehicle.tankCapacity * 0.15;
  const spareFuel = Math.max(0, vehicle.tankCapacity - rawTripFuel - reserveFuel);
  const unit = vehicle.fuelType === 'Electric' ? 'kWh' : vehicle.fuelType === 'CNG' ? 'kg' : 'L';

  const segments: DonutSegmentMetric[] = [
    {
      id: 'remaining',
      label: 'Cruising Range Left',
      valueText: `${spareFuel.toFixed(1)} ${unit}`,
      share: remainingPct,
      color: '#6EE7B7', // Mint green
    },
    {
      id: 'trip-draw',
      label: 'Active Trip Burn',
      valueText: `${rawTripFuel.toFixed(1)} ${unit}`,
      share: tripDrawPct * (1 - cityRatio * 0.4),
      color: '#F43F5E', // Rose crimson
    },
    {
      id: 'city-drag',
      label: 'Traffic Overhead',
      valueText: `${(rawTripFuel * cityRatio * 0.4).toFixed(1)} ${unit}`,
      share: Math.max(6, tripDrawPct * cityRatio * 0.4),
      color: '#C4B5FD', // Soft lavender
    },
    {
      id: 'reserve',
      label: 'Safety Reserve',
      valueText: `${reserveFuel.toFixed(1)} ${unit}`,
      share: reservePct,
      color: '#64748B', // Muted slate
    },
  ];

  const total = segments.reduce((acc, s) => acc + s.share, 0) || 1;
  return segments.map((s) => ({
    ...s,
    share: s.share / total,
  }));
}

export function buildVehicleRadarAxes(vehicle: Vehicle): RadarAxisMetric[] {
  const isEv = vehicle.fuelType === 'Electric';
  const isTwoWheeler = vehicle.category === 'Bike' || vehicle.category === 'Scooter';

  const mileageCap = isEv ? 12 : isTwoWheeler ? 70 : 32;
  const cityScore = Math.min(98, Math.max(22, Math.round((vehicle.cityMileage / mileageCap) * 100)));
  const hwyScore = Math.min(98, Math.max(25, Math.round((vehicle.highwayMileage / (mileageCap * 1.15)) * 100)));
  const rangeKm = vehicle.tankCapacity * vehicle.combinedMileage;
  const rangeScore = Math.min(98, Math.max(20, Math.round((rangeKm / 950) * 100)));
  const economyScore = Math.min(98, Math.max(24, Math.round((cityScore + hwyScore) / 2)));
  const ecoScore =
    vehicle.fuelType === 'Electric'
      ? 96
      : vehicle.fuelType === 'CNG'
      ? 78
      : vehicle.fuelType === 'Petrol'
      ? 56
      : 48;
  const capacityScore = Math.min(
    96,
    Math.max(20, Math.round((vehicle.tankCapacity / (isEv ? 75 : 65)) * 100))
  );

  return [
    { label: 'Highway', score: hwyScore, displayPct: `${hwyScore}%` },
    { label: 'Range', score: rangeScore, displayPct: `${rangeScore}%` },
    { label: 'Reserve', score: capacityScore, displayPct: `${capacityScore}%` },
    { label: 'Eco CO₂', score: ecoScore, displayPct: `${ecoScore}%` },
    { label: 'Economy', score: economyScore, displayPct: `${economyScore}%` },
    { label: 'City', score: cityScore, displayPct: `${cityScore}%` },
  ];
}

export function buildRadarPolygonPoints(
  axes: RadarAxisMetric[],
  centerX: number,
  centerY: number,
  radius: number,
  scale = 1
): string {
  const count = axes.length;
  if (count === 0) return '';
  return axes
    .map((axis, idx) => {
      const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
      const r = radius * (axis.score / 100) * scale;
      const x = centerX + r * Math.cos(angle);
      const y = centerY + r * Math.sin(angle);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
}
