import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { db, schema } from "../db/index.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { loadLedgers } from "../lib/ledger.js";

const { groupMembers, cardTransactions, groups, walletTransfers } = schema;

/** Recent expenses and payments across every group I'm in, newest first. */
export const activityRoutes = new Hono<{ Variables: AuthVars }>().use(requireAuth).get("/", async (c) => {
  const me = mustUser(c.get("user"));
  const mine = await db.select({ groupId: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, me.id));
  const ledgers = await loadLedgers(mine.map((m) => m.groupId));
  const items: ({ at: Date } & Record<string, unknown>)[] = [];
  for (const l of ledgers.values()) {
    const name = new Map(l.members.map((m) => [m.id, m.name]));
    const group = { id: l.group.id, name: l.group.name, symbol: l.group.symbol };
    for (const e of l.expenses) {
      const myShare = e.shares.find((s) => s.userId === me.id)?.cents ?? 0;
      const myEffect = (e.paidBy === me.id ? e.amountCents : 0) - myShare;
      items.push({
        kind: "expense" as const,
        id: e.id,
        at: e.spentAt,
        group,
        description: e.description,
        category: e.category,
        amountCents: e.amountCents,
        paidBy: { id: e.paidBy, name: name.get(e.paidBy) ?? "Someone" },
        myShareCents: myShare,
        myEffectCents: myEffect,
      });
    }
    for (const s of l.settlements) {
      if (s.status === "failed") continue;
      items.push({
        kind: "payment" as const,
        id: s.id,
        at: s.createdAt,
        group,
        amountCents: s.amountCents,
        from: { id: s.fromUserId, name: name.get(s.fromUserId) ?? "Someone" },
        to: { id: s.toUserId, name: name.get(s.toUserId) ?? "Someone" },
        status: s.status,
      });
    }
  }
  // My card purchases count as activity too, split or not.
  const card = await db
    .select({ t: cardTransactions, groupName: groups.name })
    .from(cardTransactions)
    .leftJoin(groups, eq(groups.id, cardTransactions.groupId))
    .where(eq(cardTransactions.userId, me.id));
  for (const { t, groupName } of card) {
    items.push({
      kind: "card" as const,
      id: t.id,
      at: t.createdAt,
      group: t.groupId ? { id: t.groupId, name: groupName ?? "a group", symbol: "" } : null,
      description: t.merchant,
      category: t.category,
      amountCents: t.amountCents,
      status: t.status,
      expenseId: t.expenseId,
      dismissed: !!t.dismissedAt,
    });
  }
  // Money I sent out of Tabline to other addresses.
  for (const t of await db.select().from(walletTransfers).where(eq(walletTransfers.userId, me.id))) {
    items.push({
      kind: "transfer" as const,
      id: t.id,
      at: t.createdAt,
      group: null,
      description: `Sent to ${t.toAddress.slice(0, 6)}…${t.toAddress.slice(-4)}`,
      amountCents: t.amountCents,
      status: "confirmed",
      txHash: t.txHash,
    });
  }
  items.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  return c.json({ items: items.slice(0, 200) });
});
