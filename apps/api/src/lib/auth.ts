import { verifyAccessToken } from "@privy-io/node";
import { eq } from "drizzle-orm";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { db, schema } from "../db/index.js";
import { env } from "../env.js";

export type AuthVars = {
  privyId: string;
  /** The caller's Privy access token, used to act for them on their own wallet. */
  accessToken: string;
  /** Set when the Privy user has already been registered with POST /me. */
  user: typeof schema.users.$inferSelect | null;
};

export const requireAuth = createMiddleware<{ Variables: AuthVars }>(async (c, next) => {
  const header = c.req.header("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) throw new HTTPException(401, { message: "Missing access token" });
  let privyId: string;
  try {
    const claims = await verifyAccessToken({
      access_token: token,
      app_id: env.PRIVY_APP_ID,
      verification_key: env.PRIVY_VERIFICATION_KEY,
    });
    privyId = claims.user_id;
  } catch {
    throw new HTTPException(401, { message: "Invalid access token" });
  }
  const [user] = await db.select().from(schema.users).where(eq(schema.users.privyId, privyId));
  c.set("privyId", privyId);
  c.set("accessToken", token);
  c.set("user", user ?? null);
  await next();
});

export function mustUser(user: AuthVars["user"]) {
  if (!user) throw new HTTPException(403, { message: "Finish sign-up first" });
  return user;
}
