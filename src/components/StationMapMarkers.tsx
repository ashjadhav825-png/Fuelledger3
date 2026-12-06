import React from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  useAdvancedMarkerRef,
} from '@vis.gl/react-google-maps';
import { ExternalLink, Fuel, Navigation, PlusCircle, Zap } from 'lucide-react';
import { DistanceUnit } from '../types/vehicle';
import { NearbyStation } from '../utils/weatherRouteUtils';

interface StationPinProps {
  station: NearbyStation;
  isSelected: boolean;
  isPitStop: boolean;
  distanceUnit: DistanceUnit;
  onSelect: (stationId: string | null) => void;
  onAddPitStop: (station: NearbyStation) => void;
  onNavigateToStation: (station: NearbyStation) => void;
}

const StationPinMarker: React.FC<StationPinProps> = ({
  station,
  isSelected,
  isPitStop,
  distanceUnit,
  onSelect,
  onAddPitStop,
  onNavigateToStation,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isEv = station.kind === 'ev';
  const highlighted = isSelected || isPitStop;

  const formatKm = (km: number) =>
    distanceUnit === 'mi' ? (km / 1.60934).toFixed(1) : km.toFixed(1);

  const distanceLabel =
    station.routeOffsetKm !== null && station.routeOffsetKm !== undefined
      ? `At ${formatKm(station.routeOffsetKm)} ${distanceUnit}${
          station.detourKm && station.detourKm >= 0.2
            ? ` · ${formatKm(station.detourKm)} ${distanceUnit} off route`
            : ''
        }`
      : `${formatKm(station.distanceKm)} ${distanceUnit} away`;

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={station.coords}
        title={`${station.name} (${isEv ? 'EV Charging Station' : 'Fuel Station'})`}
        zIndex={highlighted ? 600 : 200}
        onClick={() => onSelect(station.id)}
      >
        <div
          className={`flex items-center justify-center rounded-full border-2 border-white shadow-md transition-transform cursor-pointer ${
            highlighted ? 'w-9 h-9 scale-110 ring-2' : 'w-7 h-7 hover:scale-110'
          } ${
            isEv
              ? `bg-emerald-600 text-white ${highlighted ? 'ring-emerald-300' : ''}`
              : `bg-amber-600 text-white ${highlighted ? 'ring-amber-300' : ''}`
          }`}
        >
          {isEv ? (
            <Zap className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
          ) : (
            <Fuel className="w-3.5 h-3.5" aria-hidden="true" />
          )}
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={270}
          onCloseClick={() => onSelect(null)}
        >
          <div className="p-0.5 text-slate-900 space-y-2 min-w-[205px] max-w-[250px] font-sans">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 rounded ${
                    isEv
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'bg-amber-50 text-amber-800'
                  }`}
                >
                  {isEv ? 'EV Charger' : 'Fuel Station'}
                </span>
                <span className="text-slate-500">{distanceLabel}</span>
              </div>
              <div className="font-semibold text-sm leading-snug text-slate-900">
                {station.name}
              </div>
              {station.address && (
                <div className="text-xs text-slate-600 leading-snug">
                  {station.address}
                </div>
              )}
              {station.connectorSummary && (
                <div className="text-[11px] font-medium text-emerald-800 pt-0.5">
                  {station.connectorSummary}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onAddPitStop(station)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-teal-800 hover:bg-teal-900 text-white rounded transition-colors cursor-pointer"
              >
                <PlusCircle className="w-3 h-3" aria-hidden="true" />
                <span>{isPitStop ? 'Pit Stop Added' : 'Route via Stop'}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigateToStation(station)}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded transition-colors cursor-pointer"
              >
                <Navigation className="w-3 h-3" aria-hidden="true" />
                <span>Go Here</span>
              </button>
              {station.googleMapsUri && (
                <a
                  href={station.googleMapsUri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-0.5 px-1.5 py-1 text-[11px] font-medium text-teal-800 hover:underline"
                >
                  <span>Maps</span>
                  <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface StationMapMarkersProps {
  stations: NearbyStation[];
  selectedStationId: string | null;
  activePitStopId: string | null;
  distanceUnit: DistanceUnit;
  onSelectStation: (stationId: string | null) => void;
  onAddPitStop: (station: NearbyStation) => void;
  onNavigateToStation: (station: NearbyStation) => void;
}

export const StationMapMarkers: React.FC<StationMapMarkersProps> = ({
  stations,
  selectedStationId,
  activePitStopId,
  distanceUnit,
  onSelectStation,
  onAddPitStop,
  onNavigateToStation,
}) => {
  return (
    <>
      {stations.map((station) => (
        <StationPinMarker
          key={station.id}
          station={station}
          isSelected={selectedStationId === station.id}
          isPitStop={activePitStopId === station.id}
          distanceUnit={distanceUnit}
          onSelect={onSelectStation}
          onAddPitStop={onAddPitStop}
          onNavigateToStation={onNavigateToStation}
        />
      ))}
    </>
  );
};
