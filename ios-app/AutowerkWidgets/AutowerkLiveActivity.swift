import ActivityKit
import SwiftUI
import WidgetKit

struct AutowerkLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: AutowerkActivityAttributes.self) { context in
            LockScreenLiveActivityView(context: context)
                .activityBackgroundTint(lockScreenBackgroundTint(for: context.state.mode))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    expandedLeading(context: context)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    expandedTrailing(context: context)
                }
                DynamicIslandExpandedRegion(.center) {
                    expandedCenter(context: context)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    expandedBottom(context: context)
                }
            } compactLeading: {
                compactLeading(context: context)
            } compactTrailing: {
                compactTrailing(context: context)
            } minimal: {
                minimalView(context: context)
            }
            .keylineTint(accentColor(for: context.state.mode))
        }
    }

    // MARK: - Compact Leading

    @ViewBuilder
    private func compactLeading(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            HStack(spacing: 4) {
                Image(systemName: "shield.lefthalf.filled")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.red)
                Text(shortPlate(context.attributes.licensePlate))
                    .font(.caption2.monospaced().weight(.bold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
            }

        case .parking:
            Image(systemName: "parkingsign.circle.fill")
                .font(.body.weight(.semibold))
                .foregroundStyle(.cyan)

        case .research:
            Image(systemName: "globe.europe.africa.fill")
                .font(.body.weight(.semibold))
                .foregroundStyle(.indigo)
        }
    }

    // MARK: - Compact Trailing

    @ViewBuilder
    private func compactTrailing(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            Text(shortProvider(context.state.providerName))
                .font(.caption2.weight(.bold))
                .foregroundStyle(.red)
                .lineLimit(1)

        case .parking:
            if let start = context.state.parkingStartDate,
               let end = context.state.parkingEndDate,
               end > start {
                Text(timerInterval: start...end, countsDown: true)
                    .font(.caption.monospacedDigit().weight(.bold))
                    .foregroundStyle(.cyan)
                    .multilineTextAlignment(.trailing)
                    .frame(maxWidth: 56, alignment: .trailing)
            } else {
                Text("Aktiv")
                    .font(.caption2.weight(.bold))
                    .foregroundStyle(.cyan)
            }

        case .research:
            Text("\(clampedProgress(context.state.researchProgress))%")
                .font(.caption.monospacedDigit().weight(.bold))
                .foregroundStyle(.indigo)
        }
    }

    // MARK: - Minimal

    @ViewBuilder
    private func minimalView(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            Image(systemName: "shield.lefthalf.filled")
                .font(.caption.weight(.bold))
                .foregroundStyle(.red)
        case .parking:
            Image(systemName: "parkingsign.circle.fill")
                .font(.caption.weight(.bold))
                .foregroundStyle(.cyan)
        case .research:
            Image(systemName: "globe.europe.africa.fill")
                .font(.caption.weight(.bold))
                .foregroundStyle(.indigo)
        }
    }

    // MARK: - Expanded Leading

    @ViewBuilder
    private func expandedLeading(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            HStack(spacing: 6) {
                Image(systemName: "shield.lefthalf.filled")
                    .font(.title3)
                    .foregroundStyle(.red)
                VStack(alignment: .leading, spacing: 1) {
                    Text(context.attributes.licensePlate)
                        .font(.caption.monospaced().weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                    Text(context.attributes.vehicleName)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

        case .parking:
            HStack(spacing: 6) {
                Image(systemName: "parkingsign.circle.fill")
                    .font(.title3)
                    .foregroundStyle(.cyan)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Parkuhr")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                    Text(context.attributes.licensePlate)
                        .font(.caption2.monospaced())
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }

        case .research:
            HStack(spacing: 6) {
                Image(systemName: "globe.europe.africa.fill")
                    .font(.title3)
                    .foregroundStyle(.indigo)
                VStack(alignment: .leading, spacing: 1) {
                    Text("Recherche")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(.white)
                    Text(context.attributes.vehicleName)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
            }
        }
    }

    // MARK: - Expanded Trailing

    @ViewBuilder
    private func expandedTrailing(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            VStack(alignment: .trailing, spacing: 1) {
                Text(context.state.providerName ?? "Versicherung")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.white)
                    .lineLimit(1)
                Text(coverageSummary(state: context.state))
                    .font(.caption2)
                    .foregroundStyle(.red.opacity(0.95))
                    .lineLimit(1)
            }

        case .parking:
            if let start = context.state.parkingStartDate,
               let end = context.state.parkingEndDate,
               end > start {
                VStack(alignment: .trailing, spacing: 1) {
                    Text(timerInterval: start...end, countsDown: true)
                        .font(.title3.monospacedDigit().weight(.bold))
                        .foregroundStyle(.cyan)
                        .multilineTextAlignment(.trailing)
                    Text("bis \(end, style: .time)")
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                }
            } else {
                Text("Läuft")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(.cyan)
            }

        case .research:
            Text("\(clampedProgress(context.state.researchProgress)) %")
                .font(.title3.monospacedDigit().weight(.bold))
                .foregroundStyle(.indigo)
        }
    }

    // MARK: - Expanded Center

    @ViewBuilder
    private func expandedCenter(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            if let policy = context.state.policyNumber, !policy.isEmpty {
                VStack(spacing: 1) {
                    Text("POLICEN-NR.")
                        .font(.system(size: 9, weight: .semibold))
                        .foregroundStyle(.secondary)
                    Text(policy)
                        .font(.subheadline.monospaced().weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(1)
                        .minimumScaleFactor(0.75)
                }
            } else {
                Text("Notfallkarte aktiv")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white)
            }

        case .parking:
            Text(context.state.parkingNote ?? "Parkschein läuft")
                .font(.caption.weight(.semibold))
                .foregroundStyle(.white)
                .lineLimit(1)

        case .research:
            Text(context.state.researchStep ?? "Suche Wartungsintervalle…")
                .font(.caption2.weight(.medium))
                .foregroundStyle(.white)
                .lineLimit(1)
        }
    }

    // MARK: - Expanded Bottom

    @ViewBuilder
    private func expandedBottom(context: ActivityViewContext<AutowerkActivityAttributes>) -> some View {
        switch context.state.mode {
        case .emergency:
            VStack(spacing: 8) {
                if let vin = context.attributes.vin, !vin.isEmpty {
                    HStack {
                        Text("FIN")
                            .font(.caption2.weight(.semibold))
                            .foregroundStyle(.secondary)
                        Spacer()
                        Text(vin)
                            .font(.caption2.monospaced().weight(.semibold))
                            .foregroundStyle(.white.opacity(0.9))
                            .lineLimit(1)
                    }
                }

                if let url = telURL(from: context.state.claimsPhone ?? context.state.roadsidePhone) {
                    Link(destination: url) {
                        HStack(spacing: 6) {
                            Image(systemName: "phone.fill")
                            Text("24h Schadenhotline anrufen")
                                .fontWeight(.bold)
                        }
                        .font(.caption)
                        .foregroundStyle(.white)
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 8)
                        .background(Color.red, in: Capsule())
                    }
                }
            }
            .padding(.top, 2)

        case .parking:
            if let start = context.state.parkingStartDate,
               let end = context.state.parkingEndDate,
               end > start {
                ProgressView(
                    timerInterval: start...end,
                    countsDown: true,
                    label: { EmptyView() },
                    currentValueLabel: { EmptyView() }
                )
                .progressViewStyle(.linear)
                .tint(.cyan)
                .padding(.top, 4)
            }

        case .research:
            ProgressView(value: Double(clampedProgress(context.state.researchProgress)), total: 100)
                .progressViewStyle(.linear)
                .tint(.indigo)
                .padding(.top, 4)
        }
    }

    // MARK: - Helpers

    private func accentColor(for mode: AutowerkActivityAttributes.Mode) -> Color {
        switch mode {
        case .emergency: return .red
        case .parking: return .cyan
        case .research: return .indigo
        }
    }

    private func lockScreenBackgroundTint(for mode: AutowerkActivityAttributes.Mode) -> Color {
        switch mode {
        case .emergency: return Color(red: 0.18, green: 0.04, blue: 0.06).opacity(0.92)
        case .parking: return Color(red: 0.04, green: 0.12, blue: 0.20).opacity(0.92)
        case .research: return Color(red: 0.08, green: 0.09, blue: 0.22).opacity(0.92)
        }
    }

    private func shortPlate(_ plate: String) -> String {
        let trimmed = plate.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.count <= 10 ? trimmed : String(trimmed.prefix(10))
    }

    private func shortProvider(_ provider: String?) -> String {
        guard let provider, !provider.isEmpty else { return "Notfall" }
        let firstWord = provider.split(separator: " ").first.map(String.init) ?? provider
        return firstWord.count <= 10 ? firstWord : String(firstWord.prefix(10))
    }

    private func coverageSummary(state: AutowerkActivityAttributes.ContentState) -> String {
        [state.coverageLabel, state.deductibleSummary]
            .compactMap { $0 }
            .filter { !$0.isEmpty }
            .joined(separator: " · ")
    }

    private func clampedProgress(_ raw: Int?) -> Int {
        max(0, min(100, raw ?? 0))
    }
}

