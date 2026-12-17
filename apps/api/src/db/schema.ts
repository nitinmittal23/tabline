import { relations } from "drizzle-orm";
import { bigint, boolean, index, integer, pgEnum, pgTable, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const splitMode = pgEnum("split_mode", ["equal", "exact", "percent", "shares", "adjust"]);
export const settlementStatus = pgEnum("settlement_status", ["pending", "confirmed", "failed"]);
export const memberRole = pgEnum("member_role", ["owner", "member"]);

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  privyId: text("privy_id").notNull().unique(),
  name: text("name").notNull(),
  email: text("email"),
  walletAddress: text("wallet_address"),
  /** Small JPEG as a data URL, set from the profile screen. */
  avatarUrl: text("avatar_url"),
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
    blockNumber: bigint("block_number", { mode: "bigint" }),
    status: settlementStatus("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("settlements_group_idx").on(t.groupId)],
);

export const expensesRelations = relations(expenses, ({ many }) => ({ shares: many(expenseShares) }));
export const expenseSharesRelations = relations(expenseShares, ({ one }) => ({
  expense: one(expenses, { fields: [expenseShares.expenseId], references: [expenses.id] }),
}));
