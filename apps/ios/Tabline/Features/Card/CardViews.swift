import SwiftUI

/// The card itself: ink black, the pixel mark, chip, last four, VISA. Catches light as you tilt.
struct CardFace: View {
    let name: String
    var last4: String?
    var exp: String?
    var frozen = false

    var body: some View {
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: 22, style: .continuous)
                .fill(LinearGradient(colors: [Color(hex: 0x26262A), Color(hex: 0x18181A), Color(hex: 0x111113)], startPoint: .topLeading, endPoint: .bottomTrailing))
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 10) {
                    LogoMark(size: 30)
                    Text("Tabline").font(T.ui(19, .medium))
                    Spacer()
                    Text("DEBIT").font(T.ui(13, .semibold)).kerning(1.5).foregroundStyle(T.muted)
                }
                Spacer()
                RoundedRectangle(cornerRadius: 6).fill(LinearGradient(colors: [Color(hex: 0xD9D9DE), Color(hex: 0x9C9CA3)], startPoint: .topLeading, endPoint: .bottomTrailing))
                    .frame(width: 42, height: 32)
                    .overlay(RoundedRectangle(cornerRadius: 6).strokeBorder(.black.opacity(0.25), lineWidth: 0.5))
                Spacer()
                Text("••••  ••••  ••••  \(last4 ?? "••••")").font(T.num(17, .medium)).kerning(0.5)
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text("CARDHOLDER").font(T.ui(9, .semibold)).kerning(1).foregroundStyle(T.muted)
                        Text(name.uppercased()).font(T.ui(14, .medium)).lineLimit(1)
                    }
                    Spacer()
                    VStack(alignment: .leading, spacing: 2) {
                        Text("VALID THRU").font(T.ui(9, .semibold)).kerning(1).foregroundStyle(T.muted)
                        Text(exp ?? "••/••").font(T.num(14))
                    }
                    Spacer()
                    Text("VISA").font(.system(size: 26, weight: .black, design: .default)).italic().kerning(-0.5)
                }
                .padding(.top, 12)
            }
            .padding(20)
        }
        .aspectRatio(1.586, contentMode: .fit)
        .modifier(CardSheen(radius: 22))
        .overlay {
            if frozen {
                RoundedRectangle(cornerRadius: 22, style: .continuous).fill(.black.opacity(0.45))
                    .overlay(Label("Frozen", systemImage: "snowflake").font(T.ui(15, .semibold)).padding(.horizontal, 14).frame(height: 34).background(Capsule().fill(.white.opacity(0.14))))
            }
        }
        .shadow(color: .black.opacity(0.5), radius: 24, y: 14)
        .foregroundStyle(T.text)
        .animation(.easeInOut(duration: 0.25), value: frozen)
    }
}

extension Card {
    var expText: String { String(format: "%02d/%02d", expMonth, expYear % 100) }
}

// MARK: Get your card

