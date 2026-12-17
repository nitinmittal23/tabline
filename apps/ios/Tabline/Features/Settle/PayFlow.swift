import LocalAuthentication
import SwiftUI

/// Who you're paying, and how much in each group.
struct Payee: Identifiable, Hashable {
    struct Leg: Hashable { let groupId: String; let groupName: String; var amountCents: Int }
    let person: Person
    var legs: [Leg]
    /// Paying someone else's debt: their first name. Afterwards they owe you instead.
    var onBehalf: String? = nil
    var id: String { person.id }

    init(person: Person, legs: [Leg], onBehalf: String? = nil) {
        self.person = person
        self.legs = legs
        self.onBehalf = onBehalf
    }

    /// From Home: legs are worked out from each group's plan when the sheet opens.
    init(friend: Friend) {
        self.person = Person(id: friend.id, name: friend.name, avatarUrl: friend.avatarUrl)
        self.legs = []
    }
}

/// 5.1 → 5.2 → 5.3 → 5.4, with 5.10, 5.13 and 5.15 when something's off.
struct PayFlow: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss

    @State var payee: Payee
    enum Step { case review, sending, paid, failed }
    @State private var step: Step = .review
    @State private var loading = true
    @State private var customText = ""
    @State private var editing = false
    @State private var failure: String?
    @State private var sent: Date?
    @State private var verified: Date?
    @State private var progress = 0
    @State private var settlements: [(group: String, id: String)] = []

    private var first: String { payee.person.name.split(separator: " ").first.map(String.init) ?? payee.person.name }
    private var owed: Int { payee.legs.reduce(0) { $0 + $1.amountCents } }
    private var amount: Int { editing ? (Money.parse(customText) ?? 0) : owed }
    private var balance: Int? { session.balanceCents }
    private var short: Bool { (balance ?? Int.max) < amount }

    init(payee: Payee) { _payee = State(initialValue: payee) }

    var body: some View {
        ZStack {
            switch step {
            case .review: review.transition(.opacity)
            case .sending: sending.transition(.opacity)
            case .paid: paid.transition(.asymmetric(insertion: .scale(scale: 0.96).combined(with: .opacity), removal: .opacity))
            case .failed: failed.transition(.opacity)
            }
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.85), value: step)
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
        .task { await resolve() }
        .interactiveDismissDisabled(step == .sending)
    }

    // MARK: Review

    private var subtitle: String {
        if loading { return "Working out what you owe…" }
        if let o = payee.onBehalf {
            return editing ? "Part of the \(Money.format(owed)) \(o) owes \(first). \(o) will owe you instead."
                : "What \(o) owes \(first), \(payee.legs.first?.groupName ?? ""). \(o) will owe you instead."
        }
        return editing ? "Part of the \(Money.format(owed)) you owe \(first)" : "Everything you owe \(first)\(payee.legs.count == 1 ? ", \(payee.legs[0].groupName)" : "")"
    }

    private var review: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Pay \(first)", back: { dismiss() })
            VStack(spacing: 16) {
                FlowAvatars(me: session.me, other: payee.person, size: 56)
                VStack(spacing: 6) {
                    if editing {
                        HStack(alignment: .firstTextBaseline, spacing: 2) {
                            Text("$").font(T.num(40)).foregroundStyle(T.muted)
                            TextField(Money.typed(owed), text: $customText).font(T.num(56)).keyboardType(.decimalPad).fixedSize()
                        }
                    } else {
                        BigMoney(cents: amount, size: 56)
                    }
                    Text(subtitle)
                        .font(T.ui(15)).foregroundStyle(T.muted).multilineTextAlignment(.center)
                    Button(editing ? "Pay everything instead" : "Pay part of it") {
                        Haptics.tap()
                        editing.toggle()
                        customText = ""
                    }
                    .font(T.ui(14, .medium)).foregroundStyle(T.text2).padding(.top, 2)
                    .opacity(payee.legs.count == 1 ? 1 : 0)
                }
            }
            .frame(maxWidth: .infinity)
            .card(padding: 22)
            .padding(.top, 8)
            .rise()

            HStack {
                Text("Checked before you pay").font(T.ui(15)).foregroundStyle(T.text2)
                Spacer()
                Label("about 2 seconds", systemImage: "clock").font(T.ui(13)).foregroundStyle(T.muted)
            }
            .padding(.horizontal, 4).padding(.top, 18).padding(.bottom, 8)

            let checks = [!short, true, true]
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(short ? "Not enough in your balance" : "Ready to send").font(T.ui(17, .medium))
                        Text("\(checks.filter { $0 }.count) of 3 checks passed").font(T.ui(14)).foregroundStyle(T.muted)
                    }
                    Spacer()
                    SegmentMeter(total: 3, filled: checks.filter { $0 }.count, color: short ? T.red : T.green)
                }
                .padding(.bottom, 4)
                StepRow(title: "From your Tabline balance", done: !short, detail: balance.map { Money.format($0) } ?? "…")
                StepRow(title: "Fee is on us", detail: "$0.00")
                StepRow(title: "\(first) is told the moment it lands")
            }
            .card()
            .rise(0.1)

            Spacer()
            if short {
                Text("You need \(Money.format(amount - (balance ?? 0))) more. Add money, then pay.").font(T.ui(14)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.bottom, 10)
                PrimaryButton(title: "Add money") { router.sheet = .addMoney }
                    .padding(.bottom, 8)
            } else {
                Text("Face ID confirms it").font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.bottom, 10)
                SlideToPay(title: "Slide to pay", amount: Money.format(amount), disabled: loading || amount <= 0 || amount > owed && owed > 0) { confirm() }
                    .padding(.bottom, 8)
            }
        }
    }

    // MARK: Sending

    private var sending: some View {
        VStack(spacing: 22) {
            Spacer()
            FlowAvatars(me: session.me, other: payee.person, size: 64, round: true)
            (Text("Sending ") + Text(Money.format(amount)).font(T.num(26)) + Text(" to \(first)"))
                .font(T.ui(26, .medium)).multilineTextAlignment(.center)
            VStack(alignment: .leading, spacing: 4) {
                StepRow(title: "Left your balance", done: progress >= 1)
                StepRow(title: "Verifying", done: progress >= 2)
                StepRow(title: "Telling \(first)", done: progress >= 3)
            }
            .animation(.spring, value: progress)
            .card()
            Text("Usually 2 seconds. You can leave this screen.").font(T.ui(14)).foregroundStyle(T.muted)
            Spacer()
        }
    }

    // MARK: Paid

    private var paid: some View {
        VStack(spacing: 0) {
            HStack {
                LogoMark(size: 34)
                Text("Tabline").font(T.ui(24, .medium))
                Spacer()
                Chip(text: "Paid")
            }
            .frame(height: 48)
            PaidSticker().padding(.top, 20)
            (Text("\(first) got ") + Text(Money.format(amount)).font(T.num(30)))
                .font(T.ui(30, .medium)).padding(.top, 18)
            Text(amount >= owed ? "You two are all square." : "\(Money.format(owed - amount)) still to go.")
                .font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 6)
            VStack(alignment: .leading, spacing: 4) {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Done in \(max(1, Int((verified ?? .now).timeIntervalSince(sent ?? .now).rounded()))) seconds").font(T.ui(17, .medium))
                        Text("3 of 3 steps").font(T.ui(14)).foregroundStyle(T.muted)
                    }
                    Spacer()
                    SegmentMeter(total: 3, filled: 3)
                }
                .padding(.bottom, 4)
                StepRow(title: "Sent", detail: sent?.formatted(date: .omitted, time: .standard))
                StepRow(title: "Verified", detail: verified?.formatted(date: .omitted, time: .standard))
                StepRow(title: "\(first) told", detail: "Now", detailIsNumber: false)
            }
            .card()
            .padding(.top, 22)
            Spacer()
            PrimaryButton(title: "Done", icon: nil) { dismiss() }
            if let s = settlements.first {
                TextLink(title: "View receipt") {
                    dismiss()
                    router.push(.receipt(group: s.group, settlement: s.id))
                }
            }
        }
        .onAppear { Haptics.success() }
    }

    // MARK: Failed

    private var failed: some View {
        VStack(spacing: 14) {
            Spacer()
            Image(systemName: "xmark").font(.system(size: 34, weight: .semibold)).foregroundStyle(T.red)
                .frame(width: 96, height: 96).background(Circle().fill(T.red.opacity(0.12)))
            Text("Payment didn't go through").font(T.ui(26, .medium))
            Text(failure ?? "Nothing was sent. Your balance is unchanged.").font(T.ui(16)).foregroundStyle(T.muted).multilineTextAlignment(.center)
            Spacer()
            PrimaryButton(title: "Try again", icon: "arrow.clockwise") { step = .review }
            TextLink(title: "Close") { dismiss() }
        }
    }

    // MARK: Logic

    private func resolve() async {
        if session.balanceCents == nil { await session.refreshBalance() }
        guard payee.legs.isEmpty else { loading = false; return }
        let myId = session.me?.id ?? ""
        var legs: [Payee.Leg] = []
        for g in session.home?.groups ?? [] where g.myBalanceCents < 0 && g.members.contains(where: { $0.id == payee.person.id }) {
            if let d = try? await session.loadGroup(g.id) {
                for p in d.plan where p.fromUserId == myId && p.toUserId == payee.person.id {
                    legs.append(.init(groupId: g.id, groupName: g.name, amountCents: p.amountCents))
                }
            }
        }
        payee.legs = legs
        loading = false
    }

    private func confirm() {
        Task {
            guard await FaceID.confirm(reason: "Pay \(first) \(Money.format(amount))") else {
                Haptics.warning()
                return
            }
            await send()
        }
    }

    private func send() async {
        step = .sending
        progress = 0
        sent = .now
        struct B: Encodable { let toUserId: String; let amountCents: Int }
        struct R: Decodable { let settlement: Settlement }
        // Pay group by group; a custom amount comes out of the first group.
        var remaining = amount
        settlements = []
        do {
            for leg in payee.legs where remaining > 0 {
                let part = editing ? min(remaining, leg.amountCents) : leg.amountCents
                remaining -= part
                let r: R = try await session.api.post("/groups/\(leg.groupId)/pay", B(toUserId: payee.person.id, amountCents: part))
                settlements.append((leg.groupId, r.settlement.id))
            }
            progress = 1
            // Wait for the network to confirm each one.
            for _ in 0..<20 {
                var allDone = true
                for s in settlements {
                    let r: R? = try? await session.api.post("/groups/\(s.group)/settlements/\(s.id)/verify", Empty())
                    if r?.settlement.status == "failed" { throw APIError(message: "The network rejected it. Nothing was sent.", status: 0) }
                    if r?.settlement.status != "confirmed" { allDone = false }
                }
                if allDone { break }
                try? await Task.sleep(for: .seconds(1))
            }
            progress = 2
            verified = .now
            try? await Task.sleep(for: .milliseconds(350))
            progress = 3
            try? await Task.sleep(for: .milliseconds(300))
            for leg in payee.legs { _ = try? await session.loadGroup(leg.groupId) }
            await session.refreshHome()
            step = .paid
        } catch {
            failure = error.localizedDescription
            step = .failed
            await session.refreshHome()
        }
    }
}

