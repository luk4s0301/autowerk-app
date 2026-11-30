export type FuelType =
  | 'benzin'
  | 'diesel'
  | 'hybrid'
  | 'plugin_hybrid'
  | 'elektro'
  | 'lpg'
  | 'cng';

export type TransmissionType = 'schaltgetriebe' | 'automatik' | 'dsg' | 'cvt' | 'e_antrieb';

export type MaintenanceCategory =
  | 'oil_service'
  | 'inspection'
  | 'brake_fluid'
  | 'brakes_front_pads'
  | 'brakes_front_discs'
  | 'brakes_rear_pads'
  | 'brakes_rear_discs'
  | 'timing_belt'
  | 'spark_plugs'
  | 'air_filter'
  | 'cabin_filter'
  | 'fuel_filter'
  | 'ac_service'
  | 'transmission_oil'
  | 'battery'
  | 'tires'
  | 'tuv_hu'
  | 'repair'
  | 'other';

export type TireSeason = 'sommer' | 'winter' | 'ganzjahr';

export type AlertSeverity = 'urgent' | 'warning' | 'info' | 'ok';

export type ResearchJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export interface Vehicle {
  id: string;
  nickname: string | null;
  make: string;
  model: string;
  variant: string | null;
  hsn: string | null;
  tsn: string | null;
  vin: string | null;
  licensePlate: string | null;
  firstRegistration: string | null; // YYYY-MM-DD or YYYY-MM
  modelYear: number | null;
  fuelType: FuelType;
  transmission: TransmissionType;
  powerKw: number | null;
  displacementCc: number | null;
  engineCode: string | null;
  color: string | null;
  currentMileageKm: number;
  annualMileageKm: number;
  mileageUpdatedAt: string;
  purchaseDate: string | null;
  insuranceInfo: string | null;
  workshopName: string | null;
  workshopPhone: string | null;
  notes: string | null;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  category: MaintenanceCategory;
  title: string;
  performedAt: string; // YYYY-MM-DD
  mileageKm: number | null;
  costEur: number | null;
  workshop: string | null;
  oilSpec: string | null;
  partsUsed: string | null;
  nextDueDate: string | null;
  nextDueKm: number | null;
  notes: string | null;
  createdAt: string;
}

