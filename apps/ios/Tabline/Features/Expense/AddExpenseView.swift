import SwiftUI

/// 3.1 New expense (and edit). Type it, tap who shared it, check the split, add.
struct AddExpenseView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss

    @State var groupId: String?
    let editing: Expense?
    /// A card purchase this expense is being made from.
    var fromPurchase: CardTxn? = nil

    @State private var description = ""
    @State private var amountText = ""
    @State private var category = "food"
    @State private var paidBy: String?
    @State private var included: Set<String> = []
    @State private var mode: SplitMode = .equal
    /// Typed values per person for Amounts (dollars) or Shares (whole numbers).
    @State private var values: [String: String] = [:]
    @State private var filled = false
    @State private var busy = false
    @State private var error: String?
    @State private var showGroups = false
    @State private var showPayer = false
    @State private var showSplit = false
    @FocusState private var amountFocused: Bool

    /// Quick add from +: pick people first, and the group is found or made for them.
    let quick: Bool
    @State private var picks: [Pick] = []
    @State private var chosen: Destination?
    @State private var showWho = false
    @State private var showDest = false
    /// A group made by a save that then failed, reused on the next try.
    @State private var made: (id: String, ids: [String: String])?

    init(groupId: String?, editing: Expense?, fromPurchase: CardTxn? = nil) {
        _groupId = State(initialValue: groupId)
        self.editing = editing
        self.fromPurchase = fromPurchase
        quick = groupId == nil && editing == nil && fromPurchase == nil
    }

    private var group: GroupDetail? { groupId.flatMap { session.groups[$0] } }
    private var members: [Member] {
        guard quick else { return group?.members ?? [] }
        let me = Member(id: myId, name: session.me?.name ?? "You", walletAddress: nil, avatarUrl: session.me?.avatarUrl, role: "member", balanceCents: 0)
        return [me] + picks.map { Member(id: $0.id, name: $0.name, walletAddress: nil, avatarUrl: $0.avatarUrl, role: "member", balanceCents: 0, placeholder: $0.notOnTabline) }
    }
    private func member(_ id: String) -> Member? { members.first { $0.id == id } }
    private var target: QuickTarget {
        QuickTarget(myId: myId, myName: session.me?.name ?? "Me", picks: picks, groups: session.home?.groups ?? [])
    }
    private var destination: Destination { target.resolve(chosen) }
    private var myId: String { session.me?.id ?? "" }
    private var amount: Int { Money.parse(amountText) ?? 0 }
    private var payer: String { paidBy ?? myId }

    private var inputs: [(id: String, value: Int?)] {
        let people = members.filter { included.contains($0.id) }
        switch mode {
        case .exact: return people.map { ($0.id, Money.parse(values[$0.id] ?? "") ?? 0) }
        case .shares: return people.map { ($0.id, Int(values[$0.id] ?? "") ?? 0) }
        default: return people.map { ($0.id, nil) }
        }
    }

    private var preview: Result<[String: Int], Splits.SplitError> {
        Result { try Splits.compute(total: amount, mode: mode, inputs: inputs) }.mapError { ($0 as? Splits.SplitError) ?? .init(message: "Check the split") }
    }

    private var canSave: Bool {
        amount > 0 && !description.trimmingCharacters(in: .whitespaces).isEmpty && (quick || group != nil) && (try? preview.get()) != nil
    }

    var body: some View {
        VStack(spacing: 0) {
            NavHeader(title: editing != nil ? "Edit expense" : fromPurchase != nil ? "Split purchase" : "New expense", back: { dismiss() }) {
                Button { if quick { showDest = true } else { showGroups = true } } label: {
                    HStack(spacing: 6) {
                        Text(quick ? destinationLabel : group?.group.name ?? "Choose group").lineLimit(1)
                        Image(systemName: "chevron.down").font(.system(size: 11, weight: .bold))
                    }
                    .font(T.ui(14, .medium)).foregroundStyle(T.text2)
                    .padding(.horizontal, 12).frame(height: 32)
                    .background(Capsule().fill(.white.opacity(0.1)))
                    .frame(height: 44)
                    // Hug the text; only long names get cut off.
                    .frame(maxWidth: 210, alignment: .trailing)
                }
                .buttonStyle(PressStyle())
                .disabled(editing != nil)
            }
            .padding(.horizontal, 16)

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    amountCard.rise()
                    categories.rise(0.05)
                    if quick { who.rise(0.1); split.rise(0.15) } else if group != nil { people.rise(0.1); split.rise(0.15) }
                    ErrorLine(message: error).padding(.top, 10)
                }
                .padding(.horizontal, 16)
                .padding(.bottom, 20)
            }
            .scrollIndicators(.hidden)
            .scrollDismissesKeyboard(.interactively)

            PrimaryButton(title: editing == nil ? "Add" : "Save", trailing: amount > 0 ? Money.format(amount) : nil, loading: busy, disabled: !canSave, action: save)
                .padding(.horizontal, 16).padding(.bottom, 8)
        }
        .padding(.top, 16)
        .screen()
        .task { await prepare() }
        .sheet(isPresented: $showWho) {
            WhoPicker(picks: $picks).environment(session).presentationBackground(Color(hex: 0x060607))
        }
        .sheet(isPresented: $showDest) {
            DestinationPicker(target: target, current: destination) { chosen = $0 }
                .presentationDetents([.medium, .large]).presentationBackground(Color(hex: 0x101011))
        }
        .onChange(of: picks) { _, _ in
            included = Set(members.map(\.id))
            if let p = paidBy, !included.contains(p) { paidBy = nil }
            values = [:]
            made = nil
        }
        .sheet(isPresented: $showGroups) {
            GroupPicker(selected: $groupId).environment(session).presentationDetents([.medium, .large]).presentationBackground(Color(hex: 0x101011))
        }
        .sheet(isPresented: $showPayer) {
            PayerPicker(members: members, myId: myId, selected: payer) { paidBy = $0 }
                .presentationDetents([.medium]).presentationBackground(Color(hex: 0x101011))
        }
        .sheet(isPresented: $showSplit) {
            SplitView(amount: amount, description: description, members: members.filter { included.contains($0.id) }, myId: myId, mode: $mode, values: $values)
                .presentationBackground(Color(hex: 0x060607))
        }
        .onChange(of: groupId) { _, id in
            guard let id else { return }
            Task {
                let g = try? await session.loadGroup(id)
                included = Set(g?.members.map(\.id) ?? [])
            }
        }
    }

    // MARK: Sections

    private var destinationLabel: String {
        switch destination {
        case .group: "Goes to \(target.label(destination))"
        case .new: picks.isEmpty ? "Just you" : "New: \(target.newName)"
        }
    }

    /// Quick add: you plus whoever you pick. Tap someone to take them out.
    private var who: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(title: "Who's in it", detail: picks.isEmpty ? "Just you so far" : "Tap a face to remove")
            ScrollView(.horizontal) {
                HStack(alignment: .top, spacing: 14) {
                    face(id: myId, name: session.me?.name ?? "You", label: "You", url: session.me?.avatarUrl, note: nil, remove: nil)
                    ForEach(picks) { p in
                        face(id: p.id, name: p.name, label: first(p.name), url: p.avatarUrl, note: p.notOnTabline ? "Not on Tabline" : nil) {
                            withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) { picks.removeAll { $0.id == p.id } }
                        }
                        .transition(.scale.combined(with: .opacity))
                    }
                    Button { showWho = true } label: {
                        VStack(spacing: 6) {
                            Image(systemName: "plus").font(.system(size: 18, weight: .medium)).foregroundStyle(T.text)
                                .frame(width: 50, height: 50)
                                .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(.white.opacity(0.08)))
                                .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(.white.opacity(0.14), style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
                            Text("Add").font(T.ui(12)).foregroundStyle(T.text2)
                        }
                    }
                    .buttonStyle(PressStyle())
                }
                .padding(.vertical, 2)
            }
            .scrollIndicators(.hidden)
            .card()
        }
    }

    private func face(id: String, name: String, label: String, url: String?, note: String?, remove: (() -> Void)?) -> some View {
        Button { Haptics.tap(); remove?() } label: {
            VStack(spacing: 4) {
                Avatar(id: id, name: name, url: url, size: 50, squircle: true)
                    .overlay(alignment: .topTrailing) {
                        if remove != nil {
                            Image(systemName: "xmark").font(.system(size: 8, weight: .heavy)).foregroundStyle(T.ink)
                                .frame(width: 18, height: 18).background(Circle().fill(T.text)).offset(x: 4, y: -4)
                        }
                    }
                Text(label).font(T.ui(12)).foregroundStyle(T.text2).lineLimit(1)
                if let note { Text(note).font(T.ui(10)).foregroundStyle(T.muted).lineLimit(1) }
            }
            .frame(width: 62)
        }
        .buttonStyle(.plain)
        .disabled(remove == nil)
    }

    private var amountCard: some View {
        VStack(alignment: .leading, spacing: 6) {
            TextField("", text: $description, prompt: Text("What was it for?").foregroundStyle(T.muted))
                .font(T.ui(15)).foregroundStyle(T.text2)
            HStack(alignment: .firstTextBaseline, spacing: 2) {
                Text("$").font(T.num(40)).foregroundStyle(amount > 0 ? T.text : T.muted)
                TextField("", text: $amountText, prompt: Text("0.00").foregroundStyle(T.muted.opacity(0.5)))
                    .font(T.num(52)).kerning(-2).keyboardType(.decimalPad).focused($amountFocused)
                    .onChange(of: amountText) { _, v in
                        let clean = v.filter { $0.isNumber || $0 == "." }
                        if clean != v { amountText = clean }
                    }
            }
            if amount == 0 && error != nil {
                Text("Add an amount to save this").font(T.ui(14)).foregroundStyle(T.red)
            }
        }
        .card()
    }

    private var categories: some View {
        ScrollView(.horizontal) {
            HStack(spacing: 8) {
                ForEach(CategoryIcon.all, id: \.id) { c in
                    Button {
                        Haptics.tap()
                        category = c.id
                    } label: {
                        HStack(spacing: 6) {
                            Image(systemName: c.symbol).font(.system(size: 13, weight: .medium))
                            Text(c.label).font(T.ui(14, .medium))
                        }
                        .foregroundStyle(category == c.id ? T.ink : T.text2)
                        .padding(.horizontal, 14).frame(height: 40)
                        .background(Capsule().fill(category == c.id ? T.text : .white.opacity(0.08)))
                    }
                    .buttonStyle(PressStyle())
                }
            }
            .padding(.vertical, 12)
        }
        .scrollIndicators(.hidden)
        .padding(.horizontal, -16).contentMargins(.horizontal, 16)
    }

    private var people: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(title: "Who shared it", detail: "Tap a face to remove")
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 5), spacing: 14) {
                ForEach(members) { m in
                    let on = included.contains(m.id)
                    Button {
                        Haptics.tap()
                        withAnimation(.spring(response: 0.3, dampingFraction: 0.7)) {
                            if on { included.remove(m.id) } else { included.insert(m.id) }
                        }
                    } label: {
                        VStack(spacing: 6) {
                            Avatar(id: m.id, name: m.name, url: m.avatarUrl, size: 50, squircle: true)
                                .opacity(on ? 1 : 0.35)
                                .scaleEffect(on ? 1 : 0.9)
                                .overlay(alignment: .bottomTrailing) {
                                    if on {
                                        Image(systemName: "checkmark").font(.system(size: 9, weight: .heavy)).foregroundStyle(T.ink)
                                            .frame(width: 18, height: 18).background(Circle().fill(T.text))
                                            .offset(x: 4, y: 4).transition(.scale)
                                    }
                                }
                            Text(m.id == myId ? "You" : first(m.name)).font(T.ui(12)).foregroundStyle(on ? T.text2 : T.muted).lineLimit(1)
                        }
                    }
                    .buttonStyle(.plain)
                }
            }
            .card()
        }
    }

    private var split: some View {
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(title: "The split")
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .top) {
                    VStack(alignment: .leading, spacing: 3) {
                        Button { showSplit = true } label: {
                            HStack(spacing: 6) {
                                Text(splitTitle).font(T.ui(17, .medium)).foregroundStyle(T.text)
                                Image(systemName: "chevron.right").font(.system(size: 12, weight: .bold)).foregroundStyle(T.muted)
                            }
                        }
                        Button { showPayer = true } label: {
                            Text(payer == myId ? "You paid the bill" : "\(first(member(payer)?.name ?? "")) paid the bill")
                                .font(T.ui(14)).foregroundStyle(T.muted).underline(pattern: .dot)
                        }
                    }
                    Spacer()
                    SegmentMeter(total: max(included.count, 1), filled: (try? preview.get())?.count ?? 0)
                }
                switch preview {
                case .success(let shares):
                    let myShare = shares[myId] ?? 0
                    if mode == .equal, let each = shares.values.max() {
                        StepRow(title: "Each person pays", detail: Money.format(each))
                    } else {
                        StepRow(title: "Your share", detail: Money.format(myShare))
                    }
                    if payer == myId {
                        HStack(spacing: 10) {
                            StepRow(title: "You get back", detail: nil)
                            MoneyText(cents: amount - myShare, size: 15, color: T.green)
                        }
                    } else {
                        StepRow(title: "You owe \(first(member(payer)?.name ?? ""))", detail: Money.format(myShare))
                    }
                case .failure(let e):
                    if amount > 0 {
                        HStack {
                            Text(e.message).font(T.ui(14)).foregroundStyle(T.red)
                            Spacer()
                            Button("Fix it") { showSplit = true }.font(T.ui(14, .semibold)).foregroundStyle(T.text)
                        }
                    } else {
                        Text("Add an amount to see the split").font(T.ui(14)).foregroundStyle(T.muted)
                    }
                }
            }
            .card()
        }
    }

    private var splitTitle: String {
        let n = included.count
        switch mode {
        case .exact: return "By amount, \(n) \(n == 1 ? "person" : "people")"
        case .shares: return "By shares, \(n) \(n == 1 ? "person" : "people")"
        default: return n == 1 ? "Just one person" : "Equally, \(n) ways"
        }
    }

    private func first(_ name: String) -> String { name.split(separator: " ").first.map(String.init) ?? name }

    // MARK: Actions

    private func prepare() async {
        if quick {
            guard !filled else { return }
            filled = true
            included = [myId]
            amountFocused = true
            if session.home == nil { await session.refreshHome() }
            if session.people.isEmpty { await session.loadPeople() }
            return
        }
        if groupId == nil {
            if session.home == nil { await session.refreshHome() }
            groupId = session.home?.groups.first?.id
        }
        guard let id = groupId else { return }
        let g = (try? await session.loadGroup(id)) ?? session.groups[id]
        guard !filled else { return }
        filled = true
        if let e = editing {
            description = e.description
            amountText = Money.typed(e.amountCents)
            category = e.category
            paidBy = e.paidBy
            included = Set(e.shares.map(\.userId))
            switch e.splitMode {
            case .shares:
                mode = .shares
                values = Dictionary(uniqueKeysWithValues: e.shares.map { ($0.userId, String($0.inputValue ?? 1)) })
            case .exact, .percent, .adjust:
                mode = .exact
                values = Dictionary(uniqueKeysWithValues: e.shares.map { ($0.userId, Money.typed($0.cents)) })
            case .equal:
                mode = .equal
            }
        } else if let p = fromPurchase {
            included = Set(g?.members.map(\.id) ?? [])
            description = p.merchant
            amountText = Money.typed(p.amountCents)
            category = p.category
            paidBy = myId
        } else {
            included = Set(g?.members.map(\.id) ?? [])
            amountFocused = true
        }
    }

    private func save() {
        if quick { saveQuick(); return }
        guard let groupId, case .success = preview else { error = "check"; return }
        busy = true
        error = nil
        let body = NewExpense(
            description: description.trimmingCharacters(in: .whitespaces),
            category: category,
            amountCents: amount,
            paidBy: payer,
            splitMode: mode,
            splits: inputs.map { .init(userId: $0.id, value: $0.value) }
        )
        Task {
            defer { busy = false }
            do {
                if let e = editing {
                    let _: Empty = try await session.api.put("/groups/\(groupId)/expenses/\(e.id)", body)
                } else {
                    struct Created: Decodable { struct E: Decodable { let id: String }; let expense: E }
                    let created: Created = try await session.api.post("/groups/\(groupId)/expenses", body)
                    if let p = fromPurchase {
                        struct L: Encodable { let expenseId: String; let groupId: String }
                        let _: Empty? = try? await session.api.post("/cards/transactions/\(p.id)/link", L(expenseId: created.expense.id, groupId: groupId))
                        await session.loadPurchases(announce: false)
                    }
                }
                Haptics.success()
                await session.afterChange(group: groupId)
                dismiss()
                if editing == nil {
                    router.show(toast: "\(body.description) added. Everyone can see it.")
                    if router.tab == .you { router.tab = .groups }
                    let stack = router.tab == .home ? router.home : router.groups
                    if stack.last != .group(groupId) { router.push(.group(groupId)) }
                } else {
                    router.show(toast: "Saved. Balances updated.")
                }
            } catch { self.error = error.localizedDescription }
        }
    }
}

