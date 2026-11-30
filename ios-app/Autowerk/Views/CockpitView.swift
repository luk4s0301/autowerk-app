import SwiftUI

public struct CockpitView: View {
    @Environment(AutowerkStore.self) private var store
    @Binding var selectedTab: AutowerkTab
    let onOpenMileage: () -> Void
    let onOpenParking: () -> Void

    @Namespace private var quickActionNamespace
    @State private var researchError: String?

    public init(
        selectedTab: Binding<AutowerkTab>,
        onOpenMileage: @escaping () -> Void,
        onOpenParking: @escaping () -> Void
    ) {
        self._selectedTab = selectedTab
        self.onOpenMileage = onOpenMileage
        self.onOpenParking = onOpenParking
    }

    public var body: some View {
        NavigationStack {
            ZStack {
                AutowerkAmbientBackground()

                ScrollView {
                    VStack(spacing: 18) {
                        if let overview = store.activeOverview {
                            heroCard(overview: overview)
                            quickActionsBar(vehicle: overview.vehicle)

                            if store.isResearching, let job = store.activeResearchJob {
                                researchProgressBanner(job: job)
                            }

                            kpiGrid(overview: overview)
                            alertsSection(alerts: overview.alerts)
                            upcomingIntervalsSection(intervals: overview.intervals)
                        } else if store.isLoading {
                            ProgressView("Verbinde mit Autowerk-Server…")
                                .padding(.top, 80)
                        } else {
                            disconnectedEmptyState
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
            .navigationTitle("Cockpit")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    VehicleSwitcherMenu()
                }
            }
            .alert("Hinweis", isPresented: Binding(
                get: { researchError != nil },
                set: { if !$0 { researchError = nil } }
            )) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(researchError ?? "")
            }
        }
    }

    // MARK: - Hero Liquid Glass Card

    private func heroCard(overview: VehicleOverview) -> some View {
        let vehicle = overview.vehicle
        let scoreColor = overview.overallSeverity.color

        return VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .top, spacing: 14) {
                VStack(alignment: .leading, spacing: 8) {
                    if let plate = vehicle.licensePlate, !plate.isEmpty {
                        GermanLicensePlateView(plate: plate)
                    }

                    Text(vehicle.displayTitle)
                        .font(.title2.weight(.bold))
                        .foregroundStyle(.primary)
                        .lineLimit(2)

                    Text(vehicle.fullModelTitle)
                        .font(.subheadline)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)

                    HStack(spacing: 6) {
                        metaPill(vehicle.fuelType.displayName)
                        if let ps = vehicle.powerPs {
                            metaPill("\(ps) PS")
                        }
                        if let hsn = vehicle.hsn, let tsn = vehicle.tsn {
                            metaPill("\(hsn)/\(tsn)")
                        }
                    }
                }

                Spacer(minLength: 4)

                HealthScoreRing(score: overview.healthScore, color: scoreColor)
            }

            Divider()
                .opacity(0.35)

            HStack(alignment: .top, spacing: 10) {
                Image(systemName: "sparkles")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.blue)
                    .padding(.top, 2)