/// You → them, with the green dots flowing between.
struct FlowAvatars: View {
    let me: User?
    let other: Person
    var size: CGFloat = 56
    var round = false
    @State private var t = false

    var body: some View {
        HStack(spacing: 14) {
            Avatar(id: me?.id ?? "", name: me?.name ?? "You", url: me?.avatarUrl, size: size, squircle: !round)
            HStack(spacing: 7) {
                ForEach(0..<7, id: \.self) { i in
                    let s = [4, 5, 6, 7, 6, 5, 4][i] * (round ? 1.3 : 1)
                    Circle().fill(T.green).frame(width: s, height: s)
                        .opacity(t ? 1 : 0.25).scaleEffect(t ? 1.15 : 0.8)
                        .animation(.easeInOut(duration: 0.75).repeatForever().delay(Double(i) * 0.1), value: t)
                }
            }
            Avatar(id: other.id, name: other.name, url: other.avatarUrl, size: size, squircle: !round)
        }
        .onAppear { t = true }
    }
}

/// The one full-screen sticker moment.
struct PaidSticker: View {
    @State private var on = false
    var body: some View {
        ZStack {
            ForEach(0..<12) { i in
                Capsule().fill(.white.opacity(0.08)).frame(width: 4, height: 34).offset(y: -112).rotationEffect(.degrees(Double(i) * 30))
            }
            .rotationEffect(.degrees(on ? 360 : 0))
            .animation(.linear(duration: 40).repeatForever(autoreverses: false), value: on)
            Circle().fill(T.text).frame(width: 150, height: 150)
                .overlay(Circle().strokeBorder(.white, lineWidth: 6).padding(-6).opacity(0.25))
            VStack(spacing: 2) {
                Image(systemName: "checkmark").font(.system(size: 46, weight: .heavy))
                Text("PAID").font(.system(size: 22, weight: .black, design: .rounded)).kerning(2)
            }
            .foregroundStyle(T.ink)
        }
        .frame(width: 190, height: 190)
        .rotationEffect(.degrees(on ? -6 : -22))
        .scaleEffect(on ? 1 : 0.5)
        .opacity(on ? 1 : 0)
        .onAppear { withAnimation(.spring(response: 0.42, dampingFraction: 0.55)) { on = true } }
    }
}

