import CoreImage.CIFilterBuiltins
import PhotosUI
import SwiftUI

/// 8.1 You.
struct YouView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @State private var confirmSignOut = false
    @State private var share: ShareItem?

    var body: some View {
        GeometryReader { geo in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                HStack {
                    Text("You").font(T.ui(24, .medium))
                    Spacer()
                    CircleButton(icon: "pencil", label: "Edit profile") { router.push(.profile) }
                }
                .frame(height: 48)

                HStack(spacing: 14) {
                    Avatar(id: session.me?.id ?? "", name: session.me?.name ?? "", url: session.me?.avatarUrl, size: 72, squircle: true)
                    VStack(alignment: .leading, spacing: 4) {
                        Text(session.me?.name ?? "").font(T.ui(24, .medium))
                        Text(session.me?.email ?? "Signed in").font(T.ui(14)).foregroundStyle(T.muted).lineLimit(1)
                    }
                }
                .padding(.top, 16)

                VStack(spacing: 0) {
                    if Config.cardsEnabled {
                        row("Card", icon: "creditcard", value: session.card.map { "•••• \($0.last4)" }, detail: session.card == nil ? "Spend your balance, split in one tap" : nil) {
                            if session.card == nil { router.sheet = .getCard } else { router.push(.card) }
                        }
                        divider
                    }
                    row("Balance", icon: "dollarsign.circle", value: session.balanceCents.map { Money.format($0) }) { router.push(.balance) }
                    divider
                    row("Invite friends", icon: "person.badge.plus", detail: "Split with people already on Tabline") {
                        share = ShareItem(text: "I split bills on Tabline. Everyone sees what they owe and pays in seconds. Join me.")
                    }
                }
                .card(padding: 4)
                .padding(.top, 20)
                .rise(0.05)

                if !Config.cardsEnabled {
                    CardTeaser(name: session.me?.name ?? "").padding(.top, 12).rise(0.08)
                }

                VStack(spacing: 0) {
                    row("Sign out", icon: "rectangle.portrait.and.arrow.right", chevron: false) { confirmSignOut = true }
                }
                .card(padding: 4)
                .padding(.top, 12)
                .rise(0.1)

                // Pushes the version and copyright to the bottom of the screen.
                Spacer(minLength: 24)

                VStack(spacing: 4) {
                    Text("Tabline \(Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "1.0")")
                    Text("Made with ❤️")
                    Text("Copyright © 2026 Tabline")
                }
                .font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 112)
            .frame(minHeight: geo.size.height, alignment: .top)
        }
        }
        .screen()
        .task {
            await session.refreshBalance()
        }
        .sheet(item: $share) { ShareSheet(text: $0.text).presentationDetents([.medium]) }
        .confirmationDialog("Sign out of Tabline?", isPresented: $confirmSignOut, titleVisibility: .visible) {
            Button("Sign out", role: .destructive) { Task { await session.signOut() } }
        } message: {
            Text("Your bills and balance stay safe. Sign in the same way to get them back.")
        }
    }

    private var divider: some View { Divider().overlay(.white.opacity(0.06)).padding(.leading, 64) }

    private func row(_ title: String, icon: String, value: String? = nil, detail: String? = nil, chevron: Bool = true, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 12) {
                Image(systemName: icon).font(.system(size: 17)).foregroundStyle(T.text2)
                    .frame(width: 40, height: 40).background(Circle().fill(.white.opacity(0.08)))
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(T.ui(16))
                    if let detail { Text(detail).font(T.ui(13)).foregroundStyle(T.muted) }
                }
                Spacer()
                if let value { Text(value).font(T.num(16)) }
                if chevron { Image(systemName: "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundStyle(T.muted) }
            }
            .padding(.horizontal, 12).padding(.vertical, 8).contentShape(Rectangle())
        }
        .buttonStyle(PressStyle())
    }
}

