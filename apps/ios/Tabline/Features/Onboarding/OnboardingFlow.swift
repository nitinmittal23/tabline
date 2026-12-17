import AuthenticationServices
import PrivySDK
import SwiftUI

enum OnboardingStep: Hashable { case signIn, email, code(String) }

struct OnboardingFlow: View {
    @State private var path: [OnboardingStep] = []

    var body: some View {
        NavigationStack(path: $path) {
            WelcomeView(start: { path.append(.signIn) }, signIn: { path.append(.signIn) })
                .navigationDestination(for: OnboardingStep.self) { step in
                    switch step {
                    case .signIn: SignInView(path: $path)
                    case .email: EmailView(path: $path)
                    case .code(let email): CodeView(email: email, path: $path)
                    }
                }
        }
    }
}

// MARK: 1.1 Welcome

struct WelcomeView: View {
    let start: () -> Void
    let signIn: () -> Void
    @State private var spin = false
    @State private var shown = false
    @State private var marquee = false
    @State private var counted = 0
    @Environment(\.intro) private var intro

    private let chips: [(String, Int)] = [("Dinner", 12865), ("Lift passes", 24000), ("Groceries", 8640), ("Scooter rental", 7200), ("Rent", 145000)]

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                LogoMark(size: 34).introLogoSlot()
                Text("Tabline").font(T.ui(24, .medium))
                Spacer()
                Button("Sign in", action: signIn).font(T.ui(15)).foregroundStyle(T.muted).frame(height: 44)
            }
            .frame(height: 48)

            ZStack {
                Circle().stroke(.white.opacity(0.35), lineWidth: 1).frame(width: 180)
                    .scaleEffect(spin ? 1.45 : 1).opacity(spin ? 0 : 0.6)
                    .animation(.easeOut(duration: 2.4).repeatForever(autoreverses: false), value: spin)
                // Four shares orbit slowly and stay upright, like the design.
                TimelineView(.animation) { tl in
                    let a = tl.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 60) / 60 * 2 * .pi
                    ZStack {
                        Circle().stroke(.white.opacity(0.2), style: StrokeStyle(lineWidth: 1, dash: [4, 4])).frame(width: 252)
                            .rotationEffect(.radians(a))
                        ForEach(0..<4) { i in
                            let t = a + Double(i) * .pi / 2
                            Text("$25.73").font(T.num(13))
                                .frame(width: 76, height: 32)
                                .background(Capsule().fill(Color(hex: 0x2C2C2F)))
                                .overlay(Capsule().strokeBorder(.white.opacity(0.14)))
                                .offset(x: 126 * cos(t), y: 126 * sin(t))
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 8) {
                    Text("Dinner at Thalassa").font(T.ui(13)).foregroundStyle(T.muted)
                    Text(Money.format(counted)).font(T.num(38)).kerning(-1.5).contentTransition(.numericText())
                    HStack {
                        HStack(spacing: -8) {
                            ForEach(["You", "Kabir", "Tanvi", "Meera", "Dev"], id: \.self) { n in
                                Avatar(id: n, name: n, size: 30).overlay(Circle().stroke(Color(hex: 0x101011), lineWidth: 2))
                                    .scaleEffect(shown ? 1 : 0.6).opacity(shown ? 1 : 0)
                            }
                        }
                        Spacer()
                        Text("5 ways").font(T.num(12)).foregroundStyle(T.muted).fixedSize()
                    }
                }
                .padding(16)
                .frame(width: 200)
                .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Color(red: 40/255, green: 40/255, blue: 43/255).opacity(0.72)).background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 28, style: .continuous)))
                .overlay(RoundedRectangle(cornerRadius: 28, style: .continuous).strokeBorder(T.cardBorder))
                .offset(y: spin ? -6 : 0)
                .animation(.easeInOut(duration: 2.5).repeatForever(), value: spin)
            }
            .frame(height: 318)

            VStack(alignment: .leading, spacing: 12) {
                Text("Split the bill.\nSkip the awkward.").font(T.ui(36, .medium)).kerning(-1.2)
                Text("Add a bill, tap who shared it, and everyone sees exactly what they owe.").font(T.ui(16)).foregroundStyle(T.muted)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .opacity(shown ? 1 : 0).offset(y: shown ? 0 : 10)

            Spacer(minLength: 16)

            GeometryReader { geo in
                HStack(spacing: 8) {
                    ForEach(0..<2) { _ in
                        ForEach(chips, id: \.0) { c in
                            HStack(spacing: 8) {
                                Text(c.0).foregroundStyle(T.text2)
                                Text(Money.format(c.1)).font(T.num(14))
                            }
                            .font(T.ui(14))
                            .padding(.horizontal, 16).frame(height: 44)
                            .background(Capsule().fill(.white.opacity(0.08)))
                            .overlay(Capsule().strokeBorder(.white.opacity(0.08)))
                            .fixedSize()
                        }
                    }
                }
                .offset(x: marquee ? -geo.size.width * 1.35 : 0)
                .animation(.linear(duration: 28).repeatForever(autoreverses: false), value: marquee)
            }
            .frame(height: 44)
            .padding(.horizontal, -16)
            .clipped()

            VStack(spacing: 2) {
                PrimaryButton(title: "Start with a real bill", action: start)
                TextLink(title: "I already have an account", action: signIn)
            }
            .padding(.top, 18)
        }
        .padding(.horizontal, 16)
        .screen()
        .task {
            // Wait for the opening logo to start gliding, so the screen builds as it arrives.
            while intro?.stage == .assembling { try? await Task.sleep(for: .milliseconds(50)) }
            spin = true
            marquee = true
            withAnimation(.spring(response: 0.6, dampingFraction: 0.8).delay(0.3)) { shown = true }
            withAnimation(.easeOut(duration: 1.1).delay(0.35)) { counted = 12865 }
        }
    }
}