                Text(overview.assistantSummary)
                    .font(.subheadline)
                    .foregroundStyle(.primary)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(18)
        .liquidGlassCard(cornerRadius: 24, tint: scoreColor.opacity(0.16), interactive: false)
    }

    private func metaPill(_ text: String) -> some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .foregroundStyle(.secondary)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(Color.primary.opacity(0.07), in: Capsule())
    }

    // MARK: - Interactive Liquid Glass Quick Actions

    private func quickActionsBar(vehicle: Vehicle) -> some View {
        AdaptiveGlassContainer(spacing: 12) {
            HStack(spacing: 10) {
                Button {
                    onOpenMileage()
                } label: {
                    quickActionLabel(
                        title: "km-Stand",
                        subtitle: AutowerkFormat.km(vehicle.currentMileageKm),
                        icon: "speedometer",
                        tint: .blue
                    )
                }
                .buttonStyle(.plain)
                .liquidGlassCard(cornerRadius: 18, tint: .blue.opacity(0.18), interactive: true)
                .liquidGlassMorphID("quick-mileage", in: quickActionNamespace)

                Button {
                    onOpenParking()
                } label: {
                    quickActionLabel(
                        title: "Parkuhr",
                        subtitle: store.activeLiveActivityMode == .parking ? "Aktiv" : "Dynamic Island",
                        icon: "parkingsign.circle.fill",
                        tint: .cyan
                    )
                }
                .buttonStyle(.plain)
                .liquidGlassCard(cornerRadius: 18, tint: .cyan.opacity(0.20), interactive: true)
                .liquidGlassMorphID("quick-parking", in: quickActionNamespace)

                Button {
                    Task {
                        do {
                            try await store.startResearch(vehicleId: vehicle.id)
                        } catch {
                            researchError = error.localizedDescription
                        }
                    }
                } label: {
                    quickActionLabel(
                        title: "Recherche",
                        subtitle: store.isResearching ? "Läuft…" : "Online-Check",
                        icon: "globe.europe.africa.fill",
                        tint: .indigo
                    )
                }
                .buttonStyle(.plain)
                .disabled(store.isResearching)
                .liquidGlassCard(cornerRadius: 18, tint: .indigo.opacity(0.18), interactive: true)
                .liquidGlassMorphID("quick-research", in: quickActionNamespace)
            }
        }
    }

    private func quickActionLabel(title: String, subtitle: String, icon: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: icon)
                .font(.title3.weight(.semibold))
                .foregroundStyle(tint)

            Text(title)
                .font(.subheadline.weight(.semibold))
                .foregroundStyle(.primary)
                .lineLimit(1)

            Text(subtitle)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.horizontal, 12)
        .padding(.vertical, 12)
    }

    // MARK: - Live Research Progress Banner

    private func researchProgressBanner(job: ResearchJob) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label("Online-Wartungsrecherche läuft", systemImage: "globe.europe.africa.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.indigo)
                Spacer()
                Text("\(job.progress) %")
                    .font(.caption.monospacedDigit().weight(.bold))
                    .foregroundStyle(.indigo)
            }

            ProgressView(value: Double(job.progress), total: 100)
                .tint(.indigo)

            Text(job.currentStep.isEmpty ? "Suche Herstellervorgaben…" : job.currentStep)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .padding(14)
        .liquidGlassCard(cornerRadius: 18, tint: .indigo.opacity(0.18))
    }

    // MARK: - KPI Tiles

    private func kpiGrid(overview: VehicleOverview) -> some View {
        let columns = [
            GridItem(.flexible(), spacing: 12),
            GridItem(.flexible(), spacing: 12)
        ]

        return LazyVGrid(columns: columns, spacing: 12) {
            // Kilometerstand
            Button { onOpenMileage() } label: {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Laufleistung", systemImage: "road.lanes")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(AutowerkFormat.km(overview.vehicle.currentMileageKm))
                        .font(.title3.weight(.bold).monospacedDigit())
                        .foregroundStyle(.primary)
                    Text("ca. \(AutowerkFormat.km(overview.vehicle.annualMileageKm)) / Jahr")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .autowerkContentCard()
            }
            .buttonStyle(.plain)

            // TÜV / HU
            Button { selectedTab = .tiresAndTuv } label: {
                HStack(spacing: 10) {
                    VStack(alignment: .leading, spacing: 6) {
                        Label("TÜV / HU", systemImage: "checkmark.seal.fill")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Text(overview.tuvStatus.humanCountdown)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(overview.tuvStatus.severity.color)
                            .lineLimit(2)
                    }
                    Spacer(minLength: 2)
                    TuvPlaketteView(
                        dueMonth: overview.tuvStatus.dueMonth,
                        dueYear: overview.tuvStatus.dueYear,
                        colorHex: overview.tuvStatus.plaketteColorHex,
                        size: 46
                    )
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .autowerkContentCard()
            }
            .buttonStyle(.plain)

            // Versicherung & Rest-km
            Button { selectedTab = .insurance } label: {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Versicherung", systemImage: "shield.lefthalf.filled")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)

                    if let remaining = overview.insuranceStatus.kmRemainingInPeriod {
                        Text(AutowerkFormat.km(max(0, remaining)))
                            .font(.title3.weight(.bold).monospacedDigit())
                            .foregroundStyle(overview.insuranceStatus.kmSeverity.color)
                        Text("Rest-km im Tarif")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    } else if let provider = overview.insuranceStatus.providerName {
                        Text(provider)
                            .font(.subheadline.weight(.bold))
                            .foregroundStyle(.primary)
                            .lineLimit(1)
                        Text(overview.insuranceStatus.coverageType?.displayName ?? "Aktiv")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    } else {
                        Text("Nicht hinterlegt")
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Text("Tippen zum Eintragen")
                            .font(.caption2)
                            .foregroundStyle(.blue)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .autowerkContentCard()
            }
            .buttonStyle(.plain)

            // Wartungskosten
            Button { selectedTab = .folder } label: {
                VStack(alignment: .leading, spacing: 8) {
                    Label("Service-Kosten", systemImage: "eurosign.circle.fill")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    Text(AutowerkFormat.euro(overview.totalMaintenanceCostEur, decimals: 0))
                        .font(.title3.weight(.bold).monospacedDigit())
                        .foregroundStyle(.primary)
                    Text("\(overview.recordsCount) Einträge im Ordner")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .autowerkContentCard()
            }
            .buttonStyle(.plain)
        }
    }

    // MARK: - Smart Alerts

    private func alertsSection(alerts: [SmartAlert]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Text("Smarte Hinweise")
                    .font(.headline)
                Spacer()
                Text("\(alerts.count)")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Color.primary.opacity(0.08), in: Capsule())
            }

            if alerts.isEmpty {
                HStack(spacing: 12) {
                    Image(systemName: "checkmark.seal.fill")
                        .font(.title2)
                        .foregroundStyle(.green)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Alles im grünen Bereich")
                            .font(.subheadline.weight(.semibold))
                        Text("Aktuell stehen keine dringenden Wartungen oder Fristen an.")
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .autowerkContentCard()
            } else {
                VStack(spacing: 10) {
                    ForEach(alerts) { alert in
                        Button {
                            navigateForAlert(alert)
                        } label: {
                            HStack(alignment: .top, spacing: 12) {
                                Image(systemName: alert.severity.iconName)
                                    .font(.title3)
                                    .foregroundStyle(alert.severity.color)
                                    .frame(width: 28)

                                VStack(alignment: .leading, spacing: 4) {
                                    HStack {
                                        Text(alert.title)
                                            .font(.subheadline.weight(.semibold))
                                            .foregroundStyle(.primary)
                                            .multilineTextAlignment(.leading)
                                        Spacer()
                                        if let due = alert.dueInfo, !due.isEmpty {
                                            Text(due)
                                                .font(.caption2.weight(.semibold))
                                                .foregroundStyle(alert.severity.color)
                                                .padding(.horizontal, 7)
                                                .padding(.vertical, 3)
                                                .background(alert.severity.color.opacity(0.14), in: Capsule())
                                        }
                                    }

                                    Text(alert.message)
                                        .font(.caption)
                                        .foregroundStyle(.secondary)
                                        .multilineTextAlignment(.leading)
                                }
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .autowerkContentCard()
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func navigateForAlert(_ alert: SmartAlert) {
        switch alert.area {
        case "insurance":
            selectedTab = .insurance
        case "tuv", "tires", "brakes":
            selectedTab = .tiresAndTuv
        default:
            selectedTab = .folder
        }
    }

    // MARK: - Upcoming Maintenance Intervals

    private func upcomingIntervalsSection(intervals: [IntervalStatus]) -> some View {
        let visible = intervals
            .filter { $0.notApplicable != true }
            .sorted { $0.progressPercent > $1.progressPercent }
            .prefix(5)

        return Group {
            if !visible.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Wartungsintervalle")
                        .font(.headline)

                    VStack(spacing: 10) {
                        ForEach(Array(visible)) { item in
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Label(item.label, systemImage: item.category.iconName)
                                        .font(.subheadline.weight(.semibold))
                                        .foregroundStyle(.primary)
                                    Spacer()
                                    Text(item.humanCountdown)
                                        .font(.caption.weight(.semibold))
                                        .foregroundStyle(item.severity.color)
                                }

                                ProgressView(value: min(max(item.progressPercent, 0), 100), total: 100)
                                    .tint(item.severity.color)

                                if let nextKm = item.nextDueKm {
                                    Text("Nächster Termin bei ca. \(AutowerkFormat.km(nextKm))")
                                        .font(.caption2)
                                        .foregroundStyle(.secondary)
                                }
                            }
                            .autowerkContentCard()
                        }
                    }
                }
            }
        }
    }

    // MARK: - Disconnected State

    private var disconnectedEmptyState: some View {
        VStack(spacing: 16) {
            Image(systemName: "wifi.exclamationmark")
                .font(.system(size: 44))
                .foregroundStyle(.orange)

            Text("Keine Verbindung zum Autowerk-Server")
                .font(.headline)
                .multilineTextAlignment(.center)

            Text(store.errorMessage ?? "Prüfe unter „Server“, ob dein PC im selben WLAN erreichbar ist.")
                .font(.subheadline)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)

            HStack(spacing: 12) {
                Button("Erneut testen") {
                    Task { await store.refreshAll() }
                }
                .liquidGlassProminentButton()

                Button("Server öffnen") {
                    selectedTab = .settings
                }
                .liquidGlassButton()
            }
        }
        .padding(24)
        .liquidGlassCard(cornerRadius: 24)
        .padding(.top, 40)
    }
}

// MARK: - Animated Health Score Ring

public struct HealthScoreRing: View {
    public let score: Int
    public let color: Color

    @State private var animatedProgress: Double = 0

    public init(score: Int, color: Color) {
        self.score = score
        self.color = color
    }

    public var body: some View {
        ZStack {
            Circle()
                .stroke(color.opacity(0.18), lineWidth: 8)

            Circle()
                .trim(from: 0, to: animatedProgress)
                .stroke(
                    AngularGradient(
                        colors: [color.opacity(0.7), color],
                        center: .center
                    ),
                    style: StrokeStyle(lineWidth: 8, lineCap: .round)
                )
                .rotationEffect(.degrees(-90))

            VStack(spacing: 0) {
                Text("\(score)")
                    .font(.system(size: 22, weight: .bold, design: .rounded))
                    .monospacedDigit()
                Text("Score")
                    .font(.system(size: 10, weight: .semibold))
                    .foregroundStyle(.secondary)
            }
        }
        .frame(width: 76, height: 76)
        .onAppear {
            withAnimation(.spring(duration: 0.9, bounce: 0.25)) {
                animatedProgress = min(max(Double(score) / 100.0, 0), 1)
            }
        }
        .onChange(of: score) { _, newValue in
            withAnimation(.spring(duration: 0.6)) {
                animatedProgress = min(max(Double(newValue) / 100.0, 0), 1)
            }
        }
    }
}