// MARK: - Lock Screen Live Activity Banner

private struct LockScreenLiveActivityView: View {
    let context: ActivityViewContext<AutowerkActivityAttributes>

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            switch context.state.mode {
            case .emergency:
                emergencyLockScreen
            case .parking:
                parkingLockScreen
            case .research:
                researchLockScreen
            }
        }
        .padding(16)
        .foregroundStyle(.white)
    }

    private var emergencyLockScreen: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center) {
                Label("UNFALL- & PANNEN-NOTFALLKARTE", systemImage: "shield.lefthalf.filled")
                    .font(.caption2.weight(.heavy))
                    .foregroundStyle(.red)
                Spacer()
                Text(context.attributes.licensePlate)
                    .font(.caption.monospaced().weight(.black))
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(Color.white, in: RoundedRectangle(cornerRadius: 5, style: .continuous))
                    .foregroundStyle(.black)
            }

            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.providerName ?? "Versicherung")
                        .font(.headline.weight(.bold))
                    Text(
                        [context.state.coverageLabel, context.state.deductibleSummary]
                            .compactMap { $0 }
                            .filter { !$0.isEmpty }
                            .joined(separator: " · ")
                    )
                    .font(.caption)
                    .foregroundStyle(.white.opacity(0.8))
                }
                Spacer()
                Text(context.attributes.vehicleName)
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.8))
            }

            if let policy = context.state.policyNumber, !policy.isEmpty {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Versicherungsscheinnummer")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.65))
                    Text(policy)
                        .font(.title3.monospaced().weight(.bold))
                }
                .padding(.horizontal, 10)
                .padding(.vertical, 7)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.white.opacity(0.10), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            }

            if let vin = context.attributes.vin, !vin.isEmpty {
                HStack {
                    Text("FIN / VIN")
                        .font(.caption2)
                        .foregroundStyle(.white.opacity(0.65))
                    Spacer()
                    Text(vin)
                        .font(.caption.monospaced().weight(.semibold))
                }
            }

            if let url = telURL(from: context.state.claimsPhone ?? context.state.roadsidePhone) {
                Link(destination: url) {
                    HStack {
                        Image(systemName: "phone.fill")
                        Text("24h Schadenhotline anrufen")
                            .fontWeight(.bold)
                        if let phone = context.state.claimsPhone ?? context.state.roadsidePhone {
                            Spacer()
                            Text(phone)
                                .font(.caption2.monospacedDigit())
                        }
                    }
                    .font(.subheadline)
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 10)
                    .background(Color.red, in: Capsule())
                }
            }
        }
    }

    private var parkingLockScreen: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Parkuhr aktiv", systemImage: "parkingsign.circle.fill")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.cyan)
                Spacer()
                Text(context.attributes.licensePlate)
                    .font(.caption.monospaced().weight(.bold))
                    .foregroundStyle(.white.opacity(0.85))
            }

            HStack(alignment: .firstTextBaseline) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(context.state.parkingNote ?? "Parkschein läuft")
                        .font(.headline)
                        .lineLimit(1)
                    if let end = context.state.parkingEndDate {
                        Text("Läuft ab um \(end, style: .time) Uhr")
                            .font(.caption)
                            .foregroundStyle(.white.opacity(0.75))
                    }
                }
                Spacer()
                if let start = context.state.parkingStartDate,
                   let end = context.state.parkingEndDate,
                   end > start {
                    Text(timerInterval: start...end, countsDown: true)
                        .font(.title2.monospacedDigit().weight(.bold))
                        .foregroundStyle(.cyan)
                }
            }

            if let start = context.state.parkingStartDate,
               let end = context.state.parkingEndDate,
               end > start {
                ProgressView(
                    timerInterval: start...end,
                    countsDown: true,
                    label: { EmptyView() },
                    currentValueLabel: { EmptyView() }
                )
                .progressViewStyle(.linear)
                .tint(.cyan)
            }
        }
    }

    private var researchLockScreen: some View {
        let progress = max(0, min(100, context.state.researchProgress ?? 0))
        return VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Online-Wartungsrecherche", systemImage: "globe.europe.africa.fill")
                    .font(.subheadline.weight(.bold))
                    .foregroundStyle(.indigo)
                Spacer()
                Text("\(progress) %")
                    .font(.headline.monospacedDigit().weight(.bold))
                    .foregroundStyle(.indigo)
            }

            Text(context.attributes.vehicleName)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.white.opacity(0.8))

            ProgressView(value: Double(progress), total: 100)
                .progressViewStyle(.linear)
                .tint(.indigo)

            Text(context.state.researchStep ?? "Analysiere Herstellervorgaben…")
                .font(.caption)
                .foregroundStyle(.white.opacity(0.85))
                .lineLimit(2)
        }
    }
}

private func telURL(from raw: String?) -> URL? {
    guard let raw else { return nil }
    let cleaned = raw
        .trimmingCharacters(in: .whitespacesAndNewlines)
        .filter { $0.isNumber || $0 == "+" }
    guard !cleaned.isEmpty else { return nil }
    return URL(string: "tel://\(cleaned)")
}
