import Foundation

// MARK: - Enums

public enum FuelType: String, Codable, CaseIterable, Hashable, Sendable {
    case benzin
    case diesel
    case hybrid
    case pluginHybrid = "plugin_hybrid"
    case elektro
    case lpg
    case cng

    public var displayName: String {
        switch self {
        case .benzin: return "Benzin"
        case .diesel: return "Diesel"
        case .hybrid: return "Hybrid"
        case .pluginHybrid: return "Plug-in-Hybrid"
        case .elektro: return "Elektro"
        case .lpg: return "Autogas (LPG)"
        case .cng: return "Erdgas (CNG)"
        }
    }
}

public enum TransmissionType: String, Codable, CaseIterable, Hashable, Sendable {
    case schaltgetriebe
    case automatik
    case dsg
    case cvt
    case eAntrieb = "e_antrieb"

    public var displayName: String {
        switch self {
        case .schaltgetriebe: return "Schaltgetriebe"
        case .automatik: return "Automatik"
        case .dsg: return "DSG / Doppelkupplung"
        case .cvt: return "CVT"
        case .eAntrieb: return "E-Antrieb"
        }
    }
}

public enum MaintenanceCategory: String, Codable, CaseIterable, Hashable, Sendable {
    case oilService = "oil_service"
    case inspection
    case brakeFluid = "brake_fluid"
    case brakesFrontPads = "brakes_front_pads"
    case brakesFrontDiscs = "brakes_front_discs"
    case brakesRearPads = "brakes_rear_pads"
    case brakesRearDiscs = "brakes_rear_discs"
    case timingBelt = "timing_belt"
    case sparkPlugs = "spark_plugs"
    case airFilter = "air_filter"
    case cabinFilter = "cabin_filter"
    case fuelFilter = "fuel_filter"
    case acService = "ac_service"
    case transmissionOil = "transmission_oil"
    case battery
    case tires
    case tuvHu = "tuv_hu"
    case repair
    case other

    public var displayName: String {
        switch self {
        case .oilService: return "Ölwechsel"
        case .inspection: return "Inspektion"
        case .brakeFluid: return "Bremsflüssigkeit"
        case .brakesFrontPads: return "Bremsbeläge vorn"
        case .brakesFrontDiscs: return "Bremsscheiben vorn"
        case .brakesRearPads: return "Bremsbeläge hinten"
        case .brakesRearDiscs: return "Bremsscheiben hinten"
        case .timingBelt: return "Zahnriemen / Kette"
        case .sparkPlugs: return "Zündkerzen"
        case .airFilter: return "Luftfilter"
        case .cabinFilter: return "Innenraumfilter"
        case .fuelFilter: return "Kraftstofffilter"
        case .acService: return "Klimaservice"
        case .transmissionOil: return "Getriebeöl"
        case .battery: return "Batterie"
        case .tires: return "Reifen / Räder"
        case .tuvHu: return "TÜV / HU & AU"
        case .repair: return "Reparatur"
        case .other: return "Sonstiges"
        }
    }

    public var iconName: String {
        switch self {
        case .oilService: return "drop.fill"
        case .inspection: return "wrench.and.screwdriver.fill"
        case .brakeFluid, .brakesFrontPads, .brakesFrontDiscs, .brakesRearPads, .brakesRearDiscs:
            return "brake.signal"
        case .timingBelt: return "gearshape.2.fill"
        case .sparkPlugs: return "bolt.fill"
        case .airFilter, .cabinFilter, .fuelFilter: return "wind"
        case .acService: return "snowflake"
        case .transmissionOil: return "gearshift.layout.sixspeed"
        case .battery: return "battery.100percent.bolt"
        case .tires: return "tirepressure"
        case .tuvHu: return "checkmark.seal.fill"
        case .repair: return "hammer.fill"
        case .other: return "doc.text.fill"
        }
    }
}

public enum TireSeason: String, Codable, CaseIterable, Hashable, Sendable {
    case sommer
    case winter
    case ganzjahr

