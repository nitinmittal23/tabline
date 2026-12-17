import { computeShares, SplitError } from "@tabline/core";
import { and, eq, inArray, isNull, ne, sql } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { randomBytes } from "node:crypto";
import type { Hash } from "viem";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { env } from "../env.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { chain, verifyUsdcTransfer } from "../lib/chain.js";
import { isMember, loadLedgers } from "../lib/ledger.js";
import { zValidator } from "../lib/validate.js";
import { placeholdersByName, usersForPeople } from "./contacts.js";
import { sendSponsoredUsdc } from "../lib/privy.js";

const { groups, groupMembers, invites, expenses, expenseShares, settlements, users, contacts } = schema;

const INVITE_TTL_DAYS = 14;

const NewGroup = z.object({
  name: z.string().trim().min(1).max(40),
  symbol: z.string().max(60).optional(),
  /** Emails from my saved people. Anyone not on Tabline yet joins as a placeholder they take over later. */
  memberEmails: z.array(z.string().trim().toLowerCase().email()).max(100).optional(),
  /** People I already share a group with, by id. */
  memberUserIds: z.array(z.string().uuid()).max(100).optional(),
  /** People with no email, added by name. */
  memberNames: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
});

const GroupPatch = z
  .object({ name: z.string().trim().min(1).max(40).optional(), symbol: z.string().max(60).optional() })
  .refine((b) => b.name !== undefined || b.symbol !== undefined, "Nothing to change");

const AddMembers = z
  .object({
    emails: z.array(z.string().trim().toLowerCase().email()).max(100).default([]),
    names: z.array(z.string().trim().min(1).max(40)).max(50).optional(),
  })
  .refine((b) => b.emails.length + (b.names?.length ?? 0) > 0, "Add someone");

const NewExpense = z.object({
  description: z.string().trim().min(1).max(80),
  category: z.string().max(30).default("general"),
  amountCents: z.number().int().positive().max(100_000_000),
  paidBy: z.string().uuid(),
  splitMode: z.enum(["equal", "exact", "percent", "shares", "adjust"]),
  // Adjustments can be negative; computeShares checks every mode's values.
  splits: z.array(z.object({ userId: z.string().uuid(), value: z.number().int().optional() })).min(1),
  spentAt: z.coerce.date().optional(),
});

const NewSettlement = z.object({
  toUserId: z.string().uuid(),
  amountCents: z.number().int().positive(),
  txHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
});

async function requireMember(groupId: string, userId: string) {
  if (!z.string().uuid().safeParse(groupId).success || !(await isMember(groupId, userId))) {
    throw new HTTPException(404, { message: "Group not found" });
  }
}

async function groupMemberIds(groupId: string) {
  return new Set(
    (await db.select({ userId: groupMembers.userId }).from(groupMembers).where(eq(groupMembers.groupId, groupId))).map((m) => m.userId),
  );
}

/** Checks the payer and everyone in the split are in the group, then works out each share. */
async function checkedShares(groupId: string, body: z.infer<typeof NewExpense>, memberIds?: Set<string>) {
  const ids = memberIds ?? (await groupMemberIds(groupId));
  if (!ids.has(body.paidBy)) throw new HTTPException(400, { message: "Payer is not in this group" });
  if (body.splits.some((s) => !ids.has(s.userId))) throw new HTTPException(400, { message: "Everyone in the split must be in this group" });
  try {
    return computeShares(body.amountCents, body.splitMode, body.splits);
  } catch (e) {
    if (e instanceof SplitError) throw new HTTPException(400, { message: e.message });
    throw e;
  }
}

function shareRows(expenseId: string, body: z.infer<typeof NewExpense>, shares: { userId: string; cents: number }[]) {
  const inputByUser = new Map(body.splits.map((s) => [s.userId, s.value ?? null]));
  return shares.map((s) => ({ expenseId, userId: s.userId, cents: s.cents, inputValue: inputByUser.get(s.userId) ?? null }));
}

