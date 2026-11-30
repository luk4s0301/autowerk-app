import SwiftUI

public struct SettingsView: View {
    @Environment(AutowerkStore.self) private var store

    @State private var urlDraft: String = ""
    @State private var parkingNoteDraft: String = ""
    @State private var isTestingConnection = false
    @State private var testFeedback: String?
    @State private var liveActivityError: String?

    public init() {}

    public var body: some View {
        NavigationStack {
            ZStack {
                AutowerkAmbientBackground()

                ScrollView {
                    VStack(spacing: 18) {
                        serverConnectionCard
                        dynamicIslandControlCard
                        appAndSideloadInfoCard
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 32)
                }
            }
            .navigationTitle("Server & Island")
            .navigationBarTitleDisplayMode(.large)
            .onAppear {
                urlDraft = store.serverURLString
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

    // MARK: - Server Connection Card

    private var serverConnectionCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("Autowerk-Server", systemImage: "server.rack")
                    .font(.headline)
                Spacer()
                HStack(spacing: 6) {
                    Circle()
                        .fill(store.isConnected ? Color.green : Color.orange)
                        .frame(width: 9, height: 9)
                    Text(store.isConnected ? "Verbunden" : "Getrennt")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(store.isConnected ? .green : .orange)
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 4)
                .background((store.isConnected ? Color.green : Color.orange).opacity(0.14), in: Capsule())
            }

            VStack(alignment: .leading, spacing: 6) {
                Text("Server-Adresse im Heimnetzwerk")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)

                TextField("http://192.168.2.177:3140", text: $urlDraft)
                    .textFieldStyle(.roundedBorder)
                    .keyboardType(.URL)
                    .textInputAutocapitalization(.never)
                    .autocorrectionDisabled()
            }

            HStack(spacing: 10) {
                Button {
                    Task { await saveAndTestServer() }
                } label: {
                    HStack {
                        if isTestingConnection {
                            ProgressView()
                                .controlSize(.small)
                        } else {
                            Image(systemName: "checkmark.icloud.fill")
                        }
                        Text("Speichern & testen")
                            .fontWeight(.semibold)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 4)
                }
                .disabled(isTestingConnection)
                .liquidGlassProminentButton()

                Button {
                    urlDraft = AutowerkStore.defaultServerURL
                } label: {
                    Text("Standard")
                }
                .liquidGlassButton()
            }

            if let testFeedback {
                Text(testFeedback)
                    .font(.caption)
                    .foregroundStyle(store.isConnected ? .green : .red)
            }

            if let version = store.serverVersion {
                Text("Backend-Version: v\(version) · Läuft lokal über WLAN (ATS Local Networking aktiv).")
                    .font(.caption2)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(18)
        .liquidGlassCard(cornerRadius: 24, tint: (store.isConnected ? Color.green : Color.blue).opacity(0.14))
    }

    // MARK: - Dynamic Island Live Activity Control Panel

    private var dynamicIslandControlCard: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Label("Dynamic Island Steuerung", systemImage: "iphone.gen3.radiowaves.left.and.right")
                    .font(.headline)
                Spacer()
                if let activeMode = store.activeLiveActivityMode {
                    Text(modeBadgeLabel(activeMode))
                        .font(.caption2.weight(.bold))
                        .foregroundStyle(.cyan)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(Color.cyan.opacity(0.16), in: Capsule())
                }
            }

            if !store.areLiveActivitiesAvailable {
                Text("Hinweis: Live-Aktivitäten sind auf diesem Gerät oder in den iOS-Einstellungen deaktiviert.")
                    .font(.caption)
                    .foregroundStyle(.orange)
            }

