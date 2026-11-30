import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import type { Vehicle, VehicleOverview } from '@shared/types';
import { api, type VehicleDetailsResponse } from './api/client';
import { Layout, type TabId } from './components/Layout';
import { QuickOdometerModal } from './components/QuickOdometerModal';
import { VehicleModal } from './components/VehicleModal';
import { BrakesPage } from './pages/BrakesPage';
import { DashboardPage } from './pages/DashboardPage';
import { HomeAssistantPage } from './pages/HomeAssistantPage';
import { InsurancePage } from './pages/InsurancePage';
import { MobileAppPage } from './pages/MobileAppPage';
import { ResearchPage } from './pages/ResearchPage';
import { ServicePage } from './pages/ServicePage';
import { TiresPage } from './pages/TiresPage';
import { TuvPage } from './pages/TuvPage';
import { VehicleDetailPage } from './pages/VehicleDetailPage';

const STORAGE_VEHICLE_KEY = 'autowerk.selectedVehicleId';
const STORAGE_DARK_MODE_KEY = 'autowerk.darkMode';

const VALID_TABS: ReadonlySet<TabId> = new Set<TabId>([
  'dashboard',
  'vehicle',
  'service',
  'brakes',
  'tires',
  'tuv',
  'insurance',
  'research',
  'mobileapp',
  'homeassistant',
]);

function getInitialTab(): TabId {
  try {
    const tabParam = new URLSearchParams(window.location.search).get('tab');
    if (tabParam && VALID_TABS.has(tabParam as TabId)) {
      return tabParam as TabId;
    }
  } catch {
    // ignore URL parse errors
  }
  return 'dashboard';
}

interface ToastState {
  id: number;
  type: 'success' | 'error' | 'info';
  message: string;
}

