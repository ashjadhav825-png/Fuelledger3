import React from 'react';
import {
  AlertTriangle,
  Crosshair,
  Fuel,
  Loader2,
  MapPin,
  Navigation,
  PlusCircle,
  Search,
  X,
  Zap,
} from 'lucide-react';
import { DistanceUnit, FuelType } from '../types/vehicle';
import {
  NearbyStation,
  StationAnchorMode,
  StationFilterType,
} from '../utils/weatherRouteUtils';

interface NearbyStationsPanelProps {
  vehicleFuelType: FuelType;
  stations: NearbyStation[];
  totalCount?: number;
  totalFuelCount?: number;
  totalEvCount?: number;
  loading: boolean;
  error: string | null;
  hasSearchedStations: boolean;
  onFindStations: () => void;
  filter: StationFilterType;
  onFilterChange: (filter: StationFilterType) => void;
  anchorMode: StationAnchorMode;
  onAnchorModeChange: (mode: StationAnchorMode) => void;
  onUseMyLocation: () => void;
  onSearchMapCenter: () => void;
  selectedStationId: string | null;
  activePitStop: NearbyStation | null;
  onSelectStation: (station: NearbyStation) => void;
  onAddPitStop: (station: NearbyStation) => void;
  onRemovePitStop: () => void;
  onNavigateToStation: (station: NearbyStation) => void;
  distanceUnit: DistanceUnit;
  hasRoute: boolean;
}