struct GetCardView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    enum Stage { case intro, identity, issuing, done }
    @State private var stage: Stage = .intro
    @State private var steps = 0
    @State private var error: String?
    @State private var flip = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: stage == .done ? "" : "Tabline card", back: { dismiss() })
            switch stage {
            case .intro: intro
            case .identity: identity
            case .issuing, .done: issuing
            }
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
        .animation(.spring(response: 0.5, dampingFraction: 0.85), value: stage)
    }

    private var intro: some View {
        VStack(alignment: .leading, spacing: 0) {
            CardFace(name: session.me?.name ?? "")
                .rotation3DEffect(.degrees(flip ? 0 : -14), axis: (x: 1, y: 0.4, z: 0))
                .padding(.top, 14)
                .rise()
            Text("Spend your balance.\nSplit it in one tap.").font(T.ui(30, .medium)).kerning(-0.8).padding(.top, 26).rise(0.08)
            VStack(alignment: .leading, spacing: 14) {
                benefit("creditcard", "Works anywhere Visa does", "It spends straight from your Tabline balance.")
                benefit("arrow.triangle.branch", "Every purchase is one tap from a split", "Pay for dinner, then send it to the group from the alert.")
                benefit("snowflake", "Freeze it whenever", "And unfreeze it just as fast.")
            }
            .padding(.top, 20)
            .rise(0.14)
            Spacer()
            PrimaryButton(title: "Get my card") { stage = .identity }.padding(.bottom, 8)
        }
        .onAppear { withAnimation(.spring(response: 1, dampingFraction: 0.7).delay(0.2)) { flip = true } }
    }

    private var identity: some View {
        VStack(alignment: .leading, spacing: 0) {
            Image(systemName: "person.text.rectangle").font(.system(size: 30)).foregroundStyle(T.text2)
                .frame(width: 72, height: 72).background(Circle().fill(.white.opacity(0.07))).padding(.top, 30)
            Text("Quick check that it's you").font(T.ui(30, .medium)).kerning(-0.8).padding(.top, 20)
            Text("Card law needs a name, address and ID before a card can be issued. Our partner Bridge handles it, and Tabline never sees your documents.")
                .font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 10)
            VStack(alignment: .leading, spacing: 4) {
                StepRow(title: "Your name and address", done: false)
                StepRow(title: "A photo of your ID", done: false)
                StepRow(title: "A quick selfie", done: false)
            }
            .card()
            .padding(.top, 22)
            Text("Sandbox: this step is approved automatically, so you can try the whole flow.")
                .font(T.ui(13)).foregroundStyle(T.muted).padding(.top, 12).padding(.horizontal, 4)
            ErrorLine(message: error).padding(.top, 8)
            Spacer()
            PrimaryButton(title: "Continue") { issue() }.padding(.bottom, 8)
        }
    }

    private var issuing: some View {
        VStack(spacing: 0) {
            Spacer()
            if stage == .done, let card = session.card {
                CardFace(name: session.me?.name ?? "", last4: card.last4, exp: card.expText)
                    .transition(.asymmetric(insertion: .scale(scale: 0.6).combined(with: .opacity), removal: .opacity))
                Text("Your card is ready").font(T.ui(28, .medium)).padding(.top, 28)
                Text("It spends from your balance. We'll tell you the moment you use it, so you can split it.")
                    .font(T.ui(16)).foregroundStyle(T.muted).multilineTextAlignment(.center).padding(.top, 8)
                Spacer()
                PrimaryButton(title: "See my card") {
                    dismiss()
                    router.tab = .you
                    router.you = [.card]
                }
                .padding(.bottom, 8)
            } else {
                VStack(alignment: .leading, spacing: 4) {
                    StepRow(title: "Identity checked", done: steps >= 1)
                    StepRow(title: "Card issued", done: steps >= 2)
                    StepRow(title: "Linked to your balance", done: steps >= 3)
                }
                .animation(.spring, value: steps)
                .card()
                Text("This takes a few seconds").font(T.ui(14)).foregroundStyle(T.muted).padding(.top, 14)
                Spacer()
            }
        }
    }

    private func benefit(_ icon: String, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon).font(.system(size: 16)).foregroundStyle(T.text2).frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(T.ui(16, .medium))
                Text(text).font(T.ui(14)).foregroundStyle(T.muted)
            }
        }
    }

    private func issue() {
        stage = .issuing
        steps = 0
        struct R: Decodable { let card: Card }
        Task {
            try? await Task.sleep(for: .milliseconds(700))
            steps = 1
            do {
                let r: R = try await session.api.post("/cards", Empty())
                session.card = r.card
                try? await Task.sleep(for: .milliseconds(600))
                steps = 2
                try? await Task.sleep(for: .milliseconds(600))
                steps = 3
                try? await Task.sleep(for: .milliseconds(450))
                Haptics.success()
                stage = .done
                session.watchPurchases()
            } catch {
                self.error = error.localizedDescription
                stage = .identity
            }
        }
    }
}

// MARK: Card screen

