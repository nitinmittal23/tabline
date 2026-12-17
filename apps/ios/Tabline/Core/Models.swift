import Foundation

struct User: Codable, Identifiable, Hashable {
    let id: String
    var name: String
    var email: String?
    var walletAddress: String?
    var avatarUrl: String?
}

struct Person: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let avatarUrl: String?
}

struct GroupSummary: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let symbol: String?
    let members: [Person]
    let myBalanceCents: Int
    let lastActivityAt: Date
}

struct Friend: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let avatarUrl: String?
    var placeholder: Bool? = nil
    let netCents: Int
    let groupCount: Int
}

struct Totals: Codable, Hashable {
    let owedToMeCents: Int
    let iOweCents: Int
    let netCents: Int
}

struct GroupsResponse: Codable {
    let groups: [GroupSummary]
    var archived: [GroupSummary]? = nil
    let friends: [Friend]
    let totals: Totals
}

enum SplitMode: String, Codable, CaseIterable {
    case equal, exact, percent, shares, adjust
}

struct Member: Codable, Identifiable, Hashable {
    let id: String
    let name: String
    let walletAddress: String?
    let avatarUrl: String?
    let role: String
    let balanceCents: Int
    /// Added by email and hasn't joined Tabline yet.
    var placeholder: Bool? = nil
    var person: Person { Person(id: id, name: name, avatarUrl: avatarUrl) }
}

struct Share: Codable, Hashable {
    let userId: String
    let cents: Int
    let inputValue: Int?
}

struct Expense: Codable, Identifiable, Hashable {
    let id: String
    let description: String
    let category: String
    let amountCents: Int
    let paidBy: String
    let splitMode: SplitMode
    let spentAt: Date
    let createdBy: String
    /// Made from a card purchase: removing it unlinks the purchase instead of deleting anything.
    var fromCard: Bool? = nil
    let createdAt: Date
    let updatedBy: String?
    let updatedAt: Date?
    let shares: [Share]
}

struct Settlement: Codable, Identifiable, Hashable {
    let id: String
    let fromUserId: String
    let toUserId: String
    let amountCents: Int
    let txHash: String
    let status: String
    let createdAt: Date
}

struct PlanItem: Codable, Hashable {
    let fromUserId: String
    let toUserId: String
    let amountCents: Int
}

struct GroupInfo: Codable, Hashable {
    let id: String
    let name: String
    let symbol: String?
    let createdAt: Date
    var archivedAt: Date? = nil
}

struct GroupDetail: Codable, Hashable {
    let group: GroupInfo
    let members: [Member]
    let expenses: [Expense]
    let settlements: [Settlement]
    let plan: [PlanItem]
    let chainId: Int

    func member(_ id: String) -> Member? { members.first { $0.id == id } }
}

struct ActivityItem: Codable, Identifiable, Hashable {
    struct GroupRef: Codable, Hashable { let id: String; let name: String }
    struct Who: Codable, Hashable { let id: String; let name: String }
    let kind: String
    let id: String
    let at: Date
    /// Missing for a card purchase that hasn't gone into a group.
    let group: GroupRef?
    let description: String?
    let category: String?
    let amountCents: Int
    let paidBy: Who?
    let myShareCents: Int?
    let myEffectCents: Int?
    let from: Who?
    let to: Who?
    let status: String?
    let expenseId: String?
    let dismissed: Bool?
    var txHash: String? = nil
}

struct SavedPerson: Codable, Hashable, Identifiable {
    struct OnTabline: Codable, Hashable { let id: String; let name: String; let avatarUrl: String?; var placeholder: Bool? = nil }
    let email: String
    let name: String
    let favorite: Bool
    let user: OnTabline?
    var id: String { email }
}

struct NewExpense: Codable {
    struct Split: Codable { let userId: String; let value: Int? }
    let description: String
    let category: String
    let amountCents: Int
    let paidBy: String
    let splitMode: SplitMode
    let splits: [Split]
}

struct Card: Codable, Hashable {
    let id: String
    let provider: String
    let last4: String
    let expMonth: Int
    let expYear: Int
    let status: String
    var frozen: Bool { status == "frozen" }
    var isSandbox: Bool { provider == "demo" }
}

struct CardTxn: Codable, Identifiable, Hashable {
    let id: String
    let amountCents: Int
    let merchant: String
    let category: String
    let status: String
    let expenseId: String?
    let groupId: String?
    let dismissedAt: Date?
    let createdAt: Date
    /// Posted, not split yet, and not marked as just for me.
    var needsSplit: Bool { status == "posted" && expenseId == nil && dismissedAt == nil }
}
