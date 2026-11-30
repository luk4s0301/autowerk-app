import React, { useMemo, useState } from 'react';
import {
  Car,
  CircleDot,
  Disc3,
  Gauge,
  Globe,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Smartphone,
  Sun,
  Wrench,
  X,
} from 'lucide-react';
import type { AlertSeverity, Vehicle, VehicleOverview } from '@shared/types';
import { formatKm } from '../utils/format';
import { LicensePlate } from './LicensePlate';

export type TabId =
  | 'dashboard'
  | 'vehicle'
  | 'service'
  | 'brakes'
  | 'tires'
  | 'tuv'
  | 'insurance'
  | 'research'
  | 'mobileapp'
  | 'homeassistant';

export interface LayoutProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  vehicles: Vehicle[];
  overviews: VehicleOverview[];
  selectedVehicleId: string | null;
  onSelectVehicle: (id: string) => void;
  onAddVehicle: () => void;
  onUpdateMileage: () => void;
  activeResearchRunning: boolean;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  children: React.ReactNode;
}

interface NavItem {
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Übersicht', icon: LayoutDashboard },
  { id: 'vehicle', label: 'Fahrzeugdaten', icon: Car },
  { id: 'service', label: 'Service & Wartung', icon: Wrench },
  { id: 'brakes', label: 'Bremsen', icon: Disc3 },
  { id: 'tires', label: 'Reifen & Räder', icon: CircleDot },
  { id: 'tuv', label: 'TÜV / HU & AU', icon: ShieldCheck },
  { id: 'insurance', label: 'Versicherung', icon: Shield },
  { id: 'research', label: 'Online-Recherche', icon: Globe },
  { id: 'mobileapp', label: 'Handy-App (iOS & Android)', icon: Smartphone },
  { id: 'homeassistant', label: 'Home Assistant & Setup', icon: Home },
];

const MOBILE_BOTTOM_TABS: NavItem[] = [
  { id: 'dashboard', label: 'Cockpit', icon: LayoutDashboard },
  { id: 'service', label: 'Service & PDF', icon: Wrench },
  { id: 'insurance', label: 'Versicherung', icon: Shield },
  { id: 'tuv', label: 'TÜV', icon: ShieldCheck },
  { id: 'mobileapp', label: 'Handy', icon: Smartphone },
];

function healthDotClass(severity: AlertSeverity | undefined): string {
  switch (severity) {
    case 'urgent':
      return 'bg-red-500 ring-red-500/25';
    case 'warning':
      return 'bg-amber-500 ring-amber-500/25';
    case 'info':
      return 'bg-sky-500 ring-sky-500/25';
    case 'ok':
    default:
      return 'bg-emerald-500 ring-emerald-500/25';
  }
}

