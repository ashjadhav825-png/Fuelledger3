import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  Cloud,
  CloudLightning,
  CloudRain,
  Droplets,
  Eye,
  Sun,
  Wind,
} from 'lucide-react';
import {
  RouteWeatherResponse,
  WeatherSceneType,
  formatCompassCardinal,
  mapWeatherConditionToScene,
} from '../utils/weatherRouteUtils';

interface WeatherSceneAnimatedProps {
  locationLabel: string;
  weather: RouteWeatherResponse | null;
  loading: boolean;
  error: string | null;
  onRetry?: () => void;
}

const SCENE_BACKGROUNDS: Record<WeatherSceneType, string> = {
  'clear-day': 'from-sky-500 via-sky-600 to-teal-700',
  'clear-night': 'from-slate-800 via-slate-900 to-indigo-950',
  'partly-cloudy': 'from-sky-600 via-slate-600 to-teal-800',
  cloudy: 'from-slate-600 via-slate-700 to-slate-800',
  rain: 'from-slate-700 via-cyan-800 to-slate-900',
  storm: 'from-slate-800 via-indigo-900 to-slate-950',
  fog: 'from-slate-500 via-slate-600 to-teal-800',
  wind: 'from-teal-600 via-sky-700 to-slate-800',
};

const RAIN_DROPS = [
  { left: '12%', delay: 0, dur: 0.9 },
  { left: '24%', delay: 0.25, dur: 0.8 },
  { left: '36%', delay: 0.1, dur: 0.95 },
  { left: '49%', delay: 0.4, dur: 0.85 },
  { left: '61%', delay: 0.15, dur: 0.9 },
  { left: '74%', delay: 0.35, dur: 0.82 },
  { left: '86%', delay: 0.05, dur: 0.92 },
];

