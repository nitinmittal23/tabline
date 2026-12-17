import SwiftUI

/// 2.2 Everything, newest first, grouped by day, with All / Bills / Payments.
struct ActivityView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @State private var filter = "All"

    private var items: [ActivityItem] {
        session.activity.filter { Config.cardsEnabled || $0.kind != "card" }
            .filter { filter == "All" || (filter == "Bills" ? $0.kind == "expense" : $0.kind == "payment") }
    }

    private var days: [(String, [ActivityItem])] {
        var out: [(String, [ActivityItem])] = []
        for i in items {
            let d = i.at.relativeDay.capitalized
            if out.last?.0 == d { out[out.count - 1].1.append(i) } else { out.append((d, [i])) }
        }
        return out
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Activity", back: { router.pop() })
                Segmented(options: ["All", "Bills", "Payments"], selection: $filter).padding(.top, 10)
                if items.isEmpty {
                    EmptyState(icon: "list.bullet.rectangle", title: "Nothing here yet", text: "Bills and payments from all your groups show up here.")
                }
                ForEach(days, id: \.0) { day in
                    SectionLabel(title: day.0)
                    VStack(spacing: 0) { ForEach(day.1) { ActivityRow(item: $0) } }
                        .card(padding: 4)
                        .rise(0.05)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.refreshHome() }
        .screen()
    }
}

struct ActivityRow: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let item: ActivityItem
    var compact = false

    var body: some View {
        let myId = session.me?.id
        Button {
            switch item.kind {
            case "expense": if let g = item.group { router.push(.expense(group: g.id, expense: item.id)) }
            case "card": router.push(.purchase(item.id))
            case "transfer": if let h = item.txHash, let u = URL(string: "\(Config.explorer)/tx/\(h)") { UIApplication.shared.open(u) }
            default: if let g = item.group { router.push(.group(g.id)) }
            }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: icon)
                    .font(.system(size: 15, weight: .medium)).foregroundStyle(item.kind == "card" ? T.ink : T.text2)
                    .frame(width: 36, height: 36).background(Circle().fill(item.kind == "card" ? T.text : .white.opacity(0.08)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title(myId)).font(T.ui(15)).foregroundStyle(T.text).lineLimit(1)
                    Text(subtitle(myId)).font(T.ui(13)).foregroundStyle(item.kind == "card" && item.status == "declined" ? T.red : T.muted).lineLimit(1)
                }
                Spacer()
                amount(myId)
            }
            .padding(.horizontal, compact ? 6 : 12)
            .padding(.vertical, compact ? 6 : 9)
            .contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private var icon: String {
        switch item.kind {
        case "expense": CategoryIcon.symbol(item.category ?? "")
        case "card": "creditcard.fill"
        case "transfer": "arrow.up.right"
        default: "arrow.left.arrow.right"
        }
    }

    private func who(_ w: ActivityItem.Who?, _ myId: String?) -> String {
        guard let w else { return "Someone" }
        return w.id == myId ? "You" : (w.name.split(separator: " ").first.map(String.init) ?? w.name)
    }

    private func title(_ myId: String?) -> String {
        if item.kind == "expense" { return item.description ?? "Expense" }
        if item.kind == "card" || item.kind == "transfer" { return item.description ?? "Card purchase" }
        let to = item.to?.id == myId ? "you" : who(item.to, myId)
        return "\(who(item.from, myId)) paid \(to)"
    }

    private func subtitle(_ myId: String?) -> String {
        let when = compact ? ", \(item.at.relativeDay)" : ""
        let groupName = item.group?.name ?? ""
        if item.kind == "transfer" { return "From your balance\(when)" }
        if item.kind == "card" {
            if item.status == "declined" { return "Card, declined" }
            if item.group != nil { return "Card, split in \(groupName)\(when)" }
            return (item.dismissed ?? false) ? "Card, just you\(when)" : "Card, not split yet\(when)"
        }
        if item.kind == "expense" {
            let paid = item.paidBy?.id == myId ? "You paid" : "\(who(item.paidBy, myId)) paid"
            return "\(paid), \(groupName)\(when)"
        }
        return item.status == "pending" ? "\(groupName), confirming" : "\(groupName)\(when)"
    }

    @ViewBuilder private func amount(_ myId: String?) -> some View {
        if item.kind == "transfer" {
            MoneyText(cents: -item.amountCents, size: 15, color: T.text2)
        } else if item.kind == "card" {
            MoneyText(cents: item.amountCents, size: 15, color: item.status == "declined" ? T.muted : T.text2)
        } else if item.kind == "payment" {
            let toMe = item.to?.id == myId
            MoneyText(cents: item.amountCents, size: 15, color: toMe ? T.green : T.text2, sign: toMe)
        } else {
            MoneyText(cents: item.amountCents, size: 15, color: T.text2)
        }
    }
}

struct Segmented: View {
    let options: [String]
    @Binding var selection: String
    @Namespace private var ns
    var body: some View {
        HStack(spacing: 0) {
            ForEach(options, id: \.self) { o in
                Button {
                    Haptics.tap()
                    withAnimation(.spring(response: 0.3, dampingFraction: 0.8)) { selection = o }
                } label: {
                    Text(o).font(T.ui(15, .medium))
                        .foregroundStyle(selection == o ? T.ink : T.text2)
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .background {
                            if selection == o { Capsule().fill(T.text).matchedGeometryEffect(id: "seg", in: ns) }
                        }
                }
                .buttonStyle(.plain)
            }
        }
        .padding(4)
        .background(Capsule().fill(.white.opacity(0.07)))
    }
}

struct EmptyState: View {
    let icon: String
    let title: String
    let text: String
    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: icon).font(.system(size: 34)).foregroundStyle(T.muted)
                .frame(width: 84, height: 84).background(Circle().fill(.white.opacity(0.05)))
            Text(title).font(T.ui(20, .medium))
            Text(text).font(T.ui(15)).foregroundStyle(T.muted).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 50)
    }
}

enum CategoryIcon {
    static let all: [(id: String, label: String, symbol: String)] = [
        ("food", "Food", "fork.knife"), ("drinks", "Drinks", "wineglass"), ("groceries", "Groceries", "cart"),
        ("transport", "Transport", "car"), ("stay", "Stay", "bed.double"), ("fun", "Fun", "ticket"),
        ("bills", "Bills", "bolt"), ("general", "Other", "square.grid.2x2"),
    ]
    static func symbol(_ id: String) -> String { all.first { $0.id == id }?.symbol ?? "receipt" }
    static func label(_ id: String) -> String { all.first { $0.id == id }?.label ?? "Other" }
}
