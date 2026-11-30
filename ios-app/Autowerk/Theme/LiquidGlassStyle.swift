import SwiftUI
import UIKit

// MARK: - iOS 26 Liquid Glass Feature Detection

public enum LiquidGlassSupport {
    public static var isAvailable: Bool {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            return true
        }
        #endif
        return false
    }
}

#if compiler(>=6.2)
@available(iOS 26.0, *)
private func resolveGlass(clear: Bool = false, tint: Color? = nil, interactive: Bool = false) -> Glass {
    var glass: Glass = clear ? .clear : .regular
    if let tint {
        glass = glass.tint(tint)
    }
    if interactive {
        glass = glass.interactive()
    }
    return glass
}
#endif

// MARK: - Liquid Glass ViewModifiers

public struct LiquidGlassCardModifier: ViewModifier {
    let cornerRadius: CGFloat
    let tint: Color?
    let interactive: Bool

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content
                .glassEffect(
                    resolveGlass(tint: tint, interactive: interactive),
                    in: .rect(cornerRadius: cornerRadius)
                )
        } else {
            fallbackView(content)
        }
        #else
        fallbackView(content)
        #endif
    }

    @ViewBuilder
    private func fallbackView(_ content: Content) -> some View {
        content
            .background {
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(.ultraThinMaterial)
                    .overlay {
                        if let tint {
                            RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                                .fill(tint.opacity(0.10))
                        }
                    }
                    .overlay {
                        RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                            .strokeBorder(
                                LinearGradient(
                                    colors: [
                                        Color.white.opacity(0.36),
                                        Color.white.opacity(0.08)
                                    ],
                                    startPoint: .topLeading,
                                    endPoint: .bottomTrailing
                                ),
                                lineWidth: 1
                            )
                    }
            }
            .shadow(color: .black.opacity(0.08), radius: 14, x: 0, y: 6)
    }
}

public struct LiquidGlassCapsuleModifier: ViewModifier {
    let tint: Color?
    let interactive: Bool

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content
                .glassEffect(
                    resolveGlass(tint: tint, interactive: interactive),
                    in: .capsule
                )
        } else {
            fallbackView(content)
        }
        #else
        fallbackView(content)
        #endif
    }

    @ViewBuilder
    private func fallbackView(_ content: Content) -> some View {
        content
            .background {
                Capsule()
                    .fill(.ultraThinMaterial)
                    .overlay {
                        if let tint {
                            Capsule().fill(tint.opacity(0.14))
                        }
                    }
                    .overlay {
                        Capsule()
                            .strokeBorder(Color.white.opacity(0.28), lineWidth: 1)
                    }
            }
            .shadow(color: .black.opacity(0.07), radius: 8, x: 0, y: 4)
    }
}

public struct LiquidGlassCircleModifier: ViewModifier {
    let clear: Bool
    let tint: Color?
    let interactive: Bool

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content
                .glassEffect(
                    resolveGlass(clear: clear, tint: tint, interactive: interactive),
                    in: .circle
                )
        } else {
            fallbackView(content)
        }
        #else
        fallbackView(content)
        #endif
    }

    @ViewBuilder
    private func fallbackView(_ content: Content) -> some View {
        content
            .background {
                Circle()
                    .fill(.ultraThinMaterial)
                    .overlay {
                        if let tint {
                            Circle().fill(tint.opacity(0.14))
                        }
                    }
                    .overlay {
                        Circle().strokeBorder(Color.white.opacity(0.28), lineWidth: 1)
                    }
            }
    }
}

public struct LiquidGlassButtonModifier: ViewModifier {
    let prominent: Bool

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            if prominent {
                content.buttonStyle(.glassProminent)
            } else {
                content.buttonStyle(.glass)
            }
        } else {
            fallbackButton(content)
        }
        #else
        fallbackButton(content)
        #endif
    }

    @ViewBuilder
    private func fallbackButton(_ content: Content) -> some View {
        if prominent {
            content.buttonStyle(.borderedProminent)
        } else {
            content.buttonStyle(.bordered)
        }
    }
}

public struct LiquidGlassMorphIDModifier<ID: Hashable & Sendable>: ViewModifier {
    let id: ID
    let namespace: Namespace.ID

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content.glassEffectID(id, in: namespace)
        } else {
            content
        }
        #else
        content
        #endif
    }
}

// MARK: - GlassEffectContainer Wrapper

public struct AdaptiveGlassContainer<Content: View>: View {
    private let spacing: CGFloat
    private let content: () -> Content

    public init(spacing: CGFloat = 16, @ViewBuilder content: @escaping () -> Content) {
        self.spacing = spacing
        self.content = content
    }

    public var body: some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            GlassEffectContainer(spacing: spacing) {
                content()
            }
        } else {
            content()
        }
        #else
        content()
        #endif
    }
}

// MARK: - TabView Liquid Glass Modifiers (iOS 26 tabBarMinimizeBehavior + tabViewBottomAccessory)