export const WeatherSceneAnimated: React.FC<WeatherSceneAnimatedProps> = ({
  locationLabel,
  weather,
  loading,
  error,
  onRetry,
}) => {
  const prefersReducedMotion = useReducedMotion();

  if (loading) {
    return (
      <div
        data-testid="weather-loading"
        className="rounded-xl border border-slate-200 dark:border-white/8 bg-slate-900 dark:bg-[#243038] text-white p-5 space-y-4 animate-pulse"
      >
        <div className="flex items-center justify-between">
          <div className="h-4 w-36 bg-slate-700 rounded" />
          <div className="h-4 w-20 bg-slate-700 rounded" />
        </div>
        <div className="h-12 w-28 bg-slate-700 rounded" />
        <div className="grid grid-cols-3 gap-2">
          <div className="h-10 bg-slate-800 rounded" />
          <div className="h-10 bg-slate-800 rounded" />
          <div className="h-10 bg-slate-800 rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div
        data-testid="weather-error"
        className="rounded-xl border border-slate-200 dark:border-white/8 bg-white dark:bg-[#243038] p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Live Weather · {locationLabel}
            </div>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">{error}</p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="px-3 py-1.5 text-xs font-medium text-teal-800 dark:text-[#6EE7B7] bg-teal-50 dark:bg-[#1B2329] hover:bg-teal-100 dark:hover:bg-white/10 border border-transparent dark:border-white/10 rounded-lg transition-colors shrink-0"
            >
              Retry
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!weather?.current) {
    return (
      <div
        data-testid="weather-empty"
        className="rounded-xl border border-slate-200 dark:border-white/8 bg-slate-50 dark:bg-[#243038] p-5 text-sm text-slate-600 dark:text-slate-300"
      >
        Calculate a route to view animated weather conditions and driving impact along the way.
      </div>
    );
  }

  const current = weather.current;
  const scene = mapWeatherConditionToScene(
    current.weatherCondition?.type,
    current.isDaytime ?? true
  );
  const bgGradient = SCENE_BACKGROUNDS[scene];
  const tempDeg = current.temperature?.degrees;
  const feelsLikeDeg = current.feelsLikeTemperature?.degrees;
  const conditionText = current.weatherCondition?.description?.text || 'Clear';
  const windSpeed = current.wind?.speed?.value ?? 0;
  const windDir = formatCompassCardinal(current.wind?.direction?.cardinal);
  const humidity = current.relativeHumidity ?? 0;
  const visibility = current.visibility?.distance ?? 10;
  const rainProb = current.precipitation?.probability?.percent ?? 0;

  return (
    <div
      data-testid="weather-scene-card"
      data-weather-scene={scene}
      className={`relative overflow-hidden rounded-xl bg-gradient-to-br ${bgGradient} text-white p-5 shadow-xs`}
    >
      {/* Animated Atmospheric Backdrop Layer (compositor-only transform & opacity) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {(scene === 'clear-day' || scene === 'partly-cloudy') && (
          <motion.div
            className="absolute -top-10 -right-10 w-44 h-44 rounded-full bg-amber-300/25 flex items-center justify-center"
            animate={
              prefersReducedMotion
                ? undefined
                : { rotate: 360, scale: [1, 1.06, 1] }
            }
            transition={{
              rotate: { duration: 36, repeat: Infinity, ease: 'linear' },
              scale: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
            }}
          >
            <div className="w-24 h-24 rounded-full bg-amber-200/40" />
          </motion.div>
        )}

        {scene === 'clear-night' && (
          <div className="absolute inset-0">
            {[
              { top: '18%', right: '18%' },
              { top: '32%', right: '34%' },
              { top: '14%', right: '48%' },
              { top: '42%', right: '14%' },
            ].map((pos, idx) => (
              <motion.span
                key={idx}
                style={{ top: pos.top, right: pos.right }}
                className="absolute w-1.5 h-1.5 rounded-full bg-white/75"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { opacity: [0.35, 1, 0.35], scale: [0.9, 1.15, 0.9] }
                }
                transition={{
                  duration: 2.6 + idx * 0.5,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </div>
        )}

        {(scene === 'partly-cloudy' || scene === 'cloudy' || scene === 'fog') && (
          <>
            <motion.div
              className="absolute top-3 right-6 text-white/20"
              animate={
                prefersReducedMotion ? undefined : { x: [-12, 16, -12] }
              }
              transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
            >
              <Cloud className="w-24 h-24 fill-white/15" />
            </motion.div>
            <motion.div
              className="absolute top-12 right-24 text-white/15"
              animate={
                prefersReducedMotion ? undefined : { x: [14, -10, 14] }
              }
              transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
            >
              <Cloud className="w-16 h-16 fill-white/10" />
            </motion.div>
          </>
        )}

        {(scene === 'rain' || scene === 'storm') && (
          <div className="absolute inset-0">
            {RAIN_DROPS.map((drop, idx) => (
              <motion.span
                key={idx}
                style={{ left: drop.left }}
                className="absolute -top-6 w-0.5 h-6 bg-sky-200/45 rounded-full rotate-12"
                animate={
                  prefersReducedMotion
                    ? undefined
                    : { y: [0, 220], opacity: [0, 0.75, 0] }
                }
                transition={{
                  duration: drop.dur,
                  delay: drop.delay,
                  repeat: Infinity,
                  ease: 'linear',
                }}
              />
            ))}
            {scene === 'storm' && (
              <motion.div
                className="absolute inset-0 bg-white/20"
                animate={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: [0, 0, 0.25, 0, 0.15, 0] }
                }
                transition={{
                  duration: 4.5,
                  repeat: Infinity,
                  times: [0, 0.7, 0.74, 0.78, 0.82, 1],
                }}
              />
            )}
          </div>
        )}

        {scene === 'wind' && (
          <div className="absolute inset-0">
            {[22, 46, 68].map((topPct, idx) => (
              <motion.div
                key={topPct}
                style={{ top: `${topPct}%` }}
                className="absolute left-0 right-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
                animate={
                  prefersReducedMotion ? undefined : { x: ['-30%', '35%'] }
                }
                transition={{
                  duration: 2.4 + idx * 0.4,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Foreground Weather Metrics */}
      <div className="relative z-10 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-medium text-white/80 truncate">
              {locationLabel}
            </div>
            <div className="mt-1 flex items-baseline gap-2.5">
              <span
                data-testid="weather-temp"
                className="font-mono-nums text-4xl font-semibold tracking-tight"
              >
                {tempDeg !== undefined ? `${Math.round(tempDeg)}°C` : '--°C'}
              </span>
              <span className="text-sm font-medium text-white/90">
                {conditionText}
              </span>
            </div>
            {feelsLikeDeg !== undefined && (
              <div className="mt-0.5 text-xs text-white/75 font-mono-nums">
                Feels like {Math.round(feelsLikeDeg)}°C · Rain chance {rainProb}%
              </div>
            )}
          </div>

          <motion.div
            className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0"
            animate={
              prefersReducedMotion
                ? undefined
                : { y: [0, -3, 0] }
            }
            transition={{ duration: 3.5, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          >
            {scene === 'storm' ? (
              <CloudLightning className="w-6 h-6 text-amber-200" />
            ) : scene === 'rain' ? (
              <CloudRain className="w-6 h-6 text-sky-200" />
            ) : scene === 'wind' ? (
              <Wind className="w-6 h-6 text-teal-100" />
            ) : scene === 'cloudy' || scene === 'partly-cloudy' || scene === 'fog' ? (
              <Cloud className="w-6 h-6 text-white" />
            ) : (
              <Sun className="w-6 h-6 text-amber-200" />
            )}
          </motion.div>
        </div>

        {/* Telemetry Strip */}
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/15 text-xs">
          <div className="bg-black/15 rounded-lg px-2.5 py-2">
            <div className="flex items-center gap-1 text-white/70">
              <Wind className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Wind</span>
            </div>
            <div className="mt-0.5 font-mono-nums font-semibold">
              {Math.round(windSpeed)} km/h {windDir}
            </div>
          </div>
          <div className="bg-black/15 rounded-lg px-2.5 py-2">
            <div className="flex items-center gap-1 text-white/70">
              <Droplets className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Humidity</span>
            </div>
            <div className="mt-0.5 font-mono-nums font-semibold">
              {humidity}%
            </div>
          </div>
          <div className="bg-black/15 rounded-lg px-2.5 py-2">
            <div className="flex items-center gap-1 text-white/70">
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Visibility</span>
            </div>
            <div className="mt-0.5 font-mono-nums font-semibold">
              {visibility.toFixed(0)} km
            </div>
          </div>
        </div>

        {/* Hourly Forecast Timeline */}
        {weather.hourly && weather.hourly.length > 0 && (
          <div className="pt-2 border-t border-white/15">
            <div className="text-[11px] font-medium text-white/75 mb-2">
              Next Hours Along Route
            </div>
            <div className="grid grid-cols-6 gap-1.5 text-center">
              {weather.hourly.slice(0, 6).map((item, index) => {
                const hr = item.displayDateTime?.hours;
                const hrLabel =
                  hr !== undefined
                    ? `${hr.toString().padStart(2, '0')}:00`
                    : `+${index + 1}h`;
                const hTemp = item.temperature?.degrees;
                const hRain = item.precipitation?.probability?.percent ?? 0;
                return (
                  <div
                    key={index}
                    className="bg-black/15 rounded-md py-1.5 px-1 font-mono-nums"
                  >
                    <div className="text-[10px] text-white/70">{hrLabel}</div>
                    <div className="text-xs font-semibold mt-0.5">
                      {hTemp !== undefined ? `${Math.round(hTemp)}°` : '--'}
                    </div>
                    <div className="text-[10px] text-sky-200/90 mt-0.5">
                      {hRain}%
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
