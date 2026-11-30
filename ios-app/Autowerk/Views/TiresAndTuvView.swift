import SwiftUI

public struct TiresAndTuvView: View {
    @Environment(AutowerkStore.self) private var store

    public init() {}

    public var body: some View {
        NavigationStack {
            ZStack {
                AutowerkAmbientBackground()

                ScrollView {
                    VStack(spacing: 18) {
                        if let overview = store.activeOverview {
                            tuvHeroCard(
                                tuv: overview.tuvStatus,
                                records: store.selectedDetails?.tuv ?? []
                            )

                            brakesSection(brakes: overview.brakes)

                            tiresSection(
                                tireSets: store.selectedDetails?.tires ?? [],
                                analyses: overview.tireAnalyses
                            )
                        } else {
                            ContentUnavailableView(
                                "Kein Fahrzeug geladen",
                                systemImage: "checkmark.seal",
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
            .navigationTitle("TÜV & Räder")
            .navigationBarTitleDisplayMode(.large)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    VehicleSwitcherMenu()
                }
            }
        }
    }

    // MARK: - TÜV / HU Plakette Card

    private func tuvHeroCard(tuv: TuvStatus, records: [TuvRecord]) -> some View {
        let plaketteColor = Color(hex: tuv.plaketteColorHex)

        return VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .center, spacing: 16) {
                TuvPlaketteView(
                    dueMonth: tuv.dueMonth,
                    dueYear: tuv.dueYear,
                    colorHex: tuv.plaketteColorHex,
                    size: 98
                )

                VStack(alignment: .leading, spacing: 6) {
                    Text("Hauptuntersuchung (HU / AU)")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)

                    Text(tuv.humanCountdown)
                        .font(.title3.weight(.bold))
                        .foregroundStyle(tuv.severity.color)

                    HStack(spacing: 6) {
                        Text("Plakette: \(tuv.plaketteColorName)")
                            .font(.caption2.weight(.bold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(plaketteColor.opacity(0.22), in: Capsule())

                        if let month = tuv.dueMonth, let year = tuv.dueYear {
                            Text(String(format: "%02d/%d", month, year))
                                .font(.caption2.monospacedDigit().weight(.bold))
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.primary.opacity(0.08), in: Capsule())
                        }
                    }

                    if let inspector = tuv.lastInspector, !inspector.isEmpty {
                        Text("Letzte Prüfung: \(inspector) · \(AutowerkFormat.shortDate(tuv.lastInspectionDate))")
                            .font(.caption2)
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer(minLength: 0)
            }

            Text(tuv.recommendation)
                .font(.subheadline)
                .foregroundStyle(.primary)

            if !records.isEmpty {
                Divider().opacity(0.4)
                VStack(alignment: .leading, spacing: 6) {
                    Text("Letzte Prüfberichte")
                        .font(.caption.weight(.semibold))
                        .foregroundStyle(.secondary)
                    ForEach(records.prefix(3)) { rec in
                        HStack {
                            Text(AutowerkFormat.shortDate(rec.inspectionDate))
                                .font(.caption.monospacedDigit().weight(.semibold))
                            Text(rec.inspector ?? "HU/AU")
                                .font(.caption)
                                .foregroundStyle(.secondary)
                            Spacer()
                            Text(rec.resultLabel)
                                .font(.caption2.weight(.semibold))
                                .foregroundStyle(rec.result == "bestanden" ? .green : .orange)
                        }
                    }
                }
            }
        }
        .padding(18)
        .liquidGlassCard(cornerRadius: 24, tint: plaketteColor.opacity(0.18))
    }

    // MARK: - Bremsen VA / HA

    private func brakesSection(brakes: BrakesOverview) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Label("Bremsen-Verschleiß", systemImage: "brake.signal")
                .font(.headline)

            brakeAxisCard(brakes.front)
            brakeAxisCard(brakes.rear)

            if let fluid = brakes.fluidStatus {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Label("Bremsflüssigkeit", systemImage: "drop.degreesign.fill")
                            .font(.subheadline.weight(.semibold))
                        Spacer()
                        Text(fluid.humanCountdown)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(fluid.severity.color)
                    }
                    ProgressView(value: min(max(fluid.progressPercent, 0), 100), total: 100)
                        .tint(fluid.severity.color)
                    Text(fluid.recommendation)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .autowerkContentCard()
            }
        }
    }

    private func brakeAxisCard(_ axis: BrakeAxisStatus) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(axis.label)
                .font(.subheadline.weight(.bold))

            brakeMeterRow(
                title: "Bremsbeläge",
                wearPercent: axis.padsWearPercent,
                remainingKm: axis.padsRemainingKm,
                severity: axis.padsSeverity
            )

