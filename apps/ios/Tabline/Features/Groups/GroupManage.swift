import SwiftUI

/// 4.2 New group. Lands on its invite screen.
struct NewGroupView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @Environment(\.dismiss) private var dismiss
    @State private var name = ""
    @State private var kind = "Trip"
    @State private var picked: Set<String> = []
    @State private var showPeople = false
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private let kinds = ["Trip", "Flat", "Couple", "Something else"]

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "New group", back: { dismiss() })
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text("Name").font(T.ui(14)).foregroundStyle(T.muted)
                        TextField("", text: $name, prompt: Text("Lisbon in May").foregroundStyle(T.muted.opacity(0.6)))
                            .font(T.ui(22)).focused($focused)
                    }
                    .card()
                    .overlay(RoundedRectangle(cornerRadius: T.radius).strokeBorder(error != nil && name.isEmpty ? T.red.opacity(0.7) : .clear))
                    if error != nil && name.trimmingCharacters(in: .whitespaces).isEmpty {
                        Text("Give it a name so people know which group it is.").font(T.ui(14)).foregroundStyle(T.red).padding(.top, 8).padding(.horizontal, 4)
                    }

                    SectionLabel(title: "What is it for?")
                    FlowChips(options: kinds, selection: $kind)

                    SectionLabel(title: "People", detail: "Add more later")
                    ScrollView(.horizontal) {
                        HStack(spacing: 14) {
                            face(id: session.me?.id ?? "", name: "You", url: session.me?.avatarUrl)
                            ForEach(session.people.filter { picked.contains($0.email) }) { p in
                                face(id: p.user?.id ?? p.email, name: p.name.split(separator: " ").first.map(String.init) ?? p.name, url: p.user?.avatarUrl)
                                    .onTapGesture { picked.remove(p.email) }
                            }
                            ForEach(picked.filter { $0.hasPrefix("name:") }.sorted(), id: \.self) { key in
                                face(id: key, name: String(key.dropFirst(5)), url: nil)
                                    .onTapGesture { picked.remove(key) }
                            }
                            Button { showPeople = true } label: {
                                VStack(spacing: 6) {
                                    Image(systemName: "plus").font(.system(size: 18)).frame(width: 48, height: 48)
                                        .overlay(RoundedRectangle(cornerRadius: 16).strokeBorder(.white.opacity(0.4), style: StrokeStyle(lineWidth: 1.5, dash: [4, 4])))
                                    Text("Add").font(T.ui(12)).foregroundStyle(T.text2)
                                }
                            }
                            .buttonStyle(PressStyle())
                        }
                        .padding(4)
                    }
                    .scrollIndicators(.hidden)
                    .card(padding: 12)

                }
            }
            .scrollIndicators(.hidden)
            ErrorLine(message: error != nil && !name.isEmpty ? error : nil)
            PrimaryButton(title: "Create group", loading: busy, action: create).padding(.bottom, 8)
        }
        .padding(.horizontal, 16)
        .padding(.top, 16)
        .screen()
        .task { await session.loadPeople() }
        .sheet(isPresented: $showPeople) {
            PeoplePicker(selected: $picked).environment(session).presentationBackground(Color(hex: 0x060607))
        }
    }

    private func face(id: String, name: String, url: String?) -> some View {
        VStack(spacing: 6) {
            Avatar(id: id, name: name, url: url, size: 48, squircle: true)
            Text(name).font(T.ui(12)).foregroundStyle(T.text2)
        }
    }

    private func create() {
        let n = name.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty else { error = "name"; Haptics.warning(); return }
        busy = true
        error = nil
        struct B: Encodable { let name: String; let symbol: String; let memberEmails: [String]; let memberNames: [String] }
        struct R: Decodable { struct G: Decodable { let id: String }; let group: G }
        Task {
            defer { busy = false }
            do {
                let r: R = try await session.api.post("/groups", B(name: n, symbol: kind, memberEmails: Array(picked.filter { !$0.hasPrefix("name:") }),
                                                               memberNames: picked.filter { $0.hasPrefix("name:") }.map { String($0.dropFirst(5)) }))
                await session.refreshHome()
                Haptics.success()
                dismiss()
                router.tab = .groups
                router.groups = [.group(r.group.id), .groupSettings(r.group.id)]
            } catch { self.error = error.localizedDescription }
        }
    }
}