export interface TireSet {
  id: string;
  vehicleId: string;
  season: TireSeason;
  brand: string;
  model: string | null;
  size: string; // e.g. 205/55 R16 91V
  dotCode: string | null; // e.g. 3419 (week 34, year 2019)
  manufactureYear: number | null;
  manufactureWeek: number | null;
  purchasedAt: string | null;
  mountedAt: string | null;
  isMounted: boolean;
  treadDepthFlMm: number | null;
  treadDepthFrMm: number | null;
  treadDepthRlMm: number | null;
  treadDepthRrMm: number | null;
  kmDriven: number | null;
  pressureFrontBar: number | null;
  pressureRearBar: number | null;
  storageLocation: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TuvRecord {
  id: string;
  vehicleId: string;
  inspectionDate: string; // YYYY-MM-DD
  nextDueDate: string; // YYYY-MM (stored as YYYY-MM-01 or YYYY-MM)
  mileageKm: number | null;
  inspector: string | null; // TÜV, DEKRA, GTÜ, KÜS
  result: 'bestanden' | 'geringe_maengel' | 'erhebliche_maengel' | 'nachpruefung';
  auIncluded: boolean;
  costEur: number | null;
  defectsNotes: string | null;
  createdAt: string;
}

export interface ServiceIntervalConfig {
  id: string;
  vehicleId: string;
  category: MaintenanceCategory;
  label: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  source: 'default' | 'online_research' | 'user_custom';
  confidence: 'high' | 'medium' | 'estimate';
  notes: string | null;
  updatedAt: string;
}

export interface ResearchSourceItem {
  title: string;
  url: string;
  snippet: string;
  provider: 'nhtsa_vpic' | 'nhtsa_recalls' | 'duckduckgo' | 'wikipedia' | 'kba_hsn' | 'manufacturer_db' | 'ai_synthesis';
}

export interface ResearchFindings {
  vinDecoded?: {
    make?: string;
    model?: string;
    modelYear?: number;
    fuelType?: string;
    displacementL?: string;
    engineCylinders?: string;
    plantCountry?: string;
    bodyClass?: string;
    wmiManufacturer?: string;
  };
  hsnResolved?: {
    hsn: string;
    manufacturer: string;
    tsn?: string;
    modelHint?: string;
  };
  oilSpec?: string;
  oilViscosity?: string;
  oilCapacityLiters?: string;
  oilIntervalKm?: number | null;
  oilIntervalMonths?: number | null;
  inspectionIntervalKm?: number | null;
  inspectionIntervalMonths?: number | null;
  brakeFluidIntervalMonths?: number | null;
  timingSystem?: string;
  timingIntervalKm?: number | null;
  timingIntervalMonths?: number | null;
  sparkPlugsIntervalKm?: number | null;
  sparkPlugsIntervalMonths?: number | null;
  tireRecommendations?: string;
  recallsCount?: number;
  recalls?: Array<{
    campaignNumber: string;
    component: string;
    summary: string;
    consequence?: string;
    remedy?: string;
    reportDate?: string;
  }>;
  summaryText: string;
  confidence: 'high' | 'medium' | 'estimate';
  onlineVerified: boolean;
  sources: ResearchSourceItem[];
  researchedAt: string;
}

export interface ResearchJob {
  id: string;
  vehicleId: string;
  status: ResearchJobStatus;
  progress: number; // 0..100
  currentStep: string;
  findings: ResearchFindings | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export interface IntervalStatus {
  category: MaintenanceCategory;
  label: string;
  intervalMonths: number | null;
  intervalKm: number | null;
  source: 'default' | 'online_research' | 'user_custom';
  confidence: 'high' | 'medium' | 'estimate';
  lastPerformedAt: string | null;
  lastMileageKm: number | null;
  nextDueDate: string | null; // YYYY-MM-DD
  nextDueKm: number | null;
  daysRemaining: number | null;
  kmRemaining: number | null;
  estimatedDaysByKm: number | null;
  effectiveDaysRemaining: number | null;
  progressPercent: number; // 0..100+
  severity: AlertSeverity;
  humanCountdown: string;
  recommendation: string;
  notApplicable?: boolean;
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

export interface BrakeAxisStatus {
  axis: 'front' | 'rear';
  label: string;
  padsLastDate: string | null;
  padsLastKm: number | null;
  padsKmSince: number | null;
  padsEstimatedLifeKm: number;
  padsRemainingKm: number | null;
  padsWearPercent: number;
  padsSeverity: AlertSeverity;
  discsLastDate: string | null;
  discsLastKm: number | null;
  discsKmSince: number | null;
  discsEstimatedLifeKm: number;
  discsRemainingKm: number | null;
  discsWearPercent: number;
  discsSeverity: AlertSeverity;
}

export interface TuvStatus {
  lastInspectionDate: string | null;
  nextDueDate: string | null; // YYYY-MM-DD
  dueMonth: number | null; // 1..12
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

export interface SmartAlert {
  id: string;
  vehicleId: string;
  area: 'oil' | 'inspection' | 'tuv' | 'tires' | 'brakes' | 'timing' | 'recalls' | 'insurance' | 'general';
  severity: AlertSeverity;
  title: string;
  message: string;
  dueInfo?: string;
  actionLabel?: string;
  actionTab?: string;
}

export type InsuranceCoverageType = 'haftpflicht' | 'teilkasko' | 'vollkasko';

export type PaymentInterval = 'monatlich' | 'vierteljaehrlich' | 'halbjaehrlich' | 'jaehrlich';

export interface VehicleInsurance {
  id: string;
  vehicleId: string;
  providerName: string;
  policyNumber: string | null;
  coverageType: InsuranceCoverageType;
  deductibleTeilkaskoEur: number | null;
  deductibleVollkaskoEur: number | null;
  sfClassHaftpflicht: string | null;
  sfClassVollkasko: string | null;
  premiumAmountEur: number | null;
  paymentInterval: PaymentInterval;
  agreedAnnualKm: number | null;
  kmPeriodStartDate: string | null; // YYYY-MM-DD
  kmPeriodStartMileage: number | null;
  contractStartDate: string | null; // YYYY-MM-DD
  contractRenewalDate: string | null; // YYYY-MM-DD
  cancellationNoticeDays: number | null;
  addressStreet: string | null;
  addressZipCity: string | null;
  phoneGeneral: string | null;
  phoneClaims: string | null;
  email: string | null;
  agentName: string | null;
  website: string | null;
  hasRoadsideAssistance: boolean;
  roadsidePhone: string | null;
  notes: string | null;
  updatedAt: string;
}

export interface InsuranceStatus {
  hasInsurance: boolean;
  providerName: string | null;
  policyNumber: string | null;
  coverageType: InsuranceCoverageType | null;
  monthlyCostEur: number | null;
  annualCostEur: number | null;
  agreedAnnualKm: number | null;
  kmDrivenInPeriod: number | null;
  kmRemainingInPeriod: number | null;
  kmUsagePercent: number | null;
  projectedAnnualKm: number | null;
  kmSeverity: AlertSeverity;
  cancellationDeadlineDate: string | null;
  daysUntilCancellationDeadline: number | null;
  headline: string;
  recommendation: string;
}

export interface VehicleOverview {
  vehicle: Vehicle;
  healthScore: number; // 0..100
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
  insurance: VehicleInsurance | null;
  insuranceStatus: InsuranceStatus;
  latestResearch: ResearchJob | null;
  totalMaintenanceCostEur: number;
  recordsCount: number;
}

export interface AppSettings {
  onlineResearchEnabled: boolean;
  autoResearchOnSave: boolean;
  homeAssistantApiToken: string;
  homeAssistantUrl: string;
  homeAssistantWebhookToken: string;
  aiApiBaseUrl: string;
  aiApiKey: string;
  aiModel: string;
  defaultAnnualKm: number;
  currency: string;
}

export interface QuickLookupResult {
  hsn?: string;
  tsn?: string;
  vin?: string;
  make?: string;
  model?: string;
  variant?: string;
  modelYear?: number;
  fuelType?: FuelType;
  powerKw?: number;
  displacementCc?: number;
  sources: string[];
  notes: string[];
}

export type DocumentFolder = 'tuv_berichte' | 'inspektion' | 'sonstiges';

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

export interface NetworkInfo {
  port: number;
  localUrl: string;
  lanUrls: string[];
  primaryLanUrl: string | null;
  qrCodeDataUrl: string | null;
}
