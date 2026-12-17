import SwiftUI

/// Profile photo, or initials on a soft tone picked from the id.
struct Avatar: View {
    let id: String
    let name: String
    var url: String? = nil
    var size: CGFloat = 40
    /// Rounded square (16-ish radius) instead of a circle, as on Add and Balances.
    var squircle = false

    private static let tones: [(UInt32, UInt32)] = [
        (0x3A3A40, 0x55555C), (0x2E3B36, 0x46604F), (0x3B3230, 0x5E4A44), (0x30343F, 0x4A5268), (0x3A3340, 0x5A4C66), (0x3B3A2E, 0x5E5B42),
    ]

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: squircle ? size * 0.32 : size / 2, style: .continuous)
        Group {
            if let img = Self.image(from: url) {
                Image(uiImage: img).resizable().scaledToFill()
            } else {
                // Stable across launches (hashValue isn't).
                let t = Self.tones[id.unicodeScalars.reduce(0) { $0 &+ Int($1.value) } % Self.tones.count]
                ZStack {
                    LinearGradient(colors: [Color(hex: t.1), Color(hex: t.0)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Text(initials).font(.system(size: size * 0.36, weight: .semibold)).foregroundStyle(T.text)
                }
            }
        }
        .frame(width: size, height: size)
        .clipShape(shape)
        .accessibilityLabel(name)
    }

    private var initials: String {
        let parts = name.split(separator: " ").prefix(2)
        return parts.map { String($0.prefix(1)) }.joined().uppercased()
    }

    private static var cache: [String: UIImage] = [:]
    static func image(from url: String?) -> UIImage? {
        guard let url, url.hasPrefix("data:image"), let comma = url.firstIndex(of: ",") else { return nil }
        if let hit = cache[url] { return hit }
        guard let data = Data(base64Encoded: String(url[url.index(after: comma)...])), let img = UIImage(data: data) else { return nil }
        cache[url] = img
        return img
    }
}

/// Overlapping faces.
struct AvatarStack: View {
    let people: [Person]
    var size: CGFloat = 26
    var body: some View {
        HStack(spacing: -size * 0.3) {
            ForEach(people.prefix(4)) { p in
                Avatar(id: p.id, name: p.name, url: p.avatarUrl, size: size)
                    .overlay(Circle().stroke(Color(hex: 0x101011), lineWidth: 2))
            }
        }
    }
}
