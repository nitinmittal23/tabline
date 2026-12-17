import SwiftUI

@main
struct TablineApp: App {
    @State private var session = Session()

    var body: some Scene {
        WindowGroup {
            RootView()
                .environment(session)
                .preferredColorScheme(.dark)
                .tint(T.text)
        }
    }
}

struct RootView: View {
    @Environment(Session.self) private var session
    @State private var intro = IntroState()

    var body: some View {
        ZStack {
            Backdrop()
            Group {
                switch session.phase {
                case .launching:
                    Color.clear
                case .signedOut:
                    OnboardingFlow().transition(.opacity)
                case .needsProfile:
                    ProfileSetupView().transition(.opacity)
                case .ready:
                    MainView().transition(.opacity)
                case .offline:
                    OfflineView().transition(.opacity)
                }
            }
            // The screen fades in under the logo as it glides into place.
            .opacity(intro.stage == .assembling ? 0 : 1)
            .animation(.easeOut(duration: 0.55), value: intro.stage)
            .environment(\.intro, intro)

            if intro.stage != .done {
                IntroOverlay(intro: intro).transition(.identity)
            }
        }
        .animation(.easeInOut(duration: 0.35), value: session.phase)
    }
}

/// 9.1 Offline at launch: says what happened and gives one way forward.
struct OfflineView: View {
    @Environment(Session.self) private var session
    @State private var trying = false
    var body: some View {
        VStack(spacing: 14) {
            Spacer()
            Image(systemName: "wifi.exclamationmark").font(.system(size: 34)).foregroundStyle(T.text2)
                .frame(width: 88, height: 88).background(Circle().fill(.white.opacity(0.06)))
            Text("Can't reach Tabline").font(T.ui(26, .medium))
            Text("You're signed in, but the app can't reach the server. Check you're on the same Wi-Fi as the Mac running it, then try again. No money has moved.")
                .font(T.ui(16)).foregroundStyle(T.muted).multilineTextAlignment(.center).padding(.horizontal, 12)
            Spacer()
            PrimaryButton(title: "Try again", icon: "arrow.clockwise", loading: trying) {
                trying = true
                Task { await session.finishSignIn(); trying = false }
            }
            TextLink(title: "Sign out") { Task { await session.signOut() } }
        }
        .padding(.horizontal, 20)
        .screen()
    }
}

struct LaunchView: View {
    @State private var on = false
    var body: some View {
        LogoMark(size: 96)
            .scaleEffect(on ? 1 : 0.92)
            .opacity(on ? 1 : 0.6)
            .onAppear { withAnimation(.easeInOut(duration: 0.9).repeatForever()) { on = true } }
    }
}

// MARK: Main tabs

enum Tab: Hashable { case home, groups, you }

enum Route: Hashable {
    case group(String)
    case expense(group: String, expense: String)
    case activity
    case balance
    case members(String)
    case groupSettings(String)
    case profile
    case receipt(group: String, settlement: String)
    case card
    case inbox
    case purchase(String)
    case archived
}

/// What the floating sheets show.
enum Sheet: Identifiable {
    case addExpense(groupId: String?, editing: Expense?)
    case newGroup
    case pay(Payee)
    case nudge(Friend)
    case addMoney
    case getCard
    case splitPurchase(CardTxn)
    case send
    var id: String {
        switch self {
        case .addExpense(let g, let e): "add-\(g ?? "")-\(e?.id ?? "")"
        case .newGroup: "new-group"
        case .pay(let p): "pay-\(p.id)"
        case .nudge(let f): "nudge-\(f.id)"
        case .addMoney: "add-money"
        case .getCard: "get-card"
        case .send: "send"
        case .splitPurchase(let t): "split-\(t.id)"
        }
    }
}

@MainActor @Observable
final class Router {
    var tab: Tab = .home
    var home: [Route] = []
    var groups: [Route] = []
    var you: [Route] = []
    var sheet: Sheet?
    var toast: String?

    func push(_ r: Route) {
        switch tab {
        case .home: home.append(r)
        case .groups: groups.append(r)
        case .you: you.append(r)
        }
    }

    func pop() {
        switch tab {
        case .home: _ = home.popLast()
        case .groups: _ = groups.popLast()
        case .you: _ = you.popLast()
        }
    }

    func show(toast text: String) {
        withAnimation(.spring) { toast = text }
        Task { @MainActor in
            try? await Task.sleep(for: .seconds(2.6))
            withAnimation(.easeOut) { if toast == text { toast = nil } }
        }
    }
}

struct MainView: View {
    @Environment(Session.self) private var session
    @State private var router = Router()

