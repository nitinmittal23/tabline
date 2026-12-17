import SwiftUI

/// Someone picked for a quick-add expense. `id` is their user id, or "email:…" for a saved person
/// who has no Tabline user yet.
struct Pick: Hashable, Identifiable {
    let id: String
    let name: String
    let avatarUrl: String?
    /// Set for saved people, so a new group can add them by email.
    let email: String?
    let notOnTabline: Bool
    var userId: String? { id.hasPrefix("email:") || nameOnly ? nil : id }
    /// Added by name only, no email.
    var nameOnly: Bool { id.hasPrefix("name:") }
}

/// Where a quick-add expense goes: an existing group, or a new one made on save.
enum Destination: Hashable {
    case group(String)
    case new
}

/// Works out the group for a set of people: an exact match first (most recently active),
/// otherwise a new group. Bigger groups are only offered, never picked on their own.
struct QuickTarget {
    let myId: String
    let myName: String
    let picks: [Pick]
    let groups: [GroupSummary]

    /// Everyone in it, by user id. nil when someone has no Tabline user yet, so no group can match.
    var ids: Set<String>? {
        var s: Set<String> = [myId]
        for p in picks {
            guard let u = p.userId else { return nil }
            s.insert(u)
        }
        return s
    }

    var exact: [GroupSummary] {
        guard let ids else { return [] }
        return groups.filter { Set($0.members.map(\.id)) == ids }.sorted { $0.lastActivityAt > $1.lastActivityAt }
    }

    var bigger: [GroupSummary] {
        guard let ids else { return [] }
        return groups.filter { g in let m = Set(g.members.map(\.id)); return m != ids && ids.isSubset(of: m) }
            .sorted { $0.lastActivityAt > $1.lastActivityAt }
    }

    func resolve(_ chosen: Destination?) -> Destination {
        if let chosen {
            if case .group(let id) = chosen, !(exact + bigger).contains(where: { $0.id == id }) {
                // The chosen group no longer fits these people; fall back to the automatic pick.
            } else {
                return chosen
            }
        }
        return exact.first.map { .group($0.id) } ?? .new
    }

    var newName: String {
        let me = first(myName)
        if picks.isEmpty { return "\(me) (personal)" }
        let names = [me] + picks.map { first($0.name) }
        let name = names.count > 3 ? "\(me) + \(names.count - 1) others" : names.joined(separator: " / ")
        return String(name.prefix(40))
    }

    func label(_ d: Destination) -> String {
        switch d {
        case .group(let id): return groups.first { $0.id == id }?.name ?? "Group"
        case .new: return picks.isEmpty ? "Just you" : "New group: \(newName)"
        }
    }

    private func first(_ s: String) -> String { s.split(separator: " ").first.map(String.init) ?? s }
}