/// 8.2 Profile: photo and name.
struct ProfileView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @State private var name = ""
    @State private var photo: PhotosPickerItem?
    @State private var avatar: String??
    @State private var busy = false
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Profile", back: { router.pop() })
            VStack(spacing: 10) {
                PhotosPicker(selection: $photo, matching: .images) {
                    Avatar(id: session.me?.id ?? "", name: name.isEmpty ? (session.me?.name ?? "") : name, url: (avatar ?? session.me?.avatarUrl) ?? nil, size: 96, squircle: true)
                        .overlay(alignment: .bottomTrailing) {
                            Image(systemName: "camera.fill").font(.system(size: 13)).foregroundStyle(T.ink)
                                .frame(width: 30, height: 30).background(Circle().fill(T.text)).offset(x: 6, y: 6)
                        }
                }
                if (avatar ?? session.me?.avatarUrl) != nil {
                    Button("Remove photo") { avatar = .some(nil) }.font(T.ui(14)).foregroundStyle(T.muted)
                }
            }
            .frame(maxWidth: .infinity)
            .padding(.top, 20)

            VStack(alignment: .leading, spacing: 6) {
                Text("Name").font(T.ui(14)).foregroundStyle(T.muted)
                TextField("", text: $name).font(T.ui(20))
            }
            .card()
            .padding(.top, 24)
            Text("Friends see this on bills and payments.").font(T.ui(13)).foregroundStyle(T.muted).padding(.horizontal, 4).padding(.top, 8)
            ErrorLine(message: error).padding(.top, 8)
            Spacer()
            PrimaryButton(title: "Save", icon: nil, loading: busy, disabled: name.trimmingCharacters(in: .whitespaces).isEmpty, action: save)
                .padding(.bottom, 110)
        }
        .padding(.horizontal, 16)
        .screen()
        .onAppear { name = session.me?.name ?? "" }
        .onChange(of: photo) { _, item in
            Task {
                guard let data = try? await item?.loadTransferable(type: Data.self), let img = UIImage(data: data) else { return }
                avatar = .some(Self.dataURL(img))
            }
        }
    }

    private func save() {
        busy = true
        error = nil
        Task {
            defer { busy = false }
            do {
                try await session.saveProfile(name: name.trimmingCharacters(in: .whitespaces), avatarUrl: avatar)
                Haptics.success()
                router.pop()
            } catch { self.error = error.localizedDescription }
        }
    }

    /// Square 256px JPEG, small enough for the server.
    static func dataURL(_ img: UIImage) -> String? {
        let side = min(img.size.width, img.size.height)
        let crop = CGRect(x: (img.size.width - side) / 2, y: (img.size.height - side) / 2, width: side, height: side)
        let r = UIGraphicsImageRenderer(size: CGSize(width: 256, height: 256))
        let out = r.image { _ in img.draw(in: CGRect(x: -crop.minX * 256 / side, y: -crop.minY * 256 / side, width: img.size.width * 256 / side, height: img.size.height * 256 / side)) }
        guard let jpg = out.jpegData(compressionQuality: 0.75) else { return nil }
        return "data:image/jpeg;base64," + jpg.base64EncodedString()
    }
}

/// 7.1 Balance.
struct BalanceView: View {
    @Environment(Session.self) private var session
    @Environment(Router.self) private var router
    @State private var showHow = false
    @State private var cashOut = false

    var body: some View {
        let myId = session.me?.id
        let moves = session.activity.filter { ($0.kind == "payment" && ($0.from?.id == myId || $0.to?.id == myId)) || $0.kind == "transfer" || (Config.cardsEnabled && $0.kind == "card") }
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "Balance", back: { router.pop() })
                VStack(alignment: .leading, spacing: 8) {
                    Text("Your balance").font(T.ui(14)).foregroundStyle(T.muted)
                    if let b = session.balanceCents { BigMoney(cents: b, size: 56) } else { ProgressView().tint(T.text).frame(height: 60) }
                    Text("Kept as digital dollars. One is always worth one US dollar.").font(T.ui(14)).foregroundStyle(T.muted)
                }
                .card(padding: 18, hero: true)
                .padding(.top, 8)
                .rise()

