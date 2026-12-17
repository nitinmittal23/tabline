import Foundation

/// Same maths as packages/core on the server, so the preview always matches what gets saved.
enum Splits {
    struct SplitError: Error { let message: String }

    static func compute(total: Int, mode: SplitMode, inputs: [(id: String, value: Int?)]) throws -> [String: Int] {
        guard total > 0 else { throw SplitError(message: "Add an amount") }
        guard !inputs.isEmpty else { throw SplitError(message: "Pick at least one person") }
        switch mode {
        case .equal:
            return byWeights(total, inputs.map { ($0.id, 1) })
        case .shares:
            let w = inputs.map { ($0.id, max(0, $0.value ?? 0)) }
            guard w.contains(where: { $0.1 > 0 }) else { throw SplitError(message: "At least one share must be above zero") }
            return byWeights(total, w).filter { $0.value > 0 }
        case .percent:
            let w = inputs.map { ($0.id, max(0, $0.value ?? 0)) }
            let sum = w.reduce(0) { $0 + $1.1 }
            guard sum == 10_000 else { throw SplitError(message: "Percentages add up to \(Double(sum) / 100)%, not 100%") }
            return byWeights(total, w).filter { $0.value > 0 }
        case .adjust:
            let adj = inputs.map { $0.value ?? 0 }
            let rest = total - adj.reduce(0, +)
            guard rest >= 0 else { throw SplitError(message: "Adjustments add up to more than \(Money.format(total))") }
            let base = byWeights(rest, inputs.map { ($0.id, 1) })
            var out: [String: Int] = [:]
            for (i, inp) in inputs.enumerated() { out[inp.id] = (base[inp.id] ?? 0) + adj[i] }
            guard out.values.allSatisfy({ $0 >= 0 }) else { throw SplitError(message: "An adjustment would make someone's share negative") }
            return out.filter { $0.value > 0 }
        case .exact:
            let sum = inputs.reduce(0) { $0 + max(0, $1.value ?? 0) }
            guard sum == total else {
                let gap = total - sum
                throw SplitError(message: gap > 0 ? "\(Money.format(gap)) still to assign" : "\(Money.format(-gap)) too much assigned")
            }
            return Dictionary(uniqueKeysWithValues: inputs.map { ($0.id, $0.value ?? 0) }).filter { $0.value > 0 }
        }
    }

    /// Largest-remainder split: shares differ by at most a cent and always add up.
    static func byWeights(_ total: Int, _ weights: [(String, Int)]) -> [String: Int] {
        let sum = weights.reduce(0) { $0 + $1.1 }
        guard sum > 0 else { return [:] }
        var rows = weights.enumerated().map { i, w -> (i: Int, id: String, floor: Int, rem: Double, w: Int) in
            let exact = Double(total) * Double(w.1) / Double(sum)
            return (i, w.0, Int(exact.rounded(.down)), exact - exact.rounded(.down), w.1)
        }
        var left = total - rows.reduce(0) { $0 + $1.floor }
        for idx in rows.indices.sorted(by: { rows[$0].rem != rows[$1].rem ? rows[$0].rem > rows[$1].rem : rows[$0].i < rows[$1].i }) {
            if left <= 0 { break }
            if rows[idx].w == 0 { continue }
            rows[idx].floor += 1
            left -= 1
        }
        return Dictionary(uniqueKeysWithValues: rows.map { ($0.id, $0.floor) })
    }
}