/// Who's in it: people from your groups and your saved people, or a new email.
struct WhoPicker: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Binding var picks: [Pick]
    @State private var query = ""
    @State private var adding = false
    @State private var error: String?

    /// Your people, once each: saved people (they carry an email) win over the same person from a group.
    private var everyone: [Pick] {
        var out: [Pick] = []
        var seen: Set<String> = []
        for p in session.people {
            let id = p.user?.id ?? "email:\(p.email)"
            guard seen.insert(id).inserted, id != session.me?.id else { continue }
            out.append(Pick(id: id, name: p.user?.name ?? p.name, avatarUrl: p.user?.avatarUrl, email: p.email,
                            notOnTabline: p.user == nil || p.user?.placeholder == true))
        }
        for f in session.home?.friends ?? [] where seen.insert(f.id).inserted {
            out.append(Pick(id: f.id, name: f.name, avatarUrl: f.avatarUrl, email: nil, notOnTabline: f.placeholder == true))
        }
        let picked = Set(picks.map(\.id))
        // Picked people stay on top, then everyone by name.
        return out.sorted { a, b in
            let pa = picked.contains(a.id), pb = picked.contains(b.id)
            if pa != pb { return pa }
            return a.name.localizedCaseInsensitiveCompare(b.name) == .orderedAscending
        }
    }

    private var matches: [Pick] {
        let q = query.lowercased().trimmingCharacters(in: .whitespaces)
        return everyone.filter { q.isEmpty || $0.name.lowercased().contains(q) || ($0.email?.contains(q) ?? false) }
    }

    /// A name that isn't anyone here yet, to add without an email.
    private var typedName: String? {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard q.count >= 2, !q.contains("@"), !everyone.contains(where: { $0.name.lowercased() == q.lowercased() }),
              !picks.contains(where: { $0.name.lowercased() == q.lowercased() }) else { return nil }
        return String(q.prefix(40))
    }

    private var typedEmail: String? {
        let q = query.lowercased().trimmingCharacters(in: .whitespaces)
        guard q.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil,
              !everyone.contains(where: { $0.email == q }), q != session.me?.email?.lowercased() else { return nil }
        return q
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Who's in it", back: { dismiss() })
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass").foregroundStyle(T.muted)
                TextField("", text: $query, prompt: Text("Search, or type a name or email").foregroundStyle(T.muted.opacity(0.7)))
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.emailAddress)
            }
            .font(T.ui(16))
            .padding(.horizontal, 16).frame(height: 52)
            .background(Capsule().fill(.white.opacity(0.07)))
            .padding(.top, 10)

            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if let e = typedEmail {
                        GlassButton(title: adding ? "Adding…" : "Add \(e)", icon: "plus") { add(e) }.padding(.top, 14)
                        Text("They don't need Tabline yet. Anyone in the group can add their expenses.")
                            .font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 8)
                    }
                    if let n = typedName {
                        GlassButton(title: "Add \(n)", icon: "person.badge.plus") { addName(n) }.padding(.top, 14)
                        Text("No email needed. They show as not on Tabline, and anyone in the group can add their expenses.")
                            .font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 8)
                    }
                    ErrorLine(message: error).padding(.top, 6)
                    let named = picks.filter(\.nameOnly)
                    if !named.isEmpty && query.isEmpty {
                        SectionLabel(title: "Added by name")
                        VStack(spacing: 0) {
                            ForEach(named) { p in
                                HStack(spacing: 12) {
                                    Avatar(id: p.id, name: p.name, url: nil, size: 40)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(p.name).font(T.ui(16))
                                        Text("Not on Tabline yet").font(T.ui(13)).foregroundStyle(T.muted)
                                    }
                                    Spacer()
                                    Button { picks.removeAll { $0.id == p.id } } label: {
                                        Image(systemName: "checkmark.circle.fill").font(.system(size: 24)).foregroundStyle(T.text)
                                    }
                                }
                                .padding(.horizontal, 12).padding(.vertical, 8)
                            }
                        }
                        .card(padding: 4)
                    }
                    if matches.isEmpty && typedEmail == nil && typedName == nil && named.isEmpty {
                        EmptyState(icon: "person.crop.circle.badge.questionmark",
                                   title: everyone.isEmpty ? "No one yet" : "No match",
                                   text: "Type an email to add someone. Pick no one to keep it just for you.")
                    } else if !matches.isEmpty {
                        SectionLabel(title: "Your people")
                        VStack(spacing: 0) {
                            ForEach(matches) { p in
                                let on = picks.contains { $0.id == p.id }
                                Button {
                                    Haptics.tap()
                                    if on { picks.removeAll { $0.id == p.id } } else { picks.append(p) }
                                } label: {
                                    HStack(spacing: 12) {
                                        Avatar(id: p.id, name: p.name, url: p.avatarUrl, size: 40)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(p.name).font(T.ui(16))
                                            Text(p.notOnTabline ? "Not on Tabline yet" : "On Tabline").font(T.ui(13)).foregroundStyle(T.muted)
                                        }
                                        Spacer()
                                        Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.system(size: 24))
                                            .foregroundStyle(on ? T.text : T.muted)
                                    }
                                    .padding(.horizontal, 12).padding(.vertical, 8).contentShape(Rectangle())
                                }
                                .buttonStyle(.plain)
                            }
                        }
                        .card(padding: 4)
                    }
                }
            }
            .scrollDismissesKeyboard(.interactively)
            PrimaryButton(title: picks.isEmpty ? "Just me" : "Done, you + \(picks.count)", icon: nil) { dismiss() }
                .padding(.bottom, 8)
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
        .task { if session.people.isEmpty { await session.loadPeople() } }
    }

    private func addName(_ name: String) {
        Haptics.success()
        picks.append(Pick(id: "name:\(UUID().uuidString)", name: name, avatarUrl: nil, email: nil, notOnTabline: true))
        query = ""
    }

    private func add(_ email: String) {
        adding = true
        error = nil
        struct C: Encodable { let email: String; let name: String }
        struct B: Encodable { let contacts: [C] }
        struct R: Decodable { let contacts: [SavedPerson] }
        Task {
            defer { adding = false }
            let name = email.split(separator: "@").first.map { $0.replacingOccurrences(of: ".", with: " ").capitalized } ?? email
            do {
                let r: R = try await session.api.post("/contacts", B(contacts: [C(email: email, name: name)]))
                session.people = r.contacts
                if let p = r.contacts.first(where: { $0.email == email }) {
                    let id = p.user?.id ?? "email:\(email)"
                    if !picks.contains(where: { $0.id == id }) {
                        picks.append(Pick(id: id, name: p.user?.name ?? p.name, avatarUrl: p.user?.avatarUrl, email: email,
                                          notOnTabline: p.user == nil || p.user?.placeholder == true))
                    }
                }
                query = ""
                Haptics.success()
            } catch { self.error = error.localizedDescription }
        }
    }
}

