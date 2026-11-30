import Foundation
import Observation
import ActivityKit

// MARK: - API Errors

public enum AutowerkAPIError: LocalizedError {
    case invalidServerURL
    case invalidResponse
    case serverError(statusCode: Int, message: String)
    case decodingError(String)
    case liveActivitiesDisabled
    case noActiveVehicle

    public var errorDescription: String? {
        switch self {
        case .invalidServerURL:
            return "Ungültige Server-Adresse. Bitte prüfe die URL unter „Server“ (z. B. http://192.168.2.177:3140)."
        case .invalidResponse:
            return "Unerwartete Antwort vom Autowerk-Server."
        case .serverError(_, let message):
            return message
        case .decodingError(let detail):
            return "Daten konnten nicht verarbeitet werden: \(detail)"
        case .liveActivitiesDisabled:
            return "Live-Aktivitäten sind in den iOS-Einstellungen für Autowerk deaktiviert."
        case .noActiveVehicle:
            return "Bitte wähle zuerst ein Fahrzeug aus."
        }
    }
}

// MARK: - Live Activity Manager

@MainActor
public final class LiveActivityManager {
    public private(set) var activeMode: AutowerkActivityAttributes.Mode?
    public private(set) var activeParkingEndDate: Date?

    public init() {
        syncFromRunningActivities()
    }

    public var areActivitiesEnabled: Bool {
        ActivityAuthorizationInfo().areActivitiesEnabled
    }

    public func syncFromRunningActivities() {
        if let current = Activity<AutowerkActivityAttributes>.activities.first {
            activeMode = current.content.state.mode
            activeParkingEndDate = current.content.state.parkingEndDate
        } else {
            activeMode = nil
            activeParkingEndDate = nil
        }
    }

    public func startEmergencyActivity(
        vehicle: Vehicle,
        insurance: VehicleInsurance?
    ) async throws {
        guard areActivitiesEnabled else {
            throw AutowerkAPIError.liveActivitiesDisabled
        }

        await endAllActivities()

        let plate = vehicle.licensePlate?.isEmpty == false ? vehicle.licensePlate! : vehicle.displayTitle
        let attributes = AutowerkActivityAttributes(
            vehicleId: vehicle.id,
            vehicleName: vehicle.displayTitle,
            licensePlate: plate,
            vin: vehicle.vin
        )

        let state = AutowerkActivityAttributes.ContentState(
            mode: .emergency,
            providerName: insurance?.providerName ?? vehicle.insuranceInfo ?? "Versicherung",
            coverageLabel: insurance?.coverageType.displayName ?? "Schutz aktiv",
            deductibleSummary: insurance?.deductibleSummary,
            policyNumber: insurance?.policyNumber,
            claimsPhone: insurance?.phoneClaims ?? insurance?.phoneGeneral,
            roadsidePhone: insurance?.roadsidePhone,
            updatedAt: Date()
        )

        let content = ActivityContent(state: state, staleDate: Date().addingTimeInterval(60 * 60 * 6))
        _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
        activeMode = .emergency
        activeParkingEndDate = nil
    }

    public func startParkingActivity(
        vehicle: Vehicle,
        minutes: Int,
        note: String?
    ) async throws {
        guard areActivitiesEnabled else {
            throw AutowerkAPIError.liveActivitiesDisabled
        }

        await endAllActivities()

        let now = Date()
        let clampedMinutes = max(1, min(720, minutes))
        let endDate = now.addingTimeInterval(TimeInterval(clampedMinutes * 60))
        let plate = vehicle.licensePlate?.isEmpty == false ? vehicle.licensePlate! : vehicle.displayTitle

        let attributes = AutowerkActivityAttributes(
            vehicleId: vehicle.id,
            vehicleName: vehicle.displayTitle,
            licensePlate: plate,
            vin: vehicle.vin
        )

        let cleanNote = note?.trimmingCharacters(in: .whitespacesAndNewlines)
        let state = AutowerkActivityAttributes.ContentState(
            mode: .parking,
            parkingNote: (cleanNote?.isEmpty == false) ? cleanNote : "Parkschein (\(clampedMinutes) Min.)",
            parkingStartDate: now,
            parkingEndDate: endDate,
            updatedAt: now
        )

        let content = ActivityContent(state: state, staleDate: endDate.addingTimeInterval(60 * 15))
        _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
        activeMode = .parking
        activeParkingEndDate = endDate
    }