function vehicleDisplayName(v: Vehicle): string {
  if (v.nickname && v.nickname.trim()) return v.nickname.trim();
  return `${v.make} ${v.model}`.trim();
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onTabChange,
  vehicles,
  overviews,
  selectedVehicleId,
  onSelectVehicle,
  onAddVehicle,
  onUpdateMileage,
  activeResearchRunning,
  darkMode,
  onToggleDarkMode,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const overviewByVehicleId = useMemo(() => {
    const map = new Map<string, VehicleOverview>();
    for (const ov of overviews) {
      map.set(ov.vehicle.id, ov);
    }
    return map;
  }, [overviews]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  const selectedOverview = selectedVehicle
    ? overviewByVehicleId.get(selectedVehicle.id) ?? null
    : null;

  const navBadges = useMemo(() => {
    const badges: Partial<Record<TabId, { count?: number; severity: AlertSeverity }>> = {};
    if (!selectedOverview) return badges;

    const importantAlerts = selectedOverview.alerts.filter(
      (a) => a.severity === 'urgent' || a.severity === 'warning'
    );
    if (importantAlerts.length > 0) {
      const hasUrgent = importantAlerts.some((a) => a.severity === 'urgent');
      badges.dashboard = {
        count: importantAlerts.length,
        severity: hasUrgent ? 'urgent' : 'warning',
      };
    }

    const dueIntervals = selectedOverview.intervals.filter(
      (i) => !i.notApplicable && (i.severity === 'urgent' || i.severity === 'warning')
    );
    if (dueIntervals.length > 0) {
      badges.service = {
        count: dueIntervals.length,
        severity: dueIntervals.some((i) => i.severity === 'urgent') ? 'urgent' : 'warning',
      };
    }

    const brakeSeverities: AlertSeverity[] = [
      selectedOverview.brakes.front.padsSeverity,
      selectedOverview.brakes.front.discsSeverity,
      selectedOverview.brakes.rear.padsSeverity,
      selectedOverview.brakes.rear.discsSeverity,
      ...(selectedOverview.brakes.fluidStatus ? [selectedOverview.brakes.fluidStatus.severity] : []),
    ];
    if (brakeSeverities.includes('urgent')) {
      badges.brakes = { severity: 'urgent' };
    } else if (brakeSeverities.includes('warning')) {
      badges.brakes = { severity: 'warning' };
    }

    const tireAlert = selectedOverview.tireAnalyses.some((t) => t.severity === 'urgent')
      ? 'urgent'
      : selectedOverview.tireAnalyses.some((t) => t.severity === 'warning')
        ? 'warning'
        : null;
    if (tireAlert) {
      badges.tires = { severity: tireAlert };
    }

    if (selectedOverview.tuvStatus.severity === 'urgent' || selectedOverview.tuvStatus.severity === 'warning') {
      badges.tuv = { severity: selectedOverview.tuvStatus.severity };
    }

    if (
      selectedOverview.insuranceStatus.kmSeverity === 'urgent' ||
      selectedOverview.insuranceStatus.kmSeverity === 'warning'
    ) {
      badges.insurance = { severity: selectedOverview.insuranceStatus.kmSeverity };
    }

    return badges;
  }, [selectedOverview]);

  const handleNavClick = (tab: TabId) => {
    onTabChange(tab);
    setMobileMenuOpen(false);
  };

  const handleVehicleClick = (id: string) => {
    onSelectVehicle(id);
    setMobileMenuOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900">
      {/* Brand header */}
      <div className="flex items-center justify-between border-b border-slate-200/80 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-sm">
            <Car className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
              Autowerk
            </div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Fahrzeug-Assistent
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
          aria-label="Menü schließen"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Vehicle Switcher */}
      <div className="border-b border-slate-200/80 px-4 py-4 dark:border-slate-800">
        <div className="mb-2.5 flex items-center justify-between px-1">
          <span className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
            Fahrzeuge ({vehicles.length})
          </span>
        </div>

        <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
          {vehicles.map((vehicle) => {
            const ov = overviewByVehicleId.get(vehicle.id);
            const isSelected = vehicle.id === selectedVehicleId;
            const subtitle = vehicle.nickname ? `${vehicle.make} ${vehicle.model}` : vehicle.variant;

            return (
              <button
                key={vehicle.id}
                type="button"
                onClick={() => handleVehicleClick(vehicle.id)}
                className={`group flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-blue-600/40 bg-blue-50/80 shadow-2xs dark:border-blue-500/40 dark:bg-blue-950/40'
                    : 'border-transparent bg-slate-50/70 hover:border-slate-200 hover:bg-slate-100/80 dark:bg-slate-800/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div
                      className={`truncate text-sm font-semibold ${
                        isSelected
                          ? 'text-blue-900 dark:text-blue-200'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {vehicleDisplayName(vehicle)}
                    </div>
                    {subtitle ? (
                      <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {subtitle}
                      </div>
                    ) : null}
                  </div>
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${healthDotClass(
                      ov?.overallSeverity
                    )}`}
                    title={
                      ov
                        ? `Zustand: ${ov.healthScore} %`
                        : 'Status wird geladen'
                    }
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  {vehicle.licensePlate ? (
                    <LicensePlate plate={vehicle.licensePlate} size="sm" />
                  ) : (
                    <span className="text-[11px] text-slate-400 dark:text-slate-500">
                      Kein Kennzeichen
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-slate-500 tabular-nums dark:text-slate-400">
                    {formatKm(vehicle.currentMileageKm)}
                  </span>
                </div>
              </button>
            );
          })}

          {vehicles.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-3 py-3 text-center text-xs text-slate-500 dark:border-slate-700 dark:text-slate-400">
              Noch kein Fahrzeug angelegt
            </div>
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileMenuOpen(false);
            onAddVehicle();
          }}
          className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-blue-600 hover:bg-blue-50/50 hover:text-blue-700 dark:border-slate-700 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:bg-blue-950/30 dark:hover:text-blue-300"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Neues Fahrzeug</span>
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Hauptnavigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badge = navBadges[item.id];
          const isResearchRunning = item.id === 'research' && activeResearchRunning;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-700 text-white shadow-xs'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
              }`}
            >
              <span className="flex min-w-0 items-center gap-3">
                <Icon
                  className={`h-4.5 w-4.5 shrink-0 ${
                    active ? 'text-white' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>

              <span className="flex shrink-0 items-center gap-1.5">
                {isResearchRunning ? (
                  <span
                    className="relative flex h-2.5 w-2.5"
                    title="Online-Recherche läuft..."
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-sky-400 opacity-80" />
                    <span
                      className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                        active ? 'bg-white' : 'bg-blue-600 dark:bg-sky-400'
                      }`}
                    />
                  </span>
                ) : null}

                {badge && badge.count != null ? (
                  <span
                    className={`inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : badge.severity === 'urgent'
                          ? 'bg-red-100 text-red-700 dark:bg-red-950/80 dark:text-red-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300'
                    }`}
                  >
                    {badge.count}
                  </span>
                ) : badge ? (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      active
                        ? 'bg-white'
                        : badge.severity === 'urgent'
                          ? 'bg-red-500'
                          : 'bg-amber-500'
                    }`}
                  />
                ) : null}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Footer note */}
      <div className="border-t border-slate-200/80 px-5 py-3 text-[11px] text-slate-400 dark:border-slate-800 dark:text-slate-500">
        Lokal gespeichert · Datenschutzfreundlich
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block lg:w-72 lg:border-r lg:border-slate-200/80 lg:dark:border-slate-800">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 flex w-76 max-w-[85vw] flex-col border-r border-slate-200 shadow-2xl dark:border-slate-800">
            {sidebarContent}
          </div>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="flex min-h-screen flex-col lg:pl-72">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 pt-[env(safe-area-inset-top)] backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/85">
          <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 lg:hidden dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Menü öffnen"
              >
                <Menu className="h-5 w-5" />
              </button>

              {selectedVehicle ? (
                <div className="flex min-w-0 items-center gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h1 className="truncate text-base font-bold text-slate-900 dark:text-white">
                        {vehicleDisplayName(selectedVehicle)}
                      </h1>
                      {selectedVehicle.isDemo ? (
                        <span className="hidden rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-sky-700 uppercase sm:inline-block dark:bg-sky-950/80 dark:text-sky-300">
                          Demo
                        </span>
                      ) : null}
                    </div>
                    <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                      {selectedVehicle.make} {selectedVehicle.model}
                      {selectedVehicle.variant ? ` · ${selectedVehicle.variant}` : ''}
                    </p>
                  </div>
                  <div className="hidden sm:block">
                    <LicensePlate plate={selectedVehicle.licensePlate} size="sm" />
                  </div>
                </div>
              ) : (
                <div className="text-base font-bold text-slate-900 dark:text-white">
                  Autowerk
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {selectedVehicle ? (
                <button
                  type="button"
                  onClick={onUpdateMileage}
                  className="group inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-semibold text-slate-800 transition-colors hover:border-blue-600/40 hover:bg-blue-50/70 hover:text-blue-800 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"
                  title="Kilometerstand aktualisieren"
                >
                  <Gauge className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span className="tabular-nums">
                    {formatKm(selectedVehicle.currentMileageKm)}
                  </span>
                  <Pencil className="h-3.5 w-3.5 text-slate-400 transition-colors group-hover:text-blue-700 dark:group-hover:text-blue-300" />
                </button>
              ) : null}

              <button
                type="button"
                onClick={onToggleDarkMode}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
                aria-label={darkMode ? 'Hellen Modus aktivieren' : 'Dunklen Modus aktivieren'}
                title={darkMode ? 'Heller Modus' : 'Dunkler Modus'}
              >
                {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>
            </div>
          </div>
        </header>

        {/* Main Page Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-8">
          {children}
        </main>
      </div>

      {/* Native-feeling Mobile Bottom Tab Bar (iPhone & Samsung Galaxy) */}
      <nav
        aria-label="Mobile Schnellnavigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200/90 bg-white/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/95 dark:shadow-[0_-4px_20px_rgba(0,0,0,0.35)]"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 pt-1.5 pb-1">
          {MOBILE_BOTTOM_TABS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            const badge = navBadges[item.id];

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`group relative flex min-h-[52px] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 transition-colors ${
                  active
                    ? 'text-blue-700 dark:text-blue-400'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                <span
                  className={`relative flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                    active
                      ? 'bg-blue-100/90 dark:bg-blue-950/80'
                      : 'group-active:bg-slate-100 dark:group-active:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" />
                  {badge ? (
                    <span
                      className={`absolute top-0.5 right-2 h-2 w-2 rounded-full ring-2 ring-white dark:ring-slate-900 ${
                        badge.severity === 'urgent' ? 'bg-red-500' : 'bg-amber-500'
                      }`}
                    />
                  ) : null}
                </span>
                <span
                  className={`max-w-full truncate text-[10px] leading-tight ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
