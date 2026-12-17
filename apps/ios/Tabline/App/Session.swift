import Foundation
import Observation
import PrivySDK

/// Who's signed in, their wallet, and the data every tab shares.
@MainActor @Observable
final class Session {
    enum Phase: Equatable { case launching, signedOut, needsProfile, ready, offline }

    private(set) var phase: Phase = .launching
    private(set) var me: User?
    var walletAddress: String?

    var home: GroupsResponse?
    var activity: [ActivityItem] = []
    var groups: [String: GroupDetail] = [:]
    var people: [SavedPerson] = []
    var balanceCents: Int?
    var lastError: String?
    var card: Card?
    var cardLoaded = false
    var purchases: [CardTxn] = []
    /// The newest purchase we haven't shown a banner for yet.
    var freshPurchase: CardTxn?
    @ObservationIgnored private var seenPurchases: Set<String> = []
    @ObservationIgnored private var watching: Task<Void, Never>?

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
            if phase == .launching || phase == .signedOut || phase == .offline { await finishSignIn() }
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
            // Can't reach the server: say so, instead of asking for a name again or hanging.
            if phase == .launching || (error as? APIError)?.status == 0 { phase = .offline }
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

    // MARK: Card

    func loadCard() async {
        if demo { cardLoaded = true; return }

        struct R: Decodable { let card: Card? }
        if let r: R = try? await api.get("/cards/me") { card = r.card }
        cardLoaded = true
        await loadPurchases(announce: false)
    }

    func loadPurchases(announce: Bool = true) async {
        #if DEBUG
        if demo, announce {
            // Sample data: a new coffee shows up so the banner can be seen.
            if !seenPurchases.contains("t1") { seenPurchases.insert("t1"); freshPurchase = purchases.first }
            return
        }
        #endif
        guard card != nil, !demo else { return }
        struct R: Decodable { let transactions: [CardTxn] }
        guard let r: R = try? await api.get("/cards/transactions") else { return }
        let new = r.transactions.filter { !seenPurchases.contains($0.id) }
        seenPurchases.formUnion(r.transactions.map(\.id))
        purchases = r.transactions
        if announce, let latest = new.first {
            freshPurchase = latest
            await refreshHome()
        }
    }

    /// While the app is open, check for new card purchases every few seconds.
    /// (Lock-screen alerts need push notifications, which need the paid Apple account.)
    func watchPurchases() {
        watching?.cancel()
        watching = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .seconds(4))
                await self?.loadPurchases()
            }
        }
    }

    func stopWatching() { watching?.cancel() }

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
