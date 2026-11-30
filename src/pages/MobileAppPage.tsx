import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  CircleDot,
  Cloud,
  Copy,
  Download,
  FileCode2,
  FolderOpen,
  Gauge,
  Info,
  Loader2,
  Package,
  QrCode,
  RefreshCw,
  Share,
  Shield,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  Wifi,
} from 'lucide-react';
import type { NetworkInfo } from '@shared/types';
import { api, type VehicleDetailsResponse } from '../api/client';
import type { TabId } from '../components/Layout';
import { formatKm, TIRE_SEASON_LABELS } from '../utils/format';

export interface MobileAppPageProps {
  details: VehicleDetailsResponse | null;
  onNavigate?: (tab: TabId) => void;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const EXPO_COMMAND = 'cd mobile-app && npm install && npx expo start';

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  const mediaStandalone =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(display-mode: standalone)').matches;
  const iosStandalone = Boolean((window.navigator as { standalone?: boolean }).standalone);
  return mediaStandalone || iosStandalone;
}

export const MobileAppPage: React.FC<MobileAppPageProps> = ({ details, onNavigate }) => {
  const [networkInfo, setNetworkInfo] = useState<NetworkInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installingPwa, setInstallingPwa] = useState(false);
  const [standalone] = useState<boolean>(() => isRunningStandalone());

  const loadNetworkInfo = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const info = await api.getNetworkInfo();
      setNetworkInfo(info);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Netzwerk-Informationen konnten nicht geladen werden.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadNetworkInfo();
  }, [loadNetworkInfo]);

  // Android / Samsung Chrome PWA-Installationsdialog abfangen, falls direkt am Handy geöffnet
  useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  const handleCopy = useCallback(async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2200);
    } catch {
      // Fallback für nicht-HTTPS LAN-Origins, in denen Clipboard API eingeschränkt sein kann
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopiedKey(key);
        window.setTimeout(() => {
          setCopiedKey((current) => (current === key ? null : current));
        }, 2200);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  }, []);

  const handleTriggerInstall = useCallback(async () => {
    if (!installPrompt) return;
    setInstallingPwa(true);
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setInstallPrompt(null);
      }
    } finally {
      setInstallingPwa(false);
    }
  }, [installPrompt]);

  const primaryUrl = networkInfo?.primaryLanUrl ?? networkInfo?.localUrl ?? null;
  const extraLanUrls = (networkInfo?.lanUrls ?? []).filter((url) => url !== primaryUrl);

  const mountedTire = details?.overview.tireAnalyses.find((t) => t.isMounted) ?? null;
  const docsCount = details?.documents.length ?? null;
  const tuvSummary = details?.overview.tuvStatus.humanCountdown ?? null;
  const currentKm = details ? formatKm(details.overview.vehicle.currentMileageKm) : null;

  const mobileFeatures: Array<{
    title: string;
    description: string;
    liveHint: string | null;
    icon: React.ComponentType<{ className?: string }>;
    accentClass: string;
    tab: TabId;
  }> = [
    {
      title: 'TÜV-Plakette checken',
      description: 'Fälligkeit, Plakettenfarbe & letzten Prüfbericht direkt griffbereit.',
      liveHint: tuvSummary ? `Aktuell: ${tuvSummary}` : null,
      icon: ShieldCheck,
      accentClass: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300',
      tab: 'tuv',
    },
    {
      title: 'Kilometerstand an der Tankstelle eintragen',
      description: 'In Sekunden direkt nach dem Tanken aktualisieren – alle Intervalle rechnen mit.',
      liveHint: currentKm ? `Stand: ${currentKm}` : null,
      icon: Gauge,
      accentClass: 'bg-blue-100 text-blue-700 dark:bg-blue-950/70 dark:text-blue-300',
      tab: 'dashboard',
    },
    {
      title: 'Werkstattrechnung direkt abfotografieren',
      description: 'Rechnung, TÜV-Bericht oder Service-Nachweis als PDF/Scan im Ordner ablegen.',
      liveHint:
        docsCount != null
          ? `${docsCount} ${docsCount === 1 ? 'Dokument' : 'Dokumente'} im Service-Ordner`
          : null,
      icon: Camera,
      accentClass: 'bg-violet-100 text-violet-700 dark:bg-violet-950/70 dark:text-violet-300',
      tab: 'service',
    },
    {
      title: 'Reifenalter & Profil prüfen',
      description: 'DOT-Alter, Profiltiefe und Saison-Empfehlung direkt am Auto nachschlagen.',
      liveHint: mountedTire
        ? `${TIRE_SEASON_LABELS[mountedTire.season]} · ${mountedTire.size}`
        : null,
      icon: CircleDot,
      accentClass: 'bg-amber-100 text-amber-700 dark:bg-amber-950/70 dark:text-amber-300',
      tab: 'tires',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
            <Smartphone className="h-3.5 w-3.5" />
            <span>iPhone (.ipa) &amp; Samsung Galaxy (.apk) · Native Apps + PWA</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Autowerk auf deinem iPhone &amp; Samsung
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Installiere die echten nativen Apps per Sideloading (iOS Liquid Glass .ipa &amp;
            Android Material You .apk) oder öffne Autowerk sofort per QR-Code als Web-App (PWA) im
            lokalen WLAN – komplett ohne Cloud.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {standalone ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Läuft bereits als installierte App
            </span>
          ) : null}

          {installPrompt ? (
            <button
              type="button"
              disabled={installingPwa}
              onClick={() => void handleTriggerInstall()}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:opacity-60"
            >
              {installingPwa ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Autowerk jetzt installieren
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void loadNetworkInfo()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            WLAN-Adresse aktualisieren
          </button>
        </div>
      </div>

      {/* Prominent Top Section: Native Sideloading Apps (.ipa & .apk) */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/90 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-6 text-white shadow-md sm:p-7 dark:border-slate-800">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-sky-200 ring-1 ring-white/20">
              <Package className="h-3.5 w-3.5" />
              <span>100 % Nativ · SwiftUI &amp; Jetpack Compose</span>
            </div>
            <h2 className="mt-2.5 text-xl font-extrabold tracking-tight text-white sm:text-2xl">
              Echte native Apps zum Sideloaden (iPhone .ipa &amp; Android .apk)
            </h2>
            <p className="mt-1 max-w-3xl text-sm leading-relaxed text-slate-300">
              Im Repository liegen vollwertige native Apps für iOS und Android – inklusive direkter
              Verbindung zu deinem lokalen Autowerk-Server, Versicherungs-Notfallkarte,
              Kilometer-Kontingent und Service-Ordner.
            </p>
          </div>
          {onNavigate && details ? (
            <button
              type="button"
              onClick={() => onNavigate('insurance')}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 self-start rounded-xl bg-white/15 px-3.5 py-2 text-xs font-semibold text-white ring-1 ring-white/20 transition hover:bg-white/25"
            >
              <Shield className="h-3.5 w-3.5 text-emerald-300" />
              <span>Notfallkarte pflegen</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* Two Native Platform Cards */}
        <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* iPhone iOS 26 Liquid Glass + Dynamic Island */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-xs">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center rounded-md bg-sky-400/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-200">
                    ios-app/
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-white">
                    iPhone (iOS 26 · Liquid Glass + Dynamic Island)
                  </h3>
                </div>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white">
                  .ipa
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                Echte <strong>SwiftUI-App</strong> mit modernem <strong>Apple Liquid Glass</strong>
                -Design, <strong>Dynamic Island Unfall-Notfallkarte</strong> (Versicherung,
                Policennummer &amp; 24h-Schadenhotline sofort abrufbar), Parkuhr-Countdown &amp;
                Live-Wartungsrecherche.
              </p>

              <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>
                    Build-Artefakt:{' '}
                    <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-sky-200">
                      Autowerk-iOS-LiquidGlass.ipa
                    </code>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>
                    Sideloadbar per <strong>AltStore</strong>, <strong>SideStore</strong> oder{' '}
                    <strong>Sideloadly</strong> – ohne Apple Developer Account.
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-sky-200">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">SwiftUI</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                Liquid Glass
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                Dynamic Island
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                AltStore / SideStore / Sideloadly
              </span>
            </div>
          </div>

          {/* Android / Samsung Material You */}
          <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-xs">
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="inline-flex items-center rounded-md bg-emerald-400/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-200">
                    android-app/
                  </span>
                  <h3 className="mt-2 text-lg font-bold text-white">
                    Android / Samsung (Material You)
                  </h3>
                </div>
                <span className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-white">
                  .apk
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-slate-200">
                Echte <strong>Kotlin + Jetpack Compose App</strong> mit{' '}
                <strong>Material You Dynamic Color</strong>, abgestimmt auf Samsung Galaxy &amp;
                Android – inkl. Cockpit, Versicherungs-Notfallkarte, Kilometer-Kontingent,
                Service-Ordner, Reifen &amp; TÜV.
              </p>

              <ul className="mt-3 space-y-1.5 text-xs text-slate-200">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>
                    Build-Artefakt:{' '}
                    <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-emerald-200">
                      Autowerk-Android-MaterialYou.apk
                    </code>
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  <span>
                    Direkt als APK herunterladen, antippen &amp; auf dem Android-Smartphone
                    installieren – ohne Play Store.
                  </span>
                </li>
              </ul>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-emerald-200">
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">Kotlin</span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                Jetpack Compose
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                Material You
              </span>
              <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-semibold">
                Direkt-APK
              </span>
            </div>
          </div>
        </div>

        {/* 1-Click Cloud Build & SIDELOADING.md Note */}
        <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-sky-400/30 bg-sky-500/15 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-sky-300" />
            <div className="text-xs leading-relaxed text-sky-100">
              <div className="font-bold text-white">
                1-Klick Cloud-Build ohne Mac &amp; ohne Android Studio!
              </div>
              <p className="mt-0.5 text-sky-100/90">
                Starte den fertigen GitHub-Actions-Workflow{' '}
                <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-white">
                  .github/workflows/build-native-apps.yml
                </code>
                , um sowohl <code className="font-mono text-white">Autowerk-iOS-LiquidGlass.ipa</code>{' '}
                als auch <code className="font-mono text-white">Autowerk-Android-MaterialYou.apk</code>{' '}
                automatisch bauen zu lassen. Alle Installationsschritte findest du in{' '}
                <code className="rounded bg-black/35 px-1.5 py-0.5 font-mono text-[11px] text-white">
                  SIDELOADING.md
                </code>
                .
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                void handleCopy('workflow', '.github/workflows/build-native-apps.yml')
              }
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3 py-2 text-xs font-semibold text-white transition hover:bg-white/25"
            >
              {copiedKey === 'workflow' ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                  Pfad kopiert
                </>
              ) : (
                <>
                  <FileCode2 className="h-3.5 w-3.5" />
                  Workflow-Pfad kopieren
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Hero Card: Live QR-Code & Local Wi-Fi URL */}
      <section className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-6 p-6 lg:grid-cols-12 lg:items-center lg:p-8">
          {/* QR-Code Box */}
          <div className="flex flex-col items-center justify-center lg:col-span-4">
            <div className="relative flex flex-col items-center rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-50 to-white p-5 shadow-sm dark:border-slate-700 dark:from-slate-800/80 dark:to-slate-900">
              {loading ? (
                <div className="flex h-52 w-52 flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="h-7 w-7 animate-spin text-blue-600 dark:text-blue-400" />
                  <span className="text-xs font-medium">QR-Code wird erzeugt…</span>
                </div>
              ) : networkInfo?.qrCodeDataUrl ? (
                <div className="rounded-2xl bg-white p-3 shadow-xs ring-1 ring-slate-200">
                  <img
                    src={networkInfo.qrCodeDataUrl}
                    alt="QR-Code für Autowerk im lokalen WLAN"
                    className="h-48 w-48 sm:h-52 sm:w-52"
                  />
                </div>
              ) : (
                <div className="flex h-52 w-52 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
                  <QrCode className="h-8 w-8 text-slate-400" />
                  <span>QR-Code momentan nicht verfügbar.</span>
                </div>
              )}

              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-[11px] font-semibold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                <QrCode className="h-3.5 w-3.5" />
                <span>Mit Handykamera scannen</span>
              </div>
            </div>
          </div>

          {/* Connection Details */}
          <div className="space-y-4 lg:col-span-8">
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-700 dark:text-blue-400">
              <Wifi className="h-4 w-4" />
              <span>Direktverbindung im Heim-WLAN</span>
            </div>

            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              QR-Code scannen &amp; sofort starten
            </h2>

            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              Verbinde dein iPhone oder Samsung Galaxy mit demselben WLAN wie diesen Rechner und
              scanne den QR-Code links. Alle Fahrzeugdaten, TÜV-Termine und Service-Ordner-PDFs
              synchronisieren sich sofort live mit deiner lokalen Datenbank.
            </p>

            {error ? (
              <div className="flex items-start gap-2.5 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* Primary URL Pill + Copy Button */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-4 dark:border-slate-800 dark:bg-slate-800/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  {networkInfo?.primaryLanUrl
                    ? 'Erkannte lokale WLAN-Adresse'
                    : 'Lokale Server-Adresse'}
                </span>
                {networkInfo?.port ? (
                  <span className="rounded-md bg-slate-200/80 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-700 dark:text-slate-300">
                    Port {networkInfo.port}
                  </span>
                ) : null}
              </div>

              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="flex-1 overflow-x-auto rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 font-mono text-sm font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-blue-300">
                  {primaryUrl ?? 'Wird ermittelt…'}
                </code>
                {primaryUrl ? (
                  <button
                    type="button"
                    onClick={() => void handleCopy('primary', primaryUrl)}
                    className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
                  >
                    {copiedKey === 'primary' ? (
                      <>
                        <Check className="h-4 w-4" />
                        Kopiert!
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        URL kopieren
                      </>
                    )}
                  </button>
                ) : null}
              </div>

              {/* Additional detected LAN URLs */}
              {extraLanUrls.length > 0 ? (
                <div className="mt-3 border-t border-slate-200/80 pt-3 dark:border-slate-700/80">
                  <div className="mb-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Weitere erkannte Netzwerk-Adressen (z. B. LAN / Zweitadapter):
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {extraLanUrls.map((url) => (
                      <button
                        key={url}
                        type="button"
                        onClick={() => void handleCopy(url, url)}
                        className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-700 transition hover:border-blue-400 hover:text-blue-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-500 dark:hover:text-blue-300"
                        title="Adresse kopieren"
                      >
                        <span>{url}</span>
                        {copiedKey === url ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5 opacity-60" />
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {!loading && networkInfo && !networkInfo.primaryLanUrl ? (
                <p className="mt-2.5 text-xs text-amber-700 dark:text-amber-300">
                  Hinweis: Es konnte aktuell keine externe WLAN-IP erkannt werden (nur{' '}
                  <span className="font-mono">{networkInfo.localUrl}</span>). Prüfe, ob dieser PC
                  mit deinem WLAN verbunden ist.
                </p>
              ) : null}
            </div>

            {/* Windows Firewall Tip */}
            <div className="flex items-start gap-3 rounded-2xl border border-sky-200/80 bg-sky-50/70 px-4 py-3 text-xs leading-relaxed text-sky-900 dark:border-sky-900/70 dark:bg-sky-950/30 dark:text-sky-200">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />
              <div>
                <span className="font-semibold">Tipp bei Windows-Firewall:</span> Falls dein Handy
                die Seite im WLAN nicht sofort erreicht: Windows-Firewall-Zugriff für{' '}
                <strong className="font-semibold">Node.js</strong> im privaten Netzwerk erlauben
                und prüfen, dass PC &amp; Smartphone im selben WLAN (nicht im Gast-WLAN) sind.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Step-by-Step Guides: iPhone (iOS) & Samsung Galaxy (Android) */}
      <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* iPhone Card */}
        <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-xs dark:bg-white dark:text-slate-900">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  iPhone (iOS · Safari)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Als Vollbild-App direkt auf deinem Homescreen
                </p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              iOS
            </span>
          </div>

          <ol className="mt-5 flex-1 space-y-3.5">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                1
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                <strong>Kamera öffnen</strong> &amp; den QR-Code oben scannen.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                2
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                Link in <strong>Safari</strong> öffnen &amp; unten auf das{' '}
                <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  <Share className="h-3 w-3" />
                  Teilen-Symbol
                </span>{' '}
                tippen.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                3
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                <strong>„Zum Home-Bildschirm“</strong> wählen → oben rechts auf{' '}
                <strong>Hinzufügen</strong> tippen.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                4
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                Autowerk startet im Vollbild wie eine echte iOS-App – inkl.{' '}
                <strong>Kamera-Upload</strong> direkt in deinen Service-Ordner!
              </p>
            </li>
          </ol>

          <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
            <strong className="text-slate-800 dark:text-slate-200">Tipp:</strong> Auf dem iPhone
            funktioniert „Zum Home-Bildschirm“ am zuverlässigsten direkt über{' '}
            <strong className="text-slate-800 dark:text-slate-200">Apple Safari</strong>.
          </div>
        </div>

        {/* Samsung Galaxy Card */}
        <div className="flex flex-col rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-700 text-white shadow-xs">
                <Smartphone className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                  Samsung Galaxy (Android · Chrome / Samsung Internet)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Echte PWA-Installation inkl. App-Drawer &amp; Schnellzugriff
                </p>
              </div>
            </div>
            <span className="rounded-full bg-blue-100 px-2.5 py-1 text-[11px] font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
              Android
            </span>
          </div>

          <ol className="mt-5 flex-1 space-y-3.5">
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                1
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                <strong>Kamera öffnen</strong> &amp; den QR-Code oben scannen.
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                2
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                Banner <strong>„Autowerk installieren“</strong> antippen – oder über das Browser-Menü{' '}
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-xs font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                  ⋮
                </span>{' '}
                → <strong>App installieren</strong> (bzw. in Samsung Internet{' '}
                <em>„Seite hinzufügen zu → Startbildschirm“</em>).
              </p>
            </li>
            <li className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                3
              </span>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                Direkt im <strong>Samsung App-Drawer &amp; Homescreen</strong> verfügbar – im
                Vollbild ohne Browserleiste und mit App-Shortcuts für Service-Ordner &amp; TÜV!
              </p>
            </li>
          </ol>

          {installPrompt ? (
            <button
              type="button"
              disabled={installingPwa}
              onClick={() => void handleTriggerInstall()}
              className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-60"
            >
              {installingPwa ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              Autowerk jetzt auf diesem Gerät installieren
            </button>
          ) : (
            <div className="mt-5 rounded-2xl bg-slate-50 px-4 py-3 text-xs text-slate-600 dark:bg-slate-800/60 dark:text-slate-400">
              <strong className="text-slate-800 dark:text-slate-200">Pro-Tipp:</strong> Halte das
              Autowerk-Symbol auf deinem Samsung-Homescreen gedrückt, um direkt zum{' '}
              <strong className="text-slate-800 dark:text-slate-200">Service-Ordner</strong> oder{' '}
              <strong className="text-slate-800 dark:text-slate-200">TÜV / HU</strong> zu springen.
            </div>
          )}
        </div>
      </section>

      {/* What you can do on the go */}
      <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            Was du unterwegs direkt am Handy machen kannst
          </h2>
        </div>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Optimiert für schnelle Einhand-Bedienung mit eigener Bottom-Tab-Leiste auf Smartphones:
        </p>

        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {mobileFeatures.map((feat) => {
            const Icon = feat.icon;
            const clickable = Boolean(onNavigate && details);

            return (
              <button
                key={feat.title}
                type="button"
                disabled={!clickable}
                onClick={() => {
                  if (clickable && onNavigate) {
                    onNavigate(feat.tab);
                  }
                }}
                className={`group flex items-start gap-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-left transition dark:border-slate-800 dark:bg-slate-800/40 ${
                  clickable
                    ? 'cursor-pointer hover:border-blue-400/70 hover:bg-blue-50/40 dark:hover:border-blue-500/50 dark:hover:bg-blue-950/25'
                    : 'cursor-default'
                }`}
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${feat.accentClass}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                      {feat.title}
                    </h3>
                    {clickable ? (
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {feat.description}
                  </p>
                  {feat.liveHint ? (
                    <span className="mt-2 inline-flex items-center rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
                      {feat.liveHint}
                    </span>
                  ) : null}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Native Expo / React Native Starter Project Card */}
      <section className="rounded-3xl border border-slate-200/80 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-6 text-white shadow-sm dark:border-slate-800">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl space-y-2.5">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-sky-300">
              <FolderOpen className="h-3.5 w-3.5" />
              <span>Native App-Projekt enthalten · mobile-app/</span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-white">
              Bereit für native iOS- &amp; Samsung-Builds (Expo / React Native)
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              Zusätzlich zur sofort nutzbaren PWA liegt im Ordner{' '}
              <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-sky-200">
                mobile-app/
              </code>{' '}
              bereits ein vollständiges Expo / React Native Starter-Projekt mit Cockpit,
              Service-Ordner (PDF- &amp; Kamera-Upload), Reifen/TÜV-Ansicht und Server-Verbindung –
              sofort testbar mit <strong>Expo Go</strong> oder später als native{' '}
              <strong>App Store / TestFlight</strong>- oder <strong>Samsung Galaxy APK</strong>-App
              über EAS Build.
            </p>
          </div>

          <div className="w-full shrink-0 rounded-2xl border border-white/15 bg-black/35 p-4 lg:w-[410px]">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="h-3.5 w-3.5 text-sky-400" />
                Schnellstart im Terminal
              </span>
              <button
                type="button"
                onClick={() => void handleCopy('expo', EXPO_COMMAND)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-white/20"
              >
                {copiedKey === 'expo' ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                    Kopiert
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Kopieren
                  </>
                )}
              </button>
            </div>
            <pre className="mt-2.5 overflow-x-auto rounded-xl bg-slate-950/90 px-3 py-2.5 font-mono text-xs text-sky-300">
              <code>{EXPO_COMMAND}</code>
            </pre>
            <p className="mt-2.5 text-[11px] leading-relaxed text-slate-400">
              Details zu Expo Go &amp; nativen .ipa/.apk Builds findest du in{' '}
              <code className="font-mono text-slate-200">mobile-app/README.md</code>.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};

export default MobileAppPage;
