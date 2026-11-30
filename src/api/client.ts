import type {
  AppSettings,
  DocumentFolder,
  MaintenanceCategory,
  MaintenanceRecord,
  NetworkInfo,
  QuickLookupResult,
  ResearchJob,
  ServiceIntervalConfig,
  TireSet,
  TuvRecord,
  Vehicle,
  VehicleDocument,
  VehicleInsurance,
  VehicleOverview,
} from '@shared/types';

export interface OdometerLog {
  id: string;
  recordedAt: string;
  mileageKm: number;
  note: string | null;
}

export interface VehicleDetailsResponse {
  overview: VehicleOverview;
  maintenance: MaintenanceRecord[];
  tires: TireSet[];
  tuv: TuvRecord[];
  intervals: ServiceIntervalConfig[];
  odometerLogs: OdometerLog[];
  researchJobs: ResearchJob[];
  documents: VehicleDocument[];
}

export interface VehicleInput {
  nickname?: string | null;
  make: string;
  model: string;
  variant?: string | null;
  hsn?: string | null;
  tsn?: string | null;
  vin?: string | null;
  licensePlate?: string | null;
  firstRegistration?: string | null;
  modelYear?: number | null;
  fuelType: Vehicle['fuelType'];
  transmission: Vehicle['transmission'];
  powerKw?: number | null;
  displacementCc?: number | null;
  engineCode?: string | null;
  color?: string | null;
  currentMileageKm: number;
  annualMileageKm: number;
  purchaseDate?: string | null;
  insuranceInfo?: string | null;
  workshopName?: string | null;
  workshopPhone?: string | null;
  notes?: string | null;
}

export interface MaintenanceInput {
  category: MaintenanceCategory;
  title: string;
  performedAt: string;
  mileageKm?: number | null;
  costEur?: number | null;
  workshop?: string | null;
  oilSpec?: string | null;
  partsUsed?: string | null;
  nextDueDate?: string | null;
  nextDueKm?: number | null;
  notes?: string | null;
}

export interface TireSetInput {
  season: TireSet['season'];
  brand: string;
  model?: string | null;
  size: string;
  dotCode?: string | null;
  manufactureYear?: number | null;
  manufactureWeek?: number | null;
  purchasedAt?: string | null;
  mountedAt?: string | null;
  isMounted?: boolean;
  treadDepthFlMm?: number | null;
  treadDepthFrMm?: number | null;
  treadDepthRlMm?: number | null;
  treadDepthRrMm?: number | null;
  kmDriven?: number | null;
  pressureFrontBar?: number | null;
  pressureRearBar?: number | null;
  storageLocation?: string | null;
  notes?: string | null;
}

export interface TuvInput {
  inspectionDate: string;
  nextDueDate: string; // YYYY-MM
  mileageKm?: number | null;
  inspector?: string | null;
  result: TuvRecord['result'];
  auIncluded?: boolean;
  costEur?: number | null;
  defectsNotes?: string | null;
}

export interface InsuranceInput {
  providerName: string;
  policyNumber?: string | null;
  coverageType: VehicleInsurance['coverageType'];
  deductibleTeilkaskoEur?: number | null;
  deductibleVollkaskoEur?: number | null;
  sfClassHaftpflicht?: string | null;
  sfClassVollkasko?: string | null;
  premiumAmountEur?: number | null;
  paymentInterval: VehicleInsurance['paymentInterval'];
  agreedAnnualKm?: number | null;
  kmPeriodStartDate?: string | null;
  kmPeriodStartMileage?: number | null;
  contractStartDate?: string | null;
  contractRenewalDate?: string | null;
  cancellationNoticeDays?: number | null;
  addressStreet?: string | null;
  addressZipCity?: string | null;
  phoneGeneral?: string | null;
  phoneClaims?: string | null;
  email?: string | null;
  agentName?: string | null;
  website?: string | null;
  hasRoadsideAssistance?: boolean;
  roadsidePhone?: string | null;
  notes?: string | null;
}

/**
 * Wandelt "/api/..." in relative "./api/..." Pfade um, damit die App sowohl direkt unter
 * http://localhost:3140 als auch hinter Home Assistant Ingress (/api/hassio_ingress/<token>/) funktioniert.
 */