function getInitialDarkMode(): boolean {
  try {
    const stored = localStorage.getItem(STORAGE_DARK_MODE_KEY);
    if (stored === 'true') return true;
    if (stored === 'false') return false;
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

function getStoredVehicleId(): string | null {
  try {
    return localStorage.getItem(STORAGE_VEHICLE_KEY);
  } catch {
    return null;
  }
}

export function App() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [overviews, setOverviews] = useState<VehicleOverview[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(() =>
    getStoredVehicleId()
  );
  const [details, setDetails] = useState<VehicleDetailsResponse | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>(() => getInitialTab());

  const [darkMode, setDarkMode] = useState<boolean>(() => getInitialDarkMode());

  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [odometerModalOpen, setOdometerModalOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [seedingDemo, setSeedingDemo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const selectedIdRef = useRef<string | null>(selectedVehicleId);
  selectedIdRef.current = selectedVehicleId;

  const showToast = useCallback(
    (message: string, type: ToastState['type'] = 'info') => {
      if (toastTimerRef.current != null) {
        window.clearTimeout(toastTimerRef.current);
      }
      setToast({ id: Date.now(), type, message });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4200);
    },
    []
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current != null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Dark mode synchronisation
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(STORAGE_DARK_MODE_KEY, String(darkMode));
    } catch {
      // ignore
    }
  }, [darkMode]);

  // Persist selectedVehicleId
  useEffect(() => {
    try {
      if (selectedVehicleId) {
        localStorage.setItem(STORAGE_VEHICLE_KEY, selectedVehicleId);
      } else {
        localStorage.removeItem(STORAGE_VEHICLE_KEY);
      }
    } catch {
      // ignore
    }
  }, [selectedVehicleId]);

  const loadVehicleDetails = useCallback(async (vehicleId: string, silent = false) => {
    if (!silent) setDetailsLoading(true);
    try {
      const res = await api.getVehicleDetails(vehicleId);
      // Nur anwenden, wenn der Benutzer nicht inzwischen gewechselt hat
      if (selectedIdRef.current === vehicleId || selectedIdRef.current === null) {
        setDetails(res);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Fahrzeugdetails konnten nicht geladen werden.'
      );
    } finally {
      if (!silent) setDetailsLoading(false);
    }
  }, []);

  const refreshAll = useCallback(
    async (preferredId?: string | null, silent = false) => {
      if (!silent) setError(null);
      try {
        const listRes = await api.listVehicles();
        setVehicles(listRes.vehicles);
        setOverviews(listRes.overviews);

        const candidateId = preferredId ?? selectedIdRef.current;
        const matched =
          candidateId && listRes.vehicles.some((v) => v.id === candidateId)
            ? candidateId
            : listRes.vehicles[0]?.id ?? null;

        setSelectedVehicleId(matched);
        selectedIdRef.current = matched;

        if (matched) {
          const detailRes = await api.getVehicleDetails(matched);
          setDetails(detailRes);
        } else {
          setDetails(null);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Verbindung zum lokalen Autowerk-Server fehlgeschlagen.'
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  // Initial load
  useEffect(() => {
    void refreshAll(getStoredVehicleId());
  }, [refreshAll]);

  // Research polling while latest job is queued or running
  const latestResearchStatus = details?.overview.latestResearch?.status ?? null;
  const activeResearchRunning =
    latestResearchStatus === 'queued' || latestResearchStatus === 'running';

  useEffect(() => {
    if (!selectedVehicleId || !activeResearchRunning) return;

    let cancelled = false;
    const pollId = window.setInterval(async () => {
      try {
        const res = await api.getVehicleResearch(selectedVehicleId);
        if (cancelled || selectedIdRef.current !== selectedVehicleId) return;

        setDetails((prev) => {
          if (!prev || prev.overview.vehicle.id !== selectedVehicleId) return prev;
          return {
            ...prev,
            overview: {
              ...prev.overview,
              latestResearch: res.latest,
            },
            researchJobs: res.jobs,
          };
        });

        if (res.latest?.status === 'completed') {
          window.clearInterval(pollId);
          await refreshAll(selectedVehicleId, true);
          if (!cancelled) {
            showToast('Online-Recherche abgeschlossen und Daten aktualisiert.', 'success');
          }
        } else if (res.latest?.status === 'failed') {
          window.clearInterval(pollId);
          await refreshAll(selectedVehicleId, true);
          if (!cancelled) {
            showToast(
              res.latest.errorMessage || 'Online-Recherche wurde mit einem Fehler beendet.',
              'error'
            );
          }
        }
      } catch {
        // transient polling error — retry next tick
      }
    }, 2000);

    return () => {
      cancelled = true;
      window.clearInterval(pollId);
    };
  }, [selectedVehicleId, activeResearchRunning, refreshAll, showToast]);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) ?? null,
    [vehicles, selectedVehicleId]
  );

  const handleSelectVehicle = useCallback(
    (id: string) => {
      if (id === selectedVehicleId) return;
      setSelectedVehicleId(id);
      selectedIdRef.current = id;
      void loadVehicleDetails(id);
    },
    [selectedVehicleId, loadVehicleDetails]
  );

  const handleOpenAddVehicle = useCallback(() => {
    setEditingVehicle(null);
    setVehicleModalOpen(true);
  }, []);

  const handleEditVehicle = useCallback(() => {
    if (!selectedVehicle) return;
    setEditingVehicle(selectedVehicle);
    setVehicleModalOpen(true);
  }, [selectedVehicle]);

  const handleVehicleSaved = useCallback(
    async (savedVehicle: Vehicle) => {
      const wasEditing = Boolean(editingVehicle);
      setVehicleModalOpen(false);
      setEditingVehicle(null);
      await refreshAll(savedVehicle.id, true);
      showToast(
        wasEditing
          ? `Fahrzeug „${savedVehicle.nickname || `${savedVehicle.make} ${savedVehicle.model}`}“ aktualisiert.`
          : `Fahrzeug „${savedVehicle.nickname || `${savedVehicle.make} ${savedVehicle.model}`}“ angelegt.`,
        'success'
      );
    },
    [editingVehicle, refreshAll, showToast]
  );

  const handleOdometerSaved = useCallback(async () => {
    setOdometerModalOpen(false);
    await refreshAll(selectedIdRef.current, true);
    showToast('Kilometerstand aktualisiert.', 'success');
  }, [refreshAll, showToast]);

  const handleStartResearch = useCallback(async () => {
    const id = selectedIdRef.current;
    if (!id) return;
    try {
      const { job } = await api.startResearch(id);
      setDetails((prev) => {
        if (!prev || prev.overview.vehicle.id !== id) return prev;
        const existingWithout = prev.researchJobs.filter((j) => j.id !== job.id);
        return {
          ...prev,
          overview: {
            ...prev.overview,
            latestResearch: job,
          },
          researchJobs: [job, ...existingWithout],
        };
      });
      showToast('Online-Recherche im Hintergrund gestartet…', 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Online-Recherche konnte nicht gestartet werden.',
        'error'
      );
    }
  }, [showToast]);

  const handleDeleteVehicle = useCallback(async () => {
    const id = selectedIdRef.current;
    if (!id) return;
    const name = selectedVehicle
      ? selectedVehicle.nickname || `${selectedVehicle.make} ${selectedVehicle.model}`
      : 'Fahrzeug';
    try {
      await api.deleteVehicle(id);
      setActiveTab('dashboard');
      await refreshAll(null, true);
      showToast(`„${name}“ wurde gelöscht.`, 'info');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Fahrzeug konnte nicht gelöscht werden.',
        'error'
      );
    }
  }, [selectedVehicle, refreshAll, showToast]);

  const handleSeedDemo = useCallback(async () => {
    setSeedingDemo(true);
    setError(null);
    try {
      const res = await api.seedDemo();
      await refreshAll(res.vehicle.id, true);
      setActiveTab('dashboard');
      showToast('Beispiel-Fahrzeug (VW Golf VII) geladen.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Beispiel-Auto konnte nicht geladen werden.',
        'error'
      );
    } finally {
      setSeedingDemo(false);
    }
  }, [refreshAll, showToast]);

  const handleRefresh = useCallback(() => {
    void refreshAll(selectedIdRef.current, true);
  }, [refreshAll]);

  const renderMainContent = () => {
    if (loading) {
      return (
        <div className="flex min-h-[55vh] flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
          <Loader2 className="h-8 w-8 animate-spin text-blue-700 dark:text-blue-400" />
          <p className="text-sm font-medium">Autowerk wird geladen…</p>
        </div>
      );
    }

    if (error && vehicles.length === 0) {
      return (
        <div className="mx-auto mt-10 max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs dark:border-red-900/70 dark:bg-slate-900">
          <AlertTriangle className="mx-auto h-10 w-10 text-red-500" />
          <h2 className="mt-3 text-lg font-bold text-slate-900 dark:text-white">
            Server nicht erreichbar
          </h2>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void refreshAll(selectedVehicleId);
            }}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
          >
            <RefreshCw className="h-4 w-4" />
            Erneut versuchen
          </button>
        </div>
      );
    }

    // Handy-App (iOS & Android QR-Code / Anleitung) immer erreichbar – auch bei 0 Fahrzeugen
    if (activeTab === 'mobileapp') {
      return <MobileAppPage details={details} onNavigate={setActiveTab} />;
    }

    // Home Assistant / Einstellungen / Backup immer erreichbar (auch bei 0 Fahrzeugen z. B. für Backup-Restore!)
    if (activeTab === 'homeassistant') {
      return (
        <HomeAssistantPage
          details={details}
          vehicles={vehicles}
          onRefresh={handleRefresh}
        />
      );
    }

    // Empty state when user has no vehicles
    if (vehicles.length === 0) {
      return (
        <div className="mx-auto mt-6 max-w-2xl rounded-3xl border border-slate-200/80 bg-white p-8 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300">
            <Car className="h-8 w-8" />
          </div>
          <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Willkommen bei Autowerk!
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            Dein lokaler, werbefreier Fahrzeug- und Wartungsassistent. Behalte Ölwechsel,
            Inspektionen, Bremsenverschleiß, Reifenalter (DOT) und TÜV/HU-Plakette im Blick – alles
            bleibt privat auf deinem Rechner.
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={handleOpenAddVehicle}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 sm:w-auto"
            >
              <Plus className="h-4 w-4" />
              Erstes Auto anlegen
            </button>
            <button
              type="button"
              disabled={seedingDemo}
              onClick={() => void handleSeedDemo()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:w-auto"
            >
              {seedingDemo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              )}
              Beispiel-Auto laden (VW Golf VII)
            </button>
          </div>
        </div>
      );
    }

    if (detailsLoading && !details) {
      return (
        <div className="flex min-h-[45vh] items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-blue-700 dark:text-blue-400" />
          Fahrzeugdaten werden geladen…
        </div>
      );
    }

    if (!details) {
      return null;
    }

    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardPage
            details={details}
            onNavigate={setActiveTab}
            onOpenOdometer={() => setOdometerModalOpen(true)}
            onStartResearch={() => void handleStartResearch()}
            onEditVehicle={handleEditVehicle}
            onRefresh={handleRefresh}
          />
        );
      case 'vehicle':
        return (
          <VehicleDetailPage
            details={details}
            onEditVehicle={handleEditVehicle}
            onOpenOdometer={() => setOdometerModalOpen(true)}
            onDeleteVehicle={() => void handleDeleteVehicle()}
            onStartResearch={() => void handleStartResearch()}
            onRefresh={handleRefresh}
          />
        );
      case 'service':
        return <ServicePage details={details} onRefresh={handleRefresh} />;
      case 'brakes':
        return <BrakesPage details={details} onRefresh={handleRefresh} />;
      case 'tires':
        return <TiresPage details={details} onRefresh={handleRefresh} />;
      case 'tuv':
        return <TuvPage details={details} onRefresh={handleRefresh} />;
      case 'insurance':
        return <InsurancePage details={details} onRefresh={handleRefresh} />;
      case 'research':
        return (
          <ResearchPage
            details={details}
            onRefresh={handleRefresh}
            onStartResearch={() => void handleStartResearch()}
          />
        );
      default:
        return null;
    }
  };

  return (
    <>
      <Layout
        activeTab={activeTab}
        onTabChange={setActiveTab}
        vehicles={vehicles}
        overviews={overviews}
        selectedVehicleId={selectedVehicleId}
        onSelectVehicle={handleSelectVehicle}
        onAddVehicle={handleOpenAddVehicle}
        onUpdateMileage={() => {
          if (selectedVehicle) setOdometerModalOpen(true);
        }}
        activeResearchRunning={activeResearchRunning}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
      >
        {error && vehicles.length > 0 && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded-lg p-1 hover:bg-red-100 dark:hover:bg-red-900/50"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {renderMainContent()}
      </Layout>

      <VehicleModal
        open={vehicleModalOpen}
        initialVehicle={editingVehicle}
        onClose={() => {
          setVehicleModalOpen(false);
          setEditingVehicle(null);
        }}
        onSaved={(saved) => void handleVehicleSaved(saved)}
      />

      <QuickOdometerModal
        open={odometerModalOpen}
        vehicle={selectedVehicle}
        onClose={() => setOdometerModalOpen(false)}
        onSaved={() => void handleOdometerSaved()}
      />

      {/* Lightweight Toast Notification */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-20 z-50 max-w-md lg:bottom-4"
        >
          <div
            className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-sm font-medium shadow-lg backdrop-blur-sm ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50/95 text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/95 dark:text-emerald-200'
                : toast.type === 'error'
                  ? 'border-red-200 bg-red-50/95 text-red-900 dark:border-red-900 dark:bg-red-950/95 dark:text-red-200'
                  : 'border-blue-200 bg-white/95 text-slate-900 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-100'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            ) : toast.type === 'error' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
            )}
            <span>{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Meldung schließen"
              className="ml-1 rounded-lg p-0.5 opacity-60 transition hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export default App;
