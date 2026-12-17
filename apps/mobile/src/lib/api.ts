import { usePrivy } from "@privy-io/expo";
import { useCallback } from "react";
import { config } from "./config";

export type User = { id: string; name: string; email: string | null; walletAddress: string | null; avatarUrl: string | null };

/** Someone I've saved, synced from my phone or added by hand. `user` is set when they're already on Tabline. */
export type SavedPerson = {
  email: string;
  name: string;
  favorite: boolean;
  user: { id: string; name: string; avatarUrl: string | null } | null;
};

export type GroupSummary = {
  id: string;
  name: string;
  symbol: string;
  members: { id: string; name: string; avatarUrl: string | null }[];
  myBalanceCents: number;
  lastActivityAt: string;
};

export type Friend = { id: string; name: string; avatarUrl: string | null; netCents: number; groupCount: number };

export type ActivityItem =
  | {
      kind: "expense";
      id: string;
      at: string;
      group: { id: string; name: string; symbol: string };
      description: string;
      category: string;
      amountCents: number;
      paidBy: { id: string; name: string };
      myShareCents: number;
      /** What this expense did to my balance: positive means I'm owed more. */
      myEffectCents: number;
    }
  | {
      kind: "payment";
      id: string;
      at: string;
      group: { id: string; name: string; symbol: string };
      amountCents: number;
      from: { id: string; name: string };
      to: { id: string; name: string };
      status: "pending" | "confirmed";
    };

export type SplitMode = "equal" | "exact" | "percent" | "shares" | "adjust";

export type GroupDetail = {
  group: { id: string; name: string; symbol: string; createdAt: string };
  members: { id: string; name: string; walletAddress: string | null; avatarUrl: string | null; role: "owner" | "member"; balanceCents: number }[];
  expenses: {
    id: string;
    description: string;
    category: string;
    amountCents: number;
    paidBy: string;
    splitMode: SplitMode;
    spentAt: string;
    createdBy: string;
    createdAt: string;
    updatedBy: string | null;
    updatedAt: string | null;
    /** inputValue is what was typed for this person: cents, basis points, a share weight or a +/- adjustment. */
    shares: { userId: string; cents: number; inputValue: number | null }[];
  }[];
  settlements: {
    id: string;
    fromUserId: string;
    toUserId: string;
    amountCents: number;
    txHash: string;
    status: "pending" | "confirmed" | "failed";
    createdAt: string;
  }[];
  plan: { fromUserId: string; toUserId: string; amountCents: number }[];
  chainId: number;
};

export type InvitePreview = {
  group: { id: string; name: string; symbol: string };
  inviterName: string;
  members: { id: string; name: string }[];
  alreadyMember: boolean;
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Returns a fetcher that attaches the Privy access token. */
export function useApi() {
  const { getAccessToken } = usePrivy();
  return useCallback(
    async <T,>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> => {
      const token = await getAccessToken();
      const send = () =>
        fetch(`${config.apiUrl}${path}`, {
          method: init.method ?? "GET",
          headers: {
            "content-type": "application/json",
            ...(token ? { authorization: `Bearer ${token}` } : {}),
          },
          body: init.body === undefined ? undefined : JSON.stringify(init.body),
        });
      let res: Response;
      try {
        res = await send();
      } catch {
        // One quiet retry covers a server restart or a network blip.
        await new Promise((r) => setTimeout(r, 1500));
        try {
          res = await send();
        } catch {
          throw new ApiError("Can't reach Tabline right now. Check your connection and try again.", 0);
        }
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new ApiError(data.error ?? `Request failed (${res.status})`, res.status);
      return data as T;
    },
    [getAccessToken],
  );
}
