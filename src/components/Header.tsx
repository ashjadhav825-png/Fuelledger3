import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Bookmark,
  Calculator,
  Car,
  Fuel,
  GitCompare,
  Home,
  Menu,
  Moon,
  Navigation,
  Plus,
  Search,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { EfficiencyUnit, Vehicle } from '../types/vehicle';
import { convertKmplToDisplay, getMileageLabel } from '../utils/fuelCalculations';

export type ActiveTab =
  | 'home'
  | 'route'
  | 'calculator'
  | 'directory'
  | 'compare'
  | 'trips';

const TAB_TITLES: Record<ActiveTab, string> = {
  home: 'Overview',
  route: 'Route & Map',
  calculator: 'Fuel Calculator',
  directory: 'Vehicle Directory',
  compare: 'Compare Vehicles',
  trips: 'Saved Trips',
};

interface SidebarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  savedTripsCount: number;
  selectedVehicle: Vehicle;
  efficiencyUnit: EfficiencyUnit;
  onOpenCustomVehicleModal: () => void;
}

export const SidebarNav: React.FC<SidebarProps> = ({
  activeTab,
  onTabChange,
  savedTripsCount,
  selectedVehicle,
  efficiencyUnit,
  onOpenCustomVehicleModal,
}) => {
  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'route', label: 'Route & Map', icon: Navigation },
    { id: 'calculator', label: 'Calculator', icon: Calculator },
    { id: 'directory', label: 'Vehicles', icon: Car },
    { id: 'compare', label: 'Compare', icon: GitCompare },
    {
      id: 'trips',
      label: 'Saved Trips',
      icon: Bookmark,
      badge: savedTripsCount > 0 ? savedTripsCount : undefined,
    },
  ];

  const avgDisplay = convertKmplToDisplay(
    selectedVehicle.combinedMileage,
    selectedVehicle.fuelType,
    efficiencyUnit
  ).toFixed(1);
  const mileageUnit = getMileageLabel(selectedVehicle.fuelType, efficiencyUnit);
  const isEv = selectedVehicle.fuelType === 'Electric';

  return (
    <aside
      aria-label="Workspace sidebar"
      className="hidden md:flex md:w-60 shrink-0 flex-col justify-between bg-white dark:bg-[#22313F] border-r border-slate-200 dark:border-white/8 p-5 select-none"
    >
      <div className="space-y-8">
        {/* Brand Emblem + Wordmark */}
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            onTabChange('home');
          }}
          className="flex flex-col items-center gap-2 py-2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-xl"
        >
          <svg
            width="42"
            height="36"
            viewBox="0 0 42 36"
            fill="none"
            aria-hidden="true"
            className="transition-transform duration-200 group-hover:scale-105"
          >
            <path
              d="M27.5 16.5C27.5 22.8513 22.3513 28 16 28C9.64873 28 4.5 22.8513 4.5 16.5C4.5 10.1487 9.64873 5 16 5C19.5 5 22.6 6.5 24.7 9"
              stroke="#6EE7B7"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <path
              d="M11 16.5L16.2 21.5L29.5 7.5"
              stroke="#F43F5E"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-sm font-bold tracking-[0.18em] uppercase text-slate-900 dark:text-slate-100">
            FuelLedger
          </span>
        </a>

        {/* Primary Vertical Navigation */}
        <nav aria-label="Primary navigation" className="space-y-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative w-full flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm rounded-xl transition-colors text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/6 hover:text-slate-900 dark:hover:text-white font-medium'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute inset-0 bg-slate-200/80 dark:bg-slate-100 rounded-xl shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10 flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive
                        ? 'text-slate-900'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="relative z-10 inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold bg-rose-500 text-white font-mono-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Active Vehicle & Custom Vehicle CTA */}
      <div className="pt-6 space-y-3 border-t border-slate-200 dark:border-white/8">
        <button
          type="button"
          onClick={() => onTabChange('calculator')}
          className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-slate-100 dark:bg-[#1B2733] hover:bg-slate-200/80 dark:hover:bg-[#17212B] transition-colors text-left"
        >
          <div
            className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
              isEv
                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
            }`}
          >
            {isEv ? (
              <Zap className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Fuel className="w-4 h-4" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
              {selectedVehicle.make} {selectedVehicle.model}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-nums truncate">
              {avgDisplay} {mileageUnit} · {selectedVehicle.fuelType}
            </div>
          </div>
        </button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={onOpenCustomVehicleModal}
          className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-3 text-xs font-semibold rounded-xl border border-slate-300 dark:border-white/12 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/8 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Vehicle</span>
        </motion.button>
      </div>
    </aside>
  );
};

interface TopWorkspaceBarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  savedTripsCount: number;
  vehicles: Vehicle[];
  onSelectVehicleAndGo: (vehicle: Vehicle, targetTab?: ActiveTab) => void;
  onOpenCustomVehicleModal: () => void;
  isDarkMode: boolean;
  onToggleDarkMode: () => void;
}

export const TopWorkspaceBar: React.FC<TopWorkspaceBarProps> = ({
  activeTab,
  onTabChange,
  savedTripsCount,
  vehicles,
  onSelectVehicleAndGo,
  onOpenCustomVehicleModal,
  isDarkMode,
  onToggleDarkMode,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const quickMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return [];
    return vehicles
      .filter((v) =>
        `${v.make} ${v.model} ${v.category} ${v.fuelType}`
          .toLowerCase()
          .includes(q)
      )
      .slice(0, 6);
  }, [vehicles, searchTerm]);

  const navItems: Array<{ id: ActiveTab; label: string }> = [
    { id: 'home', label: 'Home' },
    { id: 'route', label: 'Route & Map' },
    { id: 'calculator', label: 'Calculator' },
    { id: 'directory', label: 'Vehicles' },
    { id: 'compare', label: 'Compare' },
    {
      id: 'trips',
      label: savedTripsCount > 0 ? `Saved (${savedTripsCount})` : 'Saved Trips',
    },
  ];

  return (
    <header className="px-4 sm:px-7 pt-4 pb-3 border-b border-slate-200/80 dark:border-white/6 bg-white/75 dark:bg-[#1C252C]/90 backdrop-blur-md sticky top-0 z-30">
      <div className="flex items-center justify-between gap-3 sm:gap-6">
        {/* Left: Mobile Brand + Active View Title */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8"
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" aria-hidden="true" />
            ) : (
              <Menu className="w-5 h-5" aria-hidden="true" />
            )}
          </button>

          <h1 className="font-display text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {TAB_TITLES[activeTab]}
          </h1>
        </div>

        {/* Center: Search Pill */}
        <div className="relative flex-1 max-w-md hidden sm:block">
          <label htmlFor="workspace-quick-search" className="sr-only">
            Search vehicles
          </label>
          <Search
            className="w-4 h-4 text-slate-400 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="workspace-quick-search"
            type="text"
            value={searchTerm}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setTimeout(() => setSearchFocused(false), 160)}
            onChange={(e) => setSearchTerm(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && quickMatches.length > 0) {
                onSelectVehicleAndGo(quickMatches[0], 'calculator');
                setSearchTerm('');
                setSearchFocused(false);
              }
            }}
            placeholder="Search vehicles (e.g. Swift, Nexon EV, Classic 350)..."
            className="w-full h-9 pl-10 pr-4 text-xs sm:text-sm rounded-xl bg-slate-100 dark:bg-[#243038] border border-slate-200 dark:border-white/8 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/70"
          />

          {searchFocused && quickMatches.length > 0 && (
            <div className="absolute left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-[#243038] border border-slate-200 dark:border-white/12 shadow-xl overflow-hidden z-50 divide-y divide-slate-100 dark:divide-white/8">
              {quickMatches.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    onSelectVehicleAndGo(v, 'calculator');
                    setSearchTerm('');
                    setSearchFocused(false);
                  }}
                  className="w-full px-3.5 py-2 text-left flex items-center justify-between gap-3 hover:bg-slate-100 dark:hover:bg-white/8 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      {v.make} {v.model}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {v.category} · {v.fuelType}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-nums font-semibold text-emerald-600 dark:text-emerald-300 shrink-0">
                    {v.combinedMileage} {v.fuelType === 'Electric' ? 'km/kWh' : v.fuelType === 'CNG' ? 'km/kg' : 'km/L'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Quick Action + Pill Theme Toggle Switch */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCustomVehicleModal}
            aria-label="Add Custom Vehicle"
            title="Add Custom Vehicle"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-[#243038] hover:bg-slate-200 dark:hover:bg-[#2D3B45] border border-slate-200 dark:border-white/10 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden lg:inline">Add Vehicle</span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={isDarkMode}
            data-testid="theme-toggle-switch"
            aria-label={isDarkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            onClick={onToggleDarkMode}
            className={`relative inline-flex items-center w-14 h-7 rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              isDarkMode
                ? 'bg-slate-100 text-slate-900'
                : 'bg-slate-800 text-white'
            }`}
          >
            <span
              className={`inline-flex items-center justify-center w-5 h-5 rounded-full transition-transform duration-200 ${
                isDarkMode
                  ? 'translate-x-7 bg-slate-900 text-amber-300'
                  : 'translate-x-0 bg-white text-slate-900'
              }`}
            >
              {isDarkMode ? (
                <Moon className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Sun className="w-3 h-3" aria-hidden="true" />
              )}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Compact Navigation Row */}
      <nav
        aria-label="Mobile navigation"
        className={`${
          mobileMenuOpen ? 'flex' : 'flex md:hidden'
        } md:hidden items-center gap-1.5 pt-3 overflow-x-auto`}
      >
        {navItems.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onTabChange(item.id);
                setMobileMenuOpen(false);
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 font-semibold'
                  : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#243038]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
