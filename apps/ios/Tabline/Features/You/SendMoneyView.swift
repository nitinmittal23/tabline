import SwiftUI

/// Send USDC from your balance to any address on Base.
struct SendMoneyView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    enum Stage { case form, sending, sent, failed }
    @State private var stage: Stage = .form
    @State private var address = ""
    @State private var amountText = ""
    @State private var error: String?
    @State private var txHash: String?

    private var amount: Int { Money.parse(amountText) ?? 0 }
    private var validAddress: Bool { address.range(of: #"^0x[0-9a-fA-F]{40}$"#, options: .regularExpression) != nil }
    private var ownAddress: Bool { address.lowercased() == session.walletAddress?.lowercased() }
    private var over: Bool { amount > (session.balanceCents ?? 0) }
    private var short: String { "\(address.prefix(6))…\(address.suffix(4))" }
    private var network: String { Config.isMainnet ? "Base" : "Base Sepolia" }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: stage == .sent ? "" : "Send", back: { dismiss() })
            switch stage {
            case .form: form
            case .sending: progress
            case .sent: sent
            case .failed: failed
            }
        }
        .padding(.horizontal, 16).padding(.top, 16)
        .screen()
        .animation(.spring(response: 0.45, dampingFraction: 0.85), value: stage)
        .interactiveDismissDisabled(stage == .sending)
        .task { await session.refreshBalance() }
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 8) {
                Text("To").font(T.ui(14)).foregroundStyle(T.muted)
                HStack(spacing: 8) {
                    TextField("", text: $address, prompt: Text(verbatim: "Wallet address on \(network)").font(T.ui(15)).foregroundStyle(T.muted.opacity(0.45)))
                        .font(T.num(15)).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button("Paste") {
                        if let s = UIPasteboard.general.string { address = s.trimmingCharacters(in: .whitespacesAndNewlines) }
                    }
                    .font(T.ui(14, .semibold)).foregroundStyle(T.text)
                    .padding(.horizontal, 12).frame(height: 32).background(Capsule().fill(.white.opacity(0.1)))
                }
                if !address.isEmpty && !validAddress {
                    Text("That doesn't look like a wallet address. It should start with 0x and be 42 characters.").font(T.ui(13)).foregroundStyle(T.red)
                } else if ownAddress {
                    Text("That's your own Tabline address.").font(T.ui(13)).foregroundStyle(T.red)
                }
            }
            .card()
            .rise()

            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Text("Amount").font(T.ui(14)).foregroundStyle(T.muted)
                    Spacer()
                    if let b = session.balanceCents {
                        Button("Everything, \(Money.format(b))") { amountText = Money.typed(b) }
                            .font(T.ui(13, .medium)).foregroundStyle(T.text2)
                    }
                }
                HStack(alignment: .firstTextBaseline, spacing: 2) {
                    Text("$").font(T.num(36)).foregroundStyle(amount > 0 ? T.text : T.muted)
                    TextField("", text: $amountText, prompt: Text(verbatim: "0.00").foregroundStyle(T.muted.opacity(0.45)))
                        .font(T.num(44)).keyboardType(.decimalPad)
                        .onChange(of: amountText) { _, v in let c = v.filter { $0.isNumber || $0 == "." }; if c != v { amountText = c } }
                }
                if over { Text("That's more than your balance.").font(T.ui(13)).foregroundStyle(T.red) }
            }
            .card()
            .padding(.top, 12)
            .rise(0.05)

            Label("Only send to an address on \(network). Money sent to the wrong network or address can't be pulled back.", systemImage: "exclamationmark.triangle")
                .font(T.ui(13)).foregroundStyle(T.muted).padding(.top, 14).padding(.horizontal, 4)
            ErrorLine(message: error).padding(.top, 8)
            Spacer()
            Text("Fee is on us. Face ID confirms it.").font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.bottom, 10)
            SlideToPay(title: "Slide to send", amount: Money.format(amount), disabled: !validAddress || ownAddress || amount <= 0 || over) { confirm() }
                .padding(.bottom, 8)
        }
    }

    private var progress: some View {
        VStack(spacing: 18) {
            Spacer()
            ProgressView().tint(T.text).scaleEffect(1.4)
            (Text("Sending ") + Text(Money.format(amount)).font(T.num(24)) + Text(" to \(short)")).font(T.ui(24, .medium))
            Text("Usually a few seconds.").font(T.ui(15)).foregroundStyle(T.muted)
            Spacer()
        }
        .frame(maxWidth: .infinity)
    }

    private var sent: some View {
        VStack(spacing: 14) {
            Spacer()
            PaidSticker()
            (Text("Sent ") + Text(Money.format(amount)).font(T.num(28))).font(T.ui(28, .medium)).padding(.top, 10)
            Text("to \(short) on \(network)").font(T.ui(16)).foregroundStyle(T.muted)
            if let h = txHash, let u = URL(string: "\(Config.explorer)/tx/\(h)") {
                GlassButton(title: "See it on the network", icon: "arrow.up.right", height: 44) { openURL(u) }.padding(.top, 8)
            }
            Spacer()
            PrimaryButton(title: "Done", icon: nil) { dismiss() }.padding(.bottom, 8)
        }
    }

    private var failed: some View {
        VStack(spacing: 14) {
            Spacer()
            Image(systemName: "xmark").font(.system(size: 30, weight: .semibold)).foregroundStyle(T.red)
                .frame(width: 88, height: 88).background(Circle().fill(T.red.opacity(0.12)))
            Text("It didn't go through").font(T.ui(26, .medium))
            Text(error ?? "Nothing was sent. Your balance is unchanged.").font(T.ui(15)).foregroundStyle(T.muted).multilineTextAlignment(.center)
            Spacer()
            PrimaryButton(title: "Try again", icon: "arrow.clockwise") { stage = .form }
            TextLink(title: "Close") { dismiss() }
        }
    }

    private func confirm() {
        Task {
            guard await FaceID.confirm(reason: "Send \(Money.format(amount)) to \(short)") else { Haptics.warning(); return }
            stage = .sending
            struct B: Encodable { let to: String; let amountCents: Int }
            struct R: Decodable { struct T: Decodable { let txHash: String }; let transfer: T }
            do {
                let r: R = try await session.api.post("/wallet/send", B(to: address, amountCents: amount))
                txHash = r.transfer.txHash
                Haptics.success()
                stage = .sent
                try? await Task.sleep(for: .seconds(3))
                await session.refreshHome()
            } catch {
                self.error = error.localizedDescription
                stage = .failed
            }
        }
    }
}
