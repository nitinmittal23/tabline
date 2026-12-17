import Foundation

enum Config {
    private static func value(_ key: String) -> String {
        (Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "").trimmingCharacters(in: .whitespaces)
    }
    static let apiURL = URL(string: value("TablineApiUrl"))!
    static let privyAppId = value("TablinePrivyAppId")
    static let privyClientId = value("TablinePrivyClientId")
    static let isMainnet = value("TablineChain") == "base"
    static let rpcURL = URL(string: isMainnet ? "https://mainnet.base.org" : "https://sepolia.base.org")!
    static let usdc = isMainnet ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" : "0x036CbD53842c5426634e7929541eC2318f3dCF7e"
    static let explorer = isMainnet ? "https://basescan.org" : "https://sepolia.basescan.org"
    static let urlScheme = "tabline"
    /// The Tabline card is built but parked for now. Flip this to bring back the card screens,
    /// purchase alerts, Inbox purchases and card items in activity.
    static let cardsEnabled = false
}

/// Reads the USDC balance straight from the chain, so it's always the real number.
enum Chain {
    static func usdcBalanceCents(of address: String) async -> Int? {
        let owner = address.lowercased().replacingOccurrences(of: "0x", with: "")
        let data = "0x70a08231" + String(repeating: "0", count: 64 - owner.count) + owner
        let body: [String: Any] = [
            "jsonrpc": "2.0", "id": 1, "method": "eth_call",
            "params": [["to": Config.usdc, "data": data], "latest"],
        ]
        var req = URLRequest(url: Config.rpcURL)
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        guard let (d, _) = try? await URLSession.shared.data(for: req),
              let json = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let hex = json["result"] as? String else { return nil }
        // USDC has 6 decimals; cents are 2, so drop 4 digits.
        let units = UInt64(hex.replacingOccurrences(of: "0x", with: "").suffix(16), radix: 16) ?? 0
        return Int(units / 10_000)
    }
}