            // Aktive Live Activity beenden
            if let mode = store.activeLiveActivityMode {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Aktiv: \(modeBadgeLabel(mode))")
                            .font(.subheadline.weight(.semibold))
                        if mode == .parking, let end = store.activeParkingEndDate {
                            let now = Date()
                            if end > now {
                                Text("Läuft noch \(Text(timerInterval: now...end, countsDown: true))")
                                    .font(.caption.monospacedDigit())
                                    .foregroundStyle(.cyan)
                            }
                        }
                    }
                    Spacer()
                    Button("Beenden", role: .destructive) {
                        Task { await store.endAllActivities() }
                    }
                    .liquidGlassButton()
                }
                .padding(12)
                .background(Color.cyan.opacity(0.10), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
            }

            // Modus 1: Unfall- & Pannen-Notfallkarte
            Button {
                Task {
                    do {
                        try await store.startEmergencyActivity()
                    } catch {
                        liveActivityError = error.localizedDescription
                    }
                }
            } label: {
                HStack {
                    Image(systemName: "shield.lefthalf.filled")
                    Text("Notfallkarte in Dynamic Island starten")
                        .fontWeight(.semibold)
                    Spacer()
                }
                .padding(.vertical, 4)
            }
            .tint(.red)
            .disabled(store.activeVehicle == nil)
            .liquidGlassProminentButton()

            Divider()

            // Modus 2: Parkuhr Presets
            VStack(alignment: .leading, spacing: 8) {
                Label("Parkuhr / Parkschein-Countdown", systemImage: "parkingsign.circle.fill")
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(.cyan)

                TextField("Parkplatz-Notiz (z. B. Parkhaus P2 · Ebene 3)", text: $parkingNoteDraft)
                    .textFieldStyle(.roundedBorder)

                AdaptiveGlassContainer(spacing: 8) {
                    HStack(spacing: 8) {
                        ForEach([30, 60, 90, 120], id: \.self) { minutes in
                            Button("\(minutes) Min") {
                                Task {
                                    do {
                                        try await store.startParkingActivity(
                                            minutes: minutes,
                                            note: parkingNoteDraft.isEmpty ? nil : parkingNoteDraft
                                        )
                                    } catch {
                                        liveActivityError = error.localizedDescription
                                    }
                                }
                            }
                            .font(.caption.weight(.bold))
                            .frame(maxWidth: .infinity)
                            .disabled(store.activeVehicle == nil)
                            .liquidGlassButton()
                        }
                    }
                }
            }
        }
        .autowerkContentCard()
    }

    // MARK: - Sideload & System Info

    private var appAndSideloadInfoCard: some View {
        VStack(alignment: .leading, spacing: 10) {
            Label("App & Sideloading", systemImage: "app.badge.checkmark")
                .font(.headline)

            infoRow("Design-System", value: LiquidGlassSupport.isAvailable ? "iOS 26 Liquid Glass aktiv" : "iOS 18 Material-Fallback")
            infoRow("Bundle ID", value: "de.autowerk.app")
            infoRow("Widgets / Island", value: "de.autowerk.app.widgets")
            infoRow("Sideload-Kompatibel", value: "AltStore · SideStore · Sideloadly")

            Text("Tipp: Wenn dein iPhone im selben WLAN wie dein Autowerk-Server ist, funktionieren Live-Sync, PDF-Uploads und die Dynamic Island Notfallkarte komplett lokal ohne Cloud-Zwang.")
                .font(.caption)
                .foregroundStyle(.secondary)
                .padding(.top, 4)
        }
        .autowerkContentCard()
    }

    private func infoRow(_ label: String, value: String) -> some View {
        HStack {
            Text(label)
                .font(.caption)
                .foregroundStyle(.secondary)
            Spacer()
            Text(value)
                .font(.caption.weight(.semibold))
        }
    }

    private func modeBadgeLabel(_ mode: AutowerkActivityAttributes.Mode) -> String {
        switch mode {
        case .emergency: return "Notfallkarte"
        case .parking: return "Parkuhr"
        case .research: return "Recherche"
        }
    }

    private func saveAndTestServer() async {
        isTestingConnection = true
        testFeedback = nil
        store.serverURLString = urlDraft
        await store.refreshAll()
        isTestingConnection = false

        if store.isConnected {
            testFeedback = "Verbindung erfolgreich! \(store.vehicles.count) Fahrzeug(e) synchronisiert."
        } else {
            testFeedback = store.errorMessage ?? "Server nicht erreichbar."
        }
    }
}