    public var displayName: String {
        switch self {
        case .sommer: return "Sommerreifen"
        case .winter: return "Winterreifen"
        case .ganzjahr: return "Ganzjahresreifen"
        }
    }

    public var iconName: String {
        switch self {
        case .sommer: return "sun.max.fill"
        case .winter: return "snowflake"
        case .ganzjahr: return "cloud.sun.fill"
        }
    }
}

public enum AlertSeverity: String, Codable, Hashable, Sendable {
    case urgent
    case warning
    case info
    case ok

    public var label: String {
        switch self {
        case .urgent: return "Dringend"
        case .warning: return "Bald fällig"
        case .info: return "Hinweis"
        case .ok: return "Alles gut"
        }
    }
}

public enum ResearchJobStatus: String, Codable, Hashable, Sendable {
    case queued
    case running
    case completed
    case failed
}

public enum InsuranceCoverageType: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case haftpflicht
    case teilkasko
    case vollkasko

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .haftpflicht: return "Haftpflicht"
        case .teilkasko: return "Teilkasko"
        case .vollkasko: return "Vollkasko"
        }
    }
}

public enum PaymentInterval: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case monatlich
    case vierteljaehrlich
    case halbjaehrlich
    case jaehrlich

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .monatlich: return "Monatlich"
        case .vierteljaehrlich: return "Vierteljährlich"
        case .halbjaehrlich: return "Halbjährlich"
        case .jaehrlich: return "Jährlich"
        }
    }
}

public enum DocumentFolder: String, Codable, CaseIterable, Hashable, Sendable, Identifiable {
    case tuvBerichte = "tuv_berichte"
    case inspektion = "inspektion"
    case sonstiges = "sonstiges"

    public var id: String { rawValue }

    public var displayName: String {
        switch self {
        case .tuvBerichte: return "TÜV-Berichte"
        case .inspektion: return "Inspektion"
        case .sonstiges: return "Sonstige Kleinigkeiten"
        }
    }

    public var shortName: String {
        switch self {
        case .tuvBerichte: return "TÜV-Berichte"
        case .inspektion: return "Inspektion"
        case .sonstiges: return "Sonstiges"
        }
    }

    public var iconName: String {
        switch self {
        case .tuvBerichte: return "checkmark.seal.fill"
        case .inspektion: return "wrench.and.screwdriver.fill"
        case .sonstiges: return "folder.fill"
        }
    }
}

// MARK: - Domain Models

public struct Vehicle: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let nickname: String?
    public let make: String
    public let model: String
    public let variant: String?
    public let hsn: String?
    public let tsn: String?
    public let vin: String?
    public let licensePlate: String?
    public let firstRegistration: String?
    public let modelYear: Int?
    public let fuelType: FuelType
    public let transmission: TransmissionType
    public let powerKw: Int?
    public let displacementCc: Int?
    public let engineCode: String?
    public let color: String?
    public let currentMileageKm: Int
    public let annualMileageKm: Int
    public let mileageUpdatedAt: String
    public let purchaseDate: String?
    public let insuranceInfo: String?
    public let workshopName: String?
    public let workshopPhone: String?
    public let notes: String?
    public let isDemo: Bool
    public let createdAt: String
    public let updatedAt: String

    public var displayTitle: String {
        if let nick = nickname, !nick.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return nick
        }
        return "\(make) \(model)"
    }

    public var fullModelTitle: String {
        if let variant, !variant.isEmpty {
            return "\(make) \(model) \(variant)"
        }
        return "\(make) \(model)"
    }

    public var powerPs: Int? {
        guard let kw = powerKw else { return nil }
        return Int((Double(kw) * 1.35962).rounded())
    }
}

public struct MaintenanceRecord: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let category: MaintenanceCategory
    public let title: String
    public let performedAt: String
    public let mileageKm: Int?
    public let costEur: Double?
    public let workshop: String?
    public let oilSpec: String?
    public let partsUsed: String?
    public let nextDueDate: String?
    public let nextDueKm: Int?
    public let notes: String?
    public let createdAt: String
}

