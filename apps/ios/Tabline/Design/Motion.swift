import SwiftUI

/// The design's motion vocabulary: rise, pop, count, tick-fill and shine.
/// Everything respects Reduce Motion.

private struct Rise: ViewModifier {
    let delay: Double
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        content
            .opacity(on || reduce ? 1 : 0)
            .offset(y: on || reduce ? 0 : 14)
            .onAppear {
                guard !on else { return }
                withAnimation(.spring(response: 0.5, dampingFraction: 0.86).delay(delay)) { on = true }
            }
    }
}

private struct Pop: ViewModifier {
    let delay: Double
    @State private var on = false
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        content
            .scaleEffect(on || reduce ? 1 : 0.6)
            .opacity(on || reduce ? 1 : 0)
            .onAppear {
                guard !on else { return }
                withAnimation(.spring(response: 0.42, dampingFraction: 0.6).delay(delay)) { on = true }
            }
    }
}

extension View {
    /// Fades up 14pt into place. Use a small stagger (0.05s) down a screen.
    func rise(_ delay: Double = 0) -> some View { modifier(Rise(delay: delay)) }
    /// Springs in from 60%, for faces, stickers and badges.
    func pop(_ delay: Double = 0) -> some View { modifier(Pop(delay: delay)) }
}

/// A number that counts up to its value the first time it appears, then glides between values.
struct CountingMoney: View, @preconcurrency Animatable {
    var cents: Double
    var size: CGFloat
    var showSign: Bool

    var animatableData: Double {
        get { cents }
        set { cents = newValue }
    }

    var body: some View {
        let c = Int(cents.rounded())
        let (whole, frac) = Money.parts(c)
        HStack(alignment: .firstTextBaseline, spacing: 0) {
            if showSign && c != 0 {
                Text(c > 0 ? "+" : "−").font(T.num(size * 0.6)).foregroundStyle(c > 0 ? T.green : T.red).padding(.trailing, 2)
            }
            Text(whole).font(T.num(size)).kerning(-size * 0.055)
            Text(frac).font(T.num(size * 0.5)).kerning(-size * 0.02).foregroundStyle(T.muted)
        }
        .lineLimit(1)
        .minimumScaleFactor(0.5)
    }
}

/// Sweeping highlight across the white button every few seconds.
struct Shine: ViewModifier {
    @State private var x: CGFloat = -1.2
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        content.overlay {
            if !reduce {
                GeometryReader { geo in
                    LinearGradient(colors: [.white.opacity(0), .white.opacity(0.75), .white.opacity(0)], startPoint: .leading, endPoint: .trailing)
                        .frame(width: geo.size.width * 0.35)
                        .rotationEffect(.degrees(15))
                        .offset(x: x * geo.size.width)
                        .blendMode(.plusLighter)
                }
                .mask(Capsule())
                .allowsHitTesting(false)
                .task {
                    try? await Task.sleep(for: .seconds(1.2))
                    while !Task.isCancelled {
                        x = -0.5
                        withAnimation(.easeInOut(duration: 1.1)) { x = 1.2 }
                        try? await Task.sleep(for: .seconds(6))
                    }
                }
            }
        }
    }
}