/// Where it goes: the matching groups, bigger groups with these people in them, or a new group.
struct DestinationPicker: View {
    @Environment(\.dismiss) private var dismiss
    let target: QuickTarget
    let current: Destination
    let pick: (Destination) -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text("Goes to").font(T.ui(20, .medium)).padding(.top, 24).padding(.horizontal, 20)
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    if !target.exact.isEmpty {
                        SectionLabel(title: target.exact.count == 1 ? "Same people" : "Same people, \(target.exact.count) groups")
                        list(target.exact)
                    }
                    if !target.bigger.isEmpty {
                        SectionLabel(title: "Bigger groups with them in it")
                        list(target.bigger)
                    }
                    if !target.exact.isEmpty || !target.bigger.isEmpty { SectionLabel(title: "Or") }
                    row(title: target.picks.isEmpty ? "New group: \(target.newName)" : target.label(.new), detail: "Made when you add this", selected: current == .new) {
                        Image(systemName: "plus").font(.system(size: 14, weight: .semibold)).foregroundStyle(T.text2)
                            .frame(width: 30, height: 30).background(Circle().fill(.white.opacity(0.1)))
                    } action: { choose(.new) }
                    .card(padding: 4)
                }
                .padding(16)
            }
        }
        .foregroundStyle(T.text)
    }

    private func list(_ groups: [GroupSummary]) -> some View {
        VStack(spacing: 0) {
            ForEach(groups) { g in
                row(title: g.name, detail: "\(g.members.count) \(g.members.count == 1 ? "person" : "people")", selected: current == .group(g.id)) {
                    AvatarStack(people: g.members, size: 30)
                } action: { choose(.group(g.id)) }
            }
        }
        .card(padding: 4)
    }

    private func row<L: View>(title: String, detail: String, selected: Bool, @ViewBuilder leading: () -> L, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                leading()
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(T.ui(16)).lineLimit(1)
                    Text(detail).font(T.ui(13)).foregroundStyle(T.muted)
                }
                Spacer()
                Image(systemName: selected ? "checkmark.circle.fill" : "circle").font(.system(size: 22)).foregroundStyle(selected ? T.text : T.muted)
            }
            .padding(.horizontal, 12).padding(.vertical, 10).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }

    private func choose(_ d: Destination) {
        Haptics.tap()
        pick(d)
        dismiss()
    }
}
