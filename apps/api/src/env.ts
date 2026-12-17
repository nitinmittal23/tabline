import { z } from "zod";

const Env = z.object({
  PORT: z.coerce.number().default(8787),
  DATABASE_URL: z.string().min(1),
  PRIVY_APP_ID: z.string().min(1),
  /** Privy app secret, used server-side to confirm a wallet really belongs to the signed-in user. */
  PRIVY_APP_SECRET: z.string().min(1),
  /** The verification key (PEM) from the Privy dashboard, under App settings → Basics. */
  PRIVY_VERIFICATION_KEY: z.string().min(1).transform((k) => k.replace(/\\n/g, "\n")),
  /** "base" for mainnet, "base-sepolia" while testing. Must match the app. */
  CHAIN: z.enum(["base", "base-sepolia"]).default("base-sepolia"),
  RPC_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  /** Public link used in invite messages; deep links open the app. */
  INVITE_BASE_URL: z.string().default("tabline://i"),
  /** Public base URL for pay links. Use a tunnel or your deployed domain so friends' phones can reach it. */
  PUBLIC_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  /** x402 facilitator that verifies and settles payments. The public one supports Base Sepolia. */
  X402_FACILITATOR_URL: z.string().url().default("https://x402.org/facilitator"),
});

export const env = Env.parse(process.env);