public struct AdaptiveTabBarModifiers<Accessory: View>: ViewModifier {
    private let accessory: () -> Accessory

    public init(@ViewBuilder accessory: @escaping () -> Accessory) {
        self.accessory = accessory
    }

    public func body(content: Content) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            content
                .tabBarMinimizeBehavior(.onScrollDown)
                .tabViewBottomAccessory {
                    accessory()
                }
        } else {
            content
        }
        #else
        content
        #endif
    }
}

// MARK: - View Extensions

public extension View {
    /// Schwebendes Liquid-Glass-Element (für Hero-Karten, Aktionsleisten, schwebende Overlays).
    func liquidGlassCard(
        cornerRadius: CGFloat = 22,
        tint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        modifier(LiquidGlassCardModifier(cornerRadius: cornerRadius, tint: tint, interactive: interactive))
    }

    /// Schwebende Liquid-Glass-Pille (Filter-Pills, Quick-Action-Pills, Status-Badges).
    func liquidGlassCapsule(
        tint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        modifier(LiquidGlassCapsuleModifier(tint: tint, interactive: interactive))
    }

    /// Runder Liquid-Glass-Container (z. B. Icon-Buttons über Media/Hero).
    func liquidGlassCircle(
        clear: Bool = false,
        tint: Color? = nil,
        interactive: Bool = false
    ) -> some View {
        modifier(LiquidGlassCircleModifier(clear: clear, tint: tint, interactive: interactive))
    }

    /// Standard Apple iOS 26 `.buttonStyle(.glass)` mit iOS 18 Fallback.
    func liquidGlassButton() -> some View {
        modifier(LiquidGlassButtonModifier(prominent: false))
    }

    /// Prominenter Apple iOS 26 `.buttonStyle(.glassProminent)` mit iOS 18 Fallback.
    func liquidGlassProminentButton() -> some View {
        modifier(LiquidGlassButtonModifier(prominent: true))
    }

    /// Morphing-ID für `GlassEffectContainer` unter iOS 26+.
    func liquidGlassMorphID<ID: Hashable & Sendable>(_ id: ID, in namespace: Namespace.ID) -> some View {
        modifier(LiquidGlassMorphIDModifier(id: id, namespace: namespace))
    }

    /// Wendet iOS 26 `.tabBarMinimizeBehavior(.onScrollDown)` + `.tabViewBottomAccessory` an.
    func adaptiveTabBar<Accessory: View>(@ViewBuilder accessory: @escaping () -> Accessory) -> some View {
        modifier(AdaptiveTabBarModifiers(accessory: accessory))
    }

    /// Ruhige, gut lesbare Inhaltskarte für scrollbare Bereiche (Apple HIG konform:
    /// Liquid Glass bleibt auf Navigation, Floating Bars & Hero-Overlays fokussiert).
    func autowerkContentCard(cornerRadius: CGFloat = 20) -> some View {
        self
            .padding(16)
            .background(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .fill(Color(uiColor: .secondarySystemGroupedBackground))
            )
            .overlay(
                RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
                    .strokeBorder(Color.primary.opacity(0.06), lineWidth: 1)
            )
    }
}

// MARK: - Ambient Background

public struct AutowerkAmbientBackground: View {
    @Environment(\.colorScheme) private var colorScheme

    public init() {}

    public var body: some View {
        ZStack {
            Color(uiColor: .systemGroupedBackground)
                .ignoresSafeArea()

            RadialGradient(
                colors: [
                    Color.blue.opacity(colorScheme == .dark ? 0.22 : 0.10),
                    Color.cyan.opacity(colorScheme == .dark ? 0.10 : 0.04),
                    Color.clear
                ],
                center: .topTrailing,
                startRadius: 20,
                endRadius: 380
            )
            .ignoresSafeArea()

            RadialGradient(
                colors: [
                    Color.indigo.opacity(colorScheme == .dark ? 0.18 : 0.06),
                    Color.clear
                ],
                center: .bottomLeading,
                startRadius: 10,
                endRadius: 340
            )
            .ignoresSafeArea()
        }
    }
}

// MARK: - Color & Severity Helpers

public extension Color {
    init(hex: String) {
        let cleaned = hex
            .trimmingCharacters(in: .whitespacesAndNewlines)
            .replacingOccurrences(of: "#", with: "")
        var rgb: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&rgb)

        let r, g, b: Double
        switch cleaned.count {
        case 6:
            r = Double((rgb & 0xFF0000) >> 16) / 255.0
            g = Double((rgb & 0x00FF00) >> 8) / 255.0
            b = Double(rgb & 0x0000FF) / 255.0
        default:
            r = 0.39
            g = 0.45
            b = 0.55
        }
        self.init(.sRGB, red: r, green: g, blue: b, opacity: 1.0)
    }
}

public extension AlertSeverity {
    var color: Color {
        switch self {
        case .urgent: return .red
        case .warning: return .orange
        case .info: return .blue
        case .ok: return .green
        }
    }

