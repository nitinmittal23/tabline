import SwiftUI

/// 4.1 Groups.
struct GroupsView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("Groups").font(T.ui(24, .medium))
                    Spacer()
                    // A labelled button, so it isn't confused with the round + for expenses.
                    if !(session.home?.groups.isEmpty ?? true) {
                        Button { router.sheet = .newGroup } label: {
                            Label("New group", systemImage: "plus").font(T.ui(14, .semibold)).foregroundStyle(T.text)
                                .padding(.horizontal, 14).frame(height: 36).glassPill()
                        }
                        .buttonStyle(PressStyle())
                    }
                }
                .frame(height: 48)

                if let home = session.home {
                    let archived = home.archived ?? []
                    if home.groups.isEmpty {
                        EmptyState(
                            icon: "person.3",
                            title: archived.isEmpty ? "No groups yet" : "No active groups",
                            text: archived.isEmpty
                                ? "Make one for a trip, a flat or a couple. Everyone sees the same numbers."
                                : "Start a new one, or bring back an archived group below."
                        )
                        PrimaryButton(title: "New group", icon: "plus") { router.sheet = .newGroup }
                    } else {
                        VStack(spacing: 0) {
                            ForEach(Array(home.groups.enumerated()), id: \.element.id) { i, g in GroupRow(group: g).rise(0.05 + Double(i) * 0.05) }
                        }
                        .card(padding: 4)
                        .padding(.top, 14)
                    }
                    if !archived.isEmpty {
                        Button { router.push(.archived) } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "archivebox").font(.system(size: 16)).foregroundStyle(T.text2)
                                    .frame(width: 40, height: 40).background(Circle().fill(.white.opacity(0.08)))
                                Text("Archived groups").font(T.ui(16))
                                Spacer()
                                Text("\(archived.count)").font(T.num(15)).foregroundStyle(T.muted)
                                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(T.muted)
                            }
                            .padding(.horizontal, 12).padding(.vertical, 8).contentShape(Rectangle())
                        }
                        .buttonStyle(PressStyle())
                        .card(padding: 4)
                        .padding(.top, home.groups.isEmpty ? 24 : 12)
                    }
                } else {
                    HomeSkeleton().padding(.top, 14)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.refreshHome() }
        .screen()
        .task { await session.refreshHome() }
    }
}

