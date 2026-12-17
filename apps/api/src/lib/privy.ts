import { PrivyClient } from "@privy-io/node";
import { encodeFunctionData, erc20Abi, type Hash } from "viem";
import { centsToUsdcUnits } from "@tabline/core";
import { env } from "../env.js";
import { chain, USDC_ADDRESS } from "./chain.js";

const client = new PrivyClient({ appId: env.PRIVY_APP_ID, appSecret: env.PRIVY_APP_SECRET });

type PrivyUser = {
  linked_accounts?: { type: string; id?: string; address?: string; email?: string; chain_type?: string; wallet_client_type?: string }[];
};

async function fetchPrivyUser(privyId: string): Promise<PrivyUser> {
  const res = await fetch(`https://api.privy.io/v1/users/${encodeURIComponent(privyId)}`, {
    headers: {
      authorization: `Basic ${Buffer.from(`${env.PRIVY_APP_ID}:${env.PRIVY_APP_SECRET}`).toString("base64")}`,
      "privy-app-id": env.PRIVY_APP_ID,
    },
  });
  if (!res.ok) throw new Error(`Privy user lookup failed (${res.status})`);
  return (await res.json()) as PrivyUser;
}

/** False when this id doesn't belong to the current Privy app (for example, after moving to a new app). */
export async function privyUserExists(privyId: string): Promise<boolean> {
  const res = await fetch(`https://api.privy.io/v1/users/${encodeURIComponent(privyId)}`, {
    headers: {
      authorization: `Basic ${Buffer.from(`${env.PRIVY_APP_ID}:${env.PRIVY_APP_SECRET}`).toString("base64")}`,
      "privy-app-id": env.PRIVY_APP_ID,
    },
  });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(`Privy user lookup failed (${res.status})`);
  return true;
}

/**
 * Emails this Privy user has proven they own, from email login, Google or Apple, lowercased.
 * Read from Privy, never from the app, so nobody can claim someone else's address.
 */
export async function privyVerifiedEmails(privyId: string): Promise<string[]> {
  const user = await fetchPrivyUser(privyId);
  const emails = (user.linked_accounts ?? [])
    .map((a) => (a.type === "email" ? a.address : a.type === "google_oauth" || a.type === "apple_oauth" ? a.email : undefined))
    .filter((e): e is string => !!e)
    .map((e) => e.trim().toLowerCase());
  return [...new Set(emails)];
}

/** Asks Privy whether `address` is one of this user's linked Ethereum wallets. */
export async function privyUserOwnsWallet(privyId: string, address: string): Promise<boolean> {
  const user = await fetchPrivyUser(privyId);
  return (user.linked_accounts ?? []).some(
    (a) => a.type === "wallet" && a.chain_type === "ethereum" && a.address?.toLowerCase() === address.toLowerCase(),
  );
}

/**
 * Sends USDC from the user's own Privy wallet with gas covered by Privy. The user's access token
 * authorises it, so the server can only move money the signed-in person asked to move.
 */
export async function sendSponsoredUsdc(args: { privyId: string; accessToken: string; from: string; to: string; amountCents: number }): Promise<Hash> {
  const user = await fetchPrivyUser(args.privyId);
  const wallet = (user.linked_accounts ?? []).find(
    (a) => a.type === "wallet" && a.wallet_client_type === "privy" && a.address?.toLowerCase() === args.from.toLowerCase(),
  );
  if (!wallet?.id) throw new Error("Your Tabline wallet wasn't found");
  const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [args.to as `0x${string}`, centsToUsdcUnits(args.amountCents)] });
  const res = await client.wallets().ethereum().sendTransaction(wallet.id, {
    caip2: `eip155:${chain.id}`,
    sponsor: true,
    params: { transaction: { to: USDC_ADDRESS, data, chain_id: chain.id } },
    authorization_context: { user_jwts: [args.accessToken] },
  });
  return res.hash as Hash;
}