    public func startResearchActivity(
        vehicle: Vehicle,
        step: String,
        progress: Int
    ) async throws {
        guard areActivitiesEnabled else {
            throw AutowerkAPIError.liveActivitiesDisabled
        }

        let clampedProgress = max(0, min(100, progress))
        let newState = AutowerkActivityAttributes.ContentState(
            mode: .research,
            researchStep: step.isEmpty ? "Starte Online-Recherche…" : step,
            researchProgress: clampedProgress,
            updatedAt: Date()
        )

        // Falls bereits eine Recherche-Aktivität läuft, nahtlos aktualisieren
        if let existing = Activity<AutowerkActivityAttributes>.activities.first(where: {
            $0.content.state.mode == .research && $0.attributes.vehicleId == vehicle.id
        }) {
            let content = ActivityContent(state: newState, staleDate: Date().addingTimeInterval(60 * 10))
            await existing.update(content)
            activeMode = .research
            activeParkingEndDate = nil
            return
        }

        await endAllActivities()

        let plate = vehicle.licensePlate?.isEmpty == false ? vehicle.licensePlate! : vehicle.displayTitle
        let attributes = AutowerkActivityAttributes(
            vehicleId: vehicle.id,
            vehicleName: vehicle.displayTitle,
            licensePlate: plate,
            vin: vehicle.vin
        )

        let content = ActivityContent(state: newState, staleDate: Date().addingTimeInterval(60 * 10))
        _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
        activeMode = .research
        activeParkingEndDate = nil
    }

    public func endAllActivities() async {
        for activity in Activity<AutowerkActivityAttributes>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
        activeMode = nil
        activeParkingEndDate = nil
    }
}

// MARK: - Main Autowerk Store & REST Client

@MainActor
@Observable
public final class AutowerkStore {
    private static let serverURLKey = "autowerk_server_url"
    private static let selectedVehicleKey = "autowerk_selected_vehicle_id"
    public static let defaultServerURL = "http://192.168.2.177:3140"

    public var serverURLString: String {
        didSet {
            UserDefaults.standard.set(serverURLString, forKey: Self.serverURLKey)
        }
    }

    public var vehicles: [Vehicle] = []
    public var overviews: [VehicleOverview] = []
    public var selectedVehicleId: String? {
        didSet {
            if let id = selectedVehicleId {
                UserDefaults.standard.set(id, forKey: Self.selectedVehicleKey)
            }
        }
    }
    public var selectedDetails: VehicleDetailsResponse?

    public var isConnected: Bool = false
    public var serverVersion: String?
    public var isLoading: Bool = false
    public var isUploading: Bool = false
    public var isResearching: Bool = false
    public var activeResearchJob: ResearchJob?
    public var errorMessage: String?
    public var statusBanner: String?

    public var activeLiveActivityMode: AutowerkActivityAttributes.Mode?
    public var activeParkingEndDate: Date?

    private let liveActivityManager = LiveActivityManager()
    private let session: URLSession
    private let decoder: JSONDecoder
    private let encoder: JSONEncoder
    private var researchPollTask: Task<Void, Never>?

    public init() {
        self.serverURLString = UserDefaults.standard.string(forKey: Self.serverURLKey) ?? Self.defaultServerURL
        self.selectedVehicleId = UserDefaults.standard.string(forKey: Self.selectedVehicleKey)

        let config = URLSessionConfiguration.default
        config.timeoutIntervalForRequest = 20
        config.timeoutIntervalForResource = 60
        config.waitsForConnectivity = false
        self.session = URLSession(configuration: config)

        self.decoder = JSONDecoder()
        self.encoder = JSONEncoder()

        self.activeLiveActivityMode = liveActivityManager.activeMode
        self.activeParkingEndDate = liveActivityManager.activeParkingEndDate
    }

    // MARK: - Computed Properties

    public var normalizedBaseURL: URL? {
        var trimmed = serverURLString.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.isEmpty { return nil }
        if !trimmed.lowercased().hasPrefix("http://") && !trimmed.lowercased().hasPrefix("https://") {
            trimmed = "http://" + trimmed
        }
        while trimmed.hasSuffix("/") {
            trimmed.removeLast()
        }
        return URL(string: trimmed)
    }

