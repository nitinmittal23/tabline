import { env } from "../env.js";

type PrivyUser = { linked_accounts?: { type: string; address?: string; chain_type?: string }[] };

/** Asks Privy whether `address` is one of this user's linked Ethereum wallets. */
export async function privyUserOwnsWallet(privyId: string, address: string): Promise<boolean> {
  const res = await fetch(`https://api.privy.io/v1/users/${encodeURIComponent(privyId)}`, {
    headers: {
      authorization: `Basic ${Buffer.from(`${env.PRIVY_APP_ID}:${env.PRIVY_APP_SECRET}`).toString("base64")}`,
      "privy-app-id": env.PRIVY_APP_ID,
    },
  });
  if (!res.ok) throw new Error(`Privy user lookup failed (${res.status})`);
  const user = (await res.json()) as PrivyUser;
  return (user.linked_accounts ?? []).some(
    (a) => a.type === "wallet" && a.chain_type === "ethereum" && a.address?.toLowerCase() === address.toLowerCase(),
  );
}
