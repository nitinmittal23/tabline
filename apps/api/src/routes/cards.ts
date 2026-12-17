import { and, desc, eq, isNull } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { isMember } from "../lib/ledger.js";
import { zValidator } from "../lib/validate.js";

const { cards, cardTransactions, expenses } = schema;

/** Merchant category codes (ISO 18245) to our expense categories. */
function categoryFor(mcc: number | undefined): string {
  if (!mcc) return "general";
  if ([5812, 5813, 5814].includes(mcc)) return mcc === 5813 ? "drinks" : "food";
  if ([5411, 5422, 5499].includes(mcc)) return "groceries";
  if ([4111, 4121, 4131, 4789, 5541, 5542, 7512].includes(mcc)) return "transport";
  if ([7011, 3501].includes(mcc) || (mcc >= 3501 && mcc <= 3999)) return "stay";
  if ([7832, 7922, 7929, 7991, 7996, 7999].includes(mcc)) return "fun";
  if ([4814, 4899, 4900].includes(mcc)) return "bills";
  return "general";
}

/** Demo purchases for the sandbox: real-looking merchants with their category codes. */
const SAMPLE_MERCHANTS: { merchant: string; mcc: number; min: number; max: number }[] = [
  { merchant: "Blue Bottle Coffee", mcc: 5814, min: 450, max: 1600 },
  { merchant: "Whole Foods Market", mcc: 5411, min: 2200, max: 9800 },
  { merchant: "Uber", mcc: 4121, min: 900, max: 3400 },
  { merchant: "Shake Shack", mcc: 5812, min: 1800, max: 6400 },
  { merchant: "AMC Theatres", mcc: 7832, min: 1600, max: 4800 },
  { merchant: "The Ace Hotel Bar", mcc: 5813, min: 2400, max: 8800 },
];

const shape = (c: typeof cards.$inferSelect) => ({
  id: c.id,
  provider: c.provider,
  last4: c.last4,
  expMonth: c.expMonth,
  expYear: c.expYear,
  status: c.status,
  createdAt: c.createdAt,
});

export const cardRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)

  .get("/me", async (c) => {
    const me = mustUser(c.get("user"));
    const [card] = await db.select().from(cards).where(eq(cards.userId, me.id));
    return c.json({ card: card ? shape(card) : null });
  })

  /**
   * Issue my card. Until Privy, Bridge and Stripe are connected this makes a sandbox demo card;
   * the identity check then happens in Bridge's hosted flow before this is called.
   */
  .post("/", async (c) => {
    const me = mustUser(c.get("user"));
    const [existing] = await db.select().from(cards).where(eq(cards.userId, me.id));
    if (existing) return c.json({ card: shape(existing) });
    const now = new Date();
    const [card] = await db
      .insert(cards)
      .values({
        userId: me.id,
        provider: "demo",
        last4: String(1000 + Math.floor(Math.random() * 9000)),
        expMonth: now.getMonth() + 1,
        expYear: now.getFullYear() + 3,
      })
      .returning();
    return c.json({ card: shape(card!) }, 201);
  })

  .patch("/me", zValidator(z.object({ frozen: z.boolean() })), async (c) => {
    const me = mustUser(c.get("user"));
    const [card] = await db
      .update(cards)
      .set({ status: c.req.valid("json").frozen ? "frozen" : "active" })
      .where(eq(cards.userId, me.id))
      .returning();
    if (!card) throw new HTTPException(404, { message: "No card yet" });
    return c.json({ card: shape(card) });
  })

  .get("/transactions", async (c) => {
    const me = mustUser(c.get("user"));
    const rows = await db.select().from(cardTransactions).where(eq(cardTransactions.userId, me.id)).orderBy(desc(cardTransactions.createdAt)).limit(100);
    return c.json({ transactions: rows });
  })

  /** Sandbox only: a test purchase on my card, as if Stripe had just told us about one. */
  .post(
    "/transactions/simulate",
    zValidator(z.object({ amountCents: z.number().int().positive().max(1_000_000).optional(), merchant: z.string().max(60).optional(), mcc: z.number().int().optional() })),
    async (c) => {
      const me = mustUser(c.get("user"));
      const [card] = await db.select().from(cards).where(eq(cards.userId, me.id));
      if (!card) throw new HTTPException(404, { message: "Get your card first" });
      if (card.provider !== "demo") throw new HTTPException(400, { message: "Test purchases only work on the sandbox card" });
      const body = c.req.valid("json");
      const sample = SAMPLE_MERCHANTS[Math.floor(Math.random() * SAMPLE_MERCHANTS.length)]!;
      const amount = body.amountCents ?? sample.min + Math.floor(Math.random() * (sample.max - sample.min));
      const mcc = body.mcc ?? sample.mcc;
      const declined = card.status === "frozen";
      const [txn] = await db
        .insert(cardTransactions)
        .values({
          cardId: card.id,
          userId: me.id,
          amountCents: amount,
          merchant: body.merchant ?? sample.merchant,
          category: categoryFor(mcc),
          status: declined ? "declined" : "posted",
        })
        .returning();
      return c.json({ transaction: txn }, 201);
    },
  )

  /** Mark a purchase as split: it now lives on as this expense. */
  .post("/transactions/:id/link", zValidator(z.object({ expenseId: z.string().uuid(), groupId: z.string().uuid() })), async (c) => {
    const me = mustUser(c.get("user"));
    const body = c.req.valid("json");
    if (!(await isMember(body.groupId, me.id))) throw new HTTPException(404, { message: "Group not found" });
    const [e] = await db.select({ id: expenses.id }).from(expenses).where(and(eq(expenses.id, body.expenseId), eq(expenses.groupId, body.groupId)));
    if (!e) throw new HTTPException(404, { message: "Expense not found" });
    const [txn] = await db
      .update(cardTransactions)
      .set({ expenseId: body.expenseId, groupId: body.groupId, dismissedAt: null })
      .where(and(eq(cardTransactions.id, c.req.param("id")), eq(cardTransactions.userId, me.id), isNull(cardTransactions.expenseId)))
      .returning();
    if (!txn) throw new HTTPException(404, { message: "Purchase not found or already split" });
    return c.json({ transaction: txn });
  })

  /** "Just me": keep it off every group. */
  .post("/transactions/:id/dismiss", async (c) => {
    const me = mustUser(c.get("user"));
    const [txn] = await db
      .update(cardTransactions)
      .set({ dismissedAt: new Date() })
      .where(and(eq(cardTransactions.id, c.req.param("id")), eq(cardTransactions.userId, me.id)))
      .returning();
    if (!txn) throw new HTTPException(404, { message: "Purchase not found" });
    return c.json({ transaction: txn });
  });