struct CardView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @State private var showDetails = false
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Card", back: { router.pop() })
                if let card = session.card {
                    CardFace(name: session.me?.name ?? "", last4: card.last4, exp: card.expText, frozen: card.frozen)
                        .padding(.top, 8)
                        .rise()
                    HStack(spacing: 10) {
                        action("eye", "Details") { showDetails = true }
                        action(card.frozen ? "flame" : "snowflake", card.frozen ? "Unfreeze" : "Freeze") { freeze(!card.frozen) }
                        action("plus", "Add money") { router.sheet = .addMoney }
                    }
                    .padding(.top, 18)
                    .rise(0.06)

                    HStack {
                        Text("Spends from your balance").font(T.ui(15)).foregroundStyle(T.muted)
                        Spacer()
                        Text(session.balanceCents.map { Money.format($0) } ?? "…").font(T.num(16))
                    }
                    .card()
                    .padding(.top, 14)
                    .rise(0.1)

                    ErrorLine(message: error).padding(.top, 8)

                    SectionLabel(title: "Purchases", detail: session.purchases.isEmpty ? nil : "\(session.purchases.filter(\.needsSplit).count) to split")
                    if session.purchases.isEmpty {
                        Text("Nothing yet. When you use the card, it shows up here and you can split it with a group.")
                            .font(T.ui(15)).foregroundStyle(T.muted).card()
                    } else {
                        VStack(spacing: 0) { ForEach(session.purchases) { PurchaseRow(txn: $0) } }.card(padding: 4).rise(0.14)
                    }

                    if card.isSandbox {
                        GlassButton(title: busy ? "Buying…" : "Make a test purchase", icon: "cart.badge.plus", loading: busy) { simulate() }
                            .padding(.top, 14)
                        Text("Sandbox only. Pretends you just used the card somewhere.").font(T.ui(13)).foregroundStyle(T.muted)
                            .frame(maxWidth: .infinity).padding(.top, 6)
                    }
                } else if session.cardLoaded {
                    EmptyState(icon: "creditcard", title: "No card yet", text: "Get a Tabline card to spend your balance and split purchases in one tap.")
                    PrimaryButton(title: "Get my card") { router.sheet = .getCard }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.loadPurchases(announce: false); await session.refreshBalance() }
        .screen()
        .task { if !session.cardLoaded { await session.loadCard() }; await session.refreshBalance() }
        .sheet(isPresented: $showDetails) {
            if let card = session.card { CardDetailsSheet(card: card).environment(session).presentationDetents([.medium]).presentationBackground(Color(hex: 0x101011)) }
        }
    }

    private func action(_ icon: String, _ title: String, _ do: @escaping () -> Void) -> some View {
        Button {
            Haptics.tap()
            `do`()
        } label: {
            VStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: 18, weight: .medium)).frame(width: 52, height: 52).glassCircle()
                Text(title).font(T.ui(13)).foregroundStyle(T.text2)
            }
            .frame(maxWidth: .infinity)
        }
        .buttonStyle(PressStyle())
    }

    private func freeze(_ on: Bool) {
        struct B: Encodable { let frozen: Bool }
        struct R: Decodable { let card: Card }
        Task {
            do {
                let r: R = try await session.api.patch("/cards/me", B(frozen: on))
                withAnimation { session.card = r.card }
                Haptics.success()
            } catch { self.error = error.localizedDescription }
        }
    }

    private func simulate() {
        busy = true
        Task {
            defer { busy = false }
            do {
                let _: Empty = try await session.api.post("/cards/transactions/simulate", Empty())
                await session.loadPurchases()
                await session.refreshHome()
            } catch { self.error = error.localizedDescription }
        }
    }
}

struct CardDetailsSheet: View {
    @Environment(Session.self) private var session
    let card: Card
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Card details").font(T.ui(20, .medium)).padding(.top, 24)
            VStack(spacing: 0) {
                line("Number", "••••  ••••  ••••  \(card.last4)")
                line("Expires", card.expText)
                line("Security code", "•••")
                line("Name", session.me?.name ?? "")
            }
            .card(padding: 4)
            Text(card.isSandbox
                 ? "This is a sandbox card. Once the live card is connected, the full number and code open in Stripe's secure view, so they never pass through Tabline."
                 : "The full number and code open in Stripe's secure view, so they never pass through Tabline.")
                .font(T.ui(13)).foregroundStyle(T.muted)
            Spacer()
        }
        .padding(.horizontal, 20)
        .foregroundStyle(T.text)
    }
    private func line(_ k: String, _ v: String) -> some View {
        HStack { Text(k).font(T.ui(15)).foregroundStyle(T.muted); Spacer(); Text(v).font(T.num(15)) }
            .padding(.horizontal, 12).frame(minHeight: 46)
    }
}