public struct TireSet: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let season: TireSeason
    public let brand: String
    public let model: String?
    public let size: String
    public let dotCode: String?
    public let manufactureYear: Int?
    public let manufactureWeek: Int?
    public let purchasedAt: String?
    public let mountedAt: String?
    public let isMounted: Bool
    public let treadDepthFlMm: Double?
    public let treadDepthFrMm: Double?
    public let treadDepthRlMm: Double?
    public let treadDepthRrMm: Double?
    public let kmDriven: Int?
    public let pressureFrontBar: Double?
    public let pressureRearBar: Double?
    public let storageLocation: String?
    public let notes: String?
    public let createdAt: String
    public let updatedAt: String
}

public struct TuvRecord: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let inspectionDate: String
    public let nextDueDate: String
    public let mileageKm: Int?
    public let inspector: String?
    public let result: String
    public let auIncluded: Bool
    public let costEur: Double?
    public let defectsNotes: String?
    public let createdAt: String

    public var resultLabel: String {
        switch result {
        case "bestanden": return "Ohne Mängel bestanden"
        case "geringe_maengel": return "Geringe Mängel"
        case "erhebliche_maengel": return "Erhebliche Mängel"
        case "nachpruefung": return "Nachprüfung"
        default: return result
        }
    }
}

public struct ServiceIntervalConfig: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let category: MaintenanceCategory
    public let label: String
    public let intervalMonths: Int?
    public let intervalKm: Int?
    public let source: String
    public let confidence: String
    public let notes: String?
    public let updatedAt: String
}

public struct OdometerLog: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let recordedAt: String
    public let mileageKm: Int
    public let note: String?
}

public struct ResearchSourceItem: Codable, Hashable, Sendable {
    public let title: String
    public let url: String
    public let snippet: String
    public let provider: String
}

public struct ResearchRecallItem: Codable, Hashable, Sendable {
    public let campaignNumber: String
    public let component: String
    public let summary: String
    public let consequence: String?
    public let remedy: String?
    public let reportDate: String?
}

public struct VinDecodedInfo: Codable, Hashable, Sendable {
    public let make: String?
    public let model: String?
    public let modelYear: Int?
    public let fuelType: String?
    public let displacementL: String?
    public let engineCylinders: String?
    public let plantCountry: String?
    public let bodyClass: String?
    public let wmiManufacturer: String?
}

public struct HsnResolvedInfo: Codable, Hashable, Sendable {
    public let hsn: String
    public let manufacturer: String
    public let tsn: String?
    public let modelHint: String?
}

public struct ResearchFindings: Codable, Hashable, Sendable {
    public let vinDecoded: VinDecodedInfo?
    public let hsnResolved: HsnResolvedInfo?
    public let oilSpec: String?
    public let oilViscosity: String?
    public let oilCapacityLiters: String?
    public let oilIntervalKm: Int?
    public let oilIntervalMonths: Int?
    public let inspectionIntervalKm: Int?
    public let inspectionIntervalMonths: Int?
    public let brakeFluidIntervalMonths: Int?
    public let timingSystem: String?
    public let timingIntervalKm: Int?
    public let timingIntervalMonths: Int?
    public let sparkPlugsIntervalKm: Int?
    public let sparkPlugsIntervalMonths: Int?
    public let tireRecommendations: String?
    public let recallsCount: Int?
    public let recalls: [ResearchRecallItem]?
    public let summaryText: String
    public let confidence: String
    public let onlineVerified: Bool
    public let sources: [ResearchSourceItem]
    public let researchedAt: String
}

public struct ResearchJob: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let status: ResearchJobStatus
    public let progress: Int
    public let currentStep: String
    public let findings: ResearchFindings?
    public let errorMessage: String?
    public let startedAt: String?
    public let completedAt: String?
    public let createdAt: String
}

