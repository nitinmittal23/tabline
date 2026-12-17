import { isUnifiedWallet, rpc, useEmbeddedEthereumWallet, usePrivy, usePrivyClient, type LinkedAccountEmbeddedWallet } from "@privy-io/expo";
import { centsToUsdcUnits, usdcUnitsToCents } from "@tabline/core";
import { useQuery } from "@tanstack/react-query";
import { useCallback } from "react";
import { createPublicClient, encodeFunctionData, erc20Abi, http, numberToHex, toHex, type Address, type Hash } from "viem";
import { chain, config, USDC_ADDRESS } from "./config";

export const publicClient = createPublicClient({ chain, transport: http() });

export function useWallet() {
  const { wallets, create } = useEmbeddedEthereumWallet();
  const wallet = wallets[0];
  return { wallet, address: wallet?.address as Address | undefined, create };
}

export function useUsdcBalance(address?: string) {
  return useQuery({
    queryKey: ["usdc", address],
    enabled: !!address,
    refetchInterval: 20_000,
    queryFn: async () => {
      const units = await publicClient.readContract({
        address: USDC_ADDRESS,
        abi: erc20Abi,
        functionName: "balanceOf",
        args: [address as Address],
      });
      return usdcUnitsToCents(units);
    },
  });
}

/**
 * Sends USDC straight from the user's embedded wallet to `to`. Non-custodial: the key stays in
 * Privy's wallet, and Tabline's server only reads the result on-chain.
 *
 * Gas: first tries Privy's gas sponsorship (enable it for Base in the Privy dashboard), so people
 * only ever need USDC. If sponsorship isn't set up, it falls back to a normal send where the
 * wallet pays a tiny amount of ETH for gas.
 */
export function useSendUsdc() {
  const { wallet } = useWallet();
  const { user } = usePrivy();
  const client = usePrivyClient();

  return useCallback(
    async (to: Address, amountCents: number): Promise<Hash> => {
      if (!wallet) throw new Error("Your wallet isn't ready yet");
      const data = encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, centsToUsdcUnits(amountCents)] });

      const account = user?.linked_accounts.find(
        (a): a is LinkedAccountEmbeddedWallet =>
          a.type === "wallet" && "wallet_client_type" in a && a.wallet_client_type === "privy" &&
          a.chain_type === "ethereum" && a.address.toLowerCase() === wallet.address.toLowerCase(),
      );
      if (config.gasSponsored && account && isUnifiedWallet(account)) {
        try {
          const res = await rpc(client, (...args) => client.embeddedWallet.signWithUserSigner(...args), {
            wallet_id: account.id,
            chain_type: "ethereum",
            method: "eth_sendTransaction",
            caip2: `eip155:${chain.id}`,
            sponsor: true,
            params: { transaction: { from: wallet.address, to: USDC_ADDRESS, chain_id: toHex(chain.id), data } },
          });
          if (res.data && "hash" in res.data) return res.data.hash as Hash;
        } catch (e) {
          console.warn("[tabline] Sponsored send failed, falling back to a wallet-paid send", e);
        }
      }

      const provider = await wallet.getProvider();
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: numberToHex(chain.id) }] });
      return (await provider.request({
        method: "eth_sendTransaction",
        params: [{ from: wallet.address, to: USDC_ADDRESS, data }],
      })) as Hash;
    },
    [wallet, user, client],
  );
}