// MARK: Sign in (1.3 / 1.12)

struct SignInView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Binding var path: [OnboardingStep]
    @State private var busy: String?
    @State private var error: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "", back: { dismiss() })
            Spacer()
            HStack(spacing: -14) {
                ForEach(["You", "Maya", "Ines"], id: \.self) { n in
                    Avatar(id: n, name: n, size: 60).overlay(Circle().stroke(Color(hex: 0x060607), lineWidth: 3))
                }
            }
            .padding(.bottom, 22)
            Text("Make it yours").font(T.ui(36, .medium)).kerning(-1.2)
            Text("One tap makes your account, or signs you back in. Your bills and balance come with you.")
                .font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 10)
            Spacer()
            VStack(spacing: 10) {
                ErrorLine(message: error)
                // Apple sign-in needs a paid Apple developer account; it comes back once that's set up.
                PrimaryButton(title: "Continue with Google", icon: nil, loading: busy == "google") { oauth(.google, "google") }
                    .overlay(alignment: .leading) { GoogleG(size: 20).padding(.leading, 22).allowsHitTesting(false) }
                GlassButton(title: "Use email instead") { path.append(.email) }
                Text("No passwords, no wallet setup. We handle the money side.")
                    .font(T.ui(13)).foregroundStyle(T.muted).frame(maxWidth: .infinity).padding(.top, 6)
            }
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
        .screen()
    }

    private func oauth(_ provider: OAuthProvider, _ key: String) {
        busy = key
        error = nil
        Task {
            defer { busy = nil }
            do {
                _ = try await session.privy.oAuth.login(with: provider, appUrlScheme: Config.urlScheme)
            } catch {
                let msg = error.localizedDescription
                // Closing the Google sheet (WebAuthenticationSession error 1) is a cancel, not a failure.
                let cancelled = msg.lowercased().contains("cancel") || msg.contains("WebAuthenticationSession error 1")
                if !cancelled { self.error = friendly(msg) }
            }
        }
    }
}

