import { centsToUsdcUnits, formatUsd } from "@tabline/core";
import { HTTPFacilitatorClient } from "@x402/core/http";
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import type { PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { and, eq, gt } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { HTTPException } from "hono/http-exception";
import { randomBytes } from "node:crypto";
import { getAddress, type Hash } from "viem";
import { db, schema } from "../db/index.js";
import { env } from "../env.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { chain, USDC_ADDRESS, verifyUsdcTransfer } from "../lib/chain.js";
import { isMember, loadLedgers } from "../lib/ledger.js";
import { zValidator } from "../lib/validate.js";
import { z } from "zod";
import { checkoutPage } from "./pay-page.js";

const { payRequests, settlements, users, groups } = schema;

const LINK_TTL_MS = 60 * 60 * 1000;
const NETWORK = `eip155:${chain.id}` as const;
const facilitator = new HTTPFacilitatorClient({ url: env.X402_FACILITATOR_URL });

type PayRequest = typeof payRequests.$inferSelect;

export function publicBaseUrl(c: Context) {
  return (env.PUBLIC_URL ?? new URL(c.req.url).origin).replace(/\/$/, "");
}

/** Creates a link for one debt, cancelling any older open link for the same pair so only one is ever live. */
async function openLink(c: Context, args: { groupId: string; fromUserId: string; toUserId: string; amountCents: number; createdBy: string }) {
  const token = randomBytes(16).toString("base64url");
  const expiresAt = new Date(Date.now() + LINK_TTL_MS);
  await db.transaction(async (tx) => {
    await tx
      .update(payRequests)
      .set({ status: "cancelled" })
      .where(
        and(
          eq(payRequests.groupId, args.groupId),
          eq(payRequests.fromUserId, args.fromUserId),
          eq(payRequests.toUserId, args.toUserId),
          eq(payRequests.status, "open"),
        ),
      );
    await tx.insert(payRequests).values({ token, ...args, expiresAt });
  });
  return { token, url: `${publicBaseUrl(c)}/pay/${token}`, amountCents: args.amountCents, expiresAt };
}

const PayMyself = z.object({ amountCents: z.number().int().positive().max(100_000_000).optional() });

export const payRequestRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)
  /** "Request": I'm owed, and send someone a link for what they owe me. */
  .post("/:groupId/:fromUserId", async (c) => {
    const me = mustUser(c.get("user"));
    const groupId = c.req.param("groupId");
    const fromUserId = c.req.param("fromUserId");
    if (!(await isMember(groupId, me.id))) throw new HTTPException(404, { message: "Group not found" });
    const ledger = (await loadLedgers([groupId])).get(groupId)!;
    const owed = ledger.plan.find((p) => p.fromUserId === fromUserId && p.toUserId === me.id)?.amountCents ?? 0;
    if (owed <= 0) throw new HTTPException(400, { message: "They don't owe you anything in this group" });
    if (!me.walletAddress) throw new HTTPException(400, { message: "Set up your wallet first" });
    return c.json(await openLink(c, { groupId, fromUserId, toUserId: me.id, amountCents: owed, createdBy: me.id }), 201);
  })
  /** Anyone in the group sends a link for one payment in the plan, A pays B, even if they're neither. */
  .post("/:groupId/between/:fromUserId/:toUserId", async (c) => {
    const me = mustUser(c.get("user"));
    const groupId = c.req.param("groupId");
    const fromUserId = c.req.param("fromUserId");
    const toUserId = c.req.param("toUserId");
    if (!(await isMember(groupId, me.id))) throw new HTTPException(404, { message: "Group not found" });
    const ledger = (await loadLedgers([groupId])).get(groupId)!;
    const amount = ledger.plan.find((p) => p.fromUserId === fromUserId && p.toUserId === toUserId)?.amountCents ?? 0;
    if (amount <= 0) throw new HTTPException(400, { message: "Nothing to pay between them right now" });
    const to = ledger.members.find((m) => m.id === toUserId);
    if (!to?.walletAddress) throw new HTTPException(400, { message: `${to?.name.split(" ")[0] ?? "They"} needs to join Tabline before they can be paid` });
    return c.json(await openLink(c, { groupId, fromUserId, toUserId, amountCents: amount, createdBy: me.id }), 201);
  })
  /** "Pay from another wallet": I owe someone, and want a link to pay it from MetaMask or any wallet. */
  .post("/:groupId/to/:toUserId", zValidator(PayMyself), async (c) => {
    const me = mustUser(c.get("user"));
    const groupId = c.req.param("groupId");
    const toUserId = c.req.param("toUserId");
    if (!(await isMember(groupId, me.id)) || !(await isMember(groupId, toUserId))) throw new HTTPException(404, { message: "Group not found" });
    const ledger = (await loadLedgers([groupId])).get(groupId)!;
    const mine = ledger.members.find((m) => m.id === me.id)?.balanceCents ?? 0;
    const theirs = ledger.members.find((m) => m.id === toUserId);
    if (!theirs?.walletAddress) throw new HTTPException(400, { message: "They don't have a wallet yet" });
    const planned = ledger.plan.find((p) => p.fromUserId === me.id && p.toUserId === toUserId)?.amountCents ?? 0;
    const amountCents = c.req.valid("json").amountCents ?? planned;
    // A link can only clear real debt: I must owe at least this much and they must be owed at least this much.
    if (amountCents <= 0 || -mine < amountCents || theirs.balanceCents < amountCents) {
      throw new HTTPException(400, { message: "A pay link can only cover money you owe and they're owed. Pay other amounts in the app." });
    }
    return c.json(await openLink(c, { groupId, fromUserId: me.id, toUserId, amountCents, createdBy: me.id }), 201);
  });