                PrimaryButton(title: "Add money", icon: "plus") { router.sheet = .addMoney }
                    .padding(.top, 14)
                HStack(spacing: 10) {
                    GlassButton(title: "Send", icon: "arrow.up.right", height: 52) { router.sheet = .send }
                    GlassButton(title: "Cash out", icon: "building.columns", height: 52) { cashOut = true }
                }
                .padding(.top, 10)

                if !moves.isEmpty {
                    SectionLabel(title: "Recent")
                    VStack(spacing: 0) { ForEach(moves.prefix(6)) { ActivityRow(item: $0) } }.card(padding: 4)
                }

                Button { showHow = true } label: {
                    Label("How your money is kept", systemImage: "lock.shield").font(T.ui(15)).foregroundStyle(T.muted).frame(maxWidth: .infinity, minHeight: 44)
                }
                .padding(.top, 14)
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 120)
        }
        .refreshable { await session.refreshHome() }
        .screen()
        .task { await session.refreshBalance() }
        .sheet(isPresented: $showHow) { HowMoneyIsKept().environment(session).presentationDetents([.large]).presentationBackground(Color(hex: 0x060607)) }
        .alert("Cash out is coming", isPresented: $cashOut) {
            Button("OK", role: .cancel) {}
        } message: {
            Text("Sending money to your bank needs a payments partner. Until then, you can send it to any wallet from How your money is kept.")
        }
    }
}

/// 7.2 Add money. Until a card partner is connected, this is your own address as a QR code.
struct AddMoneyView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @State private var copied = false

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "Add money", back: { dismiss() })
            Text("Send USDC on \(Config.isMainnet ? "Base" : "Base Sepolia") to your Tabline address. It shows up in your balance within seconds.")
                .font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 10)
            if let address = session.walletAddress {
                VStack(spacing: 16) {
                    if let qr = QR.image(address) {
                        Image(uiImage: qr).interpolation(.none).resizable().frame(width: 210, height: 210)
                            .padding(14).background(RoundedRectangle(cornerRadius: 24).fill(.white))
                    }
                    Text(address).font(T.num(13)).foregroundStyle(T.text2).multilineTextAlignment(.center).textSelection(.enabled)
                    GlassButton(title: copied ? "Copied" : "Copy address", icon: copied ? "checkmark" : "doc.on.doc", height: 44) {
                        UIPasteboard.general.string = address
                        copied = true
                        Haptics.success()
                    }
                }
                .frame(maxWidth: .infinity)
                .card(padding: 20)
                .padding(.top, 20)
            }
            VStack(alignment: .leading, spacing: 0) {
                comingRow("Apple Pay", "Instant, no fee")
                Divider().overlay(.white.opacity(0.06))
                comingRow("Debit card", "Instant, no fee")
                Divider().overlay(.white.opacity(0.06))
                comingRow("Bank account", "1 to 2 working days")
            }
            .card(padding: 4)
            .padding(.top, 14)
            Spacer()
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
    }

    private func comingRow(_ t: String, _ d: String) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(t).font(T.ui(16))
                Text(d).font(T.ui(13)).foregroundStyle(T.muted)
            }
            Spacer()
            Chip(text: "Soon")
        }
        .padding(12)
        .opacity(0.6)
    }
}