extension AddExpenseView {
    /// Finds or makes the group, then adds the expense to it.
    fileprivate func saveQuick() {
        guard case .success = preview else { error = "check"; return }
        busy = true
        error = nil
        let dest = destination
        let name = target.label(dest)
        Task {
            defer { busy = false }
            do {
                var gid: String
                var ids: [String: String] = [myId: myId]
                for p in picks { if let u = p.userId { ids[p.id] = u } }
                switch dest {
                case .group(let id):
                    gid = id
                case .new:
                    if let made {
                        gid = made.id
                        ids.merge(made.ids) { $1 }
                    } else {
                        struct B: Encodable { let name: String; let memberEmails: [String]; let memberUserIds: [String]; let memberNames: [String] }
                        struct R: Decodable {
                            struct G: Decodable { let id: String }
                            struct M: Decodable { let email: String; let id: String }
                            struct N: Decodable { let name: String; let id: String }
                            let group: G
                            let members: [M]
                            let named: [N]?
                        }
                        let r: R = try await session.api.post("/groups", B(
                            name: target.newName,
                            memberEmails: picks.compactMap(\.email),
                            memberUserIds: picks.filter { $0.email == nil }.compactMap(\.userId),
                            memberNames: picks.filter(\.nameOnly).map(\.name)
                        ))
                        // Name-only people come back in the order they were sent.
                        for (p, n) in zip(picks.filter(\.nameOnly), r.named ?? []) { ids[p.id] = n.id }
                        gid = r.group.id
                        for p in picks { if let e = p.email, let m = r.members.first(where: { $0.email == e }) { ids[p.id] = m.id } }
                        made = (gid, ids)
                    }
                }
                let missing = picks.filter { ids[$0.id] == nil }
                if let m = missing.first { throw APIError(message: "Couldn't add \(m.name) to the group", status: 0) }
                let body = NewExpense(
                    description: description.trimmingCharacters(in: .whitespaces),
                    category: category,
                    amountCents: amount,
                    paidBy: ids[payer] ?? myId,
                    splitMode: mode,
                    splits: inputs.map { .init(userId: ids[$0.id] ?? $0.id, value: $0.value) }
                )
                let _: Empty = try await session.api.post("/groups/\(gid)/expenses", body)
                made = nil
                Haptics.success()
                await session.afterChange(group: gid)
                dismiss()
                let groupName = session.groups[gid]?.group.name ?? name
                router.show(toast: dest == .new ? "\(body.description) added. \(groupName) is ready." : "\(body.description) added to \(groupName).")
                if router.tab == .you { router.tab = .groups }
                let stack = router.tab == .home ? router.home : router.groups
                if stack.last != .group(gid) { router.push(.group(gid)) }
            } catch { self.error = error.localizedDescription }
        }
    }
}