public struct IntervalStatus: Codable, Identifiable, Hashable, Sendable {
    public var id: String { category.rawValue }
    public let category: MaintenanceCategory
    public let label: String
    public let intervalMonths: Int?
    public let intervalKm: Int?
    public let source: String
    public let confidence: String
    public let lastPerformedAt: String?
    public let lastMileageKm: Int?
    public let nextDueDate: String?
    public let nextDueKm: Int?
    public let daysRemaining: Int?
    public let kmRemaining: Int?
    public let estimatedDaysByKm: Int?
    public let effectiveDaysRemaining: Int?
    public let progressPercent: Double
    public let severity: AlertSeverity
    public let humanCountdown: String
    public let recommendation: String
    public let notApplicable: Bool?
}

public struct TireAnalysis: Codable, Identifiable, Hashable, Sendable {
    public var id: String { tireSetId }
    public let tireSetId: String
    public let season: TireSeason
    public let brand: String
    public let model: String?
    public let size: String
    public let isMounted: Bool
    public let dotCode: String?
    public let manufactureYear: Int?
    public let manufactureWeek: Int?
    public let ageYears: Double?
    public let minTreadMm: Double?
    public let avgTreadMm: Double?
    public let severity: AlertSeverity
    public let headline: String
    public let recommendation: String
    public let seasonalMismatch: Bool
}

public struct BrakeAxisStatus: Codable, Hashable, Sendable {
    public let axis: String
    public let label: String
    public let padsLastDate: String?
    public let padsLastKm: Int?
    public let padsKmSince: Int?
    public let padsEstimatedLifeKm: Int
    public let padsRemainingKm: Int?
    public let padsWearPercent: Double
    public let padsSeverity: AlertSeverity
    public let discsLastDate: String?
    public let discsLastKm: Int?
    public let discsKmSince: Int?
    public let discsEstimatedLifeKm: Int
    public let discsRemainingKm: Int?
    public let discsWearPercent: Double
    public let discsSeverity: AlertSeverity
}

public struct BrakesOverview: Codable, Hashable, Sendable {
    public let front: BrakeAxisStatus
    public let rear: BrakeAxisStatus
    public let fluidStatus: IntervalStatus?
}

public struct TuvStatus: Codable, Hashable, Sendable {
    public let lastInspectionDate: String?
    public let nextDueDate: String?
    public let dueMonth: Int?
    public let dueYear: Int?
    public let daysRemaining: Int?
    public let severity: AlertSeverity
    public let plaketteColorHex: String
    public let plaketteColorName: String
    public let humanCountdown: String
    public let recommendation: String
    public let lastInspector: String?
    public let lastResult: String?
}

public struct SmartAlert: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let area: String
    public let severity: AlertSeverity
    public let title: String
    public let message: String
    public let dueInfo: String?
    public let actionLabel: String?
    public let actionTab: String?
}

public struct VehicleInsurance: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let providerName: String
    public let policyNumber: String?
    public let coverageType: InsuranceCoverageType
    public let deductibleTeilkaskoEur: Double?
    public let deductibleVollkaskoEur: Double?
    public let sfClassHaftpflicht: String?
    public let sfClassVollkasko: String?
    public let premiumAmountEur: Double?
    public let paymentInterval: PaymentInterval
    public let agreedAnnualKm: Int?
    public let kmPeriodStartDate: String?
    public let kmPeriodStartMileage: Int?
    public let contractStartDate: String?
    public let contractRenewalDate: String?
    public let cancellationNoticeDays: Int?
    public let addressStreet: String?
    public let addressZipCity: String?
    public let phoneGeneral: String?
    public let phoneClaims: String?
    public let email: String?
    public let agentName: String?
    public let website: String?
    public let hasRoadsideAssistance: Bool
    public let roadsidePhone: String?
    public let notes: String?
    public let updatedAt: String

    public var deductibleSummary: String? {
        switch coverageType {
        case .vollkasko:
            var parts: [String] = []
            if let vk = deductibleVollkaskoEur { parts.append("VK \(Int(vk.rounded())) €") }
            if let tk = deductibleTeilkaskoEur { parts.append("TK \(Int(tk.rounded())) €") }
            return parts.isEmpty ? nil : "SB " + parts.joined(separator: " / ")
        case .teilkasko:
            if let tk = deductibleTeilkaskoEur { return "SB \(Int(tk.rounded())) €" }
            return nil
        case .haftpflicht:
            return nil
        }
    }
}

