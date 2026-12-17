import SwiftUI

// MARK: Buttons

/// The one white button on a screen.
struct PrimaryButton: View {
    let title: String
    var trailing: String? = nil
    var icon: String? = "arrow.right"
    var leading: String? = nil
    var loading = false
    var disabled = false
    let action: () -> Void

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            HStack(spacing: 10) {
                if loading {
                    ProgressView().tint(T.ink)
                } else {
                    if let leading { Image(systemName: leading).font(.system(size: 19, weight: .semibold)) }
                    Text(title).font(T.ui(17, .semibold))
                    if let trailing { Text(trailing).font(T.num(17, .semibold)) }
                    if let icon { Image(systemName: icon).font(.system(size: 15, weight: .bold)) }
                }
            }
            .foregroundStyle(T.ink)
            .frame(maxWidth: .infinity, minHeight: 56)
            .background(Capsule().fill(T.text))
            .modifier(Shine())
            .overlay(Capsule().strokeBorder(LinearGradient(colors: [.white, .clear, .black.opacity(0.16)], startPoint: .top, endPoint: .bottom), lineWidth: 1.5))
        }
        .buttonStyle(PressStyle())
        .disabled(disabled || loading)
        .opacity(disabled ? 0.4 : 1)
    }
}

/// Frosted secondary button.
struct GlassButton: View {
    let title: String
    var icon: String? = nil
    var logo: AnyView? = nil
    var height: CGFloat = 52
    var loading = false
    let action: () -> Void

    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            HStack(spacing: 8) {
                if loading { ProgressView().tint(T.text) }
                if let logo { logo }
                if let icon { Image(systemName: icon).font(.system(size: 15, weight: .semibold)) }
                Text(title).font(T.ui(16, .medium))
            }
            .foregroundStyle(T.text)
            .frame(maxWidth: .infinity, minHeight: height)
            .glassPill()
        }
        .buttonStyle(PressStyle())
        .disabled(loading)
    }
}

struct TextLink: View {
    let title: String
    var color: Color = T.muted
    let action: () -> Void
    var body: some View {
        Button(action: action) {
            Text(title).font(T.ui(15)).foregroundStyle(color).frame(minHeight: 44)
        }
        .buttonStyle(PressStyle())
    }
}

/// Small pill used inside rows: white for Pay, glass for Nudge.
struct RowButton: View {
    let title: String
    var primary = false
    let action: () -> Void
    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Text(title)
                .font(T.ui(14, .semibold))
                .foregroundStyle(primary ? T.ink : T.text)
                .padding(.horizontal, 16)
                .frame(height: 36)
                .background(Capsule().fill(primary ? T.text : .white.opacity(0.1)))
                .overlay(Capsule().strokeBorder(.white.opacity(primary ? 0 : 0.12)))
        }
        .buttonStyle(PressStyle())
    }
}

struct CircleButton: View {
    let icon: String
    var label: String
    var dot = false
    let action: () -> Void
    var body: some View {
        Button {
            Haptics.tap()
            action()
        } label: {
            Image(systemName: icon)
                .font(.system(size: 17, weight: .semibold))
                .foregroundStyle(T.text)
                .frame(width: 44, height: 44)
                .glassCircle()
                .overlay(alignment: .topTrailing) {
                    if dot {
                        Circle().fill(T.red).frame(width: 9, height: 9)
                            .overlay(Circle().stroke(Color(hex: 0x1A1A1C), lineWidth: 2))
                            .offset(x: -9, y: 9)
                    }
                }
        }
        .buttonStyle(PressStyle())
        .accessibilityLabel(label)
    }
}

