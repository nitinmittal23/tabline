import SwiftUI

/// The building blocks every screen uses: near-black, frosted white cards, one white button.
enum T {
    static let text = Color(hex: 0xF4F4F5)
    static let text2 = Color(hex: 0xD4D4D8)
    static let muted = Color(hex: 0xADADB3)
    static let green = Color(hex: 0x3DDC97)
    static let red = Color(hex: 0xFF5A5F)
    static let ink = Color(hex: 0x18181A)
    static let card = Color.white.opacity(0.065)
    static let cardBorder = Color.white.opacity(0.08)
    static let raised = Color(hex: 0x222224)
    static let radius: CGFloat = 28

    static func num(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight, design: .monospaced)
    }
    static func ui(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .system(size: size, weight: weight)
    }
}

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}

/// The black backdrop with two faint light pools, like the design.
struct Backdrop: View {
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: 0x020203), Color(hex: 0x040405), Color(hex: 0x09090A)], startPoint: .top, endPoint: .bottom)
            RadialGradient(colors: [.white.opacity(0.07), .clear], center: UnitPoint(x: 0.88, y: 0.16), startRadius: 0, endRadius: 260)
            RadialGradient(colors: [.white.opacity(0.035), .clear], center: UnitPoint(x: 0.06, y: 0.64), startRadius: 0, endRadius: 280)
        }
        .ignoresSafeArea()
    }
}

extension View {
    /// Frosted card: white 6.5% over a blur, hairline border, 28pt corners.
    func card(padding: CGFloat = 16, hero: Bool = false) -> some View {
        self
            .padding(padding)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                RoundedRectangle(cornerRadius: T.radius, style: .continuous)
                    .fill(hero
                          ? AnyShapeStyle(LinearGradient(colors: [.white.opacity(0.13), .white.opacity(0.045), .white.opacity(0.03)], startPoint: .topLeading, endPoint: .bottomTrailing))
                          : AnyShapeStyle(T.card))
                    .background(.ultraThinMaterial.opacity(0.35), in: RoundedRectangle(cornerRadius: T.radius, style: .continuous))
            }
            .overlay(RoundedRectangle(cornerRadius: T.radius, style: .continuous).strokeBorder(T.cardBorder))
    }

    func screen() -> some View {
        self
            .foregroundStyle(T.text)
            .background(Backdrop())
            .toolbar(.hidden, for: .navigationBar)
    }
}