func friendly(_ msg: String) -> String {
    if msg.lowercased().contains("not allowed") || msg.lowercased().contains("disabled") {
        return "That sign-in option isn't switched on yet. Use email for now."
    }
    return msg
}

// MARK: 1.4 Email

struct EmailView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    @Binding var path: [OnboardingStep]
    @State private var email = ""
    @State private var busy = false
    @State private var error: String?
    @FocusState private var focused: Bool

    private var valid: Bool { email.range(of: #"^[^@\s]+@[^@\s]+\.[^@\s]+$"#, options: .regularExpression) != nil }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "", back: { dismiss() })
            Text("What is your email?").font(T.ui(36, .medium)).kerning(-1.2).padding(.top, 20)
            Text("We send a 6-digit code. There is no password to remember.").font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 10)
            VStack(alignment: .leading, spacing: 6) {
                Text("Email").font(T.ui(14)).foregroundStyle(T.muted)
                TextField("", text: $email, prompt: Text(verbatim: "you@example.com").foregroundStyle(T.muted.opacity(0.45)))
                    .font(T.ui(20)).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .keyboardType(.emailAddress).textContentType(.emailAddress).focused($focused)
                    .submitLabel(.send).onSubmit(send)
            }
            .card()
            .padding(.top, 24)
            ErrorLine(message: error).padding(.top, 10)
            Spacer()
            PrimaryButton(title: "Send code", loading: busy, disabled: !valid, action: send)
            Text("By continuing you agree to the Terms and Privacy Policy.").font(T.ui(13)).foregroundStyle(T.muted)
                .frame(maxWidth: .infinity).padding(.vertical, 10)
        }
        .padding(.horizontal, 16)
        .screen()
        .onAppear { focused = true }
    }

    private func send() {
        guard valid else { return }
        busy = true
        error = nil
        let e = email.trimmingCharacters(in: .whitespaces).lowercased()
        Task {
            defer { busy = false }
            do {
                try await session.privy.email.sendCode(to: e)
                path.append(.code(e))
            } catch { self.error = friendly(error.localizedDescription) }
        }
    }
}

// MARK: 1.5 Code (and 1.9 wrong code)

struct CodeView: View {
    @Environment(Session.self) private var session
    @Environment(\.dismiss) private var dismiss
    let email: String
    @Binding var path: [OnboardingStep]
    @State private var code = ""
    @State private var busy = false
    @State private var wrong = false
    @State private var tries = 0
    @State private var resendIn = 30
    @State private var shake = 0.0
    @State private var failure: String?
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            NavHeader(title: "", back: { dismiss() })
            Text(wrong ? "That code didn't work" : "Enter the code").font(T.ui(36, .medium)).kerning(-1.2).padding(.top, 20)
            Text(wrong ? "Check the latest email and try again." : "Sent to \(email). It works for 10 minutes.")
                .font(T.ui(16)).foregroundStyle(wrong ? T.red : T.muted).padding(.top, 10)
            if let failure {
                Text(failure).font(T.ui(13)).foregroundStyle(T.muted).padding(.top, 6)
            }