/// One card purchase, with Split when it hasn't gone anywhere yet.
struct PurchaseRow: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let txn: CardTxn

    var body: some View {
        Button { router.push(.purchase(txn.id)) } label: { row }.buttonStyle(PressStyle())
    }

    private var row: some View {
        HStack(spacing: 12) {
            Image(systemName: CategoryIcon.symbol(txn.category)).font(.system(size: 15, weight: .medium)).foregroundStyle(T.text2)
                .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
            VStack(alignment: .leading, spacing: 2) {
                Text(txn.merchant).font(T.ui(15)).lineLimit(1)
                Text(subtitle).font(T.ui(13)).foregroundStyle(txn.status == "declined" ? T.red : T.muted).lineLimit(1)
            }
            Spacer()
            MoneyText(cents: txn.amountCents, size: 15, color: txn.status == "declined" ? T.muted : T.text)
                .strikethrough(txn.status == "declined")
            if txn.needsSplit {
                RowButton(title: "Split", primary: true) { router.sheet = .splitPurchase(txn) }
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        .contentShape(Rectangle())
    }

    private var subtitle: String {
        let when = txn.createdAt.formatted(date: .omitted, time: .shortened)
        if txn.status == "declined" { return "Declined, card is frozen" }
        if let g = txn.groupId { return "Split in \(session.home?.groups.first { $0.id == g }?.name ?? "a group"), \(when)" }
        if txn.dismissedAt != nil { return "Just you, \(when)" }
        return "\(txn.createdAt.relativeDay.capitalized), \(when)"
    }
}

/// 2.3 Inbox: card purchases waiting to be split first, then recent activity.
struct InboxView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router

    var body: some View {
        let waiting = session.purchases.filter(\.needsSplit)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Inbox", back: { router.pop() })
                if !waiting.isEmpty {
                    SectionLabel(title: "New", detail: "card purchases")
                    VStack(spacing: 0) {
                        ForEach(waiting) { t in
                            VStack(alignment: .leading, spacing: 10) {
                                HStack(spacing: 12) {
                                    Image(systemName: "creditcard.fill").font(.system(size: 15)).foregroundStyle(T.ink)
                                        .frame(width: 36, height: 36).background(Circle().fill(T.text))
                                    VStack(alignment: .leading, spacing: 2) {
                                        (Text("You spent ") + Text(Money.format(t.amountCents)).font(T.num(15)) + Text(" at \(t.merchant)")).font(T.ui(15))
                                        Text("\(t.createdAt.relativeDay.capitalized), \(t.createdAt.formatted(date: .omitted, time: .shortened))").font(T.ui(13)).foregroundStyle(T.muted)
                                    }
                                }
                                HStack(spacing: 8) {
                                    RowButton(title: "Add to a group", primary: true) { router.sheet = .splitPurchase(t) }
                                    RowButton(title: "Just me") { dismissPurchase(t) }
                                }
                                .padding(.leading, 48)
                            }
                            .padding(12)
                        }
                    }
                    .card(padding: 4)
                    .rise()
                }
                SectionLabel(title: waiting.isEmpty ? "Recent" : "Earlier")
                if session.activity.isEmpty && waiting.isEmpty {
                    EmptyState(icon: "tray", title: "You're all caught up", text: "Card purchases, payments and new bills land here.")
                } else {
                    VStack(spacing: 0) { ForEach(session.activity.prefix(20)) { ActivityRow(item: $0) } }.card(padding: 4).rise(0.06)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.loadPurchases(announce: false); await session.refreshHome() }
        .screen()
    }

    private func dismissPurchase(_ t: CardTxn) {
        Task {
            let _: Empty? = try? await session.api.post("/cards/transactions/\(t.id)/dismiss", Empty())
            await session.loadPurchases(announce: false)
            await session.refreshHome()
        }
    }
}

/// Drops in from the top when the card is used while the app is open.
struct PurchaseBanner: View {
    let txn: CardTxn
    let split: () -> Void
    let close: () -> Void

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "creditcard.fill").font(.system(size: 15)).foregroundStyle(T.ink)
                .frame(width: 38, height: 38).background(Circle().fill(T.text))
            VStack(alignment: .leading, spacing: 1) {
                (Text("You spent ") + Text(Money.format(txn.amountCents)).font(T.num(15, .semibold))).font(T.ui(15, .semibold))
                Text(txn.merchant).font(T.ui(13)).foregroundStyle(T.muted).lineLimit(1)
            }
            Spacer()
            RowButton(title: "Split", primary: true, action: split)
        }
        .padding(10)
        .padding(.leading, 4)
        .background(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(.ultraThinMaterial).overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).fill(Color(hex: 0x1C1C1F).opacity(0.7))))
        .overlay(RoundedRectangle(cornerRadius: 26, style: .continuous).strokeBorder(.white.opacity(0.14)))
        .shadow(color: .black.opacity(0.5), radius: 20, y: 10)
        .padding(.horizontal, 12)
        .gesture(DragGesture().onEnded { if $0.translation.height < -10 { close() } })
        .foregroundStyle(T.text)
    }
}

