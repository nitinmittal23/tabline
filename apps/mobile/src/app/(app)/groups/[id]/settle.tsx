import { formatUsd } from "@tabline/core";
import * as LocalAuthentication from "expo-local-authentication";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Address } from "viem";
import { Avatar } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { SlideToPay } from "@/components/SlideToPay";
import { ErrorText, IconButton, Screen } from "@/components/ui";
import { config, explorerTx } from "@/lib/config";
import { useGroup, useMe, useRecordSettlement, useVerifySettlement } from "@/lib/queries";
import { useSendUsdc, useUsdcBalance, useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

type Phase = { step: "ready" } | { step: "paying" } | { step: "done"; txHash: string; amountCents: number; confirmed: boolean };

const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Settle() {
  const { id, to } = useLocalSearchParams<{ id: string; to: string }>();
  const group = useGroup(id);
  const me = useMe();
  const { address } = useWallet();
  const balance = useUsdcBalance(address);
  const send = useSendUsdc();
  const record = useRecordSettlement(id);
  const verify = useVerifySettlement(id);
  const [phase, setPhase] = useState<Phase>({ step: "ready" });
  const [error, setError] = useState<unknown>();

  const myId = me.data?.user?.id;
  const recipient = group.data?.members.find((m) => m.id === to);
  const payer = group.data?.members.find((m) => m.id === myId);
  const owed = group.data?.plan.find((p) => p.fromUserId === myId && p.toUserId === to)?.amountCents ?? 0;
  const firstName = recipient?.name.split(" ")[0] ?? "them";
  const short_of = balance.data !== undefined && balance.data < owed;

  const pay = async () => {
    if (!recipient?.walletAddress) return;
    setError(undefined);
    const auth = await LocalAuthentication.authenticateAsync({ promptMessage: `Pay ${firstName} ${formatUsd(owed)}` });
    if (!auth.success) return;
    setPhase({ step: "paying" });
    try {
      const txHash = await send(recipient.walletAddress as Address, owed);
      const { settlement } = await record.mutateAsync({ toUserId: recipient.id, amountCents: owed, txHash });
      setPhase({ step: "done", txHash, amountCents: owed, confirmed: settlement.status === "confirmed" });
      // Base confirms in a couple of seconds; check a few times so balances update.
      let status = settlement.status;
      for (let i = 0; i < 8 && status === "pending"; i++) {
        await sleep(2500);
        status = (await verify.mutateAsync(settlement.id)).settlement.status;
      }
      if (status === "failed") throw new Error("The payment didn't go through on-chain. Nothing was recorded.");
      setPhase({ step: "done", txHash, amountCents: owed, confirmed: status === "confirmed" });
    } catch (e) {
      setError(e);
      setPhase({ step: "ready" });
    }
  };

  if (phase.step === "done") {
    return (
      <Screen
        variant="settle"
        scroll={false}
        footer={
          <View style={{ gap: 10 }}>
            <PillButton title="Done" onPress={() => router.back()} />
            <PillButton title="View on Basescan" variant="plain" size="md" onPress={() => WebBrowser.openBrowserAsync(explorerTx(phase.txHash))} />
          </View>
        }
      >
        <View style={styles.center}>
          <View style={styles.check}>
            <SymbolView name="checkmark" size={44} tintColor="#062B26" weight="bold" />
          </View>
          <Text style={[t.title, { color: colors.text, textAlign: "center" }]}>You paid {firstName}</Text>
          <Money cents={phase.amountCents} size={52} />
          <Text style={{ color: colors.textSecondary, textAlign: "center" }}>
            {phase.confirmed ? "Settled up. It's already in their wallet." : "Sent. Confirming on Base, this takes a few seconds."}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen
      variant="settle"
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={error} />
          {owed > 0 && recipient?.walletAddress ? (
            <SlideToPay
              label={`Slide to pay ${formatUsd(owed)}`}
              busy={phase.step === "paying"}
              disabled={short_of || !address}
              onComplete={pay}
            />
          ) : (
            <PillButton title="Close" variant="glass" onPress={() => router.back()} />
          )}
        </View>
      }
    >
      <View style={{ alignItems: "flex-end" }}>
        <IconButton symbol="xmark" label="Close" onPress={() => router.back()} />
      </View>

      <View style={styles.center}>
        <View style={styles.people}>
          {payer && <Avatar id={payer.id} name={payer.name} uri={payer.avatarUrl} size={64} />}
          <View style={styles.flow}>
            <View style={styles.dash} />
            <View style={styles.arrowBubble}>
              <SymbolView name="arrow.right" size={14} tintColor={colors.text} weight="bold" />
            </View>
            <View style={styles.dash} />
          </View>
          {recipient && <Avatar id={recipient.id} name={recipient.name} uri={recipient.avatarUrl} size={64} />}
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 16 }}>You pay {recipient?.name ?? "…"}</Text>
        <Money cents={owed} size={60} />
        <View style={styles.usdcPill}>
          <View style={styles.usdcDot}>
            <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>$</Text>
          </View>
          <Text style={{ color: colors.text, fontWeight: "600", fontSize: 13 }}>USDC on Base</Text>
        </View>
      </View>

      <Glass style={{ marginTop: 28 }}>
        <Detail label="From" value={address ? `Your wallet · ${short(address)}` : "Setting up your wallet…"} />
        <Detail
          label="Your balance"
          value={balance.data === undefined ? "…" : formatUsd(balance.data)}
          valueColor={short_of ? colors.rose : undefined}
        />
        <Detail label="To" value={recipient?.walletAddress ? `${firstName} · ${short(recipient.walletAddress)}` : `${firstName} has no wallet yet`} />
        <Detail label="Network fee" value={config.gasSponsored ? "Covered by Tabline" : "Under $0.01"} />
        <Detail label="Arrives" value="In seconds" last />
      </Glass>

      {short_of && (
        <Text style={styles.warn}>
          You need {formatUsd(owed - (balance.data ?? 0))} more USDC on Base. Send it to your wallet from the profile screen, then come back.
        </Text>
      )}
      {owed === 0 && group.data && <Text style={styles.warn}>You don't owe {firstName} anything in this group.</Text>}
    </Screen>
  );
}

function Detail({ label, value, valueColor, last }: { label: string; value: string; valueColor?: string; last?: boolean }) {
  return (
    <View style={[styles.detail, !last && styles.detailBorder]}>
      <Text style={{ color: colors.textSecondary, fontSize: 15 }}>{label}</Text>
      <Text style={{ color: valueColor ?? colors.text, fontSize: 15, fontWeight: "600", fontVariant: ["tabular-nums"] }} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: "center", gap: 12, marginTop: 24 },
  people: { flexDirection: "row", alignItems: "center", marginBottom: 8 },
  flow: { flexDirection: "row", alignItems: "center", width: 96 },
  dash: { flex: 1, height: 2, borderRadius: 1, backgroundColor: "rgba(255,255,255,0.25)" },
  arrowBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(124,92,255,0.6)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  usdcPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 30,
    borderRadius: 15,
    backgroundColor: "rgba(39,117,202,0.25)",
    borderWidth: 1,
    borderColor: "rgba(39,117,202,0.6)",
  },
  usdcDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.usdc, alignItems: "center", justifyContent: "center" },
  detail: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, gap: 12 },
  detailBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  warn: { color: colors.textSecondary, fontSize: 14, textAlign: "center", marginTop: 16 },
  check: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
    shadowColor: colors.mint,
    shadowOpacity: 0.6,
    shadowRadius: 24,
  },
});