function resolveApiUrl(url: string): string {
  if (url.startsWith('/api/')) {
    return `.${url}`;
  }
  return url;
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(resolveApiUrl(url), {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string; message?: string };
      msg = data.error || data.message || msg;
    } catch {
      // ignore json parse error
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ status: string; version: string; dbPath: string; timestamp: string }>('/api/health'),

  // Vehicles
  listVehicles: () => request<{ vehicles: Vehicle[]; overviews: VehicleOverview[] }>('/api/vehicles'),
  getVehicleDetails: (id: string) => request<VehicleDetailsResponse>(`/api/vehicles/${id}/details`),
  createVehicle: (data: VehicleInput) =>
    request<{ vehicle: Vehicle; overview: VehicleOverview; researchJob?: ResearchJob }>('/api/vehicles', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateVehicle: (id: string, data: Partial<VehicleInput>) =>
    request<{ vehicle: Vehicle; overview: VehicleOverview }>(`/api/vehicles/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteVehicle: (id: string) =>
    request<{ deleted: boolean }>(`/api/vehicles/${id}`, { method: 'DELETE' }),
  updateMileage: (id: string, mileageKm: number, note?: string) =>
    request<{ vehicle: Vehicle; overview: VehicleOverview }>(`/api/vehicles/${id}/mileage`, {
      method: 'POST',
      body: JSON.stringify({ mileageKm, note }),
    }),
  seedDemo: () =>
    request<{ vehicle: Vehicle; overview: VehicleOverview }>('/api/vehicles/seed-demo', {
      method: 'POST',
    }),
  quickLookup: (payload: { hsn?: string; tsn?: string; vin?: string }) =>
    request<QuickLookupResult>('/api/lookup', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Maintenance & Intervals
  createMaintenance: (vehicleId: string, data: MaintenanceInput) =>
    request<{ record: MaintenanceRecord; overview: VehicleOverview }>(
      `/api/vehicles/${vehicleId}/maintenance`,
      { method: 'POST', body: JSON.stringify(data) }
    ),
  deleteMaintenance: (recordId: string) =>
    request<{ deleted: boolean }>(`/api/maintenance/${recordId}`, { method: 'DELETE' }),
  updateInterval: (
    vehicleId: string,
    category: MaintenanceCategory,
    data: { intervalMonths: number | null; intervalKm: number | null; notes?: string | null }
  ) =>
    request<{ interval: ServiceIntervalConfig; overview: VehicleOverview }>(
      `/api/vehicles/${vehicleId}/intervals/${category}`,
      { method: 'PUT', body: JSON.stringify(data) }
    ),

  // Tires
  createTireSet: (vehicleId: string, data: TireSetInput) =>
    request<{ tireSet: TireSet; overview: VehicleOverview }>(`/api/vehicles/${vehicleId}/tires`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateTireSet: (tireId: string, data: Partial<TireSetInput>) =>
    request<{ tireSet: TireSet }>(`/api/tires/${tireId}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  mountTireSet: (tireId: string) =>
    request<{ tireSet: TireSet }>(`/api/tires/${tireId}/mount`, { method: 'POST' }),
  deleteTireSet: (tireId: string) =>
    request<{ deleted: boolean }>(`/api/tires/${tireId}`, { method: 'DELETE' }),

  // TÜV / HU
  createTuv: (vehicleId: string, data: TuvInput) =>
    request<{ record: TuvRecord; overview: VehicleOverview }>(`/api/vehicles/${vehicleId}/tuv`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  deleteTuv: (tuvId: string) =>
    request<{ deleted: boolean }>(`/api/tuv/${tuvId}`, { method: 'DELETE' }),

  // Insurance (Versicherungsdaten)
  getInsurance: (vehicleId: string) =>
    request<{ insurance: VehicleInsurance | null }>(`/api/vehicles/${vehicleId}/insurance`),
  saveInsurance: (vehicleId: string, data: InsuranceInput) =>
    request<{ insurance: VehicleInsurance; overview: VehicleOverview }>(
      `/api/vehicles/${vehicleId}/insurance`,
      { method: 'PUT', body: JSON.stringify(data) }
    ),
  deleteInsurance: (vehicleId: string) =>
    request<{ deleted: boolean; overview: VehicleOverview }>(
      `/api/vehicles/${vehicleId}/insurance`,
      { method: 'DELETE' }
    ),

  // Online Research
  startResearch: (vehicleId: string) =>
    request<{ job: ResearchJob }>(`/api/vehicles/${vehicleId}/research`, { method: 'POST' }),
  getVehicleResearch: (vehicleId: string) =>
    request<{ latest: ResearchJob | null; jobs: ResearchJob[] }>(`/api/vehicles/${vehicleId}/research`),
  getResearchJob: (jobId: string) => request<{ job: ResearchJob }>(`/api/research/jobs/${jobId}`),
  applyResearchIntervals: (vehicleId: string, jobId: string, force = false) =>
    request<{ updatedCount: number; overview: VehicleOverview }>(
      `/api/vehicles/${vehicleId}/research/${jobId}/apply`,
      { method: 'POST', body: JSON.stringify({ force }) }
    ),

  // Home Assistant
  getHaSummary: () => request<Record<string, unknown>>('/api/ha/summary'),
  getHaVehicleSensors: (vehicleId: string) =>
    request<Record<string, unknown>>(`/api/ha/vehicles/${vehicleId}/sensors`),
  getHaVehicleYaml: (vehicleId: string) =>
    request<{ yaml: string; dashboardYaml: string; endpointUrl: string }>(
      `/api/ha/vehicles/${vehicleId}/yaml`
    ),
  pushToHomeAssistant: () =>
    request<{
      pushed: number;
      results: Array<{ entityId: string; ok: boolean; status?: number; error?: string }>;
    }>('/api/ha/push', { method: 'POST' }),

  // Settings & Backup
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) }),
  exportBackup: () => request<Record<string, unknown>>('/api/backup/export'),
  importBackup: (payload: Record<string, unknown>) =>
    request<{ importedVehicles: number }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Documents (Digitaler Service-Ordner)
  listDocuments: (vehicleId: string, folder?: DocumentFolder) =>
    request<{ documents: VehicleDocument[]; counts: Record<DocumentFolder, number> }>(
      `/api/vehicles/${vehicleId}/documents${folder ? `?folder=${folder}` : ''}`
    ),
  uploadDocument: async (
    vehicleId: string,
    payload: {
      file: File;
      folder: DocumentFolder;
      title?: string;
      documentDate?: string;
      maintenanceRecordId?: string | null;
      notes?: string;
    }
  ): Promise<{ document: VehicleDocument }> => {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('folder', payload.folder);
    if (payload.title?.trim()) formData.append('title', payload.title.trim());
    if (payload.documentDate?.trim()) formData.append('documentDate', payload.documentDate.trim());
    if (payload.maintenanceRecordId) formData.append('maintenanceRecordId', payload.maintenanceRecordId);
    if (payload.notes?.trim()) formData.append('notes', payload.notes.trim());

    const res = await fetch(resolveApiUrl(`/api/vehicles/${vehicleId}/documents`), {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      let msg = `Upload fehlgeschlagen (HTTP ${res.status})`;
      try {
        const data = (await res.json()) as { error?: string };
        msg = data.error || msg;
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return (await res.json()) as { document: VehicleDocument };
  },
  updateDocument: (
    docId: string,
    patch: {
      title?: string;
      folder?: DocumentFolder;
      documentDate?: string | null;
      maintenanceRecordId?: string | null;
      notes?: string | null;
    }
  ) =>
    request<{ document: VehicleDocument }>(`/api/documents/${docId}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteDocument: (docId: string) =>
    request<{ deleted: boolean }>(`/api/documents/${docId}`, { method: 'DELETE' }),
  documentFileUrl: (docId: string, download = false) =>
    resolveApiUrl(`/api/documents/${docId}/file${download ? '?download=1' : ''}`),

  // Network / Mobile QR info
  getNetworkInfo: () => request<NetworkInfo>('/api/network-info'),
};
