import SwiftUI

public enum AutowerkTab: Int, Hashable, Sendable {
    case cockpit
    case folder
    case insurance
    case tiresAndTuv
    case settings
}

public struct ContentView: View {
    @Environment(AutowerkStore.self) private var store

    @State private var selectedTab: AutowerkTab = .cockpit
    @State private var showMileageSheet = false
    @State private var showParkingSheet = false

    public init() {}

    public var body: some View {
        ZStack(alignment: .top) {
            TabView(selection: $selectedTab) {
                Tab("Cockpit", systemImage: "gauge.with.dots.needle.67percent", value: AutowerkTab.cockpit) {
                    CockpitView(
                        selectedTab: $selectedTab,
                        onOpenMileage: { showMileageSheet = true },
                        onOpenParking: { showParkingSheet = true }
                    )
                }

                Tab("Ordner", systemImage: "folder.fill", value: AutowerkTab.folder) {
                    ServiceFolderView()
                }

                Tab("Versicherung", systemImage: "shield.lefthalf.filled", value: AutowerkTab.insurance) {
                    InsuranceView()
                }

                Tab("TÜV & Räder", systemImage: "checkmark.seal.fill", value: AutowerkTab.tiresAndTuv) {
                    TiresAndTuvView()
                }

                Tab("Server", systemImage: "server.rack", value: AutowerkTab.settings) {
                    SettingsView()
                }
            }
            .adaptiveTabBar {
                bottomAccessoryView
            }
            .overlay(alignment: .bottom) {
                if !LiquidGlassSupport.isAvailable, store.activeVehicle != nil {
                    bottomAccessoryView
                        .padding(.horizontal, 14)
                        .padding(.vertical, 9)
                        .liquidGlassCapsule(interactive: false)
                        .padding(.horizontal, 16)
                        .padding(.bottom, 58)
                }
            }

            // Schwebendes Liquid-Glass-Feedback-Banner oben
            if let banner = store.statusBanner {
                HStack(spacing: 8) {
                    Image(systemName: "checkmark.circle.fill")
                        .foregroundStyle(.green)
                    Text(banner)
                        .font(.caption.weight(.semibold))
                        .lineLimit(2)
                }
                .padding(.horizontal, 14)
                .padding(.vertical, 10)
                .liquidGlassCapsule(tint: .green.opacity(0.18))
                .padding(.horizontal, 20)
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
            }
        }
        .animation(.spring(duration: 0.35), value: store.statusBanner)
        .task {
            await store.bootstrapIfNeeded()
        }
        .sheet(isPresented: $showMileageSheet) {
            if let vehicle = store.activeVehicle {
                MileageUpdateSheet(vehicle: vehicle)
            }
        }
        .sheet(isPresented: $showParkingSheet) {
            ParkingQuickSheet()
        }
    }

    // MARK: - iOS 26 tabViewBottomAccessory (aktives Auto + km + Dynamic Island Quick Action)

