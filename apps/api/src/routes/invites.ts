import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { db, schema } from "../db/index.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { isMember } from "../lib/ledger.js";

const { invites, groups, groupMembers, users } = schema;

async function findInvite(token: string) {
  const [row] = await db
    .select({
      token: invites.token,
      expiresAt: invites.expiresAt,
      groupId: groups.id,
      groupName: groups.name,
      groupSymbol: groups.symbol,
      inviterName: users.name,
    })
    .from(invites)
    .innerJoin(groups, eq(groups.id, invites.groupId))
    .innerJoin(users, eq(users.id, invites.createdBy))
    .where(eq(invites.token, token));
  if (!row || row.expiresAt < new Date()) throw new HTTPException(404, { message: "This invite has expired or doesn't exist" });
  return row;
}

/** Invites are previewed first; joining only happens when the invitee accepts. */
export const inviteRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)
  .get("/:token", async (c) => {
    const invite = await findInvite(c.req.param("token"));
    const members = await db
      .select({ id: users.id, name: users.name })
      .from(groupMembers)
      .innerJoin(users, eq(users.id, groupMembers.userId))
      .where(eq(groupMembers.groupId, invite.groupId));
    const me = c.get("user");
    return c.json({
      group: { id: invite.groupId, name: invite.groupName, symbol: invite.groupSymbol },
      inviterName: invite.inviterName,
      members,
      alreadyMember: me ? members.some((m) => m.id === me.id) : false,
      expiresAt: invite.expiresAt,
    });
  })
  .post("/:token/accept", async (c) => {
    const me = mustUser(c.get("user"));
    const invite = await findInvite(c.req.param("token"));
    if (!(await isMember(invite.groupId, me.id))) {
      await db.insert(groupMembers).values({ groupId: invite.groupId, userId: me.id }).onConflictDoNothing();
    }
    return c.json({ groupId: invite.groupId });
  });