struct FlowChips: View {
    let options: [String]
    @Binding var selection: String
    var body: some View {
        HStack(spacing: 8) {
            ForEach(options, id: \.self) { o in
                Button {
                    Haptics.tap()
                    selection = o
                } label: {
                    Text(o).font(T.ui(15, .medium)).foregroundStyle(selection == o ? T.ink : T.text2)
                        .padding(.horizontal, 14).frame(height: 40)
                        .background(Capsule().fill(selection == o ? T.text : .white.opacity(0.08)))
                }
                .buttonStyle(PressStyle())
            }
        }
    }
}

/// 3.3 Add people: saved people, search, add by email.
struct PeoplePicker: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Binding var selected: Set<String>
    @State private var query = ""
    @State private var adding = false

    private var matches: [SavedPerson] {
        let q = query.lowercased()
        return session.people.filter { q.isEmpty || $0.name.lowercased().contains(q) || $0.email.contains(q) }
    }

    private var queryIsEmail: Bool { query.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    /// Typed a name that isn't one of your people: add them without an email.
    private var typedName: String? {
        let q = query.trimmingCharacters(in: .whitespaces)
        guard q.count >= 2, !q.contains("@"), !session.people.contains(where: { $0.name.lowercased() == q.lowercased() }),
              !selected.contains("name:\(q)") else { return nil }
        return String(q.prefix(40))
    }
    private var namedPicks: [String] { selected.filter { $0.hasPrefix("name:") }.map { String($0.dropFirst(5)) }.sorted() }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Add people", back: { dismiss() })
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
                    if queryIsEmail && !session.people.contains(where: { $0.email == query.lowercased() }) {
                        GlassButton(title: adding ? "Adding…" : "Add \(query.lowercased())", icon: "plus") { addEmail() }.padding(.top, 14)
                    }
                    if let n = typedName {
                        GlassButton(title: "Add \(n)", icon: "person.badge.plus") {
                            Haptics.success()
                            selected.insert("name:\(n)")
                            query = ""
                        }
                        .padding(.top, 14)
                        Text("No email needed. They show as not on Tabline, and anyone in the group can add their expenses.")
                            .font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 8)
                    }
                    if !namedPicks.isEmpty && query.isEmpty {
                        SectionLabel(title: "Added by name")
                        VStack(spacing: 0) {
                            ForEach(namedPicks, id: \.self) { n in
                                HStack(spacing: 12) {
                                    Avatar(id: "name:\(n)", name: n, url: nil, size: 40)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(n).font(T.ui(16))
                                        Text("Not on Tabline yet").font(T.ui(13)).foregroundStyle(T.muted)
                                    }
                                    Spacer()
                                    Button { selected.remove("name:\(n)") } label: {
                                        Image(systemName: "checkmark.circle.fill").font(.system(size: 24)).foregroundStyle(T.text)
                                    }
                                }
                                .padding(.horizontal, 12).padding(.vertical, 8)
                            }
                        }
                        .card(padding: 4)
                    }
                    if matches.isEmpty && !queryIsEmail && typedName == nil && namedPicks.isEmpty {
                        EmptyState(icon: "person.crop.circle.badge.questionmark", title: "No match", text: "Type their email to add someone new.")
                    } else if !matches.isEmpty {
                        SectionLabel(title: "Your people")
                        VStack(spacing: 0) {
                            ForEach(matches) { p in
                                let on = selected.contains(p.email)
                                Button {
                                    Haptics.tap()
                                    if on { selected.remove(p.email) } else { selected.insert(p.email) }
                                } label: {
                                    HStack(spacing: 12) {
                                        Avatar(id: p.user?.id ?? p.email, name: p.name, url: p.user?.avatarUrl, size: 40)
                                        VStack(alignment: .leading, spacing: 2) {
                                            Text(p.name).font(T.ui(16))
                                            Text(p.user != nil && p.user?.placeholder != true ? "On Tabline" : "Not on Tabline yet").font(T.ui(13)).foregroundStyle(T.muted)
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
            PrimaryButton(title: selected.isEmpty ? "Done" : "Done, \(selected.count) \(selected.count == 1 ? "person" : "people")", icon: nil) { dismiss() }
                .padding(.bottom, 8)
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
    }

    private func addEmail() {
        let e = query.lowercased()
        adding = true
        struct C: Encodable { let email: String; let name: String }
        struct B: Encodable { let contacts: [C] }
        struct R: Decodable { let contacts: [SavedPerson] }
        Task {
            defer { adding = false }
            let name = e.split(separator: "@").first.map { $0.replacingOccurrences(of: ".", with: " ").capitalized } ?? e
            if let r: R = try? await session.api.post("/contacts", B(contacts: [C(email: e, name: name)])) {
                session.people = r.contacts
                selected.insert(e)
                query = ""
            }
        }
    }
}

/// 4.3 Invite and members.
struct MembersView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let groupId: String

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: session.groups[groupId]?.group.name ?? "Members", back: { router.pop() })
                MembersSection(groupId: groupId)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .screen()
    }
}

/// 4.3 Members, adding people and the invite link. Lives inside Group settings.
struct MembersSection: View {
    @Environment(Session.self) private var session
    let groupId: String
    @State private var link: String?
    @State private var copied = false
    @State private var share: ShareItem?
    @State private var showPeople = false
    @State private var picked: Set<String> = []
    @State private var error: String?
    @State private var removing: Member?
    @State private var linking: Member?
    @State private var linkEmail = ""

    var body: some View {
        let g = session.groups[groupId]
        let myId = session.me?.id ?? ""
        let iOwn = g?.member(myId)?.role == "owner"
        VStack(alignment: .leading, spacing: 0) {
            SectionLabel(title: "Members", detail: g.map { "\($0.members.count)" })
            VStack(spacing: 0) {
                ForEach(g?.members ?? []) { m in
                    HStack(spacing: 12) {
                        Avatar(id: m.id, name: m.name, url: m.avatarUrl, size: 40)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(m.id == myId ? "You" : m.name).font(T.ui(16))
                            Text(m.role == "owner" ? "Made the group" : m.placeholder == true ? "Not on Tabline yet" : m.balanceCents == 0 ? "Settled up" : "Has an open balance").font(T.ui(13)).foregroundStyle(T.muted)
                        }
                        Spacer()
                        if m.placeholder == true {
                            Button {
                                linkEmail = ""
                                linking = m
                            } label: {
                                Text("Link").font(T.ui(14, .medium)).foregroundStyle(T.text)
                                    .padding(.horizontal, 12).frame(height: 32).background(Capsule().fill(.white.opacity(0.1)))
                            }
                            .buttonStyle(PressStyle())
                            .accessibilityLabel("Link \(m.name) to an email")
                        }
                        if iOwn && m.id != myId {
                            Button { removing = m } label: {
                                Image(systemName: "minus.circle").font(.system(size: 20)).foregroundStyle(T.muted).frame(width: 36, height: 36)
                            }
                            .accessibilityLabel("Remove \(m.name)")
                        }
                    }
                    .padding(.horizontal, 12).padding(.vertical, 8)
                    Divider().overlay(.white.opacity(0.06)).padding(.leading, 64)
                }
                Button { showPeople = true } label: {
                    HStack(spacing: 12) {
                        Image(systemName: "plus").font(.system(size: 16, weight: .semibold)).foregroundStyle(T.ink)
                            .frame(width: 40, height: 40).background(Circle().fill(T.text))
                        Text("Add people").font(T.ui(16, .medium))
                        Spacer()
                    }
                    .padding(.horizontal, 12).padding(.vertical, 8).contentShape(Rectangle())
                }
                .buttonStyle(PressStyle())
            }
            .card(padding: 4)
            .alert("Link \(first(linking?.name))", isPresented: Binding(get: { linking != nil }, set: { if !$0 { linking = nil } })) {
                TextField("Their email", text: $linkEmail)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.emailAddress)
                Button("Link") { if let m = linking { link(m, email: linkEmail) } }
                Button("Cancel", role: .cancel) { linking = nil }
            } message: {
                Text("If \(first(linking?.name)) is on Tabline with this email, their account takes this spot now, with everything they owe and paid. If not, it's theirs when they sign up with it.")
            }

            VStack(alignment: .leading, spacing: 12) {
                HStack {
                    Image(systemName: "link").foregroundStyle(T.muted)
                    Text(link?.replacingOccurrences(of: "https://", with: "").replacingOccurrences(of: "http://", with: "") ?? "Making a link…")
                        .font(T.num(14)).lineLimit(1).truncationMode(.middle)
                }
                HStack(spacing: 10) {
                    GlassButton(title: copied ? "Copied" : "Copy link", icon: copied ? "checkmark" : "doc.on.doc", height: 44) {
                        UIPasteboard.general.string = link
                        copied = true
                    }
                    GlassButton(title: "Share", icon: "square.and.arrow.up", height: 44) {
                        if let link { share = ShareItem(text: "Join \(g?.group.name ?? "my group") on Tabline: \(link)") }
                    }
                }
            }
            .card()
            .padding(.top, 12)
            ErrorLine(message: error).padding(.top, 8)
        }
        .task {
            if session.groups[groupId] == nil { _ = try? await session.loadGroup(groupId) }
            await session.loadPeople()
            struct R: Decodable { let url: String }
            if link == nil, let r: R = try? await session.api.post("/groups/\(groupId)/invites", Empty()) { link = r.url }
        }
        .sheet(item: $share) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
        .sheet(isPresented: $showPeople, onDismiss: addPicked) {
            PeoplePicker(selected: $picked).environment(session).presentationBackground(Color(hex: 0x060607))
        }
        // Someone with an open balance can't be removed yet: say so, with just OK.
        .alert(blockedTitle, isPresented: Binding(get: { removing.map { $0.balanceCents != 0 } ?? false }, set: { if !$0 { removing = nil } })) {
            Button("OK", role: .cancel) { removing = nil }
        } message: {
            Text("They have an open balance of \(Money.format(abs(removing?.balanceCents ?? 0))) in this group. Once they're settled up, you can remove them.")
        }
        .confirmationDialog("Remove \(first(removing?.name))?", isPresented: Binding(get: { removing.map { $0.balanceCents == 0 } ?? false }, set: { if !$0 { removing = nil } }), titleVisibility: .visible) {
            Button("Remove from group", role: .destructive) { if let m = removing { remove(m) } }
        } message: {
            Text("They can rejoin with the invite link.")
        }
    }

    private var blockedTitle: String { "\(first(removing?.name)) needs to settle up first" }
    private func first(_ name: String?) -> String { name?.split(separator: " ").first.map(String.init) ?? "" }

    private func link(_ m: Member, email: String) {
        let e = email.trimmingCharacters(in: .whitespaces).lowercased()
        linking = nil
        guard e.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil else {
            error = "That doesn't look like an email"
            return
        }
        struct B: Encodable { let email: String }
        struct R: Decodable { let linked: String; let name: String }
        Task {
            do {
                let r: R = try await session.api.post("/groups/\(groupId)/members/\(m.id)/link", B(email: e))
                Haptics.success()
                await session.afterChange(group: groupId)
                await session.loadPeople()
                error = nil
                share = r.linked == "account" ? nil : ShareItem(text: "I added you to \(session.groups[groupId]?.group.name ?? "our group") on Tabline. Sign up with \(e) to see what you owe and settle up\(link.map { ": \($0)" } ?? ".")")
            } catch { self.error = error.localizedDescription }
        }
    }

    private func addPicked() {
        guard !picked.isEmpty else { return }
        struct B: Encodable { let emails: [String]; let names: [String] }
        struct R: Decodable { let added: [String]; let needInvite: [String] }
        let emails = Array(picked.filter { !$0.hasPrefix("name:") })
        let names = picked.filter { $0.hasPrefix("name:") }.map { String($0.dropFirst(5)) }
        picked = []
        Task {
            do {
                let r: R = try await session.api.post("/groups/\(groupId)/members", B(emails: emails, names: names))
                await session.afterChange(group: groupId)
                if !r.needInvite.isEmpty, let link {
                    share = ShareItem(text: "Join \(session.groups[groupId]?.group.name ?? "my group") on Tabline: \(link)")
                }
            } catch { self.error = error.localizedDescription }
        }
    }

    private func remove(_ m: Member) {
        removing = nil
        Task {
            do {
                try await session.api.delete("/groups/\(groupId)/members/\(m.id)")
                await session.afterChange(group: groupId)
            } catch { self.error = error.localizedDescription }
        }
    }
}

