import SwiftUI

/// Opening motion: on the black launch screen the pixel mark builds itself square by square,
/// then glides up and shrinks into the header logo while the screen fades in beneath it.
@MainActor @Observable
final class IntroState {
    enum Stage { case assembling, moving, done }
    var stage: Stage = .assembling
    /// Where the header logo sits on screen, reported by whichever screen is showing.
    var target: CGRect?
}

private struct LogoTargetKey: EnvironmentKey {
    static let defaultValue: IntroState? = nil
}

extension EnvironmentValues {
    var intro: IntroState? {
        get { self[LogoTargetKey.self] }
        set { self[LogoTargetKey.self] = newValue }
    }
}

/// Put on a header logo: reports its frame for the intro to land on, and stays hidden until it has.
struct IntroLogoSlot: ViewModifier {
    @Environment(\.intro) private var intro
    func body(content: Content) -> some View {
        content
            .opacity(intro == nil || intro?.stage == .done ? 1 : 0)
            .onGeometryChange(for: CGRect.self) { $0.frame(in: .global) } action: { intro?.target = $0 }
    }
}

extension View {
    func introLogoSlot() -> some View { modifier(IntroLogoSlot()) }
}

/// The 13 squares, each springing in on its own beat.
struct AssemblingMark: View {
    var width: CGFloat
    var built: Bool
    var body: some View {
        let u = width / 17
        ZStack(alignment: .topLeading) {
            ForEach(Array(LogoMark.cells.enumerated()), id: \.offset) { i, c in
                Rectangle().fill(T.text)
                    .frame(width: 2 * u, height: 2 * u)
                    .scaleEffect(built ? 1 : 0.2)
                    .opacity(built ? 1 : 0)
                    .offset(x: CGFloat(c.0) * u, y: CGFloat(c.1) * u)
                    // Builds along the diagonal, top-left to bottom-right.
                    .animation(.spring(response: 0.36, dampingFraction: 0.62).delay(0.05 + Double(c.0 + c.1) * 0.028), value: built)
            }
        }
        .frame(width: width, height: width * 11 / 17, alignment: .topLeading)
    }
}

struct IntroOverlay: View {
    @Environment(Session.self) private var session
    let intro: IntroState
    @State private var built = false
    @State private var breathe = false
    @State private var landed = false

    private let startWidth: CGFloat = 132

    var body: some View {
        GeometryReader { geo in
            let center = CGPoint(x: geo.size.width / 2, y: geo.size.height / 2)
            let target = intro.target.map { CGRect(origin: CGPoint(x: $0.minX - geo.frame(in: .global).minX, y: $0.minY - geo.frame(in: .global).minY), size: $0.size) }
            let w = landed ? (target?.width ?? startWidth) : startWidth
            let pos = landed && target != nil ? CGPoint(x: target!.midX, y: target!.midY) : center
            ZStack {
                Color.black.opacity(landed ? 0 : 1).ignoresSafeArea()
                AssemblingMark(width: w, built: built)
                    .scaleEffect(breathe && !landed ? 1.04 : 1)
                    .position(pos)
            }
        }
        .ignoresSafeArea()
        .allowsHitTesting(intro.stage != .done)
        .task { await run() }
    }

    private func run() async {
        built = true
        try? await Task.sleep(for: .milliseconds(820))
        // Hold softly until we know who's here.
        withAnimation(.easeInOut(duration: 0.8).repeatForever()) { breathe = true }
        while session.phase == .launching { try? await Task.sleep(for: .milliseconds(80)) }
        // Give the next screen a beat to lay out and report where its logo is.
        for _ in 0..<10 where intro.target == nil { try? await Task.sleep(for: .milliseconds(40)) }
        withAnimation(.easeInOut(duration: 0.2)) { breathe = false }
        intro.stage = .moving
        withAnimation(.spring(response: 0.75, dampingFraction: 0.86)) { landed = true }
        try? await Task.sleep(for: .milliseconds(760))
        intro.stage = .done
    }
}

/// A slow light that runs around the card's edge, plus a sweep across it every few seconds.
struct CardSheen: ViewModifier {
    var radius: CGFloat = T.radius
    @State private var sweep: CGFloat = -0.2
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        content
            .overlay {
                if !reduce {
                    // Driven by the frame clock, so it turns smoothly and never restarts or jumps.
                    TimelineView(.animation) { tl in
                        let deg = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 8) / 8 * 360
                        RoundedRectangle(cornerRadius: radius, style: .continuous)
                            .strokeBorder(
                                AngularGradient(
                                    stops: [
                                        .init(color: .white.opacity(0), location: 0),
                                        .init(color: .white.opacity(0.5), location: 0.12),
                                        .init(color: .white.opacity(0), location: 0.26),
                                        .init(color: .white.opacity(0), location: 0.5),
                                        .init(color: .white.opacity(0.18), location: 0.62),
                                        .init(color: .white.opacity(0), location: 0.76),
                                        .init(color: .white.opacity(0), location: 1),
                                    ],
                                    center: .center, angle: .degrees(deg)
                                ),
                                lineWidth: 1
                            )
                    }
                    .allowsHitTesting(false)
                }
            }
            .overlay {
                if !reduce {
                    GeometryReader { geo in
                        // A thin line of light: a 1.5pt bright core with a soft glow either side.
                        LinearGradient(stops: [
                            .init(color: .white.opacity(0), location: 0),
                            .init(color: .white.opacity(0.10), location: 0.35),
                            .init(color: .white.opacity(0.42), location: 0.5),
                            .init(color: .white.opacity(0.10), location: 0.65),
                            .init(color: .white.opacity(0), location: 1),
                        ], startPoint: .leading, endPoint: .trailing)
                            .frame(width: 14, height: geo.size.height * 1.6)
                            .rotationEffect(.degrees(20))
                            .position(x: sweep * geo.size.width, y: geo.size.height / 2)
                    }
                    .mask(RoundedRectangle(cornerRadius: radius, style: .continuous))
                    .blendMode(.plusLighter)
                    .allowsHitTesting(false)
                }
            }
            .task {
                guard !reduce else { return }
                try? await Task.sleep(for: .seconds(1.2))
                while !Task.isCancelled {
                    sweep = -0.2
                    withAnimation(.easeInOut(duration: 3.2)) { sweep = 1.2 }
                    try? await Task.sleep(for: .seconds(9))
                }
            }
    }
}
