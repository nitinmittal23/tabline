import SwiftUI

/// 2.1 Home: the one number, who to pay or nudge, and the latest few things.
struct HomeView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                header
                if let home = session.home {
                    let open = home.friends.filter { $0.netCents != 0 }
                    if open.isEmpty && home.totals.netCents == 0 {
                        AllSquareView()
                    } else {
                        HeroCard(totals: home.totals, people: open.map { Person(id: $0.id, name: $0.name, avatarUrl: $0.avatarUrl) })
                            .padding(.top, 14)
                            .rise()
                        if !open.isEmpty {
                            VStack(spacing: 0) {
                                ForEach(Array(open.prefix(5).enumerated()), id: \.element.id) { i, f in FriendRow(friend: f).rise(0.1 + Double(i) * 0.05) }
                            }
                            .card(padding: 4)
                            .padding(.top, 12)
                            .rise(0.06)
                        }
                    }
                    if !session.activity.isEmpty {
                        HStack {
                            Text("Recent activity").font(T.ui(15)).foregroundStyle(T.text2)
                            Spacer()
                            Button("See all") { router.push(.activity) }.font(T.ui(14)).foregroundStyle(T.muted).frame(height: 44)
                        }
                        .padding(.horizontal, 4).padding(.top, 14)
                        ForEach(Array(session.activity.filter { Config.cardsEnabled || $0.kind != "card" }.prefix(3).enumerated()), id: \.element.id) { i, item in ActivityRow(item: item, compact: true).rise(0.25 + Double(i) * 0.05) }
                    }
                } else {
                    HomeSkeleton().padding(.top, 14)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .scrollIndicators(.hidden)
        .refreshable { await session.refreshHome() }
        .screen()
        .task { await session.refreshHome() }
    }

    private var header: some View {
        HStack(spacing: 12) {
            LogoMark(size: 34).introLogoSlot()
            Text("Tabline").font(T.ui(24, .medium)).kerning(-0.3)
            Spacer()
            CircleButton(icon: "bell", label: "Inbox", dot: session.purchases.contains(where: \.needsSplit)) { router.push(.inbox) }
            Button { router.tab = .you } label: {
                Avatar(id: session.me?.id ?? "", name: session.me?.name ?? "", url: session.me?.avatarUrl, size: 44)
            }
            .accessibilityLabel("Your profile")
        }
        .frame(height: 48)
    }
}

struct HeroCard: View {
    let totals: Totals
    let people: [Person]

    var body: some View {
        let net = totals.netCents
        let total = max(1, totals.owedToMeCents + totals.iOweCents)
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(net >= 0 ? "Overall, you are owed" : "Overall, you owe").font(T.ui(15)).foregroundStyle(T.muted)
                Spacer()
                AvatarStack(people: people).pop(0.3)
            }
            BigMoney(cents: net, size: 68, showSign: true).padding(.top, 10)
            TickBar(fraction: Double(totals.owedToMeCents) / Double(total)).padding(.top, 16)
            HStack {
                legend("You owe", totals.iOweCents, dot: .white.opacity(0.78), color: T.text)
                Spacer()
                legend("Owed to you", totals.owedToMeCents, dot: T.green, color: T.green, trailing: true)
            }
            .padding(.top, 14)
        }
        .card(padding: 18, hero: true)
        .modifier(CardSheen())
        .animation(.spring, value: net)
    }

    private func legend(_ title: String, _ cents: Int, dot: Color, color: Color, trailing: Bool = false) -> some View {
        VStack(alignment: trailing ? .trailing : .leading, spacing: 4) {
            HStack(spacing: 6) {
                RoundedRectangle(cornerRadius: 2).fill(dot).frame(width: 7, height: 7)
                Text(title).font(T.ui(13)).foregroundStyle(T.muted)
            }
            MoneyText(cents: cents, size: 20, color: color)
        }
    }
}

struct FriendRow: View {
    @Environment(Router.self) private var router
    let friend: Friend

    var body: some View {
        HStack(spacing: 12) {
            Avatar(id: friend.id, name: friend.name, url: friend.avatarUrl, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(friend.name.split(separator: " ").first.map(String.init) ?? friend.name).font(T.ui(16, .medium))
                HStack(spacing: 6) {
                    if friend.netCents < 0 { Circle().fill(T.red).frame(width: 7, height: 7) }
                    Text(friend.netCents < 0 ? "You owe" : "Owes you").font(T.ui(13)).foregroundStyle(T.muted)
                }
            }
            Spacer()
            MoneyText(cents: abs(friend.netCents))
            if friend.netCents < 0 {
                RowButton(title: "Pay", primary: true) { router.sheet = .pay(Payee(friend: friend)) }
            } else {
                RowButton(title: "Nudge") { router.sheet = .nudge(friend) }
            }
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
    }
}

/// 2.4 Nobody owes anybody.
struct AllSquareView: View {
    @Environment(Router.self) private var router
    @State private var pop = false
    var body: some View {
        VStack(spacing: 14) {
            ZStack {
                Circle().fill(.white.opacity(0.05)).frame(width: 210, height: 210)
                Circle().strokeBorder(.white.opacity(0.12), style: StrokeStyle(lineWidth: 1, dash: [4, 5])).frame(width: 210, height: 210)
                Image(systemName: "checkmark.seal.fill").font(.system(size: 84)).foregroundStyle(T.text)
                    .rotationEffect(.degrees(pop ? 0 : -16)).scaleEffect(pop ? 1 : 0.5)
            }
            .padding(.top, 40)
            Text("Nobody owes anybody").font(T.ui(28, .medium)).kerning(-0.6)
            Text("Your next shared bill goes here, and we will tell you exactly who pays whom.")
                .font(T.ui(16)).foregroundStyle(T.muted).multilineTextAlignment(.center).padding(.horizontal, 20)
            GlassButton(title: "Start a group for a trip or flat") { router.sheet = .newGroup }.padding(.top, 10)
        }
        .onAppear { withAnimation(.spring(response: 0.45, dampingFraction: 0.55).delay(0.1)) { pop = true } }
    }
}

/// 2.5 Shown for a moment before the numbers arrive.
struct HomeSkeleton: View {
    @State private var phase = false
    var body: some View {
        VStack(spacing: 12) {
            bar(height: 210)
            bar(height: 180)
            bar(height: 50)
        }
        .onAppear { withAnimation(.linear(duration: 1.2).repeatForever(autoreverses: true)) { phase = true } }
    }
    private func bar(height: CGFloat) -> some View {
        RoundedRectangle(cornerRadius: T.radius, style: .continuous).fill(.white.opacity(phase ? 0.1 : 0.05)).frame(height: height)
    }
}