/// 4.5 Group settings, with 4.9 when leaving isn't possible yet.
struct GroupSettingsView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    let groupId: String
    @State private var name = ""
    @State private var error: String?
    @State private var confirmLeave = false
    @State private var confirmDelete = false
    @State private var saving = false
    @State private var saved = false
    @FocusState private var nameFocused: Bool

    private var nameChanged: Bool {
        let n = name.trimmingCharacters(in: .whitespaces)
        return !n.isEmpty && n != session.groups[groupId]?.group.name
    }

    var body: some View {
        let g = session.groups[groupId]
        let myId = session.me?.id ?? ""
        let me = g?.member(myId)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Group settings", back: { router.pop() }) {
                    // Lights up only when something has changed.
                    Button(saving ? "Saving…" : saved ? "Saved" : "Save") { rename() }
                        .font(T.ui(15, .semibold))
                        .foregroundStyle(nameChanged ? T.ink : T.muted)
                        .padding(.horizontal, 16).frame(height: 36)
                        .background(Capsule().fill(nameChanged ? T.text : .white.opacity(0.08)))
                        .disabled(!nameChanged || saving)
                        .animation(.easeInOut(duration: 0.2), value: nameChanged)
                }
                VStack(alignment: .leading, spacing: 6) {
                    Text("Name").font(T.ui(14)).foregroundStyle(T.muted)
                    TextField("", text: $name).font(T.ui(20)).submitLabel(.done).onSubmit(rename).focused($nameFocused)
                }
                .card()
                .padding(.top, 8)

                MembersSection(groupId: groupId)

                ErrorLine(message: error).padding(.top, 10)

                VStack(spacing: 0) {
                    Button { confirmLeave = true } label: {
                        Text("Leave group").font(T.ui(16)).foregroundStyle(T.red).frame(maxWidth: .infinity, alignment: .leading).padding(12)
                    }
                    Divider().overlay(.white.opacity(0.06))
                    Button { confirmDelete = true } label: {
                        HStack {
                            Text("Archive group").font(T.ui(16))
                            Spacer()
                            Image(systemName: "archivebox").foregroundStyle(T.muted)
                        }
                        .padding(12).contentShape(Rectangle())
                    }
                    .buttonStyle(PressStyle())
                }
                .card(padding: 4).padding(.top, 12)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .screen()
        .onAppear { name = g?.group.name ?? "" }
        .alert(me?.balanceCents == 0 ? "Leave \(g?.group.name ?? "group")?" : "You can't leave yet", isPresented: $confirmLeave) {
            if me?.balanceCents == 0 {
                Button("Leave", role: .destructive) { leave() }
                Button("Cancel", role: .cancel) {}
            } else {
                Button("OK", role: .cancel) {}
            }
        } message: {
            Text(me?.balanceCents == 0 ? "You'll stop seeing its bills." : "Settle your \(Money.format(abs(me?.balanceCents ?? 0))) first, then you can leave.")
        }
        .alert(canArchive ? "Archive \(g?.group.name ?? "group")?" : "Everyone needs to settle up first", isPresented: $confirmDelete) {
            if canArchive {
                Button("Archive") { archive() }
                Button("Cancel", role: .cancel) {}
            } else {
                Button("OK", role: .cancel) {}
            }
        } message: {
            Text(canArchive
                 ? (openBalances ? "It's hidden for everyone, including its open balances. Nothing is deleted, and anyone in it can restore it from Archived groups." : "It's hidden for everyone. Nothing is deleted, and anyone in it can restore it from Archived groups.")
                 : "Only the person who made the group can archive it while balances are open. Once everyone is settled up, you can archive it too.")
        }
    }

    private func row(_ title: String, value: String?, chevron: Bool = true, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack {
                Text(title).font(T.ui(16))
                Spacer()
                if let value { Text(value).font(T.num(15)).foregroundStyle(T.muted) }
                if chevron { Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(T.muted) }
            }
            .padding(12).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }

    private func rename() {
        let n = name.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty, nameChanged else { return }
        struct B: Encodable { let name: String }
        saving = true
        nameFocused = false
        Task {
            defer { saving = false }
            do {
                let _: Empty = try await session.api.patch("/groups/\(groupId)", B(name: n))
                await session.afterChange(group: groupId)
                Haptics.success()
                saved = true
                try? await Task.sleep(for: .seconds(2))
                saved = false
            } catch { self.error = error.localizedDescription }
        }
    }

    private func leave() {
        Task {
            do {
                try await session.api.delete("/groups/\(groupId)/members/me")
                await session.refreshHome()
                router.groups = []; router.home = []
            } catch { self.error = error.localizedDescription }
        }
    }

    private var openBalances: Bool { session.groups[groupId]?.members.contains { $0.balanceCents != 0 } ?? false }
    private var canArchive: Bool {
        let g = session.groups[groupId]
        return g?.member(session.me?.id ?? "")?.role == "owner" || !openBalances
    }

    private func archive() {
        Task {
            do {
                let _: Empty = try await session.api.post("/groups/\(groupId)/archive", Empty())
                await session.refreshHome()
                router.groups = []; router.home = []
                router.show(toast: "Group archived. Restore it any time from Archived groups.")
            } catch { self.error = error.localizedDescription }
        }
    }

}

