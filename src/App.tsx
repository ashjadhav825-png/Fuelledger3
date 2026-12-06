import { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { MotionConfig, motion } from 'motion/react';
import { INDIAN_CITY_FUEL_PRESETS, VEHICLE_CATALOG } from './data/vehicles';
import {
  CurrencyCode,
  DistanceUnit,
  DrivingMode,
  EfficiencyUnit,
  SavedTrip,
  Vehicle,
} from './types/vehicle';
import {
  CURRENCY_CONFIG,
  calculateTripFuelCost,
} from './utils/fuelCalculations';
import { metersToDistanceUnit } from './utils/weatherRouteUtils';
import { ActiveTab, SidebarNav, TopWorkspaceBar } from './components/Header';
import { CorridorShortcut, HomeView } from './components/HomeView';
import { CalculatorView } from './components/CalculatorView';
import { MappedRouteSummary, RouteWeatherView } from './components/RouteWeatherView';
import { VehicleDirectoryView } from './components/VehicleDirectoryView';
import { CompareView } from './components/CompareView';
import { SavedTripsView } from './components/SavedTripsView';
import { CustomVehicleModal } from './components/CustomVehicleModal';

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
const HAS_GOOGLE_MAPS_KEY = Boolean(MAPS_API_KEY);
const STORAGE_CUSTOM_VEHICLES = 'fuelledger_custom_vehicles_v1';
const STORAGE_SAVED_TRIPS = 'fuelledger_saved_trips_v1';
const STORAGE_THEME = 'fuelledger_theme_v1';

function readStoredJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getInitialTab(): ActiveTab {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.replace('#', '');
  if (
    hash === 'home' ||
    hash === 'calculator' ||
    hash === 'route' ||
    hash === 'directory' ||
    hash === 'compare' ||
    hash === 'trips'
  ) {
    return hash;
  }
  return 'home';
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>(getInitialTab);
  const [isDarkMode, setIsDarkMode] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = localStorage.getItem(STORAGE_THEME);
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });
  const [customVehicles, setCustomVehicles] = useState<Vehicle[]>(() =>
    readStoredJson<Vehicle[]>(STORAGE_CUSTOM_VEHICLES, [])
  );
  const [savedTrips, setSavedTrips] = useState<SavedTrip[]>(() =>
    readStoredJson<SavedTrip[]>(STORAGE_SAVED_TRIPS, [])
  );

  const allVehicles = useMemo(
    () => [...customVehicles, ...VEHICLE_CATALOG],
    [customVehicles]
  );

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('maruti-swift');
  const selectedVehicle = useMemo(
    () =>
      allVehicles.find((v) => v.id === selectedVehicleId) ||
      allVehicles[0],
    [allVehicles, selectedVehicleId]
  );

  const [compareVehicleAId, setCompareVehicleAId] = useState<string>('maruti-swift');
  const [compareVehicleBId, setCompareVehicleBId] = useState<string>('re-classic-350');

  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [distanceUnit, setDistanceUnit] = useState<DistanceUnit>('km');
  const [efficiencyUnit, setEfficiencyUnit] = useState<EfficiencyUnit>('kmpl');
  const [selectedCity, setSelectedCity] = useState<string>('Mumbai');

  const [distance, setDistance] = useState<number>(60);
  const [isRoundTrip, setIsRoundTrip] = useState<boolean>(false);
  const [drivingMode, setDrivingMode] = useState<DrivingMode>('combined');
  const [customMileageKmPerUnit, setCustomMileageKmPerUnit] = useState<number>(
    selectedVehicle.combinedMileage
  );
  const [fuelPricePerUnit, setFuelPricePerUnit] = useState<number>(
    INDIAN_CITY_FUEL_PRESETS[0].Petrol
  );
  const [passengers, setPassengers] = useState<number>(1);
  const [isCustomModalOpen, setIsCustomModalOpen] = useState<boolean>(false);
  const [mappedRoute, setMappedRoute] = useState<MappedRouteSummary | null>(null);
  const [quotaExceeded, setQuotaExceeded] = useState<boolean>(false);
  const [corridorOverride, setCorridorOverride] = useState<{
    origin: string;
    destination: string;
    key: number;
  } | null>(null);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () =>
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_CUSTOM_VEHICLES,
        JSON.stringify(customVehicles)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [customVehicles]);

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(STORAGE_THEME, isDarkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDarkMode]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_SAVED_TRIPS, JSON.stringify(savedTrips));
    } catch {
      // Ignore storage quota errors
    }
  }, [savedTrips]);

  const getCityOrDefaultFuelPrice = (
    vehicle: Vehicle,
    curr: CurrencyCode,
    city: string
  ): number => {
    if (curr === 'INR') {
      const found =
        INDIAN_CITY_FUEL_PRESETS.find((c) => c.city === city) ||
        INDIAN_CITY_FUEL_PRESETS[0];
      return found[vehicle.fuelType];
    }
    return CURRENCY_CONFIG[curr].defaultPrices[vehicle.fuelType];
  };

  const handleSelectVehicle = (vehicle: Vehicle) => {
    setSelectedVehicleId(vehicle.id);
    setCustomMileageKmPerUnit(vehicle.combinedMileage);
    if (selectedCity !== 'Custom') {
      setFuelPricePerUnit(
        getCityOrDefaultFuelPrice(vehicle, currency, selectedCity)
      );
    } else if (currency !== 'INR') {
      setFuelPricePerUnit(CURRENCY_CONFIG[currency].defaultPrices[vehicle.fuelType]);
    }
  };

  const handleCurrencyChange = (newCurrency: CurrencyCode) => {
    setCurrency(newCurrency);
    setFuelPricePerUnit(
      getCityOrDefaultFuelPrice(selectedVehicle, newCurrency, selectedCity)
    );
  };

  const handleSelectCityPreset = (city: string) => {
    setSelectedCity(city);
    if (city !== 'Custom') {
      setFuelPricePerUnit(
        getCityOrDefaultFuelPrice(selectedVehicle, currency, city)
      );
    }
  };

  const handleFuelPriceManualChange = (price: number) => {
    setFuelPricePerUnit(price);
    setSelectedCity('Custom');
  };

  const calculation = useMemo(
    () =>
      calculateTripFuelCost({
        vehicle: selectedVehicle,
        distance,
        distanceUnit,
        isRoundTrip,
        drivingMode,
        customMileageKmPerUnit,
        fuelPricePerUnit,
        passengers,
      }),
    [
      selectedVehicle,
      distance,
      distanceUnit,
      isRoundTrip,
      drivingMode,
      customMileageKmPerUnit,
      fuelPricePerUnit,
      passengers,
    ]
  );

  const handleSaveTrip = (tripName: string) => {
    const newTrip: SavedTrip = {
      id: `trip-${Date.now()}`,
      name: tripName,
      createdAt: new Date().toISOString(),
      vehicleId: selectedVehicle.id,
      vehicleName: `${selectedVehicle.make} ${selectedVehicle.model}`,
      fuelType: selectedVehicle.fuelType,
      distance,
      distanceUnit,
      isRoundTrip,
      drivingMode,
      effectiveMileageKmPerUnit: calculation.effectiveMileageKmPerUnit,
      fuelPricePerUnit,
      currency,
      passengers,
      totalCost: calculation.totalCost,
      fuelRequiredUnits: calculation.fuelRequiredUnits,
    };
    setSavedTrips((prev) => [newTrip, ...prev]);
  };

  const handleLoadTrip = (trip: SavedTrip) => {
    const foundVehicle = allVehicles.find((v) => v.id === trip.vehicleId);
    if (foundVehicle) {
      setSelectedVehicleId(foundVehicle.id);
    }
    setCurrency(trip.currency);
    setDistance(trip.distance);
    setDistanceUnit(trip.distanceUnit);
    setIsRoundTrip(trip.isRoundTrip);
    setDrivingMode(trip.drivingMode);
    setCustomMileageKmPerUnit(trip.effectiveMileageKmPerUnit);
    setFuelPricePerUnit(trip.fuelPricePerUnit);
    setSelectedCity('Custom');
    setPassengers(trip.passengers);
    handleTabChange('calculator');
  };

  const handleDeleteTrip = (id: string) => {
    setSavedTrips((prev) => prev.filter((t) => t.id !== id));
  };

  const handleSaveCustomVehicle = (vehicle: Vehicle) => {
    setCustomVehicles((prev) => [vehicle, ...prev]);
    handleSelectVehicle(vehicle);
    handleTabChange('calculator');
  };

  const handleDeleteCustomVehicle = (id: string) => {
    setCustomVehicles((prev) => prev.filter((v) => v.id !== id));
    if (selectedVehicleId === id) {
      handleSelectVehicle(VEHICLE_CATALOG[0]);
    }
  };

  const handleTabChange = (tab: ActiveTab) => {
    setActiveTab(tab);
    if (window.location.hash !== `#${tab}`) {
      window.history.pushState(null, '', `#${tab}`);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleLaunchCorridor = (corridor: CorridorShortcut) => {
    setCorridorOverride({
      origin: corridor.origin,
      destination: corridor.destination,
      key: Date.now(),
    });
    handleTabChange('route');
  };

  useEffect(() => {
    const onHashChange = () => {
      setActiveTab(getInitialTab());
    };
    window.addEventListener('hashchange', onHashChange);
    window.addEventListener('popstate', onHashChange);
    return () => {
      window.removeEventListener('hashchange', onHashChange);
      window.removeEventListener('popstate', onHashChange);
    };
  }, []);

  const handleRouteComputed = useCallback(
    (route: MappedRouteSummary) => {
      setMappedRoute(route);
      if (route.distanceMeters > 0) {
        const syncedDistance = Number(
          metersToDistanceUnit(route.distanceMeters, distanceUnit).toFixed(1)
        );
        setDistance(syncedDistance);
      }
    },
    [distanceUnit]
  );

  const appShell = (
    <div className="min-h-screen bg-slate-200/75 dark:bg-[#10171D] text-slate-900 dark:text-slate-100 sm:p-4 lg:p-6 relative overflow-x-clip transition-colors">
      {/* Subtle Studio Left Cyan & Right Rose Rim Accents matching reference */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed inset-y-6 left-0 w-36 bg-gradient-to-r from-cyan-400/20 via-cyan-400/5 to-transparent blur-2xl dark:opacity-100 opacity-0"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed inset-y-6 right-0 w-36 bg-gradient-to-l from-rose-500/20 via-fuchsia-500/5 to-transparent blur-2xl dark:opacity-100 opacity-0"
      />

      {quotaExceeded && (
        <div
          role="alert"
          className="max-w-[1380px] mx-auto mb-3 rounded-xl bg-amber-50 dark:bg-amber-950/80 border border-amber-200 dark:border-amber-700/60 text-amber-900 dark:text-amber-100 px-4 py-2.5 text-xs md:text-sm text-center shadow-sm"
        >
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 dark:text-amber-200 hover:opacity-80"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      {/* Rounded Studio Dashboard Frame */}
      <div className="relative z-10 max-w-[1380px] mx-auto min-h-[calc(100vh-3rem)] rounded-none sm:rounded-[28px] overflow-hidden border border-slate-200/90 dark:border-white/10 bg-slate-50 dark:bg-[#1C252C] shadow-2xl flex flex-col md:flex-row">
        <SidebarNav
          activeTab={activeTab}
          onTabChange={handleTabChange}
          savedTripsCount={savedTrips.length}
          selectedVehicle={selectedVehicle}
          efficiencyUnit={efficiencyUnit}
          onOpenCustomVehicleModal={() => setIsCustomModalOpen(true)}
        />

        <div className="flex-1 min-w-0 flex flex-col">
          <TopWorkspaceBar
            activeTab={activeTab}
            onTabChange={handleTabChange}
            savedTripsCount={savedTrips.length}
            vehicles={allVehicles}
            onSelectVehicleAndGo={(v, target = 'calculator') => {
              handleSelectVehicle(v);
              handleTabChange(target);
            }}
            onOpenCustomVehicleModal={() => setIsCustomModalOpen(true)}
            isDarkMode={isDarkMode}
            onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
          />

          <main className="flex-1 px-4 sm:px-7 py-5 sm:py-6">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0.85, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'home' && (
                <HomeView
                  vehicles={allVehicles}
                  selectedVehicle={selectedVehicle}
                  onSelectVehicle={handleSelectVehicle}
                  calculation={calculation}
                  currency={currency}
                  distanceUnit={distanceUnit}
                  efficiencyUnit={efficiencyUnit}
                  isRoundTrip={isRoundTrip}
                  onRoundTripChange={setIsRoundTrip}
                  vehicleCount={allVehicles.length}
                  savedTripsCount={savedTrips.length}
                  onNavigateTab={handleTabChange}
                  onLaunchCorridor={handleLaunchCorridor}
                  onOpenCustomVehicleModal={() => setIsCustomModalOpen(true)}
                />
              )}

        {activeTab === 'calculator' && (
          <CalculatorView
            vehicles={allVehicles}
            selectedVehicle={selectedVehicle}
            onSelectVehicle={handleSelectVehicle}
            onDeleteCustomVehicle={handleDeleteCustomVehicle}
            distance={distance}
            onDistanceChange={setDistance}
            distanceUnit={distanceUnit}
            onDistanceUnitChange={setDistanceUnit}
            efficiencyUnit={efficiencyUnit}
            onEfficiencyUnitChange={setEfficiencyUnit}
            currency={currency}
            onCurrencyChange={handleCurrencyChange}
            isRoundTrip={isRoundTrip}
            onRoundTripChange={setIsRoundTrip}
            drivingMode={drivingMode}
            onDrivingModeChange={setDrivingMode}
            customMileageKmPerUnit={customMileageKmPerUnit}
            onCustomMileageChange={setCustomMileageKmPerUnit}
            fuelPricePerUnit={fuelPricePerUnit}
            onFuelPriceChange={handleFuelPriceManualChange}
            selectedCity={selectedCity}
            onSelectCityPreset={handleSelectCityPreset}
            passengers={passengers}
            onPassengersChange={setPassengers}
            calculation={calculation}
            onSaveTrip={handleSaveTrip}
            onGoToCompare={() => {
              setCompareVehicleAId(selectedVehicle.id);
              handleTabChange('compare');
            }}
            mappedRoute={mappedRoute}
            onOpenRoutePlanner={() => handleTabChange('route')}
          />
        )}

        {activeTab === 'route' && (
          <RouteWeatherView
            useGoogleMaps={HAS_GOOGLE_MAPS_KEY}
            vehicles={allVehicles}
            selectedVehicle={selectedVehicle}
            onSelectVehicle={handleSelectVehicle}
            distanceUnit={distanceUnit}
            efficiencyUnit={efficiencyUnit}
            currency={currency}
            isRoundTrip={isRoundTrip}
            onRoundTripChange={setIsRoundTrip}
            drivingMode={drivingMode}
            customMileageKmPerUnit={customMileageKmPerUnit}
            fuelPricePerUnit={fuelPricePerUnit}
            passengers={passengers}
            mappedRoute={mappedRoute}
            corridorOverride={corridorOverride}
            onRouteComputed={handleRouteComputed}
            onGoToCalculator={() => handleTabChange('calculator')}
          />
        )}

        {activeTab === 'directory' && (
          <VehicleDirectoryView
            vehicles={allVehicles}
            selectedVehicleId={selectedVehicle.id}
            currency={currency}
            efficiencyUnit={efficiencyUnit}
            selectedCity={selectedCity}
            onSelectForCalculator={(v) => {
              handleSelectVehicle(v);
              handleTabChange('calculator');
            }}
            onDeleteCustomVehicle={handleDeleteCustomVehicle}
          />
        )}

        {activeTab === 'compare' && (
          <CompareView
            vehicles={allVehicles}
            vehicleAId={compareVehicleAId}
            vehicleBId={compareVehicleBId}
            onChangeVehicleA={setCompareVehicleAId}
            onChangeVehicleB={setCompareVehicleBId}
            distance={distance}
            onDistanceChange={setDistance}
            distanceUnit={distanceUnit}
            isRoundTrip={isRoundTrip}
            onRoundTripChange={setIsRoundTrip}
            drivingMode={drivingMode}
            efficiencyUnit={efficiencyUnit}
            currency={currency}
            selectedCity={selectedCity}
            passengers={passengers}
          />
        )}

        {activeTab === 'trips' && (
          <SavedTripsView
            trips={savedTrips}
            onLoadTrip={handleLoadTrip}
            onDeleteTrip={handleDeleteTrip}
            onGoToCalculator={() => handleTabChange('calculator')}
          />
        )}
            </motion.div>
          </main>

          <footer className="border-t border-slate-200/80 dark:border-white/8 bg-white/60 dark:bg-[#192128] px-4 sm:px-7 py-5 mt-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>© {new Date().getFullYear()} FuelLedger · Indian Road, EV &amp; Fuel Cost Planner</span>
              <div className="flex flex-wrap items-center gap-4">
                {(
                  [
                    { id: 'home', label: 'Overview' },
                    { id: 'route', label: 'Route & Map' },
                    { id: 'calculator', label: 'Calculator' },
                    { id: 'directory', label: 'Vehicles' },
                    { id: 'compare', label: 'Compare' },
                    {
                      id: 'trips',
                      label:
                        savedTrips.length > 0
                          ? `Saved (${savedTrips.length})`
                          : 'Saved Trips',
                    },
                  ] as const
                ).map((link) => (
                  <a
                    key={link.id}
                    href={`#${link.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      handleTabChange(link.id);
                    }}
                    className="hover:text-slate-900 dark:hover:text-white transition-colors"
                  >
                    {link.label}
                  </a>
                ))}
              </div>
            </div>
          </footer>
        </div>
      </div>

      <CustomVehicleModal
        isOpen={isCustomModalOpen}
        onClose={() => setIsCustomModalOpen(false)}
        onSaveVehicle={handleSaveCustomVehicle}
      />
    </div>
  );

  if (HAS_GOOGLE_MAPS_KEY) {
    return (
      <MotionConfig reducedMotion="user">
        <APIProvider apiKey={MAPS_API_KEY} region="IN" language="en">
          {appShell}
        </APIProvider>
      </MotionConfig>
    );
  }

  return <MotionConfig reducedMotion="user">{appShell}</MotionConfig>;
}
