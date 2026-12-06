import React, { useEffect, useRef } from 'react';
import { animate, motion, useMotionValue, useReducedMotion } from 'motion/react';

interface AnimatedNumberProps {
  value: number;
  format: (n: number) => string;
  className?: string;
  'data-testid'?: string;
}

export const AnimatedNumber: React.FC<AnimatedNumberProps> = ({
  value,
  format,
  className,
  'data-testid': testId,
}) => {
  const prefersReduced = useReducedMotion();
  const motionVal = useMotionValue(value);
  const spanRef = useRef<HTMLSpanElement | null>(null);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const safeTarget = Number.isFinite(value) ? value : 0;
    if (prefersReduced) {
      motionVal.jump(safeTarget);
      if (spanRef.current) {
        spanRef.current.textContent = formatRef.current(safeTarget);
      }
      return;
    }

    const controls = animate(motionVal, safeTarget, {
      duration: 0.28,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = formatRef.current(latest);
        }
      },
      onComplete: () => {
        if (spanRef.current) {
          spanRef.current.textContent = formatRef.current(safeTarget);
        }
      },
    });

    return () => controls.stop();
  }, [value, prefersReduced, motionVal]);

  return (
    <span ref={spanRef} data-testid={testId} className={className}>
      {format(Number.isFinite(value) ? value : 0)}
    </span>
  );
};

interface TankConsumptionGaugeProps {
  tankPercentUsed: number;
  tankCapacity: number;
  fuelUnit: string;
  isElectric: boolean;
  fullTankRangeDisplay: number;
  distanceUnit: string;
}

export const TankConsumptionGauge: React.FC<TankConsumptionGaugeProps> = ({
  tankPercentUsed,
  tankCapacity,
  fuelUnit,
  isElectric,
  fullTankRangeDisplay,
  distanceUnit,
}) => {
  const clampedPct = Math.max(0, Math.min(100, tankPercentUsed));
  const needsRefill = tankPercentUsed > 95;
  const highUsage = tankPercentUsed > 60 && !needsRefill;

  const size = 68;
  const strokeWidth = 6;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - clampedPct / 100);

  const strokeColor = needsRefill
    ? '#f43f5e'
    : highUsage
    ? '#f59e0b'
    : '#10b981';

  const statusText = needsRefill
    ? isElectric
      ? 'Charging Stop Needed'
      : 'Refuel Stop Needed'
    : highUsage
    ? 'Moderate Draw'
    : 'Single-Tank Range';

  return (
    <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 dark:bg-[#1B2329] border border-slate-200/80 dark:border-white/8">
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90 block"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-200 dark:text-white/10"
            strokeWidth={strokeWidth}
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            initial={false}
            animate={{ strokeDashoffset: dashOffset }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="font-mono-nums text-xs font-bold text-slate-900 dark:text-white">
            {tankPercentUsed > 999 ? '999+' : `${tankPercentUsed.toFixed(0)}%`}
          </span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            {isElectric ? 'Battery Draw' : 'Tank Consumption'}
          </span>
          <span
            className={`text-[11px] font-semibold whitespace-nowrap ${
              needsRefill
                ? 'text-rose-600 dark:text-rose-400'
                : highUsage
                ? 'text-amber-700 dark:text-amber-300'
                : 'text-emerald-700 dark:text-[#6EE7B7]'
            }`}
          >
            {statusText}
          </span>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-400 font-mono-nums">
          Full {tankCapacity} {fuelUnit} · ~{fullTankRangeDisplay.toFixed(0)} {distanceUnit} range
        </p>
      </div>
    </div>
  );
};