    var body: some View {
        @Bindable var router = router
        ZStack(alignment: .bottom) {
            Group {
                switch router.tab {
                case .home: NavigationStack(path: $router.home) { HomeView().destinations() }
                case .groups: NavigationStack(path: $router.groups) { GroupsView().destinations() }
                case .you: NavigationStack(path: $router.you) { YouView().destinations() }
                }
            }
            LinearGradient(colors: [.clear, Color(hex: 0x050506).opacity(0.92)], startPoint: .top, endPoint: .bottom)
                .frame(height: 130).allowsHitTesting(false).ignoresSafeArea(edges: .bottom)
            TabBar()
        }
        .overlay(alignment: .top) {
            if let t = router.toast { Toast(text: t).padding(.top, 6).transition(.move(edge: .top).combined(with: .opacity)) }
        }
        .overlay(alignment: .top) {
            if let p = session.freshPurchase, router.sheet == nil {
                PurchaseBanner(txn: p, split: {
                    session.freshPurchase = nil
                    router.sheet = .splitPurchase(p)
                }, close: { withAnimation(.spring) { session.freshPurchase = nil } })
                .padding(.top, 4)
                .transition(.move(edge: .top).combined(with: .opacity))
                .task(id: p.id) {
                    Haptics.success()
                    try? await Task.sleep(for: .seconds(7))
                    withAnimation(.spring) { if session.freshPurchase?.id == p.id { session.freshPurchase = nil } }
                }
            }
        }
        .animation(.spring(response: 0.45, dampingFraction: 0.8), value: session.freshPurchase)
        .task {
            guard Config.cardsEnabled else { return }
            await session.loadCard()
            if session.card != nil { session.watchPurchases() }
        }
        .sheet(item: $router.sheet) { sheet in
            Group {
                switch sheet {
                case .addExpense(let g, let e): AddExpenseView(groupId: g, editing: e)
                case .newGroup: NewGroupView()
                case .pay(let p): PayFlow(payee: p)
                case .nudge(let f): NudgeView(friend: f)
                case .addMoney: AddMoneyView()
                case .getCard: GetCardView()
                case .send: SendMoneyView()
                case .splitPurchase(let t): AddExpenseView(groupId: nil, editing: nil, fromPurchase: t)
                }
            }
            .environment(router)
            .environment(session)
            .presentationBackground(Color(hex: 0x060607))
            .presentationCornerRadius(36)
        }
        .environment(router)
    }
}

extension View {
    func destinations() -> some View {
        navigationDestination(for: Route.self) { r in
            switch r {
            case .group(let id): GroupView(groupId: id)
            case .expense(let g, let e): ExpenseDetailView(groupId: g, expenseId: e)
            case .activity: ActivityView()
            case .balance: BalanceView()
            case .members(let id): MembersView(groupId: id)
            case .groupSettings(let id): GroupSettingsView(groupId: id)
            case .profile: ProfileView()
            case .receipt(let g, let s): PaymentReceiptView(groupId: g, settlementId: s)
            case .card: CardView()
            case .inbox: InboxView()
            case .purchase(let id): PurchaseDetailView(purchaseId: id)
            case .archived: ArchivedGroupsView()
            }
        }
    }
}

/// Floating pill with Home, Groups and You, plus the round add button.
struct TabBar: View {
    @Environment(Router.self) private var router
    @Environment(Session.self) private var session

    var body: some View {
        HStack(spacing: 10) {
            HStack(spacing: 2) {
                item(.home, "house.fill", "Home")
                item(.groups, "person.3.fill", "Groups")
                item(.you, "person.crop.circle", "You")
            }
            .padding(6)
            .background(Capsule().fill(.ultraThinMaterial).overlay(Capsule().fill(.white.opacity(0.05))))
            .overlay(Capsule().strokeBorder(LinearGradient(colors: [.white.opacity(0.18), .white.opacity(0.08), .black.opacity(0.4)], startPoint: .top, endPoint: .bottom)))

            Button {
                Haptics.tap()
                // No groups yet: an expense needs one, so start there.
                if session.home?.groups.isEmpty ?? false { router.sheet = .newGroup } else {
                    router.sheet = .addExpense(groupId: currentGroup, editing: nil)
                }
            } label: {
                Image(systemName: "plus").font(.system(size: 24, weight: .medium)).foregroundStyle(T.text)
                    .frame(width: 64, height: 64)
                    .background(Circle().fill(.ultraThinMaterial).overlay(Circle().fill(.white.opacity(0.08))))
                    .overlay(Circle().strokeBorder(LinearGradient(colors: [.white.opacity(0.32), .white.opacity(0.14), .black.opacity(0.3)], startPoint: .top, endPoint: .bottom)))
            }
            .buttonStyle(PressStyle())
            .accessibilityLabel("Add an expense")
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 4)
    }

    /// Adding from inside a group adds to that group.
    private var currentGroup: String? {
        let stack = router.tab == .home ? router.home : router.tab == .groups ? router.groups : router.you
        for r in stack.reversed() { if case .group(let id) = r { return id } }
        return nil
    }

    private func item(_ tab: Tab, _ icon: String, _ title: String) -> some View {
        let on = router.tab == tab
        return Button {
            Haptics.tap()
            if router.tab == tab {
                switch tab { case .home: router.home = []; case .groups: router.groups = []; case .you: router.you = [] }
            }
            router.tab = tab
        } label: {
            VStack(spacing: 2) {
                Image(systemName: icon).font(.system(size: 18, weight: .medium))
                Text(title).font(T.ui(12, .medium))
            }
            .foregroundStyle(on ? T.text : T.muted)
            .frame(maxWidth: .infinity, minHeight: 52)
            .background(Capsule().fill(on ? .white.opacity(0.12) : .clear))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