            ZStack {
                TextField("", text: $code)
                    .keyboardType(.numberPad).textContentType(.oneTimeCode).focused($focused)
                    .opacity(0.01).frame(width: 1, height: 1)
                    .onChange(of: code) { _, v in
                        let d = String(v.filter(\.isNumber).prefix(6))
                        if d != v { code = d }
                        // Only clear the error once they start typing a new code.
                        if !d.isEmpty { wrong = false; failure = nil }
                        if d.count == 6 { verify() }
                    }
                HStack(spacing: 8) {
                    ForEach(0..<6, id: \.self) { i in
                        let ch = i < code.count ? String(Array(code)[i]) : ""
                        let active = focused && i == min(code.count, 5)
                        Text(ch).font(T.num(28, .medium))
                            .frame(maxWidth: .infinity).frame(height: 64)
                            .background(RoundedRectangle(cornerRadius: 16, style: .continuous).fill(.white.opacity(ch.isEmpty ? 0.06 : 0.1)))
                            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(wrong ? T.red.opacity(0.8) : active ? T.text.opacity(0.8) : .white.opacity(0.1), lineWidth: active || wrong ? 1.5 : 1))
                    }
                }
                .modifier(Shake(amount: shake))
                .contentShape(Rectangle())
                .onTapGesture { focused = true }
            }
            .padding(.top, 28)

            HStack(spacing: 4) {
                if resendIn > 0 {
                    Text("Resend in").foregroundStyle(T.muted)
                    Text("0:\(String(format: "%02d", resendIn))").font(T.num(15)).foregroundStyle(T.text2)
                } else {
                    Button("Send a new code") { resend() }.foregroundStyle(T.text)
                }
            }
            .font(T.ui(15)).padding(.top, 16)

            Spacer()
            PrimaryButton(title: "Continue", loading: busy, disabled: code.count < 6, action: verify)
            TextLink(title: "Use a different email") { dismiss() }.frame(maxWidth: .infinity)
        }
        .padding(.horizontal, 16)
        .screen()
        .onAppear { focused = true }
        .task {
            while resendIn > 0 {
                try? await Task.sleep(for: .seconds(1))
                resendIn -= 1
            }
        }
    }

    private func verify() {
        guard code.count == 6, !busy else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                _ = try await session.privy.email.loginWithCode(code, sentTo: email)
            } catch {
                tries += 1
                wrong = true
                failure = error.localizedDescription
                Haptics.warning()
                withAnimation(.default) { shake += 1 }
                code = ""
            }
        }
    }

    private func resend() {
        resendIn = 30
        Task { try? await session.privy.email.sendCode(to: email) }
    }
}

struct Shake: GeometryEffect {
    var amount: Double
    var animatableData: Double {
        get { amount }
        set { amount = newValue }
    }
    func effectValue(size: CGSize) -> ProjectionTransform {
        ProjectionTransform(CGAffineTransform(translationX: 8 * sin(amount * .pi * 6), y: 0))
    }
}

// MARK: 1.6 Setting up + name

struct ProfileSetupView: View {
    @Environment(Session.self) private var session
    @State private var name = ""
    @State private var busy = false
    @State private var error: String?
    @State private var shown = false
    @FocusState private var focused: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 12) { LogoMark(size: 34).introLogoSlot(); Text("Tabline").font(T.ui(24, .medium)) }.frame(height: 48)
            VStack(alignment: .leading, spacing: 0) {
                StepRow(title: "Account made", done: true)
                StepRow(title: "Wallet ready", done: session.walletAddress != nil)
                StepRow(title: "Your name", done: false)
            }
            .card()
            .padding(.top, 24)

            Text("What should friends call you?").font(T.ui(30, .medium)).kerning(-1).padding(.top, 28)
            Text("This is the name people see on bills and payments.").font(T.ui(16)).foregroundStyle(T.muted).padding(.top, 8)
            TextField("", text: $name, prompt: Text("James Carter").foregroundStyle(T.muted.opacity(0.6)))
                .font(T.ui(22)).textContentType(.name).focused($focused).submitLabel(.done).onSubmit(save)
                .card()
                .padding(.top, 20)
            ErrorLine(message: error ?? session.lastError).padding(.top, 10)
            Spacer()
            PrimaryButton(title: "Done", loading: busy, disabled: name.trimmingCharacters(in: .whitespaces).isEmpty, action: save)
            TextLink(title: "Sign out") { Task { await session.signOut() } }.frame(maxWidth: .infinity)
        }
        .padding(.horizontal, 16)
        .screen()
        .onAppear { focused = true }
    }

    private func save() {
        let n = name.trimmingCharacters(in: .whitespaces)
        guard !n.isEmpty else { return }
        busy = true
        Task {
            defer { busy = false }
            do {
                if session.walletAddress == nil { await session.finishSignIn() }
                try await session.saveProfile(name: n)
                Haptics.success()
            } catch { self.error = error.localizedDescription }
        }
    }
}