    public var activeOverview: VehicleOverview? {
        if let details = selectedDetails, details.overview.vehicle.id == selectedVehicleId {
            return details.overview
        }
        if let id = selectedVehicleId, let match = overviews.first(where: { $0.vehicle.id == id }) {
            return match
        }
        return overviews.first
    }

    public var activeVehicle: Vehicle? {
        activeOverview?.vehicle ?? vehicles.first
    }

    public var activeInsurance: VehicleInsurance? {
        activeOverview?.insurance
    }

    public var activeInsuranceStatus: InsuranceStatus? {
        activeOverview?.insuranceStatus
    }

    public var areLiveActivitiesAvailable: Bool {
        liveActivityManager.areActivitiesEnabled
    }

    // MARK: - Bootstrap & Refresh

    public func bootstrapIfNeeded() async {
        guard vehicles.isEmpty && !isLoading else { return }
        await refreshAll()
    }

    public func refreshAll() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        let healthy = await checkHealth()
        guard healthy else { return }

        await fetchVehicles()
        if let id = selectedVehicleId ?? vehicles.first?.id {
            selectedVehicleId = id
            await fetchDetails(vehicleId: id)
        }
    }

    public func selectVehicle(id: String) async {
        selectedVehicleId = id
        await fetchDetails(vehicleId: id)
    }

    public func showTemporaryBanner(_ text: String) {
        statusBanner = text
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 3_500_000_000)
            if self?.statusBanner == text {
                self?.statusBanner = nil
            }
        }
    }

    // MARK: - REST Endpoints

    @discardableResult
    public func checkHealth() async -> Bool {
        do {
            let response: HealthResponse = try await request(path: "/api/health", method: "GET")
            isConnected = response.status == "ok"
            serverVersion = response.version
            errorMessage = nil
            return isConnected
        } catch {
            isConnected = false
            serverVersion = nil
            errorMessage = error.localizedDescription
            return false
        }
    }

    public func fetchVehicles() async {
        do {
            let response: VehiclesListResponse = try await request(path: "/api/vehicles", method: "GET")
            vehicles = response.vehicles
            overviews = response.overviews
            isConnected = true
            if let currentId = selectedVehicleId,
               vehicles.contains(where: { $0.id == currentId }) {
                // Aktuelle Auswahl beibehalten
            } else {
                selectedVehicleId = vehicles.first?.id
            }
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func fetchDetails(vehicleId: String) async {
        do {
            let details: VehicleDetailsResponse = try await request(
                path: "/api/vehicles/\(vehicleId)/details",
                method: "GET"
            )
            selectedDetails = details
            if let idx = overviews.firstIndex(where: { $0.vehicle.id == vehicleId }) {
                overviews[idx] = details.overview
            }
            if let idx = vehicles.firstIndex(where: { $0.id == vehicleId }) {
                vehicles[idx] = details.overview.vehicle
            }
            errorMessage = nil
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func updateMileage(vehicleId: String, km: Int, note: String?) async throws {
        let payload = MileageUpdateRequest(
            mileageKm: km,
            note: note?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false ? note : nil
        )
        let body = try encoder.encode(payload)
        let response: MileageUpdateResponse = try await request(
            path: "/api/vehicles/\(vehicleId)/mileage",
            method: "POST",
            body: body
        )
        if let idx = vehicles.firstIndex(where: { $0.id == vehicleId }) {
            vehicles[idx] = response.vehicle
        }
        if let idx = overviews.firstIndex(where: { $0.vehicle.id == vehicleId }) {
            overviews[idx] = response.overview
        }
        await fetchDetails(vehicleId: vehicleId)
        showTemporaryBanner("Kilometerstand auf \(AutowerkFormat.km(km)) aktualisiert.")
    }

    public func saveInsurance(vehicleId: String, input: InsuranceInput) async throws {
        let body = try encoder.encode(input)
        let response: InsuranceSaveResponse = try await request(
            path: "/api/vehicles/\(vehicleId)/insurance",
            method: "PUT",
            body: body
        )
        if let idx = overviews.firstIndex(where: { $0.vehicle.id == vehicleId }) {
            overviews[idx] = response.overview
        }
        await fetchDetails(vehicleId: vehicleId)
        showTemporaryBanner("Versicherungsdaten gespeichert.")
    }

    public func startResearch(vehicleId: String) async throws {
        let response: ResearchJobResponse = try await request(
            path: "/api/vehicles/\(vehicleId)/research",
            method: "POST"
        )
        let job = response.job
        activeResearchJob = job
        isResearching = true

        // Direkt in der Dynamic Island starten (Fehler ignorieren, falls Live Activities deaktiviert sind)
        try? await startResearchActivity(
            step: job.currentStep.isEmpty ? "Starte Online-Wartungsrecherche…" : job.currentStep,
            progress: max(5, job.progress)
        )

        pollResearchJob(jobId: job.id, vehicleId: vehicleId)
    }

    private func pollResearchJob(jobId: String, vehicleId: String) {
        researchPollTask?.cancel()
        researchPollTask = Task { [weak self] in
            guard let self else { return }
            for _ in 0..<80 {
                if Task.isCancelled { return }
                try? await Task.sleep(nanoseconds: 1_500_000_000)
                do {
                    let statusRes: ResearchJobResponse = try await self.request(
                        path: "/api/research/jobs/\(jobId)",
                        method: "GET"
                    )
                    let job = statusRes.job
                    self.activeResearchJob = job

                    try? await self.startResearchActivity(
                        step: job.currentStep.isEmpty ? "Recherchiere Herstellerdaten…" : job.currentStep,
                        progress: job.progress
                    )

                    if job.status == .completed || job.status == .failed {
                        self.isResearching = false
                        await self.fetchDetails(vehicleId: vehicleId)
                        if job.status == .completed {
                            self.showTemporaryBanner("Online-Wartungsrecherche abgeschlossen.")
                        } else if let err = job.errorMessage {
                            self.errorMessage = err
                        }
                        // Live Activity nach kurzem Fertig-Moment wieder schließen
                        try? await Task.sleep(nanoseconds: 4_000_000_000)
                        if self.activeLiveActivityMode == .research {
                            await self.endAllActivities()
                        }
                        return
                    }
                } catch {
                    self.isResearching = false
                    return
                }
            }
            self.isResearching = false
        }
    }

    public func uploadDocument(
        vehicleId: String,
        data: Data,
        filename: String,
        mimeType: String,
        folder: DocumentFolder,
        title: String,
        documentDate: String? = nil,
        notes: String? = nil
    ) async throws -> VehicleDocument {
        guard let baseURL = normalizedBaseURL,
              let url = URL(string: "\(baseURL.absoluteString)/api/vehicles/\(vehicleId)/documents") else {
            throw AutowerkAPIError.invalidServerURL
        }

        isUploading = true
        defer { isUploading = false }

        let boundary = "Boundary-Autowerk-\(UUID().uuidString)"
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        var body = Data()

        func appendFormField(name: String, value: String) {
            body.append(contentsOf: "--\(boundary)\r\n".utf8)
            body.append(contentsOf: "Content-Disposition: form-data; name=\"\(name)\"\r\n\r\n".utf8)
            body.append(contentsOf: "\(value)\r\n".utf8)
        }

        appendFormField(name: "folder", value: folder.rawValue)
        let cleanTitle = title.trimmingCharacters(in: .whitespacesAndNewlines)
        if !cleanTitle.isEmpty {
            appendFormField(name: "title", value: cleanTitle)
        }
        if let documentDate, !documentDate.isEmpty {
            appendFormField(name: "documentDate", value: documentDate)
        }
        if let notes, !notes.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            appendFormField(name: "notes", value: notes.trimmingCharacters(in: .whitespacesAndNewlines))
        }

        // Datei-Part (Feldname "file" entspricht multer upload.single('file'))
        let safeFilename = filename.replacingOccurrences(of: "\"", with: "_")
        body.append(contentsOf: "--\(boundary)\r\n".utf8)
        body.append(contentsOf: "Content-Disposition: form-data; name=\"file\"; filename=\"\(safeFilename)\"\r\n".utf8)
        body.append(contentsOf: "Content-Type: \(mimeType)\r\n\r\n".utf8)
        body.append(data)
        body.append(contentsOf: "\r\n--\(boundary)--\r\n".utf8)

        req.httpBody = body

        let (responseData, response) = try await session.data(for: req)
        try validateHTTPResponse(response: response, data: responseData)

        let decoded = try decodeJSON(DocumentUploadResponse.self, from: responseData)
        await fetchDetails(vehicleId: vehicleId)
        showTemporaryBanner("Dokument „\(decoded.document.title)“ hochgeladen.")
        return decoded.document
    }

    public func deleteDocument(docId: String) async throws {
        let _: DocumentDeleteResponse = try await request(
            path: "/api/documents/\(docId)",
            method: "DELETE"
        )
        if let vehicleId = selectedVehicleId {
            await fetchDetails(vehicleId: vehicleId)
        }
        showTemporaryBanner("Dokument gelöscht.")
    }

    public func documentFileURL(docId: String) -> URL? {
        guard let baseURL = normalizedBaseURL else { return nil }
        return URL(string: "\(baseURL.absoluteString)/api/documents/\(docId)/file")
    }

    // MARK: - Live Activities Facade

    public func startEmergencyActivity() async throws {
        guard let vehicle = activeVehicle else {
            throw AutowerkAPIError.noActiveVehicle
        }
        try await liveActivityManager.startEmergencyActivity(
            vehicle: vehicle,
            insurance: activeInsurance
        )
        activeLiveActivityMode = liveActivityManager.activeMode
        activeParkingEndDate = liveActivityManager.activeParkingEndDate
        showTemporaryBanner("Notfallkarte ist jetzt in der Dynamic Island aktiv.")
    }

    public func startParkingActivity(minutes: Int, note: String? = nil) async throws {
        guard let vehicle = activeVehicle else {
            throw AutowerkAPIError.noActiveVehicle
        }
        try await liveActivityManager.startParkingActivity(
            vehicle: vehicle,
            minutes: minutes,
            note: note
        )
        activeLiveActivityMode = liveActivityManager.activeMode
        activeParkingEndDate = liveActivityManager.activeParkingEndDate
        showTemporaryBanner("Parkuhr (\(minutes) Min.) läuft in der Dynamic Island.")
    }

    public func startResearchActivity(step: String, progress: Int) async throws {
        guard let vehicle = activeVehicle else {
            throw AutowerkAPIError.noActiveVehicle
        }
        try await liveActivityManager.startResearchActivity(
            vehicle: vehicle,
            step: step,
            progress: progress
        )
        activeLiveActivityMode = liveActivityManager.activeMode
        activeParkingEndDate = liveActivityManager.activeParkingEndDate
    }

    public func endAllActivities() async {
        await liveActivityManager.endAllActivities()
        activeLiveActivityMode = nil
        activeParkingEndDate = nil
        showTemporaryBanner("Live-Aktivität beendet.")
    }

    // MARK: - Internal HTTP Helper

    private func request<T: Decodable>(
        path: String,
        method: String,
        body: Data? = nil
    ) async throws -> T {
        guard let baseURL = normalizedBaseURL,
              let url = URL(string: baseURL.absoluteString + path) else {
            throw AutowerkAPIError.invalidServerURL
        }

        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = body
        }

        let (data, response) = try await session.data(for: req)
        try validateHTTPResponse(response: response, data: data)
        return try decodeJSON(T.self, from: data)
    }

    private func validateHTTPResponse(response: URLResponse, data: Data) throws {
        guard let http = response as? HTTPURLResponse else {
            throw AutowerkAPIError.invalidResponse
        }
        guard (200...299).contains(http.statusCode) else {
            if let apiErr = try? decoder.decode(APIErrorResponse.self, from: data) {
                throw AutowerkAPIError.serverError(statusCode: http.statusCode, message: apiErr.error)
            }
            throw AutowerkAPIError.serverError(
                statusCode: http.statusCode,
                message: "Serverfehler (HTTP \(http.statusCode))."
            )
        }
    }

    private func decodeJSON<T: Decodable>(_ type: T.Type, from data: Data) throws -> T {
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            throw AutowerkAPIError.decodingError(error.localizedDescription)
        }
    }
}