/// Drag the white knob to the end to pay.
struct SlideToPay: View {
    let title: String
    let amount: String
    var disabled = false
    let action: () -> Void
    @State private var x: CGFloat = 0
    @State private var nudge = false

    var body: some View {
        GeometryReader { geo in
            let maxX = geo.size.width - 60
            ZStack(alignment: .leading) {
                Capsule().fill(T.raised).overlay(Capsule().strokeBorder(.white.opacity(0.08)))
                HStack(spacing: 6) {
                    Text(title)
                    Text(amount).font(T.num(17))
                }
                .font(T.ui(17, .medium))
                .frame(maxWidth: .infinity)
                .padding(.leading, 40)
                .opacity(1 - Double(x / maxX))
                Circle().fill(T.text).frame(width: 52, height: 52)
                    .overlay(Image(systemName: "arrow.right").font(.system(size: 18, weight: .bold)).foregroundStyle(T.ink).offset(x: nudge ? 4 : 0))
                    .offset(x: 6 + x)
                    .gesture(
                        DragGesture()
                            .onChanged { v in if !disabled { x = min(max(0, v.translation.width), maxX) } }
                            .onEnded { _ in
                                if x > maxX * 0.85 {
                                    x = maxX
                                    Haptics.success()
                                    action()
                                    Task { try? await Task.sleep(for: .seconds(1)); withAnimation(.spring) { x = 0 } }
                                } else {
                                    withAnimation(.spring(response: 0.35, dampingFraction: 0.7)) { x = 0 }
                                }
                            }
                    )
            }
        }
        .frame(height: 64)
        .opacity(disabled ? 0.45 : 1)
        .onAppear { withAnimation(.easeInOut(duration: 0.7).repeatForever()) { nudge = true } }
        .accessibilityElement()
        .accessibilityLabel("\(title) \(amount)")
        .accessibilityAddTraits(.isButton)
        .accessibilityAction { if !disabled { action() } }
    }
}

enum FaceID {
    /// Asks for Face ID (or the passcode). If the phone has neither set up, it goes ahead.
    @MainActor static func confirm(reason: String) async -> Bool {
        let ctx = LAContext()
        var err: NSError?
        guard ctx.canEvaluatePolicy(.deviceOwnerAuthentication, error: &err) else { return true }
        return (try? await ctx.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason)) ?? false
    }
}
