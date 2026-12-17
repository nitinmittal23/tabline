import Foundation

struct APIError: LocalizedError {
    let message: String
    let status: Int
    var errorDescription: String? { message }
}

/// Talks to the Tabline server. Every request carries the Privy access token.
struct API: @unchecked Sendable {
    let token: () async throws -> String

    static let decoder: JSONDecoder = {
        let d = JSONDecoder()
        let withFrac = ISO8601DateFormatter()
        withFrac.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        let plain = ISO8601DateFormatter()
        d.dateDecodingStrategy = .custom { dec in
            let s = try dec.singleValueContainer().decode(String.self)
            if let date = withFrac.date(from: s) ?? plain.date(from: s) { return date }
            throw DecodingError.dataCorrupted(.init(codingPath: dec.codingPath, debugDescription: "Bad date \(s)"))
        }
        return d
    }()

    func get<T: Decodable>(_ path: String, as: T.Type = T.self) async throws -> T {
        try await send(path, method: "GET", body: Optional<Int>.none)
    }

    @discardableResult
    func send<T: Decodable, B: Encodable>(_ path: String, method: String, body: B?) async throws -> T {
        var req = URLRequest(url: Config.apiURL.appending(path: path))
        req.httpMethod = method
        req.timeoutInterval = 12
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue("Bearer \(try await token())", forHTTPHeaderField: "authorization")
        if let body { req.httpBody = try JSONEncoder().encode(body) }
        let (data, res): (Data, URLResponse)
        do {
            (data, res) = try await URLSession.shared.data(for: req)
        } catch {
            // One quiet retry covers a server restart or a network blip.
            try? await Task.sleep(for: .seconds(1.5))
            do { (data, res) = try await URLSession.shared.data(for: req) } catch {
                throw APIError(message: "Can't reach Tabline right now. Check your connection and try again.", status: 0)
            }
        }
        let status = (res as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let msg = (try? JSONSerialization.jsonObject(with: data) as? [String: Any])?["error"] as? String
            throw APIError(message: msg ?? "Something went wrong (\(status))", status: status)
        }
        if T.self == Empty.self { return Empty() as! T }
        return try Self.decoder.decode(T.self, from: data)
    }

    func post<T: Decodable, B: Encodable>(_ path: String, _ body: B) async throws -> T { try await send(path, method: "POST", body: body) }
    func put<T: Decodable, B: Encodable>(_ path: String, _ body: B) async throws -> T { try await send(path, method: "PUT", body: body) }
    func patch<T: Decodable, B: Encodable>(_ path: String, _ body: B) async throws -> T { try await send(path, method: "PATCH", body: body) }
    func delete(_ path: String) async throws { let _: Empty = try await send(path, method: "DELETE", body: Optional<Int>.none) }
}

struct Empty: Codable {}
