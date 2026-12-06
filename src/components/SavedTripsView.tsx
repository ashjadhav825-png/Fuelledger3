import React from 'react';
import { ArrowUpRight, Trash2 } from 'lucide-react';
import { SavedTrip } from '../types/vehicle';
import { formatCurrency, getFuelUnitLabel } from '../utils/fuelCalculations';

interface SavedTripsViewProps {
  trips: SavedTrip[];
  onLoadTrip: (trip: SavedTrip) => void;
  onDeleteTrip: (id: string) => void;
  onGoToCalculator: () => void;
}

export const SavedTripsView: React.FC<SavedTripsViewProps> = ({
  trips,
  onLoadTrip,
  onDeleteTrip,
  onGoToCalculator,
}) => {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-200 dark:border-white/10 pb-5">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Saved Trips Ledger
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Reload saved commute or highway calculations directly into the calculator anytime.
          </p>
        </div>
        <div className="text-xs font-mono-nums text-slate-500 dark:text-slate-400">
          {trips.length} saved {trips.length === 1 ? 'trip' : 'trips'}
        </div>
      </div>

      {trips.length === 0 ? (
        <div className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl p-10 text-center">
          <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No saved trips yet
          </p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Calculate a trip cost for your car, bike, or scooter and click Save Trip to keep a record here.
          </p>
          <button
            type="button"
            onClick={onGoToCalculator}
            className="mt-5 px-4 py-2 text-sm font-medium text-white bg-teal-800 hover:bg-teal-900 dark:bg-[#6EE7B7] dark:text-slate-950 dark:hover:bg-emerald-300 rounded-xl transition-colors"
          >
            Go to Calculator
          </button>
        </div>
      ) : (
        <div className="bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/8 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#1B2329] text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4">Trip Name</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4 text-right">Distance</th>
                  <th className="py-3 px-4 text-right">Fuel Used</th>
                  <th className="py-3 px-4 text-right">Total Cost</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/8 text-sm">
                {trips.map((trip) => {
                  const unitLabel = getFuelUnitLabel(trip.fuelType);
                  const totalDist = trip.isRoundTrip
                    ? trip.distance * 2
                    : trip.distance;
                  return (
                    <tr
                      key={trip.id}
                      className="hover:bg-slate-50 dark:hover:bg-white/4 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {trip.name}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          {new Date(trip.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          · {trip.drivingMode}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-700 dark:text-slate-200">
                        <div>{trip.vehicleName}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-nums">
                          {trip.fuelType} · {trip.effectiveMileageKmPerUnit.toFixed(1)} km/
                          {unitLabel}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {totalDist} {trip.distanceUnit}
                        {trip.isRoundTrip && (
                          <span className="block text-xs text-slate-500 dark:text-slate-400">
                            Round trip
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {trip.fuelRequiredUnits.toFixed(2)} {unitLabel}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatCurrency(trip.totalCost, trip.currency)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onLoadTrip(trip)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-slate-100 dark:bg-[#1B2329] hover:bg-teal-800 dark:hover:bg-[#6EE7B7] text-slate-800 dark:text-slate-100 hover:text-white dark:hover:text-slate-950 rounded-lg transition-colors"
                          >
                            <span>Load</span>
                            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTrip(trip.id)}
                            aria-label={`Delete '${trip.name}'`}
                            className="p-1.5 text-slate-400 hover:text-rose-500 rounded transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
