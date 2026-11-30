import SwiftUI
import UIKit

public struct InsuranceView: View {
    @Environment(AutowerkStore.self) private var store
    @Environment(\.openURL) private var openURL

    @State private var showEditor = false
    @State private var copiedPolicy = false
    @State private var liveActivityError: String?

    public init() {}

    public var body: some View {
        NavigationStack {
            ZStack {
                AutowerkAmbientBackground()

                ScrollView {
                    VStack(spacing: 18) {
                        if let overview = store.activeOverview {
                            emergencyCard(vehicle: overview.vehicle, insurance: overview.insurance)

                            if let insurance = overview.insurance {
                                mileageQuotaCard(status: overview.insuranceStatus, insurance: insurance)
                                costsAndCancellationCard(status: overview.insuranceStatus, insurance: insurance)
                                contactDetailsCard(insurance: insurance)
                            } else {
                                missingInsuranceCard
                            }
                        } else {
                            ContentUnavailableView(
                                "Kein Fahrzeug geladen",
                                systemImage: "shield.slash",
                                description: Text("Verbinde dich zuerst mit deinem Autowerk-Server.")
                            )
                            .padding(.top, 60)
                        }
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 32)
                }
                .refreshable {
                    await store.refreshAll()
                }
            }
            .navigationTitle("Versicherung")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showEditor = true
                    } label: {
                        Label("Bearbeiten", systemImage: "pencil")
                    }
                    .disabled(store.activeVehicle == nil)
                }
            }
            .sheet(isPresented: $showEditor) {
                if let vehicle = store.activeVehicle {
                    InsuranceEditorSheet(
                        vehicleId: vehicle.id,
                        existing: store.activeInsurance
                    )
                }
            }
            .alert("Dynamic Island", isPresented: Binding(
                get: { liveActivityError != nil },
                set: { if !$0 { liveActivityError = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(liveActivityError ?? "")
            }
        }
    }

    // MARK: - Emergency Hero Card + 1-Tap Dynamic Island

    private func emergencyCard(vehicle: Vehicle, insurance: VehicleInsurance?) -> some View {
        let isEmergencyActive = store.activeLiveActivityMode == .emergency
        let claimsURL = AutowerkFormat.phoneURL(from: insurance?.phoneClaims ?? insurance?.phoneGeneral)
        let roadsideURL = AutowerkFormat.phoneURL(from: insurance?.roadsidePhone)

        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center) {
                Label("Unfall- & Pannen-Notfallkarte", systemImage: "cross.case.fill")
                    .font(.headline)
                    .foregroundStyle(.red)
                Spacer()
                if let plate = vehicle.licensePlate, !plate.isEmpty {
                    GermanLicensePlateView(plate: plate, compact: true)
                }
            }

            // Gesellschaft & Schutz-Chips
            VStack(alignment: .leading, spacing: 6) {
                Text(insurance?.providerName ?? "Noch keine Versicherung hinterlegt")
                    .font(.title3.weight(.bold))

                HStack(spacing: 8) {
                    if let insurance {
                        badgeChip(insurance.coverageType.displayName, tint: .red)
                        if let sb = insurance.deductibleSummary {
                            badgeChip(sb, tint: .orange)
                        }
                        if let sf = insurance.sfClassVollkasko ?? insurance.sfClassHaftpflicht {
                            badgeChip(sf, tint: .blue)
                        }
                    }
                }
            }

            // Versicherungsscheinnummer mit Kopier-Button
            if let policy = insurance?.policyNumber, !policy.isEmpty {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Versicherungsscheinnummer")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Text(policy)
                            .font(.title3.monospaced().weight(.bold))
                            .textSelection(.enabled)
                    }
                    Spacer()
                    Button {
                        UIPasteboard.general.string = policy
                        copiedPolicy = true
                        Task {
                            try? await Task.sleep(nanoseconds: 2_000_000_000)
                            copiedPolicy = false
                        }
                    } label: {
                        Label(copiedPolicy ? "Kopiert" : "Kopieren", systemImage: copiedPolicy ? "checkmark" : "doc.on.doc")
                            .font(.caption.weight(.semibold))
                    }
                    .liquidGlassButton()
                }
                .padding(12)
                .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            if let vin = vehicle.vin, !vin.isEmpty {
                HStack {
                    Text("FIN / VIN")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Spacer()
                    Text(vin)
                        .font(.caption.monospaced().weight(.semibold))
                        .textSelection(.enabled)
                }
            }

            // 1-Tap Dynamic Island + 24h Schadenhotline
            VStack(spacing: 10) {
                Button {
                    Task {
                        if isEmergencyActive {
                            await store.endAllActivities()
                        } else {
                            do {
                                try await store.startEmergencyActivity()
                            } catch {
                                liveActivityError = error.localizedDescription
                            }
                        }
                    }
                } label: {
                    HStack {
                        Image(systemName: isEmergencyActive ? "stop.circle.fill" : "shield.lefthalf.filled.badge.checkmark")
                        Text(isEmergencyActive ? "Notfallkarte aus Dynamic Island entfernen" : "Notfallkarte in Dynamic Island starten")
                            .fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 4)
                }
                .tint(isEmergencyActive ? .secondary : .red)
                .liquidGlassProminentButton()

                if let claimsURL {
                    Button {
                        openURL(claimsURL)
                    } label: {
                        HStack {
                            Image(systemName: "phone.fill")
                            Text("24h Schadenhotline anrufen")
                                .fontWeight(.semibold)
                            if let phone = insurance?.phoneClaims ?? insurance?.phoneGeneral {
                                Spacer()
                                Text(phone)
                                    .font(.caption.monospacedDigit())
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4)
                    }
                    .tint(.green)
                    .liquidGlassButton()
                }

                if insurance?.hasRoadsideAssistance == true, let roadsideURL {
                    Button {
                        openURL(roadsideURL)
                    } label: {
                        HStack {
                            Image(systemName: "wrench.adjustable.fill")
                            Text("Pannen- & Schutzbrief-Notruf")
                                .fontWeight(.semibold)
                            if let phone = insurance?.roadsidePhone {
                                Spacer()
                                Text(phone)
                                    .font(.caption.monospacedDigit())
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 4)
                    }
                    .liquidGlassButton()
                }
            }
        }
        .padding(18)
        .liquidGlassCard(cornerRadius: 24, tint: .red.opacity(0.16), interactive: false)
    }

    private func badgeChip(_ text: String, tint: Color) -> some View {
        Text(text)
            .font(.caption2.weight(.bold))
            .foregroundStyle(tint)
            .padding(.horizontal, 9)
            .padding(.vertical, 4)
            .background(tint.opacity(0.14), in: Capsule())
    }

    // MARK: - Kilometer-Kontingent

    private func mileageQuotaCard(status: InsuranceStatus, insurance: VehicleInsurance) -> some View {
        let agreed = status.agreedAnnualKm ?? insurance.agreedAnnualKm
        let driven = status.kmDrivenInPeriod ?? 0
        let remaining = status.kmRemainingInPeriod
        let percent = min(max((status.kmUsagePercent ?? 0) / 100.0, 0), 1.0)
        let severityColor = status.kmSeverity.color

        return VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("Kilometer-Kontingent", systemImage: "gauge.with.needle.fill")
                    .font(.headline)
                Spacer()
                if let usage = status.kmUsagePercent {
                    Text("\(Int(usage.rounded())) %")
                        .font(.subheadline.monospacedDigit().weight(.bold))
                        .foregroundStyle(severityColor)
                }
            }

            if let agreed {
                HStack(spacing: 16) {
                    ZStack {
                        Circle()
                            .stroke(severityColor.opacity(0.18), lineWidth: 10)
                        Circle()
                            .trim(from: 0, to: percent)
                            .stroke(severityColor, style: StrokeStyle(lineWidth: 10, lineCap: .round))
                            .rotationEffect(.degrees(-90))
                        VStack(spacing: 1) {
                            Text("\(Int((status.kmUsagePercent ?? 0).rounded()))%")
                                .font(.headline.monospacedDigit().weight(.bold))
                            Text("genutzt")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                    }
                    .frame(width: 84, height: 84)

                    VStack(alignment: .leading, spacing: 6) {
                        if let remaining {
                            if remaining >= 0 {
                                Text("Noch \(AutowerkFormat.km(remaining)) frei")
                                    .font(.title3.weight(.bold).monospacedDigit())
                                    .foregroundStyle(severityColor)
                                Text("So viel darfst du im laufenden Versicherungsjahr noch fahren.")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            } else {
                                Text("\(AutowerkFormat.km(abs(remaining))) über Limit!")
                                    .font(.title3.weight(.bold).monospacedDigit())
                                    .foregroundStyle(.red)
                                Text("Bitte melde die Mehrkilometer zeitnah deiner Versicherung.")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                            }
                        }

                        Text("Gefahren: \(AutowerkFormat.km(driven)) von \(AutowerkFormat.km(agreed))")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.primary)
                    }
                }

                ProgressView(value: percent)
                    .tint(severityColor)

                HStack {
                    if let startDate = insurance.kmPeriodStartDate {
                        Text("Stichtag: \(AutowerkFormat.shortDate(startDate))")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                    Spacer()
                    if let projected = status.projectedAnnualKm {
                        Text("Hochrechnung: \(AutowerkFormat.km(projected)) / Jahr")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(projected > agreed ? .orange : .secondary)
                    }
                }
            } else {
                Text("Hinterlege deine vereinbarte Jahresfahrleistung und den km-Stand zum Versicherungsbeginn, damit Autowerk deine Rest-Kilometer live berechnet.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)

                Button("Kilometer-Kontingent eintragen") {
                    showEditor = true
                }
                .liquidGlassButton()
            }
        }
        .autowerkContentCard()
    }

    // MARK: - Beitrag & Kündigungsfrist

    private func costsAndCancellationCard(status: InsuranceStatus, insurance: VehicleInsurance) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Label("Beitrag & Kündigungsfrist", systemImage: "calendar.badge.clock")
                .font(.headline)

            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("Monatlich")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(status.monthlyCostEur.map { AutowerkFormat.euro($0) } ?? "–")
                        .font(.title3.weight(.bold).monospacedDigit())
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))

                VStack(alignment: .leading, spacing: 4) {
                    Text("Jährlich")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(status.annualCostEur.map { AutowerkFormat.euro($0) } ?? "–")
                        .font(.title3.weight(.bold).monospacedDigit())
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(12)
                .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            Divider()

            HStack {
                VStack(alignment: .leading, spacing: 3) {
                    Text("Zahlungsweise")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                    Text(insurance.paymentInterval.displayName)
                        .font(.subheadline.weight(.semibold))
                }
                Spacer()
                if let deadline = status.cancellationDeadlineDate {
                    VStack(alignment: .trailing, spacing: 3) {
                        Text("Kündigungsfrist")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                        Text(AutowerkFormat.shortDate(deadline))
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(
                                (status.daysUntilCancellationDeadline ?? 999) <= 30 ? .orange : .primary
                            )
                        if let days = status.daysUntilCancellationDeadline {
                            Text(days >= 0 ? "noch \(days) Tage" : "Frist abgelaufen")
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                    }
                }
            }

            if !status.recommendation.isEmpty {
                Text(status.recommendation)
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .autowerkContentCard()
    }

    // MARK: - Anschrift & Kontakt

    private func contactDetailsCard(insurance: VehicleInsurance) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Kontakt & Anschrift", systemImage: "building.2.fill")
                .font(.headline)

            if let street = insurance.addressStreet, !street.isEmpty {
                detailRow(icon: "mappin.and.ellipse", title: "Adresse", value: [street, insurance.addressZipCity].compactMap { $0 }.joined(separator: ", "))
            }
            if let agent = insurance.agentName, !agent.isEmpty {
                detailRow(icon: "person.fill", title: "Ansprechpartner", value: agent)
            }
            if let phone = insurance.phoneGeneral, !phone.isEmpty {
                HStack {
                    detailRow(icon: "phone", title: "Kundenservice", value: phone)
                    if let url = AutowerkFormat.phoneURL(from: phone) {
                        Button {
                            openURL(url)
                        } label: {
                            Image(systemName: "phone.arrow.up.right.fill")
                        }
                        .liquidGlassButton()
                    }
                }
            }
            if let email = insurance.email, !email.isEmpty {
                HStack {
                    detailRow(icon: "envelope.fill", title: "E-Mail", value: email)
                    if let url = URL(string: "mailto:\(email)") {
                        Button {
                            openURL(url)
                        } label: {
                            Image(systemName: "paperplane.fill")
                        }
                        .liquidGlassButton()
                    }
                }
            }
            if let website = insurance.website, !website.isEmpty {
                detailRow(icon: "globe", title: "Website", value: website)
            }
            if let notes = insurance.notes, !notes.isEmpty {
                Divider()
                VStack(alignment: .leading, spacing: 4) {
                    Text("Notizen")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(notes)
                        .font(.subheadline)
                }
            }
        }
        .autowerkContentCard()
    }

    private func detailRow(icon: String, title: String, value: String) -> some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: icon)
                .foregroundStyle(.blue)
                .frame(width: 20)
            VStack(alignment: .leading, spacing: 2) {
                Text(title)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                Text(value)
                    .font(.subheadline)
                    .textSelection(.enabled)
            }
            Spacer()
        }
    }

    private var missingInsuranceCard: some View {
        VStack(spacing: 14) {
            Image(systemName: "checkmark.shield.fill")
                .font(.system(size: 38))
                .foregroundStyle(.blue)
            Text("Versicherung jetzt hinterlegen")
                .font(.headline)
            Text("Speichere Gesellschaft, Versicherungsscheinnummer, Schadenhotline und dein Kilometer-Kontingent – im Ernstfall sofort griffbereit inklusive Dynamic Island Notfallkarte.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
            Button("Versicherungsdaten eingeben") {
                showEditor = true
            }
            .liquidGlassProminentButton()
        }
        .padding(20)
        .autowerkContentCard()
    }
}