async function loadRequest(token: string) {
  const [row] = await db
    .select({
      req: payRequests,
      groupName: groups.name,
      fromName: users.name,
    })
    .from(payRequests)
    .innerJoin(groups, eq(groups.id, payRequests.groupId))
    .innerJoin(users, eq(users.id, payRequests.fromUserId))
    .where(eq(payRequests.token, token));
  if (!row) return null;
  const [to] = await db.select({ name: users.name, walletAddress: users.walletAddress }).from(users).where(eq(users.id, row.req.toUserId));
  return { ...row, toName: to!.name, toWallet: to!.walletAddress };
}

function requirements(req: PayRequest, payTo: string): PaymentRequirements {
  return {
    scheme: "exact",
    network: NETWORK,
    asset: USDC_ADDRESS,
    amount: centsToUsdcUnits(req.amountCents).toString(),
    payTo: getAddress(payTo),
    maxTimeoutSeconds: 300,
    // EIP-712 domain of Circle's USDC, needed to sign transferWithAuthorization.
    extra: { name: "USDC", version: "2" },
  };
}

/** Why a link can't be paid right now, or null when it can. */
async function blockedReason(r: NonNullable<Awaited<ReturnType<typeof loadRequest>>>) {
  const req = r.req;
  if (req.status === "paid") return { status: 410, message: "This link has already been paid." };
  if (req.status === "cancelled") return { status: 410, message: "This link was replaced by a newer one. Ask for the latest link." };
  if (req.status === "paying") return { status: 409, message: "A payment for this link is already going through." };
  if (req.expiresAt < new Date()) return { status: 410, message: `This link has expired. Ask ${r.toName.split(" ")[0]} for a new one.` };
  if (!r.toWallet) return { status: 409, message: "The person being paid doesn't have a wallet yet." };
  if (!(await isMember(req.groupId, req.fromUserId)) || !(await isMember(req.groupId, req.toUserId))) {
    return { status: 410, message: "This debt no longer exists in the group." };
  }
  // The debt has to still be there right now: paid in the app or by another link means nothing to pay.
  const ledger = (await loadLedgers([req.groupId])).get(req.groupId)!;
  const from = ledger.members.find((m) => m.id === req.fromUserId)?.balanceCents ?? 0;
  const to = ledger.members.find((m) => m.id === req.toUserId)?.balanceCents ?? 0;
  if (-from < req.amountCents || to < req.amountCents) return { status: 410, message: "This has already been settled. Nothing to pay." };
  return null;
}

/**
 * The pay link itself. Browsers get a checkout page; x402 clients get 402 Payment Required with the
 * exact terms, then retry with a signed USDC authorization that the facilitator verifies and settles.
 */