struct PressStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .opacity(configuration.isPressed ? 0.85 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

extension View {
    func glassPill() -> some View {
        background(Capsule().fill(.white.opacity(0.1)))
            .overlay(Capsule().strokeBorder(LinearGradient(colors: [.white.opacity(0.3), .white.opacity(0.12), .black.opacity(0.25)], startPoint: .top, endPoint: .bottom)))
    }
    func glassCircle() -> some View {
        background(Circle().fill(.white.opacity(0.1)))
            .overlay(Circle().strokeBorder(LinearGradient(colors: [.white.opacity(0.32), .white.opacity(0.14), .black.opacity(0.3)], startPoint: .top, endPoint: .bottom)))
    }
}

// MARK: Headers

struct NavHeader<Trailing: View>: View {
    let title: String
    var back: (() -> Void)?
    @ViewBuilder var trailing: () -> Trailing

    var body: some View {
        HStack(spacing: 12) {
            if let back { CircleButton(icon: "chevron.left", label: "Back", action: back) }
            Text(title).font(T.ui(20, .medium)).lineLimit(1)
            Spacer(minLength: 0)
            trailing()
        }
        .frame(height: 48)
        // Breathing room between every screen's header and what's under it.
        .padding(.bottom, 14)
    }
}

extension NavHeader where Trailing == EmptyView {
    init(title: String, back: (() -> Void)?) {
        self.init(title: title, back: back, trailing: { EmptyView() })
    }
}

struct SectionLabel: View {
    let title: String
    var detail: String? = nil
    var body: some View {
        HStack {
            Text(title).font(T.ui(15)).foregroundStyle(T.text2)
            Spacer()
            if let detail { Text(detail).font(T.ui(13)).foregroundStyle(T.muted) }
        }
        .padding(.horizontal, 4)
        .padding(.top, 18)
        .padding(.bottom, 8)
    }
}

struct Chip: View {
    let text: String
    var body: some View {
        Text(text)
            .font(T.ui(14, .medium))
            .foregroundStyle(T.text2)
            .padding(.horizontal, 12)
            .frame(height: 28)
            .background(Capsule().fill(.white.opacity(0.1)))
    }
}

// MARK: Money

/// "+$6.12" with the cents dimmed, as on Home. Counts up the first time it shows.
struct BigMoney: View {
    let cents: Int
    var size: CGFloat = 68
    var showSign = false
    @State private var shown: Double = 0
    @Environment(\.accessibilityReduceMotion) private var reduce

    var body: some View {
        CountingMoney(cents: shown, size: size, showSign: showSign)
            .onAppear {
                if reduce { shown = Double(cents); return }
                withAnimation(.timingCurve(0.22, 1, 0.36, 1, duration: 1.1).delay(0.12)) { shown = Double(cents) }
            }
            .onChange(of: cents) { _, v in withAnimation(.spring(response: 0.6, dampingFraction: 0.9)) { shown = Double(v) } }
            .accessibilityLabel(Money.format(cents))
    }
}

struct MoneyText: View {
    let cents: Int
    var size: CGFloat = 16
    var color: Color = T.text
    var sign = false
    var body: some View {
        Text(Money.format(cents, sign: sign)).font(T.num(size)).foregroundStyle(color).kerning(-0.3)
    }
}

// MARK: Progress rows

/// A step with a filled tick or a dashed ring, used in Settle, Sending and Paid.
struct StepRow: View {
    let title: String
    var done = true
    var detail: String? = nil
    var detailIsNumber = true
    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                if done {
                    Circle().fill(T.text)
                    Image(systemName: "checkmark").font(.system(size: 11, weight: .heavy)).foregroundStyle(T.ink)
                } else {
                    Circle().strokeBorder(.white.opacity(0.4), style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
                }
            }
            .frame(width: 22, height: 22)
            .transition(.scale.combined(with: .opacity))
            Text(title).font(T.ui(15)).foregroundStyle(done ? T.text : T.text2)
            Spacer()
            if let detail {
                Text(detail).font(detailIsNumber ? T.num(14) : T.ui(14)).foregroundStyle(T.muted)
            }
        }
        .frame(minHeight: 34)
    }
}