/// 7.5 How your money is kept: the only place the crypto details live.
struct HowMoneyIsKept: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                NavHeader(title: "How your money is kept", back: { dismiss() })
                VStack(alignment: .leading, spacing: 14) {
                    point("dollarsign.circle", "Digital dollars", "Your balance is USDC, a digital dollar issued by Circle. One USDC is always worth one US dollar.")
                    point("key", "Only you can move it", "It sits in a wallet tied to your sign-in. Tabline can't move money without you confirming with Face ID.")
                    point("bolt", "Fees are on us", "Every payment needs a tiny network fee. We cover it, so you always send the exact amount.")
                    point("checkmark.shield", "Every payment is public proof", "Each payment is recorded on the Base network, so anyone can check it happened.")
                }
                .card(padding: 18)
                .padding(.top, 8)
                if let a = session.walletAddress {
                    SectionLabel(title: "Your wallet address")
                    VStack(alignment: .leading, spacing: 10) {
                        Text(a).font(T.num(13)).foregroundStyle(T.text2).textSelection(.enabled)
                        GlassButton(title: "See it on the network", icon: "arrow.up.right", height: 44) {
                            if let u = URL(string: "\(Config.explorer)/address/\(a)") { openURL(u) }
                        }
                    }
                    .card()
                }
            }
            .padding(16)
        }
        .screen()
    }

    private func point(_ icon: String, _ title: String, _ text: String) -> some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon).font(.system(size: 17)).foregroundStyle(T.text2).frame(width: 36, height: 36).background(Circle().fill(.white.opacity(0.08)))
            VStack(alignment: .leading, spacing: 3) {
                Text(title).font(T.ui(16, .medium))
                Text(text).font(T.ui(14)).foregroundStyle(T.muted)
            }
        }
    }
}

enum QR {
    static func image(_ text: String) -> UIImage? {
        let f = CIFilter.qrCodeGenerator()
        f.message = Data(text.utf8)
        f.correctionLevel = "M"
        guard let out = f.outputImage?.transformed(by: CGAffineTransform(scaleX: 10, y: 10)),
              let cg = CIContext().createCGImage(out, from: out.extent) else { return nil }
        return UIImage(cgImage: cg)
    }
}

/// "Coming soon" teaser for the Tabline card: its own card, set apart from the settings rows.
struct CardTeaser: View {
    let name: String
    var body: some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                Text("Coming soon").font(T.ui(12, .semibold)).foregroundStyle(T.ink)
                    .padding(.horizontal, 10).frame(height: 24).background(Capsule().fill(T.green))
                Text("Tabline card").font(T.ui(20, .medium))
                Text("Spend your balance anywhere Visa works, then split it in one tap.")
                    .font(T.ui(13)).foregroundStyle(T.muted).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
            MiniCard()
                .rotationEffect(.degrees(-10))
                .rotation3DEffect(.degrees(16), axis: (x: 0, y: 1, z: 0))
                .allowsHitTesting(false)
                .accessibilityHidden(true)
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: T.radius, style: .continuous)
                .fill(LinearGradient(colors: [Color(hex: 0x0E2A20), Color(hex: 0x0B1512), Color(hex: 0x09090A)], startPoint: .topLeading, endPoint: .bottomTrailing))
        }
        .overlay(RoundedRectangle(cornerRadius: T.radius, style: .continuous).strokeBorder(T.green.opacity(0.28)))
        .clipShape(RoundedRectangle(cornerRadius: T.radius, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// A small, simplified Tabline card for teasers.
struct MiniCard: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            LogoMark(size: 22)
            Spacer()
            RoundedRectangle(cornerRadius: 3).fill(LinearGradient(colors: [Color(hex: 0xD9D9DE), Color(hex: 0x9C9CA3)], startPoint: .topLeading, endPoint: .bottomTrailing))
                .frame(width: 20, height: 15)
            Spacer()
            HStack(alignment: .bottom) {
                Text("•••• 4289").font(T.num(9, .medium))
                Spacer()
                Text("VISA").font(.system(size: 13, weight: .black)).italic()
            }
        }
        .padding(11)
        .frame(width: 136, height: 86)
        .background(RoundedRectangle(cornerRadius: 12, style: .continuous).fill(LinearGradient(colors: [Color(hex: 0x2A2A2E), Color(hex: 0x18181A), Color(hex: 0x111113)], startPoint: .topLeading, endPoint: .bottomTrailing)))
        .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(.white.opacity(0.16)))
        .shadow(color: .black.opacity(0.5), radius: 14, y: 8)
        .foregroundStyle(T.text)
    }
}