export const payRoutes = new Hono().get("/:token", async (c) => {
  const token = c.req.param("token");
  const r = await loadRequest(token);
  if (!r) return c.json({ error: "This pay link doesn't exist." }, 404);

  const signature = c.req.header("PAYMENT-SIGNATURE") ?? c.req.header("X-PAYMENT");
  const wantsHtml = !signature && (c.req.header("accept") ?? "").includes("text/html");
  const blocked = await blockedReason(r);
  const terms = {
    amount: formatUsd(r.req.amountCents),
    amountCents: r.req.amountCents,
    from: r.fromName,
    to: r.toName,
    group: r.groupName,
    expiresAt: r.req.expiresAt.toISOString(),
  };

  if (wantsHtml) return c.html(checkoutPage({ ...terms, blocked: blocked?.message ?? null, chainName: chain.name, chainId: chain.id }));
  if (blocked) return c.json({ error: blocked.message, ...terms }, blocked.status as 409 | 410);

  const accepts = requirements(r.req, r.toWallet!);
  const paymentRequired: PaymentRequired = {
    x402Version: 2,
    resource: {
      url: `${publicBaseUrl(c)}/pay/${token}`,
      description: `${r.fromName} pays ${r.toName} ${terms.amount} for "${r.groupName}" on Tabline`,
      mimeType: "application/json",
    },
    accepts: [accepts],
  };

  if (!signature) {
    c.header("PAYMENT-REQUIRED", encodePaymentRequiredHeader(paymentRequired));
    c.header("Cache-Control", "no-store");
    return c.json({ ...paymentRequired, ...terms }, 402);
  }

  let payload;
  try {
    payload = decodePaymentSignatureHeader(signature);
  } catch {
    return c.json({ error: "The payment signature couldn't be read." }, 400);
  }

  const verified = await facilitator.verify(payload, accepts).catch((e: Error) => ({ isValid: false, invalidReason: e.message, payer: undefined }));
  if (!verified.isValid) {
    c.header("PAYMENT-REQUIRED", encodePaymentRequiredHeader({ ...paymentRequired, error: verified.invalidReason ?? "invalid payment" }));
    return c.json({ error: `Payment rejected: ${verified.invalidReason ?? "invalid"}` }, 402);
  }

  // Claim the link atomically. Only one request can move it from open to paying.
  const [claimed] = await db
    .update(payRequests)
    .set({ status: "paying" })
    .where(and(eq(payRequests.token, token), eq(payRequests.status, "open"), gt(payRequests.expiresAt, new Date())))
    .returning();
  if (!claimed) return c.json({ error: "This link has already been paid or is being paid." }, 409);

  try {
    const settled = await facilitator.settle(payload, accepts);
    if (!settled.success) throw new Error(settled.errorReason ?? "Settlement failed");
    const payer = getAddress(settled.payer ?? verified.payer!);
    const txHash = settled.transaction.toLowerCase();

    // Same on-chain check as in-app payments: exact USDC transfer, payer -> recipient.
    let check = await verifyUsdcTransfer({ txHash: txHash as Hash, from: payer, to: r.toWallet!, amountCents: r.req.amountCents });
    for (let i = 0; i < 6 && check.status === "pending"; i++) {
      await new Promise((res) => setTimeout(res, 1500));
      check = await verifyUsdcTransfer({ txHash: txHash as Hash, from: payer, to: r.toWallet!, amountCents: r.req.amountCents });
    }
    if (check.status === "failed") throw new Error(check.reason);

    const [settlement] = await db
      .insert(settlements)
      .values({
        groupId: r.req.groupId,
        fromUserId: r.req.fromUserId,
        toUserId: r.req.toUserId,
        amountCents: r.req.amountCents,
        chainId: chain.id,
        txHash,
        payerAddress: payer,
        status: check.status === "confirmed" ? "confirmed" : "pending",
        blockNumber: check.status === "confirmed" ? check.blockNumber : null,
      })
      .returning();
    await db.update(payRequests).set({ status: "paid", paidAt: new Date(), settlementId: settlement!.id }).where(eq(payRequests.token, token));

    c.header("PAYMENT-RESPONSE", encodePaymentResponseHeader(settled));
    return c.json({ paid: true, txHash, amount: terms.amount, to: r.toName, status: settlement!.status });
  } catch (e) {
    // Nothing was recorded; free the link so it can be tried again.
    await db.update(payRequests).set({ status: "open" }).where(and(eq(payRequests.token, token), eq(payRequests.status, "paying")));
    console.error("[pay] settle failed", e);
    return c.json({ error: `The payment didn't go through: ${e instanceof Error ? e.message : "unknown error"}` }, 502);
  }
});