// MARK: - Full Native Insurance Editor Sheet

public struct InsuranceEditorSheet: View {
    @Environment(AutowerkStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let vehicleId: String

    @State private var providerName: String
    @State private var policyNumber: String
    @State private var coverageType: InsuranceCoverageType
    @State private var deductibleTk: String
    @State private var deductibleVk: String
    @State private var sfHaftpflicht: String
    @State private var sfVollkasko: String
    @State private var premiumAmount: String
    @State private var paymentInterval: PaymentInterval
    @State private var agreedAnnualKm: String
    @State private var kmPeriodStartDate: String
    @State private var kmPeriodStartMileage: String
    @State private var contractStartDate: String
    @State private var contractRenewalDate: String
    @State private var cancellationNoticeDays: String
    @State private var addressStreet: String
    @State private var addressZipCity: String
    @State private var phoneGeneral: String
    @State private var phoneClaims: String
    @State private var email: String
    @State private var agentName: String
    @State private var website: String
    @State private var hasRoadsideAssistance: Bool
    @State private var roadsidePhone: String
    @State private var notes: String

    @State private var isSaving = false
    @State private var saveError: String?

    public init(vehicleId: String, existing: VehicleInsurance?) {
        self.vehicleId = vehicleId
        _providerName = State(initialValue: existing?.providerName ?? "")
        _policyNumber = State(initialValue: existing?.policyNumber ?? "")
        _coverageType = State(initialValue: existing?.coverageType ?? .vollkasko)
        _deductibleTk = State(initialValue: existing?.deductibleTeilkaskoEur.map { String(Int($0.rounded())) } ?? "")
        _deductibleVk = State(initialValue: existing?.deductibleVollkaskoEur.map { String(Int($0.rounded())) } ?? "")
        _sfHaftpflicht = State(initialValue: existing?.sfClassHaftpflicht ?? "")
        _sfVollkasko = State(initialValue: existing?.sfClassVollkasko ?? "")
        _premiumAmount = State(initialValue: existing?.premiumAmountEur.map { String(format: "%.2f", $0) } ?? "")
        _paymentInterval = State(initialValue: existing?.paymentInterval ?? .jaehrlich)
        _agreedAnnualKm = State(initialValue: existing?.agreedAnnualKm.map(String.init) ?? "")
        _kmPeriodStartDate = State(initialValue: existing?.kmPeriodStartDate ?? "")
        _kmPeriodStartMileage = State(initialValue: existing?.kmPeriodStartMileage.map(String.init) ?? "")
        _contractStartDate = State(initialValue: existing?.contractStartDate ?? "")
        _contractRenewalDate = State(initialValue: existing?.contractRenewalDate ?? "")
        _cancellationNoticeDays = State(initialValue: String(existing?.cancellationNoticeDays ?? 30))
        _addressStreet = State(initialValue: existing?.addressStreet ?? "")
        _addressZipCity = State(initialValue: existing?.addressZipCity ?? "")
        _phoneGeneral = State(initialValue: existing?.phoneGeneral ?? "")
        _phoneClaims = State(initialValue: existing?.phoneClaims ?? "")
        _email = State(initialValue: existing?.email ?? "")
        _agentName = State(initialValue: existing?.agentName ?? "")
        _website = State(initialValue: existing?.website ?? "")
        _hasRoadsideAssistance = State(initialValue: existing?.hasRoadsideAssistance ?? false)
        _roadsidePhone = State(initialValue: existing?.roadsidePhone ?? "")
        _notes = State(initialValue: existing?.notes ?? "")
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section("Vertrag & Schutz") {
                    TextField("Versicherungsgesellschaft (z. B. HUK24)", text: $providerName)
                    TextField("Versicherungsscheinnummer", text: $policyNumber)
                        .textInputAutocapitalization(.characters)
                    Picker("Tarifart", selection: $coverageType) {
                        ForEach(InsuranceCoverageType.allCases) { item in
                            Text(item.displayName).tag(item)
                        }
                    }
                    TextField("SB Vollkasko (€)", text: $deductibleVk)
                        .keyboardType(.decimalPad)
                    TextField("SB Teilkasko (€)", text: $deductibleTk)
                        .keyboardType(.decimalPad)
                    TextField("SF-Klasse Haftpflicht (z. B. SF 12)", text: $sfHaftpflicht)
                    TextField("SF-Klasse Vollkasko (z. B. SF 12)", text: $sfVollkasko)
                }

                Section("Beitrag & Laufzeit") {
                    TextField("Beitrag (€)", text: $premiumAmount)
                        .keyboardType(.decimalPad)
                    Picker("Zahlungsintervall", selection: $paymentInterval) {
                        ForEach(PaymentInterval.allCases) { item in
                            Text(item.displayName).tag(item)
                        }
                    }
                    TextField("Vertragsbeginn (JJJJ-MM-TT)", text: $contractStartDate)
                    TextField("Hauptfälligkeit / Verlängerung (JJJJ-MM-TT)", text: $contractRenewalDate)
                    TextField("Kündigungsfrist (Tage)", text: $cancellationNoticeDays)
                        .keyboardType(.numberPad)
                }

                Section("Kilometer-Kontingent") {
                    TextField("Vereinbarte km / Jahr (z. B. 15000)", text: $agreedAnnualKm)
                        .keyboardType(.numberPad)
                    TextField("Beginn km-Periode (JJJJ-MM-TT)", text: $kmPeriodStartDate)
                    TextField("km-Stand zu Periodenbeginn", text: $kmPeriodStartMileage)
                        .keyboardType(.numberPad)
                }

                Section("Notfall & Schutzbrief") {
                    TextField("24h Schadenhotline", text: $phoneClaims)
                        .keyboardType(.phonePad)
                    Toggle("Schutzbrief / Pannenhilfe enthalten", isOn: $hasRoadsideAssistance)
                    if hasRoadsideAssistance {
                        TextField("Pannenhilfe-Notruf", text: $roadsidePhone)
                            .keyboardType(.phonePad)
                    }
                }

                Section("Kontakt & Adresse") {
                    TextField("Allgemeine Telefonnummer", text: $phoneGeneral)
                        .keyboardType(.phonePad)
                    TextField("E-Mail", text: $email)
                        .keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never)
                    TextField("Ansprechpartner / Makler", text: $agentName)
                    TextField("Straße & Hausnummer", text: $addressStreet)
                    TextField("PLZ & Ort", text: $addressZipCity)
                    TextField("Website", text: $website)
                        .keyboardType(.URL)
                        .textInputAutocapitalization(.never)
                }

                Section("Notizen") {
                    TextField("Besonderheiten, Werkstattbindung, Rabattschutz…", text: $notes, axis: .vertical)
                        .lineLimit(3...6)
                }

                if let saveError {
                    Section {
                        Text(saveError)
                            .foregroundStyle(.red)
                            .font(.footnote)
                    }
                }
            }
            .navigationTitle("Versicherung bearbeiten")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(isSaving ? "Speichere…" : "Speichern") {
                        Task { await save() }
                    }
                    .disabled(isSaving || providerName.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
            }
        }
    }

    private func parseOptionalDouble(_ str: String) -> Double? {
        let normalized = str.trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: ",", with: ".")
        return normalized.isEmpty ? nil : Double(normalized)
    }

    private func parseOptionalInt(_ str: String) -> Int? {
        let cleaned = str.filter(\.isNumber)
        return cleaned.isEmpty ? nil : Int(cleaned)
    }

    private func cleanString(_ str: String) -> String? {
        let trimmed = str.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? nil : trimmed
    }

    private func save() async {
        isSaving = true
        saveError = nil
        defer { isSaving = false }

        var input = InsuranceInput(from: nil)
        input.providerName = providerName.trimmingCharacters(in: .whitespacesAndNewlines)
        input.policyNumber = cleanString(policyNumber)
        input.coverageType = coverageType
        input.deductibleTeilkaskoEur = parseOptionalDouble(deductibleTk)
        input.deductibleVollkaskoEur = parseOptionalDouble(deductibleVk)
        input.sfClassHaftpflicht = cleanString(sfHaftpflicht)
        input.sfClassVollkasko = cleanString(sfVollkasko)
        input.premiumAmountEur = parseOptionalDouble(premiumAmount)
        input.paymentInterval = paymentInterval
        input.agreedAnnualKm = parseOptionalInt(agreedAnnualKm)
        input.kmPeriodStartDate = cleanString(kmPeriodStartDate)
        input.kmPeriodStartMileage = parseOptionalInt(kmPeriodStartMileage)
        input.contractStartDate = cleanString(contractStartDate)
        input.contractRenewalDate = cleanString(contractRenewalDate)
        input.cancellationNoticeDays = parseOptionalInt(cancellationNoticeDays) ?? 30
        input.addressStreet = cleanString(addressStreet)
        input.addressZipCity = cleanString(addressZipCity)
        input.phoneGeneral = cleanString(phoneGeneral)
        input.phoneClaims = cleanString(phoneClaims)
        input.email = cleanString(email)
        input.agentName = cleanString(agentName)
        input.website = cleanString(website)
        input.hasRoadsideAssistance = hasRoadsideAssistance
        input.roadsidePhone = cleanString(roadsidePhone)
        input.notes = cleanString(notes)

        do {
            try await store.saveInsurance(vehicleId: vehicleId, input: input)
            dismiss()
        } catch {
            saveError = error.localizedDescription
        }
    }
}