/// One card purchase: what, where, when, and where it went. Can still go into a group later.
struct PurchaseDetailView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let purchaseId: String
    @State private var confirmRemove = false
    @State private var removing = false

    var body: some View {
        let t = session.purchases.first { $0.id == purchaseId }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Card purchase", back: { router.pop() })
                if let t {
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 10) {
                            Image(systemName: CategoryIcon.symbol(t.category)).font(.system(size: 15)).foregroundStyle(T.text2)
                                .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
                            Text(t.merchant).font(T.ui(16)).foregroundStyle(T.text2)
                        }
                        BigMoney(cents: t.amountCents, size: 52)
                        HStack(spacing: 8) {
                            Chip(text: t.status == "declined" ? "Declined" : "Paid by card")
                            Chip(text: "\(t.createdAt.relativeDay.capitalized), \(t.createdAt.formatted(date: .omitted, time: .shortened))")
                        }
                    }
                    .card()
                    .padding(.top, 8)
                    .rise()

                    VStack(spacing: 0) {
                        line("Card", "•••• \(session.card?.last4 ?? "")")
                        line("Category", CategoryIcon.label(t.category))
                        line("Where it went", t.groupId != nil ? (session.home?.groups.first { $0.id == t.groupId }?.name ?? "A group") : t.dismissedAt != nil ? "Just you" : "Not split yet")
                    }
                    .card(padding: 4)
                    .padding(.top, 12)
                    .rise(0.05)

                    if t.status == "declined" {
                        Text("Declined because the card was frozen. No money left your balance.").font(T.ui(14)).foregroundStyle(T.muted).padding(.top, 14)
                    } else if let g = t.groupId, let e = t.expenseId {
                        GlassButton(title: "Open the expense", icon: "arrow.right") { router.push(.expense(group: g, expense: e)) }.padding(.top, 16)
                        Button { confirmRemove = true } label: {
                            Text(removing ? "Removing…" : "Remove expense from the group").font(T.ui(15)).foregroundStyle(T.red).frame(maxWidth: .infinity, minHeight: 44)
                        }
                        .confirmationDialog("Remove it from the group?", isPresented: $confirmRemove, titleVisibility: .visible) {
                            Button("Remove expense from the group", role: .destructive) { removeFromGroup(group: g, expense: e) }
                        } message: {
                            Text("It comes off the group and balances go back to before it. The purchase stays here, ready to add to another group.")
                        }
                    } else {
                        PrimaryButton(title: "Add to a group") { router.sheet = .splitPurchase(t) }.padding(.top, 16)
                        if t.dismissedAt == nil {
                            TextLink(title: "Just me") { dismissPurchase(t) }.frame(maxWidth: .infinity)
                        } else {
                            Text("You marked this as just for you. You can still add it to a group.").font(T.ui(13)).foregroundStyle(T.muted)
                                .frame(maxWidth: .infinity).padding(.top, 8)
                        }
                    }
                } else {
                    HomeSkeleton().padding(.top, 14)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .screen()
        .task { if t == nil { await session.loadPurchases(announce: false) } }
    }

    private func removeFromGroup(group: String, expense: String) {
        removing = true
        Task {
            defer { removing = false }
            try? await session.api.delete("/groups/\(group)/expenses/\(expense)")
            await session.loadPurchases(announce: false)
            await session.afterChange(group: group)
            Haptics.success()
            router.show(toast: "Removed from the group")
        }
    }

    private func line(_ k: String, _ v: String) -> some View {
        HStack { Text(k).font(T.ui(15)).foregroundStyle(T.muted); Spacer(); Text(v).font(T.ui(15)) }
            .padding(.horizontal, 12).frame(minHeight: 46)
    }

    private func dismissPurchase(_ t: CardTxn) {
        Task {
            let _: Empty? = try? await session.api.post("/cards/transactions/\(t.id)/dismiss", Empty())
            await session.loadPurchases(announce: false)
            await session.refreshHome()
        }
    }
}
