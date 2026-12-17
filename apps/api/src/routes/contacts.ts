import { and, eq, inArray, sql } from "drizzle-orm";
import { Hono } from "hono";
import { randomUUID } from "node:crypto";
import { HTTPException } from "hono/http-exception";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { zValidator } from "../lib/validate.js";

const { contacts, users } = schema;

const Email = z.string().trim().toLowerCase().email().max(254);

const Upsert = z.object({
  contacts: z.array(z.object({ email: Email, name: z.string().trim().min(1).max(80) })).min(1).max(2000),
});

const Patch = z.object({ favorite: z.boolean() });

function emailParam(raw: string) {
  const parsed = Email.safeParse(decodeURIComponent(raw));
  if (!parsed.success) throw new HTTPException(400, { message: "Invalid email" });
  return parsed.data;
}

export type ContactView = {
  email: string;
  name: string;
  favorite: boolean;
  /** Set when this email is a Tabline user. `placeholder` means they were added to a group but haven't joined yet. */
  user: { id: string; name: string; avatarUrl: string | null; placeholder: boolean } | null;
};

/** Tabline users whose email is in `emails` (case-insensitive), keyed by lowercased email. */
/**
 * Everyone in `people` as a Tabline user: real accounts where they exist, otherwise a placeholder
 * member that the person takes over when they sign up with that email.
 */
export async function usersForPeople(people: { email: string; name?: string }[]) {
  const emails = [...new Set(people.map((p) => p.email.toLowerCase()))];
  const found = await usersByEmail(emails);
  for (const email of emails.filter((e) => !found.has(e))) {
    const given = people.find((p) => p.email.toLowerCase() === email)?.name?.trim();
    const name = given || email.split("@")[0]!.replace(/[._-]+/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase());
    const [u] = await db
      .insert(users)
      .values({ privyId: `pending:${email}`, name, email, placeholder: true })
      .onConflictDoNothing()
      .returning({ id: users.id, name: users.name, avatarUrl: users.avatarUrl, placeholder: users.placeholder });
    if (u) found.set(email, u);
  }
  return found;
}

/** People added by name only: a placeholder each, with no email. Someone in the group can add their expenses. */
export async function placeholdersByName(names: string[]) {
  const out: { name: string; id: string }[] = [];
  for (const name of names) {
    const [u] = await db
      .insert(users)
      .values({ privyId: `pending:${randomUUID()}`, name, placeholder: true })
      .returning({ id: users.id });
    out.push({ name, id: u!.id });
  }
  return out;
}

export async function usersByEmail(emails: string[]) {
  if (emails.length === 0) return new Map<string, { id: string; name: string; avatarUrl: string | null; placeholder: boolean }>();
  const rows = await db
    .select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl, placeholder: users.placeholder, email: sql<string>`lower(${users.email})` })
    .from(users)
    .where(inArray(sql`lower(${users.email})`, emails));
  return new Map(rows.map((r) => [r.email, { id: r.id, name: r.name, avatarUrl: r.avatarUrl, placeholder: r.placeholder }]));
}

async function listFor(ownerId: string, ownEmail: string | null): Promise<ContactView[]> {
  const rows = await db.select().from(contacts).where(eq(contacts.ownerId, ownerId));
  const found = await usersByEmail(rows.map((r) => r.email));
  return rows
    .filter((r) => r.email !== ownEmail?.toLowerCase())
    .map((r) => ({ email: r.email, name: r.name, favorite: r.favorite, user: found.get(r.email) ?? null }))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || Number(!!b.user && !b.user.placeholder) - Number(!!a.user && !a.user.placeholder) || a.name.localeCompare(b.name));
}

/** A user's saved people: synced from their phone or added by hand, with favorites and who's already on Tabline. */
export const contactRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)
  .get("/", async (c) => {
    const me = mustUser(c.get("user"));
    return c.json({ contacts: await listFor(me.id, me.email) });
  })
  /** Add or refresh people. Existing favorites are kept; names update to the latest. */
  .post("/", zValidator(Upsert), async (c) => {
    const me = mustUser(c.get("user"));
    const byEmail = new Map(c.req.valid("json").contacts.map((x) => [x.email, x]));
    await db
      .insert(contacts)
      .values([...byEmail.values()].map((x) => ({ ownerId: me.id, email: x.email, name: x.name })))
      .onConflictDoUpdate({ target: [contacts.ownerId, contacts.email], set: { name: sql`excluded.name` } });
    return c.json({ contacts: await listFor(me.id, me.email) });
  })
  .patch("/:email", zValidator(Patch), async (c) => {
    const me = mustUser(c.get("user"));
    const email = emailParam(c.req.param("email"));
    const [row] = await db
      .update(contacts)
      .set({ favorite: c.req.valid("json").favorite })
      .where(and(eq(contacts.ownerId, me.id), eq(contacts.email, email)))
      .returning();
    if (!row) throw new HTTPException(404, { message: "Not in your people" });
    return c.json({ contacts: await listFor(me.id, me.email) });
  })
  .delete("/:email", async (c) => {
    const me = mustUser(c.get("user"));
    const email = emailParam(c.req.param("email"));
    await db.delete(contacts).where(and(eq(contacts.ownerId, me.id), eq(contacts.email, email)));
    return c.json({ contacts: await listFor(me.id, me.email) });
  });
