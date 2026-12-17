import { relations } from "drizzle-orm";
import { bigint, boolean, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const splitMode = pgEnum("split_mode", ["equal", "exact", "percent", "shares", "adjust"]);
export const settlementStatus = pgEnum("settlement_status", ["pending", "confirmed", "failed"]);
export const memberRole = pgEnum("member_role", ["owner", "member"]);
export const payRequestStatus = pgEnum("pay_request_status", ["open", "paying", "paid", "cancelled"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  privyId: text("privy_id").notNull().unique(),
  name: text("name").notNull(),
  email: text("email"),
  walletAddress: text("wallet_address"),
  /** Small JPEG as a data URL, set from the profile screen. */
  avatarUrl: text("avatar_url"),
  /** Added to a group before joining Tabline. They take this account over when they sign up with the same email. */
  placeholder: boolean("placeholder").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** People a user has saved (synced from their phone or typed in), so they never retype emails. */
export const contacts = pgTable(
  "contacts",
  {
    ownerId: uuid("owner_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** Always lowercased. Matched against users.email to tell who is already on Tabline. */
    email: text("email").notNull(),
    name: text("name").notNull(),
    favorite: boolean("favorite").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.ownerId, t.email] })],
);

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  symbol: text("symbol").notNull().default("person.3.fill"),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  /** Archived groups are hidden from lists but keep everything, so they can be restored. */
  archivedAt: timestamp("archived_at", { withTimezone: true }),
  archivedBy: uuid("archived_by").references(() => users.id),
});

export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    role: memberRole("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index("group_members_user_idx").on(t.userId)],
);

export const invites = pgTable("invites", {
  token: text("token").primaryKey(),
  groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
  createdBy: uuid("created_by").notNull().references(() => users.id),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const expenses = pgTable(
  "expenses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    description: text("description").notNull(),
    category: text("category").notNull().default("general"),
    amountCents: integer("amount_cents").notNull(),
    paidBy: uuid("paid_by").notNull().references(() => users.id),
    splitMode: splitMode("split_mode").notNull(),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    /** Who last changed it, and when. Null until someone edits it. */
    updatedBy: uuid("updated_by").references(() => users.id),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
    spentAt: timestamp("spent_at", { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (t) => [index("expenses_group_idx").on(t.groupId)],
);

export const expenseShares = pgTable(
  "expense_shares",
  {
    expenseId: uuid("expense_id").notNull().references(() => expenses.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    cents: integer("cents").notNull(),
    /** What the user typed for this person (cents, basis points or weight), for editing later. */
    inputValue: integer("input_value"),
  },
  (t) => [primaryKey({ columns: [t.expenseId, t.userId] })],
);

export const settlements = pgTable(
  "settlements",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    fromUserId: uuid("from_user_id").notNull().references(() => users.id),
    toUserId: uuid("to_user_id").notNull().references(() => users.id),
    amountCents: integer("amount_cents").notNull(),
    chainId: integer("chain_id").notNull(),
    txHash: text("tx_hash").notNull().unique(),
    /** Set when someone paid through a pay link from a wallet other than the debtor's own. */
    payerAddress: text("payer_address"),
    blockNumber: bigint("block_number", { mode: "bigint" }),
    status: settlementStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("settlements_group_idx").on(t.groupId)],
);

/**
 * A one-time "pay me" link for one debt in a group, paid over x402. Single use: it moves
 * open -> paying -> paid atomically, expires after an hour, and a newer link for the same
 * pair cancels older ones.
 */
export const payRequests = pgTable(
  "pay_requests",
  {
    token: text("token").primaryKey(),
    groupId: uuid("group_id").notNull().references(() => groups.id, { onDelete: "cascade" }),
    fromUserId: uuid("from_user_id").notNull().references(() => users.id),
    toUserId: uuid("to_user_id").notNull().references(() => users.id),
    amountCents: integer("amount_cents").notNull(),
    status: payRequestStatus("status").notNull().default("open"),
    createdBy: uuid("created_by").notNull().references(() => users.id),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    settlementId: uuid("settlement_id").references(() => settlements.id),
  },
  (t) => [index("pay_requests_pair_idx").on(t.groupId, t.fromUserId, t.toUserId)],
);

export const cardStatus = pgEnum("card_status", ["pending", "active", "frozen"]);
export const cardTxnStatus = pgEnum("card_txn_status", ["pending", "posted", "declined"]);

/**
 * A user's spending card. `provider` is "demo" until Privy, Bridge and Stripe are connected,
 * then "stripe" with the Stripe Issuing card id in providerCardId.
 */
export const cards = pgTable("cards", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id").notNull().unique().references(() => users.id),
  provider: text("provider").notNull().default("demo"),
  providerCardId: text("provider_card_id"),
  last4: text("last4").notNull(),
  expMonth: integer("exp_month").notNull(),
  expYear: integer("exp_year").notNull(),
  status: cardStatus("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

/** One purchase on a card. Once split, expenseId points at the expense it became. */
export const cardTransactions = pgTable(
  "card_transactions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cardId: uuid("card_id").notNull().references(() => cards.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id),
    providerTxnId: text("provider_txn_id").unique(),
    amountCents: integer("amount_cents").notNull(),
    merchant: text("merchant").notNull(),
    category: text("category").notNull().default("general"),
    status: cardTxnStatus("status").notNull().default("posted"),
    expenseId: uuid("expense_id").references(() => expenses.id),
    groupId: uuid("group_id").references(() => groups.id),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("card_txn_user_idx").on(t.userId)],
);

/** USDC sent from someone's Tabline wallet to any outside address. */
export const walletTransfers = pgTable(
  "wallet_transfers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => users.id),
    toAddress: text("to_address").notNull(),
    amountCents: integer("amount_cents").notNull(),
    txHash: text("tx_hash").notNull().unique(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("wallet_transfers_user_idx").on(t.userId)],
);

export const expensesRelations = relations(expenses, ({ many }) => ({ shares: many(expenseShares) }));
export const expenseSharesRelations = relations(expenseShares, ({ one }) => ({
  expense: one(expenses, { fields: [expenseShares.expenseId], references: [expenses.id] }),
}));
