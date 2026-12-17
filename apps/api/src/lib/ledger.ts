import { netBalances, simplifyDebts } from "@tabline/core";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "../db/index.js";

const { users, groups, groupMembers, expenses, expenseShares, settlements, cardTransactions } = schema;

/** Loads members, live expenses and settlements for many groups at once and computes balances. */
export async function loadLedgers(groupIds: string[]) {
  if (groupIds.length === 0) return new Map<string, Ledger>();

  const [groupRows, memberRows, expenseRows, shareRows, settlementRows] = await Promise.all([
    db.select().from(groups).where(inArray(groups.id, groupIds)),
    db
      .select({
        groupId: groupMembers.groupId,
        role: groupMembers.role,
        joinedAt: groupMembers.joinedAt,
        id: users.id,
        name: users.name,
        walletAddress: users.walletAddress,
        placeholder: users.placeholder,
        avatarUrl: users.avatarUrl,
      })
      .from(groupMembers)
      .innerJoin(users, eq(users.id, groupMembers.userId))
      .where(inArray(groupMembers.groupId, groupIds)),
    db
      .select()
      .from(expenses)
      .where(and(inArray(expenses.groupId, groupIds), isNull(expenses.deletedAt))),
    db
      .select({ expenseId: expenseShares.expenseId, userId: expenseShares.userId, cents: expenseShares.cents, inputValue: expenseShares.inputValue })
      .from(expenseShares)
      .innerJoin(expenses, eq(expenses.id, expenseShares.expenseId))
      .where(and(inArray(expenses.groupId, groupIds), isNull(expenses.deletedAt))),
    db.select().from(settlements).where(inArray(settlements.groupId, groupIds)),
  ]);

  // Expenses that came from someone's card purchase: removing one unlinks it rather than deleting it.
  const fromCard = new Set(
    (await db.select({ expenseId: cardTransactions.expenseId }).from(cardTransactions).where(inArray(cardTransactions.groupId, groupIds)))
      .map((r) => r.expenseId)
      .filter((id): id is string => !!id),
  );

  const sharesByExpense = new Map<string, { userId: string; cents: number; inputValue: number | null }[]>();
  for (const s of shareRows) {
    const list = sharesByExpense.get(s.expenseId) ?? [];
    list.push({ userId: s.userId, cents: s.cents, inputValue: s.inputValue });
    sharesByExpense.set(s.expenseId, list);
  }

  const out = new Map<string, Ledger>();
  for (const g of groupRows) {
    const members = memberRows
      .filter((m) => m.groupId === g.id)
      .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
    const exp = expenseRows
      .filter((e) => e.groupId === g.id)
      .sort((a, b) => b.spentAt.getTime() - a.spentAt.getTime())
      .map((e) => ({
        id: e.id,
        description: e.description,
        category: e.category,
        amountCents: e.amountCents,
        paidBy: e.paidBy,
        splitMode: e.splitMode,
        spentAt: e.spentAt,
        createdBy: e.createdBy,
        fromCard: fromCard.has(e.id),
        createdAt: e.createdAt,
        updatedBy: e.updatedBy,
        updatedAt: e.updatedAt,
        shares: sharesByExpense.get(e.id) ?? [],
      }));
    const setl = settlementRows
      .filter((s) => s.groupId === g.id)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((s) => ({
        id: s.id,
        fromUserId: s.fromUserId,
        toUserId: s.toUserId,
        amountCents: s.amountCents,
        chainId: s.chainId,
        txHash: s.txHash,
        status: s.status,
        createdAt: s.createdAt,
      }));

    const net = netBalances(
      members.map((m) => m.id),
      exp,
      setl.filter((s) => s.status === "confirmed"),
    );
    out.set(g.id, {
      group: { id: g.id, name: g.name, symbol: g.symbol, createdAt: g.createdAt, archivedAt: g.archivedAt },
      members: members.map((m) => ({
        id: m.id,
        name: m.name,
        walletAddress: m.walletAddress,
        avatarUrl: m.avatarUrl,
        placeholder: m.placeholder,
        role: m.role,
        balanceCents: net.get(m.id) ?? 0,
      })),
      expenses: exp,
      settlements: setl,
      plan: simplifyDebts(net),
    });
  }
  return out;
}

export type Ledger = {
  group: { id: string; name: string; symbol: string; createdAt: Date; archivedAt: Date | null };
  members: { id: string; name: string; walletAddress: string | null; avatarUrl: string | null; placeholder: boolean; role: "owner" | "member"; balanceCents: number }[];
  expenses: {
    id: string;
    description: string;
    category: string;
    amountCents: number;
    paidBy: string;
    splitMode: "equal" | "exact" | "percent" | "shares" | "adjust";
    spentAt: Date;
    createdBy: string;
    fromCard: boolean;
    createdAt: Date;
    updatedBy: string | null;
    updatedAt: Date | null;
    shares: { userId: string; cents: number; inputValue: number | null }[];
  }[];
  settlements: {
    id: string;
    fromUserId: string;
    toUserId: string;
    amountCents: number;
    chainId: number;
    txHash: string;
    status: "pending" | "confirmed" | "failed";
    createdAt: Date;
  }[];
  plan: { fromUserId: string; toUserId: string; amountCents: number }[];
};

export async function isMember(groupId: string, userId: string) {
  const [row] = await db
    .select({ userId: groupMembers.userId })
    .from(groupMembers)
    .where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
  return !!row;
}
