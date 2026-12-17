#if DEBUG
import Foundation

/// Debug-only sample data, so screens can be checked without signing in.
/// Launch with the argument `-demo` to use it. Nothing here talks to the server.
extension Session {
    static var isDemo: Bool { ProcessInfo.processInfo.arguments.contains("-demo") }

    func loadDemo() {
        let me = User(id: "me", name: "James Carter", email: "james@example.com", walletAddress: "0x1234567890abcdef1234567890abcdef12345678", avatarUrl: nil)
        let leo = Member(id: "leo", name: "Leo Park", walletAddress: nil, avatarUrl: nil, role: "member", balanceCents: 4775)
        let kabir = Member(id: "kabir", name: "Kabir Rao", walletAddress: nil, avatarUrl: nil, role: "member", balanceCents: -3247)
        let tanvi = Member(id: "tanvi", name: "Tanvi Shah", walletAddress: nil, avatarUrl: nil, role: "member", balanceCents: -2140)
        let meM = Member(id: "me", name: me.name, walletAddress: me.walletAddress, avatarUrl: nil, role: "owner", balanceCents: 5387)
        let now = Date()
        let dinner = Expense(id: "e1", description: "Dinner at Thalassa", category: "food", amountCents: 12865, paidBy: "me", splitMode: .equal, spentAt: now, createdBy: "me", createdAt: now, updatedBy: nil, updatedAt: nil,
                             shares: [Share(userId: "me", cents: 4289, inputValue: nil), Share(userId: "kabir", cents: 4288, inputValue: nil), Share(userId: "tanvi", cents: 4288, inputValue: nil)])
        let goa = GroupDetail(group: GroupInfo(id: "goa", name: "Goa trip", symbol: "Trip", createdAt: now), members: [meM, kabir, tanvi], expenses: [dinner],
                              settlements: [], plan: [PlanItem(fromUserId: "kabir", toUserId: "me", amountCents: 3247), PlanItem(fromUserId: "tanvi", toUserId: "me", amountCents: 2140)], chainId: 84532)
        let ski = GroupDetail(group: GroupInfo(id: "ski", name: "Ski weekend", symbol: "Trip", createdAt: now), members: [Member(id: "me", name: me.name, walletAddress: nil, avatarUrl: nil, role: "member", balanceCents: -4775), leo], expenses: [
            Expense(id: "e2", description: "Lift passes", category: "fun", amountCents: 9550, paidBy: "leo", splitMode: .equal, spentAt: now.addingTimeInterval(-3 * 86400), createdBy: "leo", createdAt: now, updatedBy: nil, updatedAt: nil,
                    shares: [Share(userId: "me", cents: 4775, inputValue: nil), Share(userId: "leo", cents: 4775, inputValue: nil)]),
        ], settlements: [], plan: [PlanItem(fromUserId: "me", toUserId: "leo", amountCents: 4775)], chainId: 84532)
        self.setDemo(me: me)
        groups = ["goa": goa, "ski": ski]
        home = GroupsResponse(
            groups: [
                GroupSummary(id: "goa", name: "Goa trip", symbol: "Trip", members: goa.members.map(\.person), myBalanceCents: 5387, lastActivityAt: now),
                GroupSummary(id: "ski", name: "Ski weekend", symbol: "Trip", members: ski.members.map(\.person), myBalanceCents: -4775, lastActivityAt: now),
            ],
            friends: [
                Friend(id: "leo", name: "Leo Park", avatarUrl: nil, netCents: -4775, groupCount: 1),
                Friend(id: "kabir", name: "Kabir Rao", avatarUrl: nil, netCents: 3247, groupCount: 1),
                Friend(id: "tanvi", name: "Tanvi Shah", avatarUrl: nil, netCents: 2140, groupCount: 1),
            ],
            totals: Totals(owedToMeCents: 5387, iOweCents: 4775, netCents: 612)
        )
        activity = [
            ActivityItem(kind: "expense", id: "e1", at: now, group: .init(id: "goa", name: "Goa trip"), description: "Dinner at Thalassa", category: "food", amountCents: 12865, paidBy: .init(id: "me", name: me.name), myShareCents: 4289, myEffectCents: 8576, from: nil, to: nil, status: nil, expenseId: nil, dismissed: nil),
            ActivityItem(kind: "payment", id: "p1", at: now.addingTimeInterval(-86400), group: .init(id: "goa", name: "Goa trip"), description: nil, category: nil, amountCents: 2573, paidBy: nil, myShareCents: nil, myEffectCents: nil, from: .init(id: "meera", name: "Meera"), to: .init(id: "me", name: me.name), status: "confirmed", expenseId: nil, dismissed: nil),
            ActivityItem(kind: "expense", id: "e2", at: now.addingTimeInterval(-3 * 86400), group: .init(id: "ski", name: "Ski weekend"), description: "Lift passes", category: "fun", amountCents: 9550, paidBy: .init(id: "leo", name: "Leo Park"), myShareCents: 4775, myEffectCents: -4775, from: nil, to: nil, status: nil, expenseId: nil, dismissed: nil),
        ]
        balanceCents = 11240
        card = Card(id: "card", provider: "demo", last4: "4289", expMonth: 12, expYear: 2029, status: "active")
        purchases = [
            CardTxn(id: "t1", amountCents: 1240, merchant: "Blue Bottle Coffee", category: "food", status: "posted", expenseId: nil, groupId: nil, dismissedAt: nil, createdAt: now.addingTimeInterval(-600)),
            CardTxn(id: "t2", amountCents: 6450, merchant: "Whole Foods Market", category: "groceries", status: "posted", expenseId: "e1", groupId: "goa", dismissedAt: nil, createdAt: now.addingTimeInterval(-86400)),
        ]
        walletAddress = me.walletAddress
    }
}
#endif
