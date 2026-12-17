import type { Cents } from "./money";
import type { Share } from "./splits";

export interface LedgerExpense {
  paidBy: string;
  amountCents: Cents;
  shares: Share[];
}

export interface LedgerSettlement {
  fromUserId: string;
  toUserId: string;
  amountCents: Cents;
}

export interface Transfer {
  fromUserId: string;
  toUserId: string;
  amountCents: Cents;
}

/** Net position per user: positive = the group owes them, negative = they owe the group. */
export function netBalances(
  memberIds: string[],
  expenses: LedgerExpense[],
  settlements: LedgerSettlement[] = [],
): Map<string, Cents> {
  const net = new Map<string, Cents>(memberIds.map((id) => [id, 0]));
  const add = (id: string, delta: Cents) => net.set(id, (net.get(id) ?? 0) + delta);
  for (const e of expenses) {
    add(e.paidBy, e.amountCents);
    for (const s of e.shares) add(s.userId, -s.cents);
  }
  for (const s of settlements) {
    add(s.fromUserId, s.amountCents);
    add(s.toUserId, -s.amountCents);
  }
  return net;
}

/**
 * Turns net balances into as few transfers as practical (at most n-1): repeatedly pay the
 * largest creditor from the largest debtor. Deterministic for equal amounts (sorted by id).
 */
export function simplifyDebts(net: Map<string, Cents>): Transfer[] {
  const creditors: { id: string; amt: Cents }[] = [];
  const debtors: { id: string; amt: Cents }[] = [];
  for (const [id, amt] of net) {
    if (amt > 0) creditors.push({ id, amt });
    else if (amt < 0) debtors.push({ id, amt: -amt });
  }
  const sortDesc = (a: { id: string; amt: Cents }, b: { id: string; amt: Cents }) =>
    b.amt - a.amt || a.id.localeCompare(b.id);
  const transfers: Transfer[] = [];
  while (creditors.length && debtors.length) {
    creditors.sort(sortDesc);
    debtors.sort(sortDesc);
    const c = creditors[0]!;
    const d = debtors[0]!;
    const amt = Math.min(c.amt, d.amt);
    transfers.push({ fromUserId: d.id, toUserId: c.id, amountCents: amt });
    c.amt -= amt;
    d.amt -= amt;
    if (c.amt === 0) creditors.shift();
    if (d.amt === 0) debtors.shift();
  }
  return transfers;
}
