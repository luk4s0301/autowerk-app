import Foundation
import ActivityKit

/// Gemeinsame ActivityAttributes für die Autowerk-App und die AutowerkWidgets-Extension
/// (Dynamic Island + Sperrbildschirm Live Activities).
public struct AutowerkActivityAttributes: ActivityAttributes, Sendable {
    public enum Mode: String, Codable, Hashable, Sendable {
        case emergency
        case parking
        case research
    }

    public struct ContentState: Codable, Hashable, Sendable {
        public var mode: Mode

        // MARK: - Modus 1: Unfall- & Pannen-Notfallkarte
        public var providerName: String?
        public var coverageLabel: String?
        public var deductibleSummary: String?
        public var policyNumber: String?
        public var claimsPhone: String?
        public var roadsidePhone: String?

        // MARK: - Modus 2: Parkuhr / Parkschein-Countdown
        public var parkingNote: String?
        public var parkingStartDate: Date?
        public var parkingEndDate: Date?

        // MARK: - Modus 3: Online-Wartungsrecherche
        public var researchStep: String?
        public var researchProgress: Int?

        public var updatedAt: Date

        public init(
            mode: Mode,
            providerName: String? = nil,
            coverageLabel: String? = nil,
            deductibleSummary: String? = nil,
            policyNumber: String? = nil,
            claimsPhone: String? = nil,
            roadsidePhone: String? = nil,
            parkingNote: String? = nil,
            parkingStartDate: Date? = nil,
            parkingEndDate: Date? = nil,
            researchStep: String? = nil,
            researchProgress: Int? = nil,
            updatedAt: Date = Date()
        ) {
            self.mode = mode
            self.providerName = providerName
            self.coverageLabel = coverageLabel
            self.deductibleSummary = deductibleSummary
            self.policyNumber = policyNumber
            self.claimsPhone = claimsPhone
            self.roadsidePhone = roadsidePhone
            self.parkingNote = parkingNote
            self.parkingStartDate = parkingStartDate
            self.parkingEndDate = parkingEndDate
            self.researchStep = researchStep
            self.researchProgress = researchProgress
            self.updatedAt = updatedAt
        }
    }

    // Statische Fahrzeugdaten (bleiben für die Lebensdauer der Live Activity konstant)
    public var vehicleId: String
    public var vehicleName: String
    public var licensePlate: String
    public var vin: String?

    public init(
        vehicleId: String,
        vehicleName: String,
        licensePlate: String,
        vin: String? = nil
    ) {
        self.vehicleId = vehicleId
        self.vehicleName = vehicleName
        self.licensePlate = licensePlate
        self.vin = vin
    }
}