/// 3.2 Add it to: pick the group.
struct GroupPicker: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Binding var selected: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Add it to").font(T.ui(20, .medium)).padding(.top, 24).padding(.horizontal, 20)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(session.home?.groups ?? []) { g in
                        Button {
                            Haptics.tap()
                            selected = g.id
                            dismiss()
                        } label: {
                            HStack(spacing: 12) {
                                AvatarStack(people: g.members, size: 30)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(g.name).font(T.ui(16))
                                    Text("\(g.members.count) \(g.members.count == 1 ? "person" : "people")").font(T.ui(13)).foregroundStyle(T.muted)
                                }
                                Spacer()
                                Image(systemName: selected == g.id ? "checkmark.circle.fill" : "circle").font(.system(size: 22)).foregroundStyle(selected == g.id ? T.text : T.muted)
                            }
                            .padding(.horizontal, 12).padding(.vertical, 10).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .card(padding: 4)
                .padding(16)
            }
        }
        .foregroundStyle(T.text)
    }
}

/// 3.4 Who paid?
struct PayerPicker: View {
    @Environment(\.dismiss) private var dismiss
    let members: [Member]
    let myId: String
    let selected: String
    let pick: (String) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Who paid?").font(T.ui(20, .medium)).padding(.top, 24).padding(.horizontal, 20)
            ScrollView {
                VStack(spacing: 0) {
                    ForEach(members) { m in
                        Button {
                            Haptics.tap()
                            pick(m.id)
                            dismiss()
                        } label: {
                            HStack(spacing: 12) {
                                Avatar(id: m.id, name: m.name, url: m.avatarUrl, size: 40)
                                Text(m.id == myId ? "You" : m.name).font(T.ui(16))
                                Spacer()
                                Image(systemName: selected == m.id ? "checkmark.circle.fill" : "circle").font(.system(size: 22)).foregroundStyle(selected == m.id ? T.text : T.muted)
                            }
                            .padding(.horizontal, 12).padding(.vertical, 8).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain)
                    }
                }
                .card(padding: 4)
                .padding(16)
            }
        }
        .foregroundStyle(T.text)
    }
}

