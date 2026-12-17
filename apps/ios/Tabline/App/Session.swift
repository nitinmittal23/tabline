import Foundation
import Observation
import PrivySDK

/// Who's signed in, their wallet, and the data every tab shares.
@MainActor @Observable
final class Session {
    enum Phase: Equatable { case launching, signedOut, needsProfile, ready }

    private(set) var phase: Phase = .launching
    private(set) var me: User?
    var walletAddress: String?

    var home: GroupsResponse?
    var activity: [ActivityItem] = []
    var groups: [String: GroupDetail] = [:]
    var people: [SavedPerson] = []
    var balanceCents: Int?
    var lastError: String?

    let privy: Privy
    @ObservationIgnored private var authTask: Task<Void, Never>?

    init() {
        privy = PrivySdk.initialize(config: PrivyConfig(appId: Config.privyAppId, appClientId: Config.privyClientId))
        #if DEBUG
        if Self.isDemo { loadDemo(); return }
        #endif
        authTask = Task { [weak self] in
            guard let self else { return }
            for await state in privy.authStateStream {
                await self.handle(state)
            }
        }
    }

    var api: API {
        API(token: { [privy] in
            guard let user = await privy.getUser() else { throw APIError(message: "Signed out", status: 401) }
            return try await user.getAccessToken()
        })
    }

    private func handle(_ state: AuthState) async {
        switch state {
        case .notReady:
            break
        case .unauthenticated:
            me = nil; home = nil; groups = [:]; activity = []
            phase = .signedOut
        default:
            // Signed in (or signed in offline with a saved session).
            if phase == .launching || phase == .signedOut { await finishSignIn() }
        }
    }

    /// Makes sure there's a wallet and a Tabline profile, then loads Home.
    func finishSignIn() async {
        guard let user = await privy.getUser() else { phase = .signedOut; return }
        do {
            if let w = user.embeddedEthereumWallets.first {
                walletAddress = w.address
            } else {
                walletAddress = try await user.createEthereumWallet(allowAdditional: false).address
            }
        } catch {
            lastError = error.localizedDescription
        }
        await loadMe()
    }

    func loadMe() async {
        struct R: Decodable { let user: User? }
        do {
            let r: R = try await api.get("/me")
            me = r.user
            if let me {
                phase = .ready
                if let w = walletAddress, me.walletAddress?.lowercased() != w.lowercased() {
                    try? await saveProfile(name: me.name)
                }
                await refreshHome()
            } else {
                phase = .needsProfile
            }
        } catch {
            lastError = error.localizedDescription
            if phase == .launching { phase = .needsProfile }
        }
    }

    func saveProfile(name: String, avatarUrl: String?? = nil) async throws {
        struct B: Encodable { let name: String; let walletAddress: String?; let avatarUrl: String??
            func encode(to e: Encoder) throws {
                var c = e.container(keyedBy: K.self)
                try c.encode(name, forKey: .name)
                try c.encodeIfPresent(walletAddress, forKey: .walletAddress)
                if let a = avatarUrl { try c.encode(a, forKey: .avatarUrl) }
            }
            enum K: String, CodingKey { case name, walletAddress, avatarUrl }
        }
        struct R: Decodable { let user: User }
        let r: R = try await api.put("/me", B(name: name, walletAddress: walletAddress, avatarUrl: avatarUrl))
        me = r.user
        if phase != .ready { phase = .ready; await refreshHome() }
    }

    /// Debug sample data only.
    func setDemo(me: User) {
        self.me = me
        phase = .ready
    }

    private var demo: Bool {
        #if DEBUG
        return Self.isDemo
        #else
        return false
        #endif
    }

    func signOut() async {
        await privy.getUser()?.logout()
        phase = .signedOut
    }

    // MARK: Data

    func refreshHome() async {
        if demo { return }
        async let h: GroupsResponse? = try? api.get("/groups")
        async let a: ActivityList? = try? api.get("/activity")
        let (home, act) = await (h, a)
        if let home { self.home = home }
        if let act { activity = act.items }
        if let w = walletAddress { balanceCents = await Chain.usdcBalanceCents(of: w) }
    }

    struct ActivityList: Decodable { let items: [ActivityItem] }

    @discardableResult
    func loadGroup(_ id: String) async throws -> GroupDetail {
        if demo, let g = groups[id] { return g }
        let g: GroupDetail = try await api.get("/groups/\(id)")
        groups[id] = g
        return g
    }

    func refreshBalance() async {
        if demo { return }
        if let w = walletAddress { balanceCents = await Chain.usdcBalanceCents(of: w) }
    }

    func loadPeople() async {
        if demo { return }
        struct R: Decodable { let contacts: [SavedPerson] }
        if let r: R = try? await api.get("/contacts") { people = r.contacts }
    }

    func afterChange(group id: String) async {
        _ = try? await loadGroup(id)
        await refreshHome()
    }
}
