import { createPublicClient, http, parseEventLogs, erc20Abi, getAddress, type Hash } from "viem";
import { base, baseSepolia } from "viem/chains";
import { centsToUsdcUnits } from "@tabline/core";
import { env } from "../env.js";

export const chain = env.CHAIN === "base" ? base : baseSepolia;

/** Circle's native USDC on Base. */
export const USDC_ADDRESS = getAddress(
  env.CHAIN === "base" ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" : "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
);

export const publicClient = createPublicClient({ chain, transport: http(env.RPC_URL) });

export type VerifyResult =
  | { status: "confirmed"; blockNumber: bigint }
  | { status: "pending" }
  | { status: "failed"; reason: string };

/**
 * Checks that `txHash` is a successful USDC transfer of exactly `amountCents` from `from` to `to`.
 * Returns pending while the transaction is not yet mined.
 */
export async function verifyUsdcTransfer(args: {
  txHash: Hash;
  from: string;
  to: string;
  amountCents: number;
}): Promise<VerifyResult> {
  let receipt;
  try {
    receipt = await publicClient.getTransactionReceipt({ hash: args.txHash });
  } catch {
    return { status: "pending" };
  }
  if (receipt.status !== "success") return { status: "failed", reason: "Transaction reverted" };
  const logs = parseEventLogs({ abi: erc20Abi, eventName: "Transfer", logs: receipt.logs });
  const want = centsToUsdcUnits(args.amountCents);
  const match = logs.find(
    (l) =>
      getAddress(l.address) === USDC_ADDRESS &&
      getAddress(l.args.from) === getAddress(args.from) &&
      getAddress(l.args.to) === getAddress(args.to) &&
      l.args.value === want,
  );
  if (!match) return { status: "failed", reason: "No matching USDC transfer in this transaction" };
  return { status: "confirmed", blockNumber: receipt.blockNumber };
}