            brakeMeterRow(
                title: "Bremsscheiben",
                wearPercent: axis.discsWearPercent,
                remainingKm: axis.discsRemainingKm,
                severity: axis.discsSeverity
            )
        }
        .autowerkContentCard()
    }

    private func brakeMeterRow(
        title: String,
        wearPercent: Double,
        remainingKm: Int?,
        severity: AlertSeverity
    ) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            HStack {
                Text(title)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.secondary)
                Spacer()
                if let rem = remainingKm {
                    Text("noch ca. \(AutowerkFormat.km(max(0, rem)))")
                        .font(.caption2.monospacedDigit().weight(.semibold))
                        .foregroundStyle(severity.color)
                }
                Text("\(Int(wearPercent.rounded())) %")
                    .font(.caption2.monospacedDigit().weight(.bold))
                    .foregroundStyle(severity.color)
            }
            ProgressView(value: min(max(wearPercent, 0), 100), total: 100)
                .tint(severity.color)
        }
    }

    // MARK: - Reifensätze & 4-Rad-Profiltiefe

    private func tiresSection(tireSets: [TireSet], analyses: [TireAnalysis]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            HStack {
                Label("Räder & Reifen", systemImage: "tirepressure")
                    .font(.headline)
                Spacer()
                Text("\(max(tireSets.count, analyses.count)) Sätze")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }

            if tireSets.isEmpty && analyses.isEmpty {
                Text("Noch keine Reifensätze eingetragen.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .autowerkContentCard()
            } else if !tireSets.isEmpty {
                ForEach(tireSets) { set in
                    let analysis = analyses.first(where: { $0.tireSetId == set.id })
                    tireSetCard(set: set, analysis: analysis)
                }
            } else {
                ForEach(analyses) { analysis in
                    tireAnalysisOnlyCard(analysis: analysis)
                }
            }
        }
    }

    private func tireSetCard(set: TireSet, analysis: TireAnalysis?) -> some View {
        let seasonColor = colorForSeason(set.season)
        let severityColor = analysis?.severity.color ?? .blue

        return VStack(alignment: .leading, spacing: 12) {
            HStack(alignment: .top) {
                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Label(set.season.displayName, systemImage: set.season.iconName)
                            .font(.caption.weight(.bold))
                            .foregroundStyle(seasonColor)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 4)
                            .background(seasonColor.opacity(0.14), in: Capsule())

                        if set.isMounted {
                            Text("Montiert")
                                .font(.caption2.weight(.bold))
                                .foregroundStyle(.green)
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.green.opacity(0.14), in: Capsule())
                        }
                    }

                    Text([set.brand, set.model].compactMap { $0 }.joined(separator: " "))
                        .font(.headline)

                    Text(set.size)
                        .font(.caption.monospaced())
                        .foregroundStyle(.secondary)
                }

                Spacer()

                if let dot = set.dotCode, !dot.isEmpty {
                    VStack(alignment: .trailing, spacing: 2) {
                        Text("DOT \(dot)")
                            .font(.caption.monospaced().weight(.bold))
                        if let age = analysis?.ageYears {
                            Text(String(format: "%.1f Jahre", age))
                                .font(.caption2)
                                .foregroundStyle(age >= 8 ? .orange : .secondary)
                        }
                    }
                }
            }

            // 4-Rad-Profiltiefe-Grid
            LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 8) {
                treadWheelTile(label: "Vorne Links (VL)", depthMm: set.treadDepthFlMm, season: set.season)
                treadWheelTile(label: "Vorne Rechts (VR)", depthMm: set.treadDepthFrMm, season: set.season)
                treadWheelTile(label: "Hinten Links (HL)", depthMm: set.treadDepthRlMm, season: set.season)
                treadWheelTile(label: "Hinten Rechts (HR)", depthMm: set.treadDepthRrMm, season: set.season)
            }

            // Luftdruck & Lagerort
            HStack(spacing: 14) {
                if let pf = set.pressureFrontBar, let pr = set.pressureRearBar {
                    Label(
                        String(format: "VA %.1f / HA %.1f bar", pf, pr),
                        systemImage: "gauge.with.needle.fill"
                    )
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                }
                if let loc = set.storageLocation, !loc.isEmpty {
                    Label(loc, systemImage: "archivebox")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

            if let analysis {
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: analysis.severity.iconName)
                        .foregroundStyle(severityColor)
                    Text(analysis.recommendation)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(severityColor.opacity(0.10), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
            }
        }
        .autowerkContentCard()
    }

    private func tireAnalysisOnlyCard(analysis: TireAnalysis) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Label(analysis.season.displayName, systemImage: analysis.season.iconName)
                    .font(.caption.weight(.bold))
                    .foregroundStyle(colorForSeason(analysis.season))
                Spacer()
                if let minTread = analysis.minTreadMm {
                    Text(String(format: "Min. %.1f mm", minTread))
                        .font(.caption.monospacedDigit().weight(.bold))
                }
            }
            Text([analysis.brand, analysis.model].compactMap { $0 }.joined(separator: " "))
                .font(.headline)
            Text(analysis.recommendation)
                .font(.caption)
                .foregroundStyle(.secondary)
        }
        .autowerkContentCard()
    }

    private func treadWheelTile(label: String, depthMm: Double?, season: TireSeason) -> some View {
        let recommended: Double = season == .sommer ? 3.0 : 4.0
        let tileColor: Color = {
            guard let depthMm else { return .secondary }
            if depthMm <= 1.8 { return .red }
            if depthMm < recommended { return .orange }
            return .green
        }()

        return HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(label)
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                Text(depthMm.map { String(format: "%.1f mm", $0) } ?? "–")
                    .font(.subheadline.monospacedDigit().weight(.bold))
                    .foregroundStyle(tileColor)
            }
            Spacer()
            Circle()
                .fill(tileColor)
                .frame(width: 8, height: 8)
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 8)
        .background(Color.primary.opacity(0.05), in: RoundedRectangle(cornerRadius: 12, style: .continuous))
    }

    private func colorForSeason(_ season: TireSeason) -> Color {
        switch season {
        case .sommer: return .orange
        case .winter: return .cyan
        case .ganzjahr: return .indigo
        }
    }
}