export const groupRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)

  /** Home: every group I'm in, with my balance in each. */
  .get("/", async (c) => {
    const me = mustUser(c.get("user"));
    const mine = await db.select({ groupId: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, me.id));
    const all = await loadLedgers(mine.map((m) => m.groupId));
    // Archived groups are listed separately and left out of balances and friends.
    const summary = (l: typeof all extends Map<string, infer L> ? L : never) => ({
      ...l.group,
      members: l.members.map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl })),
      myBalanceCents: l.members.find((m) => m.id === me.id)?.balanceCents ?? 0,
      lastActivityAt: l.expenses[0]?.spentAt ?? l.group.createdAt,
    });
    const archived = [...all.values()].filter((l) => l.group.archivedAt).map(summary);
    const ledgers = new Map([...all].filter(([, l]) => !l.group.archivedAt));
    const list = [...ledgers.values()]
      .map((l) => ({
        ...l.group,
        members: l.members.map((m) => ({ id: m.id, name: m.name, avatarUrl: m.avatarUrl })),
        myBalanceCents: l.members.find((m) => m.id === me.id)?.balanceCents ?? 0,
        lastActivityAt: l.expenses[0]?.spentAt ?? l.group.createdAt,
      }))
      .sort((a, b) => b.lastActivityAt.getTime() - a.lastActivityAt.getTime());
    const owedToMe = list.reduce((a, g) => a + Math.max(0, g.myBalanceCents), 0);
    const iOwe = list.reduce((a, g) => a + Math.max(0, -g.myBalanceCents), 0);

    // Per-friend totals from each group's simplified plan: what I actually pay or get from them.
    const friends = new Map<string, { id: string; name: string; avatarUrl: string | null; placeholder: boolean; netCents: number; groupCount: number }>();
    for (const l of ledgers.values()) {
      for (const m of l.members) {
        if (m.id === me.id) continue;
        const f = friends.get(m.id) ?? { id: m.id, name: m.name, avatarUrl: m.avatarUrl, placeholder: m.placeholder, netCents: 0, groupCount: 0 };
        f.groupCount += 1;
        friends.set(m.id, f);
      }
      for (const p of l.plan) {
        if (p.toUserId === me.id) friends.get(p.fromUserId)!.netCents += p.amountCents;
        if (p.fromUserId === me.id) friends.get(p.toUserId)!.netCents -= p.amountCents;
      }
    }
    const friendList = [...friends.values()].sort(
      (a, b) => Math.abs(b.netCents) - Math.abs(a.netCents) || b.groupCount - a.groupCount || a.name.localeCompare(b.name),
    );
    return c.json({
      groups: list,
      archived,
      friends: friendList,
      totals: { owedToMeCents: owedToMe, iOweCents: iOwe, netCents: owedToMe - iOwe },
    });
  })

  .post("/", zValidator(NewGroup), async (c) => {
    const me = mustUser(c.get("user"));
    const body = c.req.valid("json");
    // Only people I've saved can be added directly, so a group can't be used to pull in strangers.
    const wanted = [...new Set(body.memberEmails ?? [])].filter((e) => e !== me.email?.toLowerCase());
    const saved = wanted.length
      ? new Set(
          (await db.select({ email: contacts.email }).from(contacts).where(and(eq(contacts.ownerId, me.id), inArray(contacts.email, wanted)))).map(
            (r) => r.email,
          ),
        )
      : new Set<string>();
    const names = new Map(
      (await db.select({ email: contacts.email, name: contacts.name }).from(contacts).where(eq(contacts.ownerId, me.id))).map((r) => [r.email, r.name]),
    );
    const byEmail = await usersForPeople(wanted.filter((e) => saved.has(e)).map((email) => ({ email, name: names.get(email) })));
    // Ids are only accepted for people I already share a group with.
    const askedIds = [...new Set(body.memberUserIds ?? [])].filter((u) => u !== me.id);
    let knownIds: string[] = [];
    if (askedIds.length) {
      const mine = (await db.select({ g: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, me.id))).map((r) => r.g);
      knownIds = mine.length
        ? [...new Set((await db.select({ u: groupMembers.userId }).from(groupMembers).where(and(inArray(groupMembers.groupId, mine), inArray(groupMembers.userId, askedIds)))).map((r) => r.u))]
        : [];
    }
    const named = await placeholdersByName(body.memberNames ?? []);
    const memberIds = [...new Set([...[...byEmail.values()].map((u) => u.id), ...knownIds, ...named.map((n) => n.id)])].filter((u) => u !== me.id);
    const group = await db.transaction(async (tx) => {
      const [g] = await tx.insert(groups).values({ name: body.name, symbol: body.symbol, createdBy: me.id }).returning();
      await tx.insert(groupMembers).values([
        { groupId: g!.id, userId: me.id, role: "owner" as const },
        ...memberIds.map((userId) => ({ groupId: g!.id, userId })),
      ]).onConflictDoNothing();
      return g!;
    });
    return c.json(
      { group, added: [...byEmail.keys()], needInvite: [], members: [...byEmail].map(([email, u]) => ({ email, id: u.id })), named },
      201,
    );
  })

  .get("/:id", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const ledger = (await loadLedgers([id])).get(id)!;
    return c.json({ ...ledger, chainId: chain.id });
  })

  /** Leave a group. Only allowed when you're settled up there. */
  .delete("/:id/members/me", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const ledger = (await loadLedgers([id])).get(id)!;
    if ((ledger.members.find((m) => m.id === me.id)?.balanceCents ?? 0) !== 0) {
      throw new HTTPException(409, { message: "Settle up before leaving this group" });
    }
    await db.delete(groupMembers).where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, me.id)));
    return c.json({ ok: true });
  })

  /** Rename or change the icon. Any member can, like on a shared note. */
  .patch("/:id", zValidator(GroupPatch), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const body = c.req.valid("json");
    const [group] = await db.update(groups).set(body).where(eq(groups.id, id)).returning();
    return c.json({ group });
  })

  /** Add people from my saved list. Those on Tabline join now; the rest need the invite link. */
  .post("/:id/members", zValidator(AddMembers), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const wanted = [...new Set(c.req.valid("json").emails)];
    const named = await placeholdersByName(c.req.valid("json").names ?? []);
    if (named.length) await db.insert(groupMembers).values(named.map((n) => ({ groupId: id, userId: n.id })));
    const saved = (
      await db.select({ email: contacts.email }).from(contacts).where(and(eq(contacts.ownerId, me.id), inArray(contacts.email, wanted)))
    ).map((r) => r.email);
    const names = new Map(
      (await db.select({ email: contacts.email, name: contacts.name }).from(contacts).where(eq(contacts.ownerId, me.id))).map((r) => [r.email, r.name]),
    );
    const people = await usersForPeople(saved.map((email) => ({ email, name: names.get(email) })));
    if (people.size) {
      await db
        .insert(groupMembers)
        .values([...people.values()].map((u) => ({ groupId: id, userId: u.id })))
        .onConflictDoNothing();
    }
    return c.json({ added: [...people.keys(), ...named.map((n) => n.name)], needInvite: wanted.filter((e) => !people.has(e)) });
  })

  /**
   * Link someone who isn't on Tabline yet to an email. If that email already has an account, the account
   * takes their place right away (expenses, shares, payments). Otherwise they take it over when they sign up.
   */
  .post("/:id/members/:userId/link", zValidator(z.object({ email: z.string().trim().toLowerCase().email() })), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    const userId = c.req.param("userId");
    await requireMember(id, me.id);
    const email = c.req.valid("json").email;
    const [ph] = await db.select().from(users).where(eq(users.id, userId));
    if (!ph || !(await isMember(id, userId))) throw new HTTPException(404, { message: "Not in this group" });
    if (!ph.placeholder) throw new HTTPException(400, { message: `${ph.name} is already on Tabline` });
    if (email === me.email?.toLowerCase()) throw new HTTPException(400, { message: "That's your own email" });

    const [target] = await db.select().from(users).where(and(sql`lower(${users.email}) = ${email}`, ne(users.id, userId)));
    // Remember the email for next time.
    await db.insert(contacts).values({ ownerId: me.id, email, name: target?.name ?? ph.name }).onConflictDoNothing();
    if (!target) {
      await db.update(users).set({ email }).where(eq(users.id, userId));
      return c.json({ linked: "email" as const, name: ph.name });
    }
    // The account replaces the placeholder everywhere. Two people in one group can't be merged.
    const phGroups = (await db.select({ g: groupMembers.groupId }).from(groupMembers).where(eq(groupMembers.userId, userId))).map((r) => r.g);
    const clash = await db
      .select({ g: groupMembers.groupId })
      .from(groupMembers)
      .where(and(eq(groupMembers.userId, target.id), inArray(groupMembers.groupId, phGroups)));
    if (clash.length) throw new HTTPException(409, { message: `${target.name} is already in this group. Remove ${ph.name} instead.` });
    await mergeUser(userId, target.id);
    return c.json({ linked: "account" as const, name: target.name });
  })

  /** The owner removes someone. Only when that person is settled up, so no debt disappears. */
  .delete("/:id/members/:userId", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    const userId = c.req.param("userId");
    await requireMember(id, me.id);
    const ledger = (await loadLedgers([id])).get(id)!;
    if (ledger.members.find((m) => m.id === me.id)?.role !== "owner") throw new HTTPException(403, { message: "Only the group owner can remove people" });
    const target = ledger.members.find((m) => m.id === userId);
    if (!target) throw new HTTPException(404, { message: "Not in this group" });
    if (target.role === "owner") throw new HTTPException(400, { message: "The owner can't be removed" });
    if (target.balanceCents !== 0) throw new HTTPException(409, { message: `${target.name.split(" ")[0]} needs to settle up first` });
    await db.delete(groupMembers).where(and(eq(groupMembers.groupId, id), eq(groupMembers.userId, userId)));
    return c.json({ ok: true });
  })

  /** The owner deletes the group once everyone is settled up. */
  .delete("/:id", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const ledger = (await loadLedgers([id])).get(id)!;
    if (ledger.members.find((m) => m.id === me.id)?.role !== "owner") throw new HTTPException(403, { message: "Only the group owner can delete it" });
    if (ledger.members.some((m) => m.balanceCents !== 0)) throw new HTTPException(409, { message: "Everyone needs to settle up before the group can be deleted" });
    // Keep the group's rows: settlements must stay on record so a transaction hash can never be
    // reused in another group. Removing every member and invite makes it vanish for everyone.
    await db.transaction(async (tx) => {
      await tx.delete(invites).where(eq(invites.groupId, id));
      await tx.delete(groupMembers).where(eq(groupMembers.groupId, id));
    });
    return c.json({ ok: true });
  })

  /**
   * Archive instead of delete: everything is kept and it can be restored. The owner can archive
   * at any time; anyone else only once everybody in the group is settled up.
   */
  .post("/:id/archive", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const ledger = (await loadLedgers([id])).get(id)!;
    const isOwner = ledger.members.find((m) => m.id === me.id)?.role === "owner";
    if (!isOwner && ledger.members.some((m) => m.balanceCents !== 0)) {
      throw new HTTPException(409, { message: "Everyone needs to settle up before the group can be archived" });
    }
    await db.update(groups).set({ archivedAt: new Date(), archivedBy: me.id }).where(eq(groups.id, id));
    return c.json({ ok: true });
  })

  .post("/:id/restore", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    await db.update(groups).set({ archivedAt: null, archivedBy: null }).where(eq(groups.id, id));
    return c.json({ ok: true });
  })

  .post("/:id/invites", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const token = randomBytes(12).toString("base64url");
    const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
    await db.insert(invites).values({ token, groupId: id, createdBy: me.id, expiresAt });
    return c.json({ token, url: `${env.INVITE_BASE_URL}/${token}`, expiresAt }, 201);
  })

  .post("/:id/expenses", zValidator(NewExpense), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const body = c.req.valid("json");
    const shares = await checkedShares(id, body);

    const expense = await db.transaction(async (tx) => {
      const [e] = await tx
        .insert(expenses)
        .values({
          groupId: id,
          description: body.description,
          category: body.category,
          amountCents: body.amountCents,
          paidBy: body.paidBy,
          splitMode: body.splitMode,
          createdBy: me.id,
          spentAt: body.spentAt,
        })
        .returning();
      await tx.insert(expenseShares).values(shareRows(e!.id, body, shares));
      return e!;
    });
    return c.json({ expense, shares }, 201);
  })

  /** Anyone in the group can fix an expense: the amount, payer, who's in and how it's split. */
  .put("/:id/expenses/:expenseId", zValidator(NewExpense), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    const expenseId = c.req.param("expenseId");
    await requireMember(id, me.id);
    if (!z.string().uuid().safeParse(expenseId).success) throw new HTTPException(404, { message: "Expense not found" });
    const body = c.req.valid("json");

    const [current] = await db
      .select()
      .from(expenses)
      .where(and(eq(expenses.id, expenseId), eq(expenses.groupId, id), isNull(expenses.deletedAt)));
    if (!current) throw new HTTPException(404, { message: "Expense not found" });

    // Someone who has left can't be quietly dropped from (or kept in) an expense they were part of.
    const memberIds = await groupMemberIds(id);
    const before = await db.select({ userId: expenseShares.userId }).from(expenseShares).where(eq(expenseShares.expenseId, expenseId));
    const gone = [current.paidBy, ...before.map((b) => b.userId)].find((u) => !memberIds.has(u));
    if (gone) throw new HTTPException(409, { message: "Someone in this expense has left the group, so it can't be changed" });

    const shares = await checkedShares(id, body, memberIds);
    const expense = await db.transaction(async (tx) => {
      const [e] = await tx
        .update(expenses)
        .set({
          description: body.description,
          category: body.category,
          amountCents: body.amountCents,
          paidBy: body.paidBy,
          splitMode: body.splitMode,
          spentAt: body.spentAt ?? current.spentAt,
          updatedBy: me.id,
          updatedAt: new Date(),
        })
        .where(eq(expenses.id, expenseId))
        .returning();
      await tx.delete(expenseShares).where(eq(expenseShares.expenseId, expenseId));
      await tx.insert(expenseShares).values(shareRows(expenseId, body, shares));
      return e!;
    });
    return c.json({ expense, shares });
  })

  .delete("/:id/expenses/:expenseId", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const [row] = await db
      .update(expenses)
      .set({ deletedAt: new Date() })
      .where(and(eq(expenses.id, c.req.param("expenseId")), eq(expenses.groupId, id)))
      .returning({ id: expenses.id });
    if (!row) throw new HTTPException(404, { message: "Expense not found" });
    // A card purchase that became this expense goes back to waiting to be split.
    await db.update(schema.cardTransactions).set({ expenseId: null, groupId: null }).where(eq(schema.cardTransactions.expenseId, row.id));
    return c.json({ ok: true });
  })

  /**
   * Record a USDC settlement the app already sent from my wallet. The server checks the
   * transaction on-chain; balances only move once it is confirmed.
   */
  .post("/:id/settlements", zValidator(NewSettlement), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const body = c.req.valid("json");
    if (body.toUserId === me.id) throw new HTTPException(400, { message: "You can't pay yourself" });
    if (!(await isMember(id, body.toUserId))) throw new HTTPException(400, { message: "Recipient is not in this group" });
    const [to] = await db.select().from(users).where(eq(users.id, body.toUserId));
    if (!me.walletAddress || !to?.walletAddress) throw new HTTPException(400, { message: "Both people need a wallet" });

    const [existing] = await db.select().from(settlements).where(eq(settlements.txHash, body.txHash.toLowerCase()));
    if (existing) throw new HTTPException(409, { message: "This transaction is already recorded" });

    const [row] = await db
      .insert(settlements)
      .values({
        groupId: id,
        fromUserId: me.id,
        toUserId: body.toUserId,
        amountCents: body.amountCents,
        chainId: chain.id,
        txHash: body.txHash.toLowerCase(),
      })
      .returning();
    const settlement = await refreshSettlement(row!.id);
    return c.json({ settlement }, 201);
  })

  /** Pay someone in the group from my Tabline wallet. The server sends it, with gas covered. */
  .post("/:id/pay", zValidator(z.object({ toUserId: z.string().uuid(), amountCents: z.number().int().positive() })), async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const body = c.req.valid("json");
    if (body.toUserId === me.id) throw new HTTPException(400, { message: "You can't pay yourself" });
    if (!(await isMember(id, body.toUserId))) throw new HTTPException(400, { message: "Recipient is not in this group" });
    const [to] = await db.select().from(users).where(eq(users.id, body.toUserId));
    if (!me.walletAddress || !to?.walletAddress) throw new HTTPException(400, { message: "Both people need a wallet" });
    let txHash: Hash;
    try {
      txHash = await sendSponsoredUsdc({
        privyId: c.get("privyId"),
        accessToken: c.get("accessToken"),
        from: me.walletAddress,
        to: to.walletAddress,
        amountCents: body.amountCents,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new HTTPException(/insufficient|exceeds balance/i.test(msg) ? 402 : 502, {
        message: /insufficient|exceeds balance/i.test(msg) ? "Not enough in your balance. Nothing was sent." : `The payment didn't go through. Nothing was sent. (${msg})`,
      });
    }
    const [row] = await db
      .insert(settlements)
      .values({ groupId: id, fromUserId: me.id, toUserId: body.toUserId, amountCents: body.amountCents, chainId: chain.id, txHash: txHash.toLowerCase() })
      .returning();
    return c.json({ settlement: await refreshSettlement(row!.id) }, 201);
  })

  .post("/:id/settlements/:settlementId/verify", async (c) => {
    const me = mustUser(c.get("user"));
    const id = c.req.param("id");
    await requireMember(id, me.id);
    const [row] = await db
      .select({ id: settlements.id })
      .from(settlements)
      .where(and(eq(settlements.id, c.req.param("settlementId")), eq(settlements.groupId, id)));
    if (!row) throw new HTTPException(404, { message: "Settlement not found" });
    return c.json({ settlement: await refreshSettlement(row.id) });
  });

/** Moves everything a placeholder owns to a real account, then removes the placeholder. */
export async function mergeUser(fromId: string, toId: string) {
  const { payRequests } = schema;
  await db.transaction(async (tx) => {
    await tx.update(groupMembers).set({ userId: toId }).where(eq(groupMembers.userId, fromId));
    await tx.update(expenseShares).set({ userId: toId }).where(eq(expenseShares.userId, fromId));
    await tx.update(expenses).set({ paidBy: toId }).where(eq(expenses.paidBy, fromId));
    await tx.update(expenses).set({ createdBy: toId }).where(eq(expenses.createdBy, fromId));
    await tx.update(expenses).set({ updatedBy: toId }).where(eq(expenses.updatedBy, fromId));
    await tx.update(settlements).set({ fromUserId: toId }).where(eq(settlements.fromUserId, fromId));
    await tx.update(settlements).set({ toUserId: toId }).where(eq(settlements.toUserId, fromId));
    await tx.update(payRequests).set({ fromUserId: toId }).where(eq(payRequests.fromUserId, fromId));
    await tx.update(payRequests).set({ toUserId: toId }).where(eq(payRequests.toUserId, fromId));
    await tx.update(payRequests).set({ createdBy: toId }).where(eq(payRequests.createdBy, fromId));
    await tx.update(groups).set({ createdBy: toId }).where(eq(groups.createdBy, fromId));
    await tx.update(groups).set({ archivedBy: toId }).where(eq(groups.archivedBy, fromId));
    await tx.update(invites).set({ createdBy: toId }).where(eq(invites.createdBy, fromId));
    await tx.delete(contacts).where(eq(contacts.ownerId, fromId));
    await tx.delete(users).where(eq(users.id, fromId));
  });
}

async function refreshSettlement(settlementId: string) {
  const [s] = await db.select().from(settlements).where(eq(settlements.id, settlementId));
  if (!s || s.status !== "pending") return s;
  const [from] = await db.select().from(users).where(eq(users.id, s.fromUserId));
  const [to] = await db.select().from(users).where(eq(users.id, s.toUserId));
  const result = await verifyUsdcTransfer({
    txHash: s.txHash as Hash,
    from: s.payerAddress ?? from!.walletAddress!,
    to: to!.walletAddress!,
    amountCents: s.amountCents,
  });
  if (result.status === "pending") return s;
  const [updated] = await db
    .update(settlements)
    .set(result.status === "confirmed" ? { status: "confirmed", blockNumber: result.blockNumber } : { status: "failed" })
    .where(eq(settlements.id, settlementId))
    .returning();
  return updated;
}
