import SwiftUI

/// 3.7 Expense detail, with 3.20 delete.
struct ExpenseDetailView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let groupId: String
    let expenseId: String
    @State private var confirmDelete = false
    @State private var deleting = false
    @State private var error: String?
    @State private var share: ShareItem?

    private var isCard: Bool { session.groups[groupId]?.expenses.first { $0.id == expenseId }?.fromCard == true }

    var body: some View {
        let g = session.groups[groupId]
        let e = g?.expenses.first { $0.id == expenseId }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Expense", back: { router.pop() }) {
                    if let e, let g {
                        HStack(spacing: 8) {
                            CircleButton(icon: "square.and.arrow.up", label: "Share") { share = ShareItem(text: summary(e, g)) }
                            CircleButton(icon: e.fromCard == true ? "minus.circle" : "trash", label: e.fromCard == true ? "Remove expense from the group" : "Delete expense") { confirmDelete = true }
                        }
                    }
                }
                if let e, let g {
                    detail(e, g)
                } else if g != nil {
                    EmptyState(icon: "trash", title: "This expense was deleted", text: "Someone in the group removed it.")
                } else {
                    HomeSkeleton().padding(.top, 14)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .screen()
        .task { _ = try? await session.loadGroup(groupId) }
        .sheet(item: $share) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
        .confirmationDialog(isCard ? "Remove it from the group?" : "Delete this expense?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button(isCard ? "Remove expense from the group" : "Delete forever", role: .destructive) { delete() }
        } message: {
            Text(isCard
                 ? "It comes off the group and balances go back to before it. The card purchase stays in your card history, ready to add to another group."
                 : "It's gone for good, for everyone. Balances go back to how they were before it.")
        }
    }

    @ViewBuilder
    private func detail(_ e: Expense, _ g: GroupDetail) -> some View {
        let myId = session.me?.id ?? ""
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 10) {
                Image(systemName: CategoryIcon.symbol(e.category)).font(.system(size: 15)).foregroundStyle(T.text2)
                    .frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
                Text(e.description).font(T.ui(16)).foregroundStyle(T.text2)
            }
            BigMoney(cents: e.amountCents, size: 52)
            HStack(spacing: 8) {
                if e.fromCard == true { Chip(text: "Card purchase") }
                Chip(text: g.group.name)
                Chip(text: "\(e.spentAt.relativeDay.capitalized), \(e.spentAt.formatted(date: .omitted, time: .shortened))")
            }
        }
        .card()
        .padding(.top, 8)
        .rise()

        SectionLabel(title: splitLabel(e))
        VStack(spacing: 0) {
            let payer = g.member(e.paidBy)
            row(id: e.paidBy, name: e.paidBy == myId ? "You" : payer?.name ?? "Former member", url: payer?.avatarUrl, note: "Paid the bill", cents: e.amountCents, color: T.text)
            ForEach(e.shares.filter { $0.userId != e.paidBy }.sorted { $0.cents > $1.cents }, id: \.userId) { s in
                let m = g.member(s.userId)
                let note: String = {
                    if e.paidBy == myId { return "Owes you" }
                    if s.userId == myId { return "You owe \(first(payer?.name ?? ""))" }
                    return "Owes \(first(payer?.name ?? ""))"
                }()
                row(id: s.userId, name: s.userId == myId ? "You" : m?.name ?? "Former member", url: m?.avatarUrl, note: note, cents: s.cents, color: e.paidBy == myId ? T.green : T.text)
            }
            if let mine = e.shares.first(where: { $0.userId == e.paidBy }) {
                row(id: e.paidBy, name: e.paidBy == myId ? "Your share" : "\(first(payer?.name ?? ""))'s share", url: payer?.avatarUrl, note: "Their own part", cents: mine.cents, color: T.muted)
            }
        }
        .card(padding: 4)

        let out = g.members.filter { m in !e.shares.contains { $0.userId == m.id } }
        if !out.isEmpty {
            Text("Not in this one: \(out.map { $0.id == myId ? "you" : first($0.name) }.joined(separator: ", "))")
                .font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 10)
        }

        VStack(spacing: 4) {
            Text("Added by \(who(e.createdBy, g, myId)) on \(e.createdAt.formatted(date: .abbreviated, time: .omitted))")
            if let by = e.updatedBy, let at = e.updatedAt {
                Text("Last edited by \(who(by, g, myId)) on \(at.formatted(date: .abbreviated, time: .omitted))")
            }
        }
        .font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.top, 22)

        ErrorLine(message: error).padding(.top, 8)
        GlassButton(title: "Edit expense", icon: "pencil") { router.sheet = .addExpense(groupId: groupId, editing: e) }.padding(.top, 16)
        Button { confirmDelete = true } label: {
            Text(deleting ? (e.fromCard == true ? "Removing…" : "Deleting…") : (e.fromCard == true ? "Remove expense from the group" : "Delete expense")).font(T.ui(15)).foregroundStyle(T.red).frame(maxWidth: .infinity, minHeight: 44)
        }
    }

    private func row(id: String, name: String, url: String?, note: String, cents: Int, color: Color) -> some View {
        HStack(spacing: 12) {
            Avatar(id: id, name: name, url: url, size: 40)
            VStack(alignment: .leading, spacing: 2) {
                Text(name).font(T.ui(16))
                Text(note).font(T.ui(13)).foregroundStyle(T.muted)
            }
            Spacer()
            MoneyText(cents: cents, color: color)
        }
        .padding(.horizontal, 12).padding(.vertical, 8)
    }

    private func first(_ s: String) -> String { s.split(separator: " ").first.map(String.init) ?? s }
    private func who(_ id: String, _ g: GroupDetail, _ myId: String) -> String { id == myId ? "you" : first(g.member(id)?.name ?? "someone") }

    private func splitLabel(_ e: Expense) -> String {
        switch e.splitMode {
        case .equal: "Split equally, \(e.shares.count) ways"
        case .exact: "Split by amount"
        case .shares: "Split by shares"
        case .percent: "Split by percentage"
        case .adjust: "Split equally, with adjustments"
        }
    }

    private func summary(_ e: Expense, _ g: GroupDetail) -> String {
        let lines = e.shares.map { s in "\(g.member(s.userId)?.name ?? "Someone"): \(Money.format(s.cents))" }
        return "\(e.description), \(Money.format(e.amountCents)) (\(g.group.name))\n" + lines.joined(separator: "\n")
    }

    private func delete() {
        let wasCard = isCard
        deleting = true
        Task {
            defer { deleting = false }
            do {
                try await session.api.delete("/groups/\(groupId)/expenses/\(expenseId)")
                Haptics.success()
                await session.afterChange(group: groupId)
                await session.loadPurchases(announce: false)
                router.pop()
                router.show(toast: wasCard ? "Removed from the group. The purchase is back in your card history." : "Expense deleted. Balances are back to before it.")
            } catch { self.error = error.localizedDescription }
        }
    }
}