/// The group's expenses as a spreadsheet (CSV) file, ready to save to Files or share.
enum GroupExport {
    static func file(_ g: GroupDetail) -> URL? {
        func q(_ v: String) -> String { "\"" + v.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }
        let names = Dictionary(uniqueKeysWithValues: g.members.map { ($0.id, $0.name) })
        var rows = [(["Date", "Description", "Category", "Amount", "Paid by"] + g.members.map(\.name)).map(q).joined(separator: ",")]
        for e in g.expenses.sorted(by: { $0.spentAt < $1.spentAt }) {
            let shares = g.members.map { m in Money.typed(e.shares.first { $0.userId == m.id }?.cents ?? 0) }
            let cells = [e.spentAt.formatted(.iso8601.year().month().day()), e.description, CategoryIcon.label(e.category), Money.typed(e.amountCents), names[e.paidBy] ?? "Former member"] + shares
            rows.append(cells.map(q).joined(separator: ","))
        }
        let safe = g.group.name.replacingOccurrences(of: "/", with: "-")
        let url = FileManager.default.temporaryDirectory.appending(path: "\(safe) expenses.csv")
        do {
            try rows.joined(separator: "\n").write(to: url, atomically: true, encoding: .utf8)
            return url
        } catch { return nil }
    }
}

extension URL: @retroactive Identifiable { public var id: String { absoluteString } }

struct FileShareSheet: UIViewControllerRepresentable {
    let url: URL
    func makeUIViewController(context: Context) -> UIActivityViewController { UIActivityViewController(activityItems: [url], applicationActivities: nil) }
    func updateUIViewController(_ vc: UIActivityViewController, context: Context) {}
}
