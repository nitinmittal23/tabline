import CoreMotion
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

/// Reads how the phone is tilted, so light on the card moves like sun on a real card.
@MainActor @Observable
final class Tilt {
    static let shared = Tilt()
    /// -1...1 each way. Falls back to a slow drift when there's no motion sensor (the Simulator).
    var x: Double = 0
    var y: Double = 0
    private let motion = CMMotionManager()
    private var users = 0
    private var drift: Task<Void, Never>?

    func start() {
        users += 1
        guard users == 1 else { return }
        // Tilt adds to a slow drift, so the light keeps moving even when the phone is still.
        var tiltX = 0.0, tiltY = 0.0
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 1 / 60
            motion.startDeviceMotionUpdates(to: .main) { m, _ in
                guard let g = m?.gravity else { return }
                // Ease toward the new reading so the glint glides rather than jitters.
                tiltX += (max(-1, min(1, g.x * 1.6)) - tiltX) * 0.12
                tiltY += (max(-1, min(1, (g.y + 0.55) * 1.6)) - tiltY) * 0.12
            }
        }
        drift = Task { @MainActor [weak self] in
            let t0 = Date()
            while !Task.isCancelled {
                let t = Date().timeIntervalSince(t0)
                self?.x = max(-1, min(1, sin(t * 0.5) * 0.8 + tiltX * 0.5))
                self?.y = max(-1, min(1, cos(t * 0.37) * 0.5 + tiltY * 0.5))
                try? await Task.sleep(for: .milliseconds(16))
            }
        }
    }

    func stop() {
        users = max(0, users - 1)
        guard users == 0 else { return }
        motion.stopDeviceMotionUpdates()
        drift?.cancel()
    }
}

/// Sunlight on a glossy card: a soft glint that slides as you tilt the phone, a faint
/// rainbow edge where the light catches, and a brighter rim on the side facing the light.
struct CardSheen: ViewModifier {
    var radius: CGFloat = T.radius
    @State private var tilt = Tilt.shared
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        content
            .overlay {
                if !reduce {
                    GeometryReader { geo in
                        let w = geo.size.width, h = geo.size.height
                        let cx = w * (0.5 + tilt.x * 0.55), cy = h * (0.35 + tilt.y * 0.6)
                        ZStack {
                            // The glint itself: wide, soft, faint.
                            RadialGradient(colors: [.white.opacity(0.16), .white.opacity(0.05), .clear], center: .center, startRadius: 0, endRadius: w * 0.55)
                                .frame(width: w * 1.1, height: w * 1.1)
                                .position(x: cx, y: cy)
                            // A whisper of colour around it, like a coated card.
                            AngularGradient(colors: [Color(hex: 0x9EE7FF), Color(hex: 0xC8A8FF), Color(hex: 0xFFC6E5), Color(hex: 0xFFF1B8), Color(hex: 0xA8FFD8), Color(hex: 0x9EE7FF)], center: .center)
                                .frame(width: w * 0.9, height: w * 0.9)
                                .mask(RadialGradient(colors: [.clear, .black.opacity(0.5), .clear], center: .center, startRadius: w * 0.12, endRadius: w * 0.42))
                                .opacity(0.07)
                                .position(x: cx, y: cy)
                        }
                        .blendMode(.plusLighter)
                    }
                    .mask(RoundedRectangle(cornerRadius: radius, style: .continuous))
                    .allowsHitTesting(false)
                }
            }
            .overlay {
                if !reduce {
                    // The rim catches the light on whichever side faces it.
                    RoundedRectangle(cornerRadius: radius, style: .continuous)
                        .strokeBorder(
                            LinearGradient(
                                colors: [.white.opacity(0.45), .white.opacity(0.06), .white.opacity(0.0)],
                                startPoint: UnitPoint(x: 0.5 + tilt.x * 0.5, y: 0.0 + tilt.y * 0.3),
                                endPoint: UnitPoint(x: 0.5 - tilt.x * 0.5, y: 1.0)
                            ),
                            lineWidth: 1
                        )
                        .allowsHitTesting(false)
                }
            }
            .onAppear { tilt.start() }
            .onDisappear { tilt.stop() }
    }
}
