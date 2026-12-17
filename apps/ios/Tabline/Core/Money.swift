import Foundation

enum Money {
    /// 12865 → "$128.65", -500 → "-$5.00".
    static func format(_ cents: Int, sign: Bool = false) -> String {
        let a = abs(cents)
        let dollars = a / 100
        let f = NumberFormatter()
        f.numberStyle = .decimal
        let whole = f.string(from: NSNumber(value: dollars)) ?? "\(dollars)"
        let body = "$\(whole).\(String(format: "%02d", a % 100))"
        if cents < 0 { return "-" + body }
        return sign && cents > 0 ? "+" + body : body
    }

    /// "$6" and ".12", for the big two-tone numbers.
    static func parts(_ cents: Int) -> (String, String) {
        let s = format(abs(cents))
        guard let dot = s.lastIndex(of: ".") else { return (s, "") }
        return (String(s[..<dot]), String(s[dot...]))
    }

    /// "12.5" → 1250. Nil if it isn't a valid amount.
    static func parse(_ text: String) -> Int? {
        let t = text.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: "")
        guard !t.isEmpty, t.range(of: #"^\d*(\.\d{0,2})?$"#, options: .regularExpression) != nil else { return nil }
        let parts = t.split(separator: ".", omittingEmptySubsequences: false)
        let whole = Int(parts[0].isEmpty ? "0" : String(parts[0])) ?? 0
        var frac = parts.count > 1 ? String(parts[1]) : ""
        while frac.count < 2 { frac += "0" }
        return whole * 100 + (Int(frac) ?? 0)
    }

    /// 1250 → "12.5", 1200 → "12": how someone would type it.
    static func typed(_ cents: Int) -> String {
        let a = abs(cents)
        if a % 100 == 0 { return "\(a / 100)" }
        if a % 10 == 0 { return "\(a / 100).\((a % 100) / 10)" }
        return "\(a / 100).\(String(format: "%02d", a % 100))"
    }
}

extension Date {
    var relativeDay: String {
        let cal = Calendar.current
        if cal.isDateInToday(self) { return "today" }
        if cal.isDateInYesterday(self) { return "yesterday" }
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: self), to: cal.startOfDay(for: .now)).day ?? 0
        if days < 7 { return formatted(.dateTime.weekday(.wide)) }
        return formatted(.dateTime.day().month(.abbreviated))
    }
}