    var iconName: String {
        switch self {
        case .urgent: return "exclamationmark.triangle.fill"
        case .warning: return "exclamationmark.circle.fill"
        case .info: return "info.circle.fill"
        case .ok: return "checkmark.circle.fill"
        }
    }
}

// MARK: - Deutsches Euro-Kennzeichen

public struct GermanLicensePlateView: View {
    public let plate: String
    public var compact: Bool = false

    public init(plate: String, compact: Bool = false) {
        self.plate = plate
        self.compact = compact
    }

    public var body: some View {
        HStack(spacing: 0) {
            // Blauer EU-Balken mit "D"
            VStack(spacing: compact ? 1 : 2) {
                Image(systemName: "star.circle")
                    .font(.system(size: compact ? 7 : 9, weight: .bold))
                    .foregroundStyle(.yellow)
                Text("D")
                    .font(.system(size: compact ? 8 : 10, weight: .heavy, design: .rounded))
                    .foregroundStyle(.white)
            }
            .frame(width: compact ? 16 : 22)
            .frame(maxHeight: .infinity)
            .background(Color(red: 0.0, green: 0.24, blue: 0.65))

            Text(plate.uppercased())
                .font(.system(size: compact ? 12 : 15, weight: .black, design: .monospaced))
                .tracking(compact ? 0.5 : 1.0)
                .foregroundStyle(Color(red: 0.08, green: 0.09, blue: 0.12))
                .padding(.horizontal, compact ? 7 : 10)
                .padding(.vertical, compact ? 3 : 5)
                .background(Color.white)
        }
        .fixedSize(horizontal: true, vertical: true)
        .clipShape(RoundedRectangle(cornerRadius: compact ? 5 : 6, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: compact ? 5 : 6, style: .continuous)
                .strokeBorder(Color(red: 0.12, green: 0.14, blue: 0.18), lineWidth: compact ? 1.2 : 1.6)
        )
        .shadow(color: .black.opacity(0.12), radius: 3, x: 0, y: 1)
    }
}

// MARK: - Offizielle StVZO TÜV-Plakette

public struct TuvPlaketteView: View {
    public let dueMonth: Int?
    public let dueYear: Int?
    public let colorHex: String
    public var size: CGFloat = 92

    public init(dueMonth: Int?, dueYear: Int?, colorHex: String, size: CGFloat = 92) {
        self.dueMonth = dueMonth
        self.dueYear = dueYear
        self.colorHex = colorHex
        self.size = size
    }

    private var shortYearText: String {
        guard let dueYear else { return "--" }
        return String(format: "%02d", dueYear % 100)
    }

    private var baseColor: Color {
        Color(hex: colorHex)
    }

    public var body: some View {
        let month = dueMonth ?? 12
        ZStack {
            // Grundscheibe in amtlicher Jahresfarbe
            Circle()
                .fill(
                    RadialGradient(
                        colors: [baseColor.opacity(0.92), baseColor],
                        center: .topLeading,
                        startRadius: size * 0.08,
                        endRadius: size * 0.65
                    )
                )

            // Schwarzer Markierungssektor um die 12 (wie echte HU-Plakette oben am Monat)
            Circle()
                .trim(from: 0.68, to: 0.82)
                .stroke(Color.black.opacity(0.85), lineWidth: size * 0.11)
                .padding(size * 0.065)

            // 12 Monatsziffern auf dem äußeren Ring – fälliger Monat steht auf 12 Uhr
            ForEach(1...12, id: \.self) { m in
                let offsetSteps = (m - month + 12) % 12
                let angleDegrees = Double(offsetSteps) * 30.0 - 90.0
                let radians = angleDegrees * .pi / 180.0
                let radius = size * 0.37
                let isDueMonth = (m == month && dueMonth != nil)

                Text("\(m)")
                    .font(.system(size: size * 0.105, weight: isDueMonth ? .black : .bold, design: .rounded))
                    .foregroundStyle(isDueMonth ? Color.white : Color.black.opacity(0.82))
                    .position(
                        x: size / 2 + CGFloat(cos(radians)) * radius,
                        y: size / 2 + CGFloat(sin(radians)) * radius
                    )
            }

            // Innerer Ring & zweistellige Jahreszahl
            Circle()
                .strokeBorder(Color.black.opacity(0.72), lineWidth: max(1.2, size * 0.02))
                .frame(width: size * 0.46, height: size * 0.46)

            Text(shortYearText)
                .font(.system(size: size * 0.25, weight: .black, design: .rounded))
                .foregroundStyle(Color.black.opacity(0.88))

            // Äußerer Rand
            Circle()
                .strokeBorder(Color.black.opacity(0.75), lineWidth: max(1.5, size * 0.028))
        }
        .frame(width: size, height: size)
        .shadow(color: baseColor.opacity(0.32), radius: 10, x: 0, y: 4)
        .accessibilityLabel(
            dueMonth != nil && dueYear != nil
            ? "TÜV-Plakette fällig \(String(format: "%02d", dueMonth!))/\(dueYear!)"
            : "TÜV-Plakette nicht eingetragen"
        )
    }
}