    @ViewBuilder
    private var bottomAccessoryView: some View {
        if let vehicle = store.activeVehicle {
            HStack(spacing: 10) {
                Button {
                    showMileageSheet = true
                } label: {
                    HStack(spacing: 8) {
                        Image(systemName: "car.fill")
                            .font(.caption.weight(.bold))
                            .foregroundStyle(.blue)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(vehicle.licensePlate?.isEmpty == false ? vehicle.licensePlate! : vehicle.displayTitle)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(.primary)
                                .lineLimit(1)
                            Text(AutowerkFormat.km(vehicle.currentMileageKm))
                                .font(.caption2.monospacedDigit())
                                .foregroundStyle(.secondary)
                        }
                    }
                }
                .buttonStyle(.plain)

                Spacer(minLength: 8)

                if let activeMode = store.activeLiveActivityMode {
                    Button {
                        Task { await store.endAllActivities() }
                    } label: {
                        HStack(spacing: 5) {
                            Image(systemName: iconForMode(activeMode))
                                .font(.caption2.weight(.bold))
                            if activeMode == .parking, let end = store.activeParkingEndDate {
                                let now = Date()
                                if end > now {
                                    Text(timerInterval: now...end, countsDown: true)
                                        .font(.caption2.monospacedDigit().weight(.bold))
                                } else {
                                    Text("Abgelaufen")
                                        .font(.caption2.weight(.bold))
                                }
                            } else {
                                Text(labelForMode(activeMode))
                                    .font(.caption2.weight(.bold))
                            }
                            Image(systemName: "xmark.circle.fill")
                                .font(.caption2)
                                .opacity(0.75)
                        }
                        .foregroundStyle(colorForMode(activeMode))
                        .padding(.horizontal, 10)
                        .padding(.vertical, 6)
                        .background(colorForMode(activeMode).opacity(0.16), in: Capsule())
                    }
                    .buttonStyle(.plain)
                } else {
                    Button {
                        showParkingSheet = true
                    } label: {
                        Label("Parkuhr", systemImage: "parkingsign.circle.fill")
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(.cyan)
                            .padding(.horizontal, 10)
                            .padding(.vertical, 6)
                            .background(Color.cyan.opacity(0.16), in: Capsule())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.horizontal, 12)
        } else {
            HStack(spacing: 8) {
                Image(systemName: "antenna.radiowaves.left.and.right")
                    .font(.caption)
                    .foregroundStyle(.secondary)
                Text("Autowerk bereit · Server verbinden")
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.secondary)
                Spacer()
            }
            .padding(.horizontal, 12)
        }
    }

    private func iconForMode(_ mode: AutowerkActivityAttributes.Mode) -> String {
        switch mode {
        case .emergency: return "shield.lefthalf.filled"
        case .parking: return "parkingsign.circle.fill"
        case .research: return "globe.europe.africa.fill"
        }
    }

    private func labelForMode(_ mode: AutowerkActivityAttributes.Mode) -> String {
        switch mode {
        case .emergency: return "Notfall aktiv"
        case .parking: return "Parkuhr"
        case .research: return "Recherche"
        }
    }

    private func colorForMode(_ mode: AutowerkActivityAttributes.Mode) -> Color {
        switch mode {
        case .emergency: return .red
        case .parking: return .cyan
        case .research: return .indigo
        }
    }
}

// MARK: - Vehicle Switcher Toolbar Menu

public struct VehicleSwitcherMenu: View {
    @Environment(AutowerkStore.self) private var store

    public init() {}

    public var body: some View {
        Menu {
            if store.vehicles.isEmpty {
                Text("Keine Fahrzeuge geladen")
            } else {
                ForEach(store.vehicles) { vehicle in
                    Button {
                        Task { await store.selectVehicle(id: vehicle.id) }
                    } label: {
                        HStack {
                            Text(vehicle.displayTitle)
                            if let plate = vehicle.licensePlate, !plate.isEmpty {
                                Text("(\(plate))")
                            }
                            if vehicle.id == store.selectedVehicleId {
                                Image(systemName: "checkmark")
                            }
                        }
                    }
                }
            }

            Divider()

            Button {
                Task { await store.refreshAll() }
            } label: {
                Label("Jetzt synchronisieren", systemImage: "arrow.clockwise")
            }
        } label: {
            HStack(spacing: 5) {
                Image(systemName: "car.2.fill")
                if let active = store.activeVehicle {
                    Text(active.licensePlate?.isEmpty == false ? active.licensePlate! : active.make)
                        .font(.caption.weight(.semibold))
                        .lineLimit(1)
                }
            }
        }
    }
}

// MARK: - Quick Mileage Update Sheet