public struct InsuranceStatus: Codable, Hashable, Sendable {
    public let hasInsurance: Bool
    public let providerName: String?
    public let policyNumber: String?
    public let coverageType: InsuranceCoverageType?
    public let monthlyCostEur: Double?
    public let annualCostEur: Double?
    public let agreedAnnualKm: Int?
    public let kmDrivenInPeriod: Int?
    public let kmRemainingInPeriod: Int?
    public let kmUsagePercent: Double?
    public let projectedAnnualKm: Int?
    public let kmSeverity: AlertSeverity
    public let cancellationDeadlineDate: String?
    public let daysUntilCancellationDeadline: Int?
    public let headline: String
    public let recommendation: String
}

public struct VehicleOverview: Codable, Hashable, Sendable {
    public let vehicle: Vehicle
    public let healthScore: Int
    public let overallSeverity: AlertSeverity
    public let assistantSummary: String
    public let alerts: [SmartAlert]
    public let intervals: [IntervalStatus]
    public let tuvStatus: TuvStatus
    public let brakes: BrakesOverview
    public let tireAnalyses: [TireAnalysis]
    public let insurance: VehicleInsurance?
    public let insuranceStatus: InsuranceStatus
    public let latestResearch: ResearchJob?
    public let totalMaintenanceCostEur: Double
    public let recordsCount: Int
}

public struct VehicleDocument: Codable, Identifiable, Hashable, Sendable {
    public let id: String
    public let vehicleId: String
    public let folder: DocumentFolder
    public let title: String
    public let originalFilename: String
    public let mimeType: String
    public let fileSizeBytes: Int
    public let documentDate: String?
    public let maintenanceRecordId: String?
    public let notes: String?
    public let createdAt: String

    public var isPDF: Bool {
        mimeType.lowercased().contains("pdf") || originalFilename.lowercased().hasSuffix(".pdf")
    }

    public var formattedSize: String {
        ByteCountFormatter.string(fromByteCount: Int64(fileSizeBytes), countStyle: .file)
    }
}

// MARK: - API Request / Response Payloads

public struct HealthResponse: Codable, Sendable {
    public let status: String
    public let version: String?
    public let dbPath: String?
    public let timestamp: String?
}

public struct VehiclesListResponse: Codable, Sendable {
    public let vehicles: [Vehicle]
    public let overviews: [VehicleOverview]
}

public struct VehicleDetailsResponse: Codable, Sendable {
    public let overview: VehicleOverview
    public let maintenance: [MaintenanceRecord]
    public let tires: [TireSet]
    public let tuv: [TuvRecord]
    public let intervals: [ServiceIntervalConfig]
    public let odometerLogs: [OdometerLog]
    public let researchJobs: [ResearchJob]
    public let documents: [VehicleDocument]
}

public struct MileageUpdateRequest: Codable, Sendable {
    public let mileageKm: Int
    public let note: String?
}

public struct MileageUpdateResponse: Codable, Sendable {
    public let vehicle: Vehicle
    public let overview: VehicleOverview
}

public struct InsuranceInput: Codable, Sendable {
    public var providerName: String
    public var policyNumber: String?
    public var coverageType: InsuranceCoverageType
    public var deductibleTeilkaskoEur: Double?
    public var deductibleVollkaskoEur: Double?
    public var sfClassHaftpflicht: String?
    public var sfClassVollkasko: String?
    public var premiumAmountEur: Double?
    public var paymentInterval: PaymentInterval
    public var agreedAnnualKm: Int?
    public var kmPeriodStartDate: String?
    public var kmPeriodStartMileage: Int?
    public var contractStartDate: String?
    public var contractRenewalDate: String?
    public var cancellationNoticeDays: Int?
    public var addressStreet: String?
    public var addressZipCity: String?
    public var phoneGeneral: String?
    public var phoneClaims: String?
    public var email: String?
    public var agentName: String?
    public var website: String?
    public var hasRoadsideAssistance: Bool
    public var roadsidePhone: String?
    public var notes: String?