/// 3.5 / 3.13 Split: Equally, Amounts, Shares, with the exact gap and a one-tap fix.
struct SplitView: View {
    @Environment(\.dismiss) private var dismiss
    let amount: Int
    let description: String
    let members: [Member]
    let myId: String
    @Binding var mode: SplitMode
    @Binding var values: [String: String]
    @State private var tab = "Equally"

    private var assigned: Int {
        switch mode {
        case .exact: members.reduce(0) { $0 + (Money.parse(values[$1.id] ?? "") ?? 0) }
        case .shares: totalShares > 0 ? amount : 0
        default: amount
        }
    }

    private var totalShares: Int { members.reduce(0) { $0 + (Int(values[$1.id] ?? "") ?? 0) } }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Split", back: { dismiss() })
            Segmented(options: ["Equally", "Amounts", "Shares"], selection: $tab).padding(.top, 8)
                .onChange(of: tab) { _, t in mode = t == "Amounts" ? .exact : t == "Shares" ? .shares : .equal }

            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .bottom) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(description.isEmpty ? "This bill" : description).font(T.ui(14)).foregroundStyle(T.muted)
                        MoneyText(cents: amount, size: 28)
                    }
                    Spacer()
                    SegmentMeter(total: 10, filled: amount > 0 ? min(10, Int((Double(assigned) / Double(amount) * 10).rounded())) : 0, color: assigned == amount ? T.green : T.red)
                }
                let gap = amount - assigned
                if mode == .shares && totalShares == 0 {
                    Text("Give each person a number of shares").font(T.ui(14)).foregroundStyle(T.muted)
                } else if mode == .shares {
                    Text("\(totalShares) \(totalShares == 1 ? "share" : "shares") in total, \(Money.format(amount / max(totalShares, 1))) each").font(T.ui(14)).foregroundStyle(T.green)
                } else if gap == 0 {
                    Text("All of it is assigned").font(T.ui(14)).foregroundStyle(T.green)
                } else {
                    HStack {
                        Text(gap > 0 ? "\(Money.format(gap)) still to assign" : "\(Money.format(-gap)) too much").font(T.ui(14)).foregroundStyle(T.red)
                        Spacer()
                        if mode == .exact, assigned > 0, let last = members.last {
                            Button("Give it to \(last.id == myId ? "you" : (last.name.split(separator: " ").first.map(String.init) ?? ""))") {
                                let cur = Money.parse(values[last.id] ?? "") ?? 0
                                values[last.id] = Money.typed(max(0, cur + gap))
                            }
                            .font(T.ui(14, .semibold)).foregroundStyle(T.text)
                        }
                    }
                }
            }
            .card()
            .padding(.top, 14)

            ScrollView {
                VStack(spacing: 0) {
                    ForEach(members) { m in
                        HStack(spacing: 12) {
                            Avatar(id: m.id, name: m.name, url: m.avatarUrl, size: 40)
                            Text(m.id == myId ? "You" : m.name).font(T.ui(16))
                            Spacer()
                            switch mode {
                            case .exact:
                                HStack(spacing: 2) {
                                    Text("$").foregroundStyle(T.muted)
                                    TextField("0", text: binding(m.id)).keyboardType(.decimalPad).multilineTextAlignment(.trailing)
                                }
                                .font(T.num(16)).padding(.horizontal, 12).frame(width: 110, height: 44)
                                .background(RoundedRectangle(cornerRadius: 14).fill(.white.opacity(0.06)))
                                .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.white.opacity(0.1)))
                            case .shares:
                                HStack(spacing: 6) {
                                    if let share = sharePreview(m.id) { MoneyText(cents: share, size: 13, color: T.muted) }
                                    TextField("0", text: Binding(get: { values[m.id] ?? "" }, set: { values[m.id] = String($0.filter(\.isNumber).prefix(2)) }))
                                        .keyboardType(.numberPad).multilineTextAlignment(.trailing)
                                        .font(T.num(16)).padding(.horizontal, 12).frame(width: 72, height: 44)
                                        .background(RoundedRectangle(cornerRadius: 14).fill(.white.opacity(0.06)))
                                        .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.white.opacity(0.1)))
                                }
                            default:
                                MoneyText(cents: amount > 0 && !members.isEmpty ? (Splits.byWeights(amount, members.map { ($0.id, 1) })[m.id] ?? 0) : 0, color: T.muted)
                            }
                        }
                        .padding(.horizontal, 12).padding(.vertical, 6)
                    }
                }
                .card(padding: 4)
                .padding(.top, 12)
            }
            PrimaryButton(title: "Done", icon: nil) { dismiss() }.padding(.bottom, 8)
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
        .onAppear { tab = mode == .exact ? "Amounts" : mode == .shares ? "Shares" : "Equally" }
        // Amounts and Shares start empty, so nothing is assumed.
        .onChange(of: mode) { _, _ in values = [:] }
    }

    private func sharePreview(_ id: String) -> Int? {
        guard amount > 0, totalShares > 0, let n = Int(values[id] ?? ""), n > 0 else { return nil }
        return Splits.byWeights(amount, members.map { ($0.id, Int(values[$0.id] ?? "") ?? 0) })[id]
    }

    private func binding(_ id: String) -> Binding<String> {
        Binding(get: { values[id] ?? "" }, set: { values[id] = $0.filter { $0.isNumber || $0 == "." } })
    }
}