public struct MileageUpdateSheet: View {
    @Environment(AutowerkStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    let vehicle: Vehicle
    @State private var mileageText: String
    @State private var noteText: String = ""
    @State private var isSaving = false
    @State private var errorText: String?

    public init(vehicle: Vehicle) {
        self.vehicle = vehicle
        _mileageText = State(initialValue: String(vehicle.currentMileageKm))
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section("Aktueller Kilometerstand") {
                    TextField("z. B. 84500", text: $mileageText)
                        .keyboardType(.numberPad)
                        .font(.title2.monospacedDigit().weight(.bold))

                    TextField("Notiz (optional, z. B. Nach Urlaubsfahrt)", text: $noteText)
                }

                Section {
                    LabeledContent("Bisheriger Stand", value: AutowerkFormat.km(vehicle.currentMileageKm))
                    LabeledContent("Fahrzeug", value: vehicle.displayTitle)
                }

                if let errorText {
                    Section {
                        Text(errorText)
                            .foregroundStyle(.red)
                            .font(.footnote)
                    }
                }
            }
            .navigationTitle("km-Stand aktualisieren")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Abbrechen") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(isSaving ? "Speichere…" : "Speichern") {
                        Task { await submit() }
                    }
                    .disabled(isSaving || Int(mileageText.filter(\.isNumber)) == nil)
                }
            }
        }
        .presentationDetents([.medium])
    }

    private func submit() async {
        guard let km = Int(mileageText.filter(\.isNumber)) else { return }
        isSaving = true
        errorText = nil
        defer { isSaving = false }

        do {
            try await store.updateMileage(vehicleId: vehicle.id, km: km, note: noteText)
            dismiss()
        } catch {
            errorText = error.localizedDescription
        }
    }
}

// MARK: - Quick Dynamic Island Parkuhr Sheet

public struct ParkingQuickSheet: View {
    @Environment(AutowerkStore.self) private var store
    @Environment(\.dismiss) private var dismiss

    @State private var selectedMinutes: Int = 60
    @State private var parkingNote: String = ""
    @State private var errorText: String?

    private let presets = [30, 60, 90, 120]

    public init() {}

    public var body: some View {
        NavigationStack {
            VStack(spacing: 20) {
                VStack(spacing: 6) {
                    Image(systemName: "parkingsign.circle.fill")
                        .font(.system(size: 46))
                        .foregroundStyle(.cyan)
                    Text("Parkuhr in Dynamic Island")
                        .font(.title3.weight(.bold))
                    Text("Tickt live im Sperrbildschirm & oben in der Dynamic Island herunter.")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                        .multilineTextAlignment(.center)
                }
                .padding(.top, 8)

                AdaptiveGlassContainer(spacing: 10) {
                    HStack(spacing: 10) {
                        ForEach(presets, id: \.self) { minutes in
                            let isSelected = selectedMinutes == minutes
                            Button {
                                selectedMinutes = minutes
                            } label: {
                                VStack(spacing: 2) {
                                    Text("\(minutes)")
                                        .font(.title3.monospacedDigit().weight(.bold))
                                    Text("Min.")
                                        .font(.caption2)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .foregroundStyle(isSelected ? .cyan : .primary)
                            }
                            .buttonStyle(.plain)
                            .liquidGlassCard(
                                cornerRadius: 16,
                                tint: isSelected ? .cyan.opacity(0.28) : nil,
                                interactive: true
                            )
                        }
                    }
                }

                TextField("Parkplatz-Notiz (z. B. Parkhaus P2 · Ebene 3)", text: $parkingNote)
                    .textFieldStyle(.roundedBorder)

                if let errorText {
                    Text(errorText)
                        .font(.caption)
                        .foregroundStyle(.red)
                }

                Button {
                    Task {
                        do {
                            try await store.startParkingActivity(
                                minutes: selectedMinutes,
                                note: parkingNote.isEmpty ? nil : parkingNote
                            )
                            dismiss()
                        } catch {
                            errorText = error.localizedDescription
                        }
                    }
                } label: {
                    Label("Parkuhr (\(selectedMinutes) Min.) starten", systemImage: "timer")
                        .font(.headline)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 6)
                }
                .tint(.cyan)
                .disabled(store.activeVehicle == nil)
                .liquidGlassProminentButton()

                if store.activeLiveActivityMode != nil {
                    Button("Aktive Live-Aktivität beenden", role: .destructive) {
                        Task {
                            await store.endAllActivities()
                            dismiss()
                        }
                    }
                    .liquidGlassButton()
                }

                Spacer()
            }
            .padding(20)
            .navigationTitle("Parkschein-Timer")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Schließen") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium])
    }
}
