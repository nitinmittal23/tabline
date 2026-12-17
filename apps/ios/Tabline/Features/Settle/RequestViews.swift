import SwiftUI

/// 5.7 Nudge, 5.8 sent, 5.9 already nudged today. Sends a friendly note with a pay link.
struct NudgeView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let friend: Friend
    @State private var note = ""
    @State private var busy = false
    @State private var share: ShareItem?
    @State private var error: String?
    @State private var sent = false

    private var first: String { friend.name.split(separator: " ").first.map(String.init) ?? friend.name }
    private var key: String { "nudge-\(friend.id)" }
    private var nudgedToday: Bool {
        guard let d = UserDefaults.standard.object(forKey: key) as? Date else { return false }
        return Calendar.current.isDateInToday(d)
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack { Spacer(); CircleButton(icon: "xmark", label: "Close") { dismiss() } }
            Avatar(id: friend.id, name: friend.name, url: friend.avatarUrl, size: 64).padding(.top, 4)
            Text(sent ? "Nudge sent" : nudgedToday ? "Already nudged today" : "Nudge \(first)").font(T.ui(30, .medium)).padding(.top, 16)
            (Text(sent || nudgedToday ? "\(first) has a link to pay you " : "\(first) owes you ") + Text(Money.format(friend.netCents)).font(T.num(17)).foregroundStyle(T.text) + Text(sent || nudgedToday ? ". You can nudge again tomorrow." : ". We'll send a link so it takes one tap."))
                .font(T.ui(17)).foregroundStyle(T.muted).padding(.top, 8)
            if !sent && !nudgedToday {
                VStack(alignment: .leading, spacing: 6) {
                    Text("Add a note").font(T.ui(14)).foregroundStyle(T.muted)
                    TextField("", text: $note, prompt: Text("Optional").foregroundStyle(T.muted.opacity(0.6)), axis: .vertical).font(T.ui(17)).lineLimit(1...3)
                }
                .card()
                .padding(.top, 18)
            }
            ErrorLine(message: error).padding(.top, 10)
            Spacer()
            if sent || nudgedToday {
                PrimaryButton(title: "Done", icon: nil) { dismiss() }
            } else {
                PrimaryButton(title: "Send nudge", loading: busy, action: send)
                Text("One nudge a day per person, so it stays friendly.").font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.top, 10)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 16)
        .screen()
        .presentationDetents([.medium, .large])
        .sheet(item: $share, onDismiss: { if share == nil { } }) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
    }

    private func send() {
        busy = true
        error = nil
        struct L: Decodable { let url: String; let amountCents: Int }
        Task {
            defer { busy = false }
            let myId = session.me?.id ?? ""
            for g in session.home?.groups ?? [] where g.myBalanceCents > 0 && g.members.contains(where: { $0.id == friend.id }) {
                guard let d = try? await session.loadGroup(g.id), d.plan.contains(where: { $0.fromUserId == friend.id && $0.toUserId == myId }) else { continue }
                do {
                    let l: L = try await session.api.post("/pay-requests/\(g.id)/\(friend.id)", Empty())
                    let lead = note.trimmingCharacters(in: .whitespaces).isEmpty ? "Psst, \(first)." : note
                    share = ShareItem(text: "\(lead) You owe me \(Money.format(l.amountCents)) for \(g.name). One tap to pay, no app needed: \(l.url)")
                    UserDefaults.standard.set(Date(), forKey: key)
                    sent = true
                    Haptics.success()
                    return
                } catch { self.error = error.localizedDescription; return }
            }
            error = "Couldn't find what \(first) owes you. Pull to refresh and try again."
        }
    }
}

/// 5.5 Receipt for one payment.
struct PaymentReceiptView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @Environment(\.openURL) private var openURL
    let groupId: String
    let settlementId: String
    @State private var share: ShareItem?

    var body: some View {
        let g = session.groups[groupId]
        let s = g?.settlements.first { $0.id == settlementId }
        let myId = session.me?.id ?? ""
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Receipt", back: { router.pop() })
                if let s, let g {
                    let from = s.fromUserId == myId ? "You" : g.member(s.fromUserId)?.name ?? "Someone"
                    let to = s.toUserId == myId ? "you" : g.member(s.toUserId)?.name.split(separator: " ").first.map(String.init) ?? "someone"
                    VStack(alignment: .leading, spacing: 10) {
                        Text("\(from) paid \(to)").font(T.ui(14)).foregroundStyle(T.muted)
                        BigMoney(cents: s.amountCents, size: 48)
                        HStack(spacing: 8) {
                            Chip(text: s.status == "confirmed" ? "Complete" : s.status == "pending" ? "Checking" : "Failed")
                            Chip(text: g.group.name)
                        }
                    }
                    .card()
                    .padding(.top, 8)

                    VStack(spacing: 0) {
                        line("When", s.createdAt.formatted(date: .abbreviated, time: .shortened))
                        line("From", "Tabline balance")
                        line("Fee", "$0.00", mono: true)
                        line("Reference", reference(s.txHash), mono: true)
                    }
                    .card(padding: 4)
                    .padding(.top, 12)

                    Button { if let u = URL(string: "\(Config.explorer)/tx/\(s.txHash)") { openURL(u) } } label: {
                        HStack(spacing: 12) {
                            Image(systemName: "checkmark.shield").foregroundStyle(T.text2).frame(width: 40, height: 40).background(Circle().fill(.white.opacity(0.08)))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Public proof").font(T.ui(16))
                                Text("The record on the payment network").font(T.ui(13)).foregroundStyle(T.muted)
                            }
                            Spacer()
                            Image(systemName: "arrow.up.right").foregroundStyle(T.muted)
                        }
                        .padding(12)
                    }
                    .buttonStyle(PressStyle())
                    .card(padding: 4)
                    .padding(.top, 12)

                    GlassButton(title: "Share receipt", icon: "square.and.arrow.up") {
                        share = ShareItem(text: "\(from) paid \(to) \(Money.format(s.amountCents)) for \(g.group.name) on Tabline. Reference \(reference(s.txHash)). Proof: \(Config.explorer)/tx/\(s.txHash)")
                    }
                    .padding(.top, 16)
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .screen()
        .task { if session.groups[groupId] == nil { _ = try? await session.loadGroup(groupId) } }
        .sheet(item: $share) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
    }

    private func reference(_ hash: String) -> String {
        let h = hash.replacingOccurrences(of: "0x", with: "").uppercased()
        return "TB-\(h.prefix(4))-\(h.suffix(4))"
    }

    private func line(_ k: String, _ v: String, mono: Bool = false) -> some View {
        HStack {
            Text(k).font(T.ui(15)).foregroundStyle(T.muted)
            Spacer()
            Text(v).font(mono ? T.num(15) : T.ui(15))
        }
        .padding(.horizontal, 12).frame(minHeight: 44)
    }
}
