import { base, baseSepolia } from "viem/chains";

export const config = {
  privyAppId: process.env.EXPO_PUBLIC_PRIVY_APP_ID ?? "",
  privyClientId: process.env.EXPO_PUBLIC_PRIVY_CLIENT_ID,
  apiUrl: (process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:8787").replace(/\/$/, ""),
  /** Try Privy gas sponsorship first (set EXPO_PUBLIC_GAS_SPONSORED=false to skip). */
  gasSponsored: process.env.EXPO_PUBLIC_GAS_SPONSORED !== "false",
  chainName: (process.env.EXPO_PUBLIC_CHAIN === "base" ? "base" : "base-sepolia") as "base" | "base-sepolia",
};

export const chain = config.chainName === "base" ? base : baseSepolia;

/** Circle's native USDC on Base / Base Sepolia. */
export const USDC_ADDRESS =
  config.chainName === "base" ? "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" : "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

export const explorerTx = (hash: string) =>
  `${config.chainName === "base" ? "https://basescan.org" : "https://sepolia.basescan.org"}/tx/${hash}`;
