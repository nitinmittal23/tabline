import { zValidator } from "../lib/validate.js";
import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { requireAuth, type AuthVars } from "../lib/auth.js";
import { privyUserOwnsWallet } from "../lib/privy.js";
import { HTTPException } from "hono/http-exception";

const Body = z.object({
  name: z.string().trim().min(1).max(40),
  email: z.string().email().optional(),
  walletAddress: z.string().regex(/^0x[0-9a-fA-F]{40}$/).optional(),
  /** A small JPEG as a data URL (the app resizes to 256px first), or null to remove it. */
  avatarUrl: z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(300_000).nullable().optional(),
});

export const me = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)
  .get("/", (c) => c.json({ user: c.get("user") }))
  /** Create or update the signed-in user's profile (called after Privy login). */
  .put("/", zValidator(Body), async (c) => {
    const body = c.req.valid("json");
    // Payments are matched to people by wallet, so only accept a wallet this Privy user owns.
    if (body.walletAddress && !(await privyUserOwnsWallet(c.get("privyId"), body.walletAddress).catch((e) => {
      console.error(e);
      throw new HTTPException(502, { message: "Couldn't check your wallet right now. Try again in a moment." });
    }))) {
      throw new HTTPException(400, { message: "That wallet isn't linked to your account" });
    }
    const existing = c.get("user");
    if (existing) {
      const [user] = await db
        .update(schema.users)
        .set({
          name: body.name,
          email: body.email ?? existing.email,
          walletAddress: body.walletAddress ?? existing.walletAddress,
          avatarUrl: body.avatarUrl === undefined ? existing.avatarUrl : body.avatarUrl,
        })
        .where(eq(schema.users.id, existing.id))
        .returning();
      return c.json({ user });
    }
    const [user] = await db
      .insert(schema.users)
      .values({ privyId: c.get("privyId"), name: body.name, email: body.email, walletAddress: body.walletAddress, avatarUrl: body.avatarUrl ?? null })
      .returning();
    return c.json({ user }, 201);
  });