    public init(from existing: VehicleInsurance?) {
        self.providerName = existing?.providerName ?? ""
        self.policyNumber = existing?.policyNumber
        self.coverageType = existing?.coverageType ?? .vollkasko
        self.deductibleTeilkaskoEur = existing?.deductibleTeilkaskoEur
        self.deductibleVollkaskoEur = existing?.deductibleVollkaskoEur
        self.sfClassHaftpflicht = existing?.sfClassHaftpflicht
        self.sfClassVollkasko = existing?.sfClassVollkasko
        self.premiumAmountEur = existing?.premiumAmountEur
        self.paymentInterval = existing?.paymentInterval ?? .jaehrlich
        self.agreedAnnualKm = existing?.agreedAnnualKm
        self.kmPeriodStartDate = existing?.kmPeriodStartDate
        self.kmPeriodStartMileage = existing?.kmPeriodStartMileage
        self.contractStartDate = existing?.contractStartDate
        self.contractRenewalDate = existing?.contractRenewalDate
        self.cancellationNoticeDays = existing?.cancellationNoticeDays ?? 30
        self.addressStreet = existing?.addressStreet
        self.addressZipCity = existing?.addressZipCity
        self.phoneGeneral = existing?.phoneGeneral
        self.phoneClaims = existing?.phoneClaims
        self.email = existing?.email
        self.agentName = existing?.agentName
        self.website = existing?.website
        self.hasRoadsideAssistance = existing?.hasRoadsideAssistance ?? false
        self.roadsidePhone = existing?.roadsidePhone
        self.notes = existing?.notes
    }
}

public struct InsuranceSaveResponse: Codable, Sendable {
    public let insurance: VehicleInsurance
    public let overview: VehicleOverview
}

public struct ResearchJobResponse: Codable, Sendable {
    public let job: ResearchJob
}

public struct DocumentUploadResponse: Codable, Sendable {
    public let document: VehicleDocument
}

public struct DocumentDeleteResponse: Codable, Sendable {
    public let deleted: Bool
}

public struct APIErrorResponse: Codable, Sendable {
    public let error: String
}

// MARK: - German Formatting Helpers

public enum AutowerkFormat {
    private static let deLocale = Locale(identifier: "de_DE")

    public static func km(_ value: Int) -> String {
        let formatter = NumberFormatter()
        formatter.locale = deLocale
        formatter.numberStyle = .decimal
        formatter.maximumFractionDigits = 0
        let formatted = formatter.string(from: NSNumber(value: value)) ?? "\(value)"
        return "\(formatted) km"
    }

    public static func euro(_ value: Double, decimals: Int = 2) -> String {
        let formatter = NumberFormatter()
        formatter.locale = deLocale
        formatter.numberStyle = .currency
        formatter.currencyCode = "EUR"
        formatter.minimumFractionDigits = decimals
        formatter.maximumFractionDigits = decimals
        return formatter.string(from: NSNumber(value: value)) ?? String(format: "%.2f €", value)
    }

    public static func shortDate(_ iso: String?) -> String {
        guard let iso, !iso.isEmpty else { return "–" }
        let prefix = String(iso.prefix(10))
        let parts = prefix.split(separator: "-")
        if parts.count == 3 {
            return "\(parts[2]).\(parts[1]).\(parts[0])"
        }
        if parts.count == 2 {
            return "\(parts[1])/\(parts[0])"
        }
        return iso
    }

    public static func phoneURL(from raw: String?) -> URL? {
        guard let raw else { return nil }
        let cleaned = raw
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .filter { $0.isNumber || $0 == "+" }
        guard !cleaned.isEmpty else { return nil }
        return URL(string: "tel://\(cleaned)")
    }
}