/// The ledger meter: rows of small rounded ticks, some lit.
struct TickBar: View {
    var fraction: Double
    var columns = 40
    var rows = 4
    var tick: CGFloat = 5
    var color: Color = T.green
    var dim: Color = .white.opacity(0.78)
    @State private var on = false

    var body: some View {
        GeometryReader { geo in
            let gap = max(2, (geo.size.width - CGFloat(columns) * tick) / CGFloat(max(columns - 1, 1)))
            let lit = Int((Double(columns) * min(max(fraction, 0), 1)).rounded())
            HStack(spacing: gap) {
                ForEach(0..<columns, id: \.self) { c in
                    let isLit = on && c >= columns - lit
                    VStack(spacing: 3) {
                        ForEach(0..<rows, id: \.self) { _ in
                            RoundedRectangle(cornerRadius: tick).fill(isLit ? color : dim).frame(width: tick, height: tick)
                        }
                    }
                    .scaleEffect(isLit ? 1 : 0.85)
                    // Lights up right to left, one column after another.
                    .animation(.easeOut(duration: 0.25).delay(Double(columns - c) * 0.018), value: isLit)
                }
            }
        }
        .onAppear { on = true }
        .frame(height: CGFloat(rows) * tick + CGFloat(rows - 1) * 3)
        .accessibilityHidden(true)
    }
}

/// Short segmented meter (the "3 of 3" bars on cards).
struct SegmentMeter: View {
    let total: Int
    let filled: Int
    var color: Color = T.green
    @State private var on = false
    var body: some View {
        HStack(spacing: 3) {
            ForEach(0..<max(total, 1), id: \.self) { i in
                let lit = on && i < filled
                RoundedRectangle(cornerRadius: 4).fill(lit ? color : .white.opacity(0.16)).frame(width: 6, height: lit ? 22 : 16)
                    .animation(.spring(response: 0.35, dampingFraction: 0.6).delay(Double(i) * 0.06), value: lit)
            }
        }
        .frame(height: 22)
        .onAppear { on = true }
    }
}

// MARK: Misc

enum Haptics {
    static func tap() { UIImpactFeedbackGenerator(style: .light).impactOccurred() }
    static func success() { UINotificationFeedbackGenerator().notificationOccurred(.success) }
    static func warning() { UINotificationFeedbackGenerator().notificationOccurred(.warning) }
}

struct ErrorLine: View {
    let message: String?
    var body: some View {
        if let message {
            Text(message).font(T.ui(14)).foregroundStyle(T.red).frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 4)
        }
    }
}

/// Toast pill that drops in at the top of a screen.
struct Toast: View {
    let text: String
    var body: some View {
        Text(text).font(T.ui(14, .medium)).foregroundStyle(T.text2)
            .padding(.horizontal, 14).frame(height: 32)
            .background(Capsule().fill(Color(hex: 0x2C2C2F)))
            .overlay(Capsule().strokeBorder(.white.opacity(0.12)))
    }
}

/// Google's four-colour G.
struct GoogleG: View {
    var size: CGFloat = 18
    var body: some View {
        Canvas { ctx, sz in
            let w = sz.width, lw = w * 0.2, r = (w - lw) / 2
            let c = CGPoint(x: w / 2, y: w / 2)
            func arc(_ a: Double, _ b: Double, _ color: Color) {
                var p = Path()
                p.addArc(center: c, radius: r, startAngle: .degrees(a), endAngle: .degrees(b), clockwise: false)
                ctx.stroke(p, with: .color(color), lineWidth: lw)
            }
            arc(-40, 45, Color(hex: 0x4285F4))
            arc(45, 135, Color(hex: 0x34A853))
            arc(135, 210, Color(hex: 0xFBBC05))
            arc(210, 320, Color(hex: 0xEA4335))
            ctx.fill(Path(CGRect(x: w / 2, y: w / 2 - lw / 2, width: r + lw / 2, height: lw)), with: .color(Color(hex: 0x4285F4)))
        }
        .frame(width: size, height: size)
    }
}
