import AsyncStorage from '@react-native-async-storage/async-storage';

export type AlertSeverity = 'urgent' | 'warning' | 'info' | 'ok';
export type DocumentFolder = 'tuv_berichte' | 'inspektion' | 'sonstiges';
export type TireSeason = 'sommer' | 'winter' | 'ganzjahr';

export interface Vehicle {
  id: string;
  nickname: string | null;
  make: string;
  model: string;
  variant: string | null;
  licensePlate: string | null;
  currentMileageKm: number;
  annualMileageKm: number;
  mileageUpdatedAt: string;
  isDemo: boolean;
}

export interface SmartAlert {
  id: string;
  vehicleId: string;
  area: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  dueInfo?: string;
}

export interface IntervalStatus {
  category: string;
  label: string;
  lastPerformedAt: string | null;
  lastMileageKm: number | null;
  nextDueDate: string | null;
  nextDueKm: number | null;
  daysRemaining: number | null;
  kmRemaining: number | null;
  progressPercent: number;
  severity: AlertSeverity;
  humanCountdown: string;
  recommendation: string;
  notApplicable?: boolean;
}

export interface BrakeAxisStatus {
  axis: 'front' | 'rear';
  label: string;
  padsRemainingKm: number | null;
  padsWearPercent: number;
  padsSeverity: AlertSeverity;
  discsRemainingKm: number | null;
  discsWearPercent: number;
  discsSeverity: AlertSeverity;
}

export interface TireAnalysis {
  tireSetId: string;
  season: TireSeason;
  brand: string;
  model: string | null;
  size: string;
  isMounted: boolean;
  dotCode: string | null;
  manufactureYear: number | null;
  manufactureWeek: number | null;
  ageYears: number | null;
  minTreadMm: number | null;
  avgTreadMm: number | null;
  severity: AlertSeverity;
  headline: string;
  recommendation: string;
  seasonalMismatch: boolean;
}

export interface TuvStatus {
  lastInspectionDate: string | null;
  nextDueDate: string | null;
  dueMonth: number | null;
  dueYear: number | null;
  daysRemaining: number | null;
  severity: AlertSeverity;
  plaketteColorHex: string;
  plaketteColorName: string;
  humanCountdown: string;
  recommendation: string;
  lastInspector: string | null;
  lastResult: string | null;
}

export interface VehicleOverview {
  vehicle: Vehicle;
  healthScore: number;
  overallSeverity: AlertSeverity;
  assistantSummary: string;
  alerts: SmartAlert[];
  intervals: IntervalStatus[];
  tuvStatus: TuvStatus;
  brakes: {
    front: BrakeAxisStatus;
    rear: BrakeAxisStatus;
    fluidStatus: IntervalStatus | null;
  };
  tireAnalyses: TireAnalysis[];
  totalMaintenanceCostEur: number;
  recordsCount: number;
}

export interface VehicleDocument {
  id: string;
  vehicleId: string;
  folder: DocumentFolder;
  title: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  documentDate: string | null;
  maintenanceRecordId: string | null;
  notes: string | null;
  createdAt: string;
}

export interface VehicleDetailsResponse {
  overview: VehicleOverview;
  documents: VehicleDocument[];
}

export interface HealthResponse {
  status: string;
  version: string;
  timestamp: string;
}

export interface UploadDocumentPayload {
  uri: string;
  name: string;
  mimeType: string;
  folder: DocumentFolder;
  title?: string;
  documentDate?: string;
  notes?: string;
}

const SERVER_URL_STORAGE_KEY = '@autowerk/server_url';
export const DEFAULT_SERVER_URL = 'http://192.168.178.20:3140';

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_SERVER_URL;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export async function loadSavedServerUrl(): Promise<string> {
  try {
    const stored = await AsyncStorage.getItem(SERVER_URL_STORAGE_KEY);
    if (stored && stored.trim()) {
      return normalizeServerUrl(stored);
    }
  } catch {
    // ignore AsyncStorage errors
  }
  return DEFAULT_SERVER_URL;
}

export async function saveServerUrl(url: string): Promise<string> {
  const normalized = normalizeServerUrl(url);
  await AsyncStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
  return normalized;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 10000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      signal: controller.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error(
        'Zeitüberschreitung: Autowerk-Server im WLAN nicht erreichbar. Prüfe IP-Adresse und WLAN.'
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export function createMobileApi(rawBaseUrl: string) {
  const baseUrl = normalizeServerUrl(rawBaseUrl);

  async function request<T>(path: string, init?: RequestInit, timeoutMs = 10000): Promise<T> {
    const res = await fetchWithTimeout(
      `${baseUrl}${path}`,
      {
        ...init,
        headers: {
          'Content-Type': 'application/json',
          ...(init?.headers ?? {}),
        },
      },
      timeoutMs
    );

    if (!res.ok) {
      let msg = `Server-Fehler (HTTP ${res.status})`;
      try {
        const body = (await res.json()) as { error?: string; message?: string };
        msg = body.error || body.message || msg;
      } catch {
        // ignore JSON parse errors
      }
      throw new Error(msg);
    }

    return (await res.json()) as T;
  }

  return {
    baseUrl,

    health: () => request<HealthResponse>('/api/health', undefined, 5000),

    listVehicles: () =>
      request<{ vehicles: Vehicle[]; overviews: VehicleOverview[] }>('/api/vehicles'),

    getVehicleDetails: (vehicleId: string) =>
      request<VehicleDetailsResponse>(`/api/vehicles/${vehicleId}/details`),

    updateMileage: (vehicleId: string, mileageKm: number, note?: string) =>
      request<{ vehicle: Vehicle; overview: VehicleOverview }>(
        `/api/vehicles/${vehicleId}/mileage`,
        {
          method: 'POST',
          body: JSON.stringify({ mileageKm, note }),
        }
      ),

    listDocuments: (vehicleId: string, folder?: DocumentFolder) =>
      request<{ documents: VehicleDocument[]; counts: Record<DocumentFolder, number> }>(
        `/api/vehicles/${vehicleId}/documents${folder ? `?folder=${folder}` : ''}`
      ),

    uploadDocument: async (
      vehicleId: string,
      payload: UploadDocumentPayload
    ): Promise<{ document: VehicleDocument }> => {
      const formData = new FormData();
      formData.append('file', {
        uri: payload.uri,
        name: payload.name,
        type: payload.mimeType,
      } as unknown as Blob);
      formData.append('folder', payload.folder);
      if (payload.title?.trim()) formData.append('title', payload.title.trim());
      if (payload.documentDate?.trim()) formData.append('documentDate', payload.documentDate.trim());
      if (payload.notes?.trim()) formData.append('notes', payload.notes.trim());

      const res = await fetchWithTimeout(
        `${baseUrl}/api/vehicles/${vehicleId}/documents`,
        {
          method: 'POST',
          body: formData,
        },
        30000
      );

      if (!res.ok) {
        let msg = `Upload fehlgeschlagen (HTTP ${res.status})`;
        try {
          const body = (await res.json()) as { error?: string };
          msg = body.error || msg;
        } catch {
          // ignore
        }
        throw new Error(msg);
      }

      return (await res.json()) as { document: VehicleDocument };
    },

    deleteDocument: (docId: string) =>
      request<{ deleted: boolean }>(`/api/documents/${docId}`, { method: 'DELETE' }),

    documentFileUrl: (docId: string, download = false) =>
      `${baseUrl}/api/documents/${docId}/file${download ? '?download=1' : ''}`,
  };
}