export const NearbyStationsPanel: React.FC<NearbyStationsPanelProps> = ({
  vehicleFuelType,
  stations,
  totalCount,
  totalFuelCount,
  totalEvCount,
  loading,
  error,
  hasSearchedStations,
  onFindStations,
  filter,
  onFilterChange,
  anchorMode,
  onAnchorModeChange,
  onUseMyLocation,
  onSearchMapCenter,
  selectedStationId,
  activePitStop,
  onSelectStation,
  onAddPitStop,
  onRemovePitStop,
  onNavigateToStation,
  distanceUnit,
  hasRoute,
}) => {
  const fuelCount =
    totalFuelCount ?? stations.filter((s) => s.kind === 'fuel').length;
  const evCount =
    totalEvCount ?? stations.filter((s) => s.kind === 'ev').length;
  const allCount = totalCount ?? stations.length;

  return (
    <section
      aria-labelledby="nearby-stations-heading"
      className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-5 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2
            id="nearby-stations-heading"
            className="font-display text-base font-semibold text-slate-900 dark:text-white"
          >
            Nearby Fuel Pumps &amp; EV Charging Stations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {!hasSearchedStations
              ? hasRoute
                ? 'On-demand lookup ready — click Find Fuel & EV Stations to scan 1–2 stops along this route.'
                : 'Compute a route or click Find Fuel & EV Stations to scan nearby stops.'
              : anchorMode === 'along-route' && hasRoute
              ? filter === 'ev' || vehicleFuelType === 'Electric'
                ? `Showing ${stations.length} EV charging stations along your entire travel route.`
                : filter === 'fuel'
                ? `Showing ${stations.length} fuel pumps along your entire travel route.`
                : `Showing ${allCount} stations (${fuelCount} fuel pumps, ${evCount} EV chargers) along your route.`
              : vehicleFuelType === 'Electric'
              ? 'EV mode active — prioritizing public EV chargers near selected area.'
              : `Showing live ${vehicleFuelType} pumps and EV charging stations on the map.`}
          </p>
        </div>

        {/* Filter Group */}
        <div
          role="group"
          aria-label="Filter stations by type"
          className="inline-flex p-0.5 bg-slate-100 dark:bg-[#1B2329] rounded-xl text-xs shrink-0 self-start sm:self-auto"
        >
          {(
            [
              {
                id: 'all',
                label: hasSearchedStations ? `All (${allCount})` : 'All',
              },
              {
                id: 'fuel',
                label: hasSearchedStations ? `Fuel (${fuelCount})` : 'Fuel',
              },
              {
                id: 'ev',
                label: hasSearchedStations
                  ? `EV Chargers (${evCount})`
                  : 'EV Chargers',
              },
            ] as const
          ).map((item) => {
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onFilterChange(item.id)}
                aria-pressed={active}
                className={`px-2.5 py-1.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-100 text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Search Area Anchor Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-white/8">
        <div className="flex flex-wrap items-center gap-1.5">
          {hasRoute && (
            <>
              {(
                [
                  { id: 'along-route', label: 'Entire Route' },
                  { id: 'origin', label: 'Near Start' },
                  { id: 'midpoint', label: 'Mid-Route' },
                  { id: 'destination', label: 'Near Destination' },
                ] as const
              ).map((anchor) => (
                <button
                  key={anchor.id}
                  type="button"
                  onClick={() => onAnchorModeChange(anchor.id)}
                  aria-pressed={anchorMode === anchor.id && hasSearchedStations}
                  className={`px-2.5 py-1 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                    anchorMode === anchor.id && hasSearchedStations
                      ? 'bg-teal-50 dark:bg-[#6EE7B7]/15 border-teal-700 dark:border-[#6EE7B7]/50 text-teal-900 dark:text-[#6EE7B7]'
                      : 'bg-white dark:bg-[#1B2329] border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {anchor.label}
                </button>
              ))}
            </>
          )}

          <button
            type="button"
            onClick={onSearchMapCenter}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-white/6 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Search className="w-3 h-3" aria-hidden="true" />
            <span>Search Map Area</span>
          </button>

          <button
            type="button"
            onClick={onUseMyLocation}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#1B2329] hover:bg-slate-50 dark:hover:bg-white/6 text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap"
          >
            <Crosshair
              className="w-3 h-3 text-teal-800 dark:text-[#6EE7B7]"
              aria-hidden="true"
            />
            <span>Near Me</span>
          </button>
        </div>

        {activePitStop && (
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-700/50 text-amber-900 dark:text-amber-200 rounded-lg">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate max-w-[180px]">
              Stop: {activePitStop.name}
            </span>
            <button
              type="button"
              onClick={onRemovePitStop}
              aria-label="Remove pit stop from route"
              className="p-0.5 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded"
            >
              <X className="w-3 h-3" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Results Area */}
      {loading ? (
        <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Loader2
            className="w-4 h-4 animate-spin text-teal-800 dark:text-[#6EE7B7]"
            aria-hidden="true"
          />
          <span>Finding nearby fuel pumps &amp; EV chargers...</span>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-700/50 text-xs text-rose-800 dark:text-rose-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      ) : !hasSearchedStations ? (
        <div
          data-testid="stations-ondemand-card"
          className="p-5 rounded-xl bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-white/8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Station search is on-demand to preserve daily quota
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
              Stations are no longer auto-fetched on every route update. Click to scan 1–2 checkpoints along your corridor and filter Fuel or EV chargers freely from cache.
            </p>
          </div>
          <button
            type="button"
            data-testid="find-stations-btn"
            onClick={onFindStations}
            disabled={!hasRoute}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-teal-800 hover:bg-teal-900 dark:bg-[#6EE7B7] dark:text-slate-950 dark:hover:bg-emerald-300 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
            <span>Find Fuel &amp; EV Stations</span>
          </button>
        </div>
      ) : stations.length === 0 ? (
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#1B2329] border border-slate-200 dark:border-white/8 text-xs text-slate-600 dark:text-slate-300 text-center">
          No stations found in this area. Pan the map and click{' '}
          <span className="font-semibold text-slate-800 dark:text-white">
            Search Map Area
          </span>{' '}
          or switch between Origin, Mid-Route, and Destination.
        </div>
      ) : (
        <div
          data-testid="nearby-stations-list"
          className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pr-0.5"
        >
          {stations.map((station) => {
            const isEv = station.kind === 'ev';
            const isSelected = selectedStationId === station.id;
            const isPitStop = activePitStop?.id === station.id;
            const formatKm = (km: number) =>
              distanceUnit === 'mi' ? (km / 1.60934).toFixed(1) : km.toFixed(1);
            const hasRouteOffset =
              station.routeOffsetKm !== null && station.routeOffsetKm !== undefined;

            return (
              <div
                key={station.id}
                className={`p-3 rounded-xl border transition-colors flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'border-teal-700 dark:border-[#6EE7B7]/60 bg-teal-50/40 dark:bg-[#6EE7B7]/10'
                    : 'border-slate-200 dark:border-white/8 bg-white dark:bg-[#1B2329] hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectStation(station)}
                  className="text-left space-y-1 w-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isEv
                            ? 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                            : 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {isEv ? (
                          <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {station.name}
                      </span>
                    </div>

                    <span className="font-mono-nums text-[11px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                      {hasRouteOffset
                        ? `At ${formatKm(station.routeOffsetKm!)} ${distanceUnit}`
                        : `${formatKm(station.distanceKm)} ${distanceUnit}`}
                    </span>
                  </div>

                  {station.address && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-1 pl-7">
                      {station.address}
                    </p>
                  )}

                  {(station.connectorSummary ||
                    (station.isOpen !== null && station.isOpen !== undefined)) && (
                    <div className="flex flex-wrap items-center gap-2 pl-7 text-[11px]">
                      {station.connectorSummary && (
                        <span className="font-medium text-emerald-800 dark:text-[#6EE7B7]">
                          {station.connectorSummary}
                        </span>
                      )}
                      {station.isOpen !== null && station.isOpen !== undefined && (
                        <span
                          className={
                            station.isOpen
                              ? 'text-emerald-700 dark:text-emerald-300 font-medium'
                              : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {station.isOpen ? '· Open' : '· Closed'}
                        </span>
                      )}
                    </div>
                  )}
                </button>

                <div className="flex items-center gap-2 pl-7">
                  <button
                    type="button"
                    onClick={() => onAddPitStop(station)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-lg transition-colors ${
                      isPitStop
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-500/40'
                        : 'bg-teal-50 dark:bg-[#6EE7B7]/12 hover:bg-teal-100 dark:hover:bg-[#6EE7B7]/25 text-teal-900 dark:text-[#6EE7B7]'
                    }`}
                  >
                    <PlusCircle className="w-3 h-3" aria-hidden="true" />
                    <span>{isPitStop ? 'Active Stop' : 'Add Pit Stop'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onNavigateToStation(station)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium bg-slate-100 dark:bg-white/8 hover:bg-slate-200 dark:hover:bg-white/14 text-slate-800 dark:text-slate-100 rounded-lg transition-colors"
                  >
                    <Navigation className="w-3 h-3" aria-hidden="true" />
                    <span>Navigate</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