struct GroupRow: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let group: GroupSummary

    var body: some View {
        let others = group.members.filter { $0.id != session.me?.id }
        let face = others.first ?? group.members.first
        Button { router.push(.group(group.id)) } label: {
            HStack(spacing: 12) {
                Avatar(id: face?.id ?? group.id, name: face?.name ?? group.name, url: face?.avatarUrl, size: 44, squircle: true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(group.name).font(T.ui(16, .medium)).foregroundStyle(T.text)
                    Text("\(group.members.count) \(group.members.count == 1 ? "person" : "people"), \(status)").font(T.ui(13)).foregroundStyle(T.muted)
                }
                Spacer()
                if group.myBalanceCents != 0 {
                    MoneyText(cents: abs(group.myBalanceCents), color: group.myBalanceCents > 0 ? T.green : T.text)
                }
                Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(T.muted)
            }
            .padding(.horizontal, 12).padding(.vertical, 10)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var status: String {
        group.myBalanceCents > 0 ? "you are owed" : group.myBalanceCents < 0 ? "you owe" : "all square"
    }
}

/// 3.6 Group balances, with the bills underneath.
struct GroupView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let groupId: String
    @State private var error: String?
    @State private var requesting = false
    @State private var shareText: ShareItem?
    @State private var exportFile: URL?

    var body: some View {
        let g = session.groups[groupId]
        let myId = session.me?.id ?? ""
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: g?.group.name ?? "", back: { router.pop() }) {
                    CircleButton(icon: "gearshape", label: "Group settings") { router.push(.groupSettings(groupId)) }
                }
                if let g {
                    content(g, myId: myId)
                } else if let error {
                    ErrorLine(message: error).padding(.top, 20)
                } else {
                    HomeSkeleton().padding(.top, 14)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { _ = try? await session.loadGroup(groupId) }
        .screen()
        .task {
            do { try await session.loadGroup(groupId) } catch { self.error = error.localizedDescription }
        }
        .sheet(item: $shareText) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
        .sheet(item: $exportFile) { FileShareSheet(url: $0).presentationDetents([.medium, .large]) }
    }

    @ViewBuilder
    private func content(_ g: GroupDetail, myId: String) -> some View {
        let me = g.member(myId)
        let bal = me?.balanceCents ?? 0
        let mine = g.plan.filter { $0.fromUserId == myId || $0.toUserId == myId }
        let others = g.plan.filter { $0.fromUserId != myId && $0.toUserId != myId }
        let paidCount = g.settlements.filter { $0.status == "confirmed" }.count

        VStack(alignment: .leading, spacing: 8) {
            Text(bal > 0 ? "You are owed" : bal < 0 ? "You owe" : "You are all square").font(T.ui(14)).foregroundStyle(T.muted)
            HStack(alignment: .bottom) {
                BigMoney(cents: abs(bal), size: 44)
                Spacer()
                VStack(alignment: .trailing, spacing: 6) {
                    SegmentMeter(total: max(g.plan.count + paidCount, 1), filled: paidCount)
                    Text("\(paidCount) of \(g.plan.count + paidCount) paid").font(T.ui(13)).foregroundStyle(T.muted)
                }
            }
        }
        .card()
        .padding(.top, 8)
        .rise()

        if g.group.archivedAt != nil {
            HStack(spacing: 12) {
                Image(systemName: "archivebox").foregroundStyle(T.text2)
                VStack(alignment: .leading, spacing: 2) {
                    Text("This group is archived").font(T.ui(15, .medium))
                    Text("It's hidden from your groups. Nothing was deleted.").font(T.ui(13)).foregroundStyle(T.muted)
                }
                Spacer()
                RowButton(title: "Restore", primary: true) { restore() }
            }
            .card()
            .padding(.top, 12)
        }

        if g.members.count < 2 {
            GlassButton(title: "Invite people", icon: "person.badge.plus") { router.push(.groupSettings(groupId)) }.padding(.top, 12)
        }

        if !g.plan.isEmpty {
            SectionLabel(title: "\(g.plan.count) \(g.plan.count == 1 ? "payment settles" : "payments settle") this group", detail: "simplified")
            VStack(spacing: 0) {
                ForEach(Array((mine + others).enumerated()), id: \.element) { i, p in planRow(p, g: g, myId: myId).rise(0.1 + Double(i) * 0.05) }
            }
            .card(padding: 4)
            .rise(0.06)

            let owedToMe = mine.filter { $0.toUserId == myId }
            if owedToMe.count > 1 {
                PrimaryButton(title: owedToMe.count == 2 ? "Request both," : "Request all \(Self.words[min(owedToMe.count, 10)]),", trailing: Money.format(owedToMe.reduce(0) { $0 + $1.amountCents }), icon: nil, loading: requesting) {
                    requestAll(owedToMe, g: g)
                }
                .padding(.top, 14)
            }
        }
        ErrorLine(message: error).padding(.top, 8)

        HStack {
            Text("Expenses").font(T.ui(15)).foregroundStyle(T.text2)
            if !g.expenses.isEmpty { Text("\(g.expenses.count)").font(T.ui(13)).foregroundStyle(T.muted) }
            Spacer()
            if !g.expenses.isEmpty {
                Button {
                    Haptics.tap()
                    exportFile = GroupExport.file(g)
                } label: {
                    Label("Export", systemImage: "square.and.arrow.up").font(T.ui(13, .medium)).foregroundStyle(T.text2)
                        .padding(.horizontal, 12).frame(height: 30).background(Capsule().fill(.white.opacity(0.08)))
                }
                .buttonStyle(PressStyle())
                .accessibilityLabel("Export expenses as a spreadsheet")
            }
        }
        .padding(.horizontal, 4).padding(.top, 18).padding(.bottom, 8)
        if g.expenses.isEmpty {
            Text("No expenses yet. Tap + to add the first one.").font(T.ui(15)).foregroundStyle(T.muted).card()
        } else {
            VStack(spacing: 0) {
                ForEach(g.expenses) { e in ExpenseRow(expense: e, group: g, myId: myId) }
            }
            .card(padding: 4)
            .rise(0.15)
        }
        if g.settlements.contains(where: { $0.status != "failed" }) {
            SectionLabel(title: "Payments")
            VStack(spacing: 0) {
                ForEach(g.settlements.filter { $0.status != "failed" }) { s in
                    Button { router.push(.receipt(group: groupId, settlement: s.id)) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "arrow.left.arrow.right").font(.system(size: 14, weight: .medium)).foregroundStyle(T.text2)
                                .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("\(name(s.fromUserId, g, myId)) paid \(s.toUserId == myId ? "you" : name(s.toUserId, g, myId))").font(T.ui(15))
                                Text(s.status == "pending" ? "Checking" : s.createdAt.relativeDay.capitalized).font(T.ui(13)).foregroundStyle(T.muted)
                            }
                            Spacer()
                            MoneyText(cents: s.amountCents, size: 15, color: s.toUserId == myId ? T.green : T.text2)
                        }
                        .padding(.horizontal, 12).padding(.vertical, 9).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .card(padding: 4)
        }
    }

    static let words = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"]

    private func name(_ id: String, _ g: GroupDetail, _ myId: String) -> String {
        id == myId ? "You" : (g.member(id)?.name.split(separator: " ").first.map(String.init) ?? "Someone")
    }

    @ViewBuilder
    private func planRow(_ p: PlanItem, g: GroupDetail, myId: String) -> some View {
        let iPay = p.fromUserId == myId
        let paysMe = p.toUserId == myId
        let other = g.member(iPay ? p.toUserId : p.fromUserId)
        HStack(spacing: 12) {
            Avatar(id: other?.id ?? "", name: other?.name ?? "?", url: other?.avatarUrl, size: 40, squircle: true)
            VStack(alignment: .leading, spacing: 2) {
                if iPay || paysMe {
                    Text(name(other?.id ?? "", g, myId)).font(T.ui(16, .medium))
                    Text(iPay ? "you pay" : "pays you").font(T.ui(13)).foregroundStyle(T.muted)
                } else {
                    Text("\(name(p.fromUserId, g, myId)) pays \(name(p.toUserId, g, myId))").font(T.ui(15))
                }
            }
            Spacer()
            MoneyText(cents: p.amountCents, color: paysMe ? T.green : T.text)
            if iPay, let other, other.walletAddress != nil, other.placeholder != true {
                RowButton(title: "Pay", primary: true) {
                    router.sheet = .pay(Payee(person: other.person, legs: [.init(groupId: g.group.id, groupName: g.group.name, amountCents: p.amountCents)]))
                }
            } else if paysMe {
                RowButton(title: "Request") { request(p, g: g) }
            } else if let to = g.member(p.toUserId), to.walletAddress != nil, to.placeholder != true {
                // Someone else's payment: send them a link, or pay it for them.
                Menu {
                    Button { requestFor(p, g: g) } label: { Label("Send \(name(p.fromUserId, g, myId)) a link", systemImage: "link") }
                    Button {
                        router.sheet = .pay(Payee(person: to.person, legs: [.init(groupId: g.group.id, groupName: g.group.name, amountCents: p.amountCents)],
                                                  onBehalf: name(p.fromUserId, g, myId)))
                    } label: { Label("Pay for \(name(p.fromUserId, g, myId))", systemImage: "arrow.right.circle") }
                } label: {
                    Image(systemName: "ellipsis").font(.system(size: 15, weight: .semibold)).foregroundStyle(T.text2)
                        .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
                }
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 9)
        if !paysMe, let to = g.member(p.toUserId), to.walletAddress == nil || to.placeholder == true {
            Text("Waiting for \(name(p.toUserId, g, myId)) to join Tabline to be paid")
                .font(T.ui(12)).foregroundStyle(T.muted).padding(.horizontal, 12).padding(.top, -6).padding(.bottom, 8)
        }
    }

    private func restore() {
        Task {
            do {
                let _: Empty = try await session.api.post("/groups/\(groupId)/restore", Empty())
                await session.afterChange(group: groupId)
                Haptics.success()
                router.show(toast: "Group restored")
            } catch { self.error = error.localizedDescription }
        }
    }

    private struct Link: Decodable { let url: String; let amountCents: Int }

    private func request(_ p: PlanItem, g: GroupDetail) {
        Task {
            do {
                let l: Link = try await session.api.post("/pay-requests/\(g.group.id)/\(p.fromUserId)", Empty())
                let who = g.member(p.fromUserId)?.name.split(separator: " ").first.map(String.init) ?? "there"
                shareText = ShareItem(text: "Hey \(who), you owe me \(Money.format(l.amountCents)) for \(g.group.name). Pay from any wallet, no app needed: \(l.url)")
            } catch { self.error = error.localizedDescription }
        }
    }

    /// A link for someone else's payment: they pay the person they owe directly.
    private func requestFor(_ p: PlanItem, g: GroupDetail) {
        Task {
            do {
                let l: Link = try await session.api.post("/pay-requests/\(g.group.id)/between/\(p.fromUserId)/\(p.toUserId)", Empty())
                let who = g.member(p.fromUserId)?.name.split(separator: " ").first.map(String.init) ?? "there"
                let to = g.member(p.toUserId)?.name.split(separator: " ").first.map(String.init) ?? "them"
                shareText = ShareItem(text: "Hey \(who), you owe \(to) \(Money.format(l.amountCents)) for \(g.group.name). Pay from any wallet, no app needed: \(l.url)")
            } catch { self.error = error.localizedDescription }
        }
    }

    private func requestAll(_ items: [PlanItem], g: GroupDetail) {
        requesting = true
        Task {
            defer { requesting = false }
            var lines: [String] = []
            for p in items {
                if let l: Link = try? await session.api.post("/pay-requests/\(g.group.id)/\(p.fromUserId)", Empty()) {
                    let who = g.member(p.fromUserId)?.name.split(separator: " ").first.map(String.init) ?? "Someone"
                    lines.append("\(who), \(Money.format(l.amountCents)): \(l.url)")
                }
            }
            guard !lines.isEmpty else { error = "Couldn't make the links. Try again."; return }
            shareText = ShareItem(text: "Settling up \(g.group.name). Tap your link to pay, no app needed:\n" + lines.joined(separator: "\n"))
        }
    }
}

struct ExpenseRow: View {
    @Environment(Router.self) private var router
    let expense: Expense
    let group: GroupDetail
    let myId: String

    var body: some View {
        let mine = expense.shares.first { $0.userId == myId }?.cents ?? 0
        let iPaid = expense.paidBy == myId
        let payer = iPaid ? "You" : (group.member(expense.paidBy)?.name.split(separator: " ").first.map(String.init) ?? "Someone")
        Button { router.push(.expense(group: group.group.id, expense: expense.id)) } label: {
            HStack(spacing: 12) {
                Image(systemName: CategoryIcon.symbol(expense.category)).font(.system(size: 15, weight: .medium)).foregroundStyle(T.text2)
                    .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(expense.description).font(T.ui(15)).lineLimit(1)
                    Text("\(payer) paid \(Money.format(expense.amountCents)), \(expense.spentAt.relativeDay)").font(T.ui(13)).foregroundStyle(T.muted).lineLimit(1)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 1) {
                    if iPaid && expense.amountCents - mine > 0 {
                        Text("you lent").font(T.ui(12)).foregroundStyle(T.muted)
                        MoneyText(cents: expense.amountCents - mine, size: 15, color: T.green)
                    } else if !iPaid && mine > 0 {
                        Text("you owe").font(T.ui(12)).foregroundStyle(T.muted)
                        MoneyText(cents: mine, size: 15)
                    } else if mine > 0 {
                        Text("your share").font(T.ui(12)).foregroundStyle(T.muted)
                        MoneyText(cents: mine, size: 15)
                    } else {
                        Text("not in it").font(T.ui(12)).foregroundStyle(T.muted)
                    }
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 9).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

struct ShareItem: Identifiable {
    let id = UUID()
    let text: String
}

struct ShareSheet: UIViewControllerRepresentable {
    let text: String
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [text], applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}

/// Archived groups, each one tap from coming back.
struct ArchivedGroupsView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Archived groups", back: { router.pop() })
                let list = session.home?.archived ?? []
                if list.isEmpty {
                    EmptyState(icon: "archivebox", title: "Nothing archived", text: "Groups you archive end up here, ready to restore.")
                } else {
                    VStack(spacing: 0) {
                        ForEach(list) { g in
                            HStack(spacing: 0) {
                                GroupRow(group: g)
                                RowButton(title: "Restore") { restore(g.id) }.padding(.trailing, 12)
                            }
                        }
                    }
                    .card(padding: 4)
                    .padding(.top, 8)
                    Text("Archived groups keep all their expenses and payments.").font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 10)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.refreshHome() }
        .screen()
    }

    private func restore(_ id: String) {
        Task {
            let _: Empty? = try? await session.api.post("/groups/\(id)/restore", Empty())
            await session.refreshHome()
            Haptics.success()
            router.show(toast: "Group restored")
        }
    }
}
