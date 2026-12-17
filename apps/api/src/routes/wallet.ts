import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { erc20Abi, getAddress, isAddress, type Hash } from "viem";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { mustUser, requireAuth, type AuthVars } from "../lib/auth.js";
import { publicClient, USDC_ADDRESS } from "../lib/chain.js";
import { sendSponsoredUsdc } from "../lib/privy.js";
import { zValidator } from "../lib/validate.js";

const Send = z.object({
  to: z.string().refine((a) => isAddress(a), "That isn't a valid address"),
  amountCents: z.number().int().positive().max(100_000_000),
});

export const walletRoutes = new Hono<{ Variables: AuthVars }>()
  .use(requireAuth)

  /** Send USDC from my Tabline wallet to any address. Gas is covered, so the full amount arrives. */
  .post("/send", zValidator(Send), async (c) => {
    const me = mustUser(c.get("user"));
    if (!me.walletAddress) throw new HTTPException(400, { message: "Your wallet isn't set up yet" });
    const body = c.req.valid("json");
    const to = getAddress(body.to);
    if (to.toLowerCase() === me.walletAddress.toLowerCase()) throw new HTTPException(400, { message: "That's your own Tabline address" });
    if (to.toLowerCase() === USDC_ADDRESS.toLowerCase()) throw new HTTPException(400, { message: "That's the USDC contract, not a wallet. Money sent there is lost." });

    // Check the balance first so a short balance fails cleanly, before anything is signed.
    const units = await publicClient.readContract({ address: USDC_ADDRESS, abi: erc20Abi, functionName: "balanceOf", args: [me.walletAddress as `0x${string}`] });
    if (units < BigInt(body.amountCents) * 10_000n) throw new HTTPException(402, { message: "That's more than your balance. Nothing was sent." });

    let txHash: Hash;
    try {
      txHash = await sendSponsoredUsdc({ privyId: c.get("privyId"), accessToken: c.get("accessToken"), from: me.walletAddress, to, amountCents: body.amountCents });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      throw new HTTPException(502, { message: `It didn't go through. Nothing was sent. (${msg})` });
    }
    const [row] = await db.insert(schema.walletTransfers).values({ userId: me.id, toAddress: to, amountCents: body.amountCents, txHash: txHash.toLowerCase() }).returning();
    return c.json({ transfer: row }, 201);
  });
