import { env } from "../env.js";

type PrivyUser = { linked_accounts?: { type: string; address?: string; email?: string; chain_type?: string }[] };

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
