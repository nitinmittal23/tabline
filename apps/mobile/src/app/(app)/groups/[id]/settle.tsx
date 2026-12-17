import { formatUsd, parseAmount, simplifyDebts } from "@tabline/core";
import * as Haptics from "expo-haptics";
import * as LocalAuthentication from "expo-local-authentication";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useMemo, useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import type { Address } from "viem";
import { Avatar } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Segmented } from "@/components/Segmented";
import { SlideToPay } from "@/components/SlideToPay";
import { Divider, ErrorText, IconButton, Screen, SectionTitle } from "@/components/ui";
import type { GroupDetail } from "@/lib/api";
import { config, explorerTx } from "@/lib/config";
import { useGroup, useMe, usePayFromAnotherWallet, useRecordSettlement, useVerifySettlement } from "@/lib/queries";
import { useSendUsdc, useUsdcBalance, useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

type Member = GroupDetail["members"][number];
type Payment = { to: Member; amountCents: number };
type Sent = Payment & { txHash?: string; status: "waiting" | "sending" | "pending" | "confirmed" | "failed" };
type Mode = "all" | "custom";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const first = (name: string) => name.split(" ")[0]!;

/**
 * Settle up in one go. "Everything" pays every person the simplified plan says you owe, after a
 * single Face ID. "Custom" pays any member any amount; the plan then rebalances around it.
 */
export default function Settle() {
  const { id, to } = useLocalSearchParams<{ id: string; to?: string }>();
  const group = useGroup(id);
  const me = useMe();
  const { address } = useWallet();
  const balance = useUsdcBalance(address);
  const send = useSendUsdc();
  const record = useRecordSettlement(id);
  const verify = useVerifySettlement(id);

  const myId = me.data?.user?.id ?? "";
  const data = group.data;
  const members = data?.members ?? [];
  const byId = useMemo(() => new Map(members.map((m) => [m.id, m])), [members]);
  const myPlan: Payment[] = (data?.plan ?? [])
    .filter((p) => p.fromUserId === myId)
    .map((p) => ({ to: byId.get(p.toUserId)!, amountCents: p.amountCents }))
    .filter((p) => p.to);

  const [mode, setMode] = useState<Mode>(to || myPlan.length === 0 ? "custom" : "all");
  const [recipientId, setRecipientId] = useState<string | undefined>(to);
  const [amountText, setAmountText] = useState("");
  const [sent, setSent] = useState<Sent[] | null>(null);
  const [error, setError] = useState<unknown>();

  const others = members.filter((m) => m.id !== myId);
  const recipient = recipientId ? byId.get(recipientId) : undefined;
  const suggested = (uid: string) => myPlan.find((p) => p.to.id === uid)?.amountCents ?? 0;
  const customAmount = parseAmount(amountText) ?? (recipient ? suggested(recipient.id) : 0);

  const payments: Payment[] = mode === "all" ? myPlan : recipient && customAmount > 0 ? [{ to: recipient, amountCents: customAmount }] : [];
  const total = payments.reduce((a, p) => a + p.amountCents, 0);
  const shortBy = balance.data !== undefined ? Math.max(0, total - balance.data) : 0;
  const missingWallet = payments.find((p) => !p.to.walletAddress);

  // What the group looks like after these payments, so nobody is surprised by who owes whom next.
  const impact = useMemo(() => {
    if (!data || payments.length === 0) return null;
    const net = new Map(data.members.map((m) => [m.id, m.balanceCents]));
    for (const p of payments) {
      net.set(myId, (net.get(myId) ?? 0) + p.amountCents);
      net.set(p.to.id, (net.get(p.to.id) ?? 0) - p.amountCents);
    }
    const plan = simplifyDebts(net);
    const myAfter = net.get(myId) ?? 0;
    // Paying someone you don't owe can push a debt onto them; call that out.
    const shifted = payments
      .map((p) => ({ who: p.to, before: p.to.balanceCents, after: net.get(p.to.id) ?? 0 }))
      .filter((x) => x.after < Math.min(0, x.before));
    return { plan, myAfter, shifted };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, myId, mode, recipientId, customAmount]);

  const pay = async () => {
    setError(undefined);
    const label = payments.length === 1 ? `Pay ${first(payments[0]!.to.name)} ${formatUsd(total)}` : `Pay ${payments.length} people ${formatUsd(total)}`;
    const auth = await LocalAuthentication.authenticateAsync({ promptMessage: label });
    if (!auth.success) return;
    const list: Sent[] = payments.map((p) => ({ ...p, status: "waiting" }));
    const update = (i: number, patch: Partial<Sent>) => {
      list[i] = { ...list[i]!, ...patch };
      setSent([...list]);
    };
    setSent([...list]);
    const recorded: { i: number; settlementId: string }[] = [];
    for (let i = 0; i < list.length; i++) {
      update(i, { status: "sending" });
      try {
        const txHash = await send(list[i]!.to.walletAddress as Address, list[i]!.amountCents);
        const { settlement } = await record.mutateAsync({ toUserId: list[i]!.to.id, amountCents: list[i]!.amountCents, txHash });
        update(i, { txHash, status: settlement.status === "confirmed" ? "confirmed" : "pending" });
        if (settlement.status !== "confirmed") recorded.push({ i, settlementId: settlement.id });
      } catch (e) {
        update(i, { status: "failed" });
        setError(e);
        break; // Stop here: anything already sent stays recorded, nothing after it is attempted.
      }
    }
    // Base confirms in a couple of seconds; check a few times so balances update.
    for (let round = 0; round < 8 && recorded.length; round++) {
      await sleep(2500);
      for (const r of [...recorded]) {
        const status = (await verify.mutateAsync(r.settlementId)).settlement.status;
        if (status === "pending") continue;
        update(r.i, { status: status === "confirmed" ? "confirmed" : "failed" });
        recorded.splice(recorded.indexOf(r), 1);
      }
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  // Pay this one debt from MetaMask, Coinbase Wallet or any wallet through a one-time x402 link.
  const external = usePayFromAnotherWallet(id);
  const payExternally = () => {
    const p = payments[0];
    if (!p) return;
    external.mutate(
      { toUserId: p.to.id, amountCents: p.amountCents },
      {
        onSuccess: ({ url }) => {
          const bare = url.replace(/^https?:\/\//, "");
          const options = [
            { text: "Open in MetaMask", onPress: () => Linking.openURL(`https://metamask.app.link/dapp/${bare}`) },
            { text: "Open in Coinbase Wallet", onPress: () => Linking.openURL(`https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(url)}`) },
            { text: "Copy link", onPress: () => Clipboard.setStringAsync(url) },
            { text: "Cancel", style: "cancel" as const },
          ];
          Alert.alert(
            `Pay ${first(p.to.name)} ${formatUsd(p.amountCents)} from another wallet`,
            "Opens a one-time checkout in your wallet. It works once and expires in 1 hour. Your balance updates as soon as it's paid.",
            options,
          );
        },
        onError: (e) => setError(e),
      },
    );
  };

  if (sent) return <Progress sent={sent} error={error} />;

  const canPay = payments.length > 0 && !missingWallet && shortBy === 0 && !!address;

  return (
    <Screen
      variant="settle"
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={error} />
          {payments.length > 0 ? (
            <>
              <SlideToPay
                label={payments.length > 1 ? `Slide to pay ${payments.length} people · ${formatUsd(total)}` : `Slide to pay ${formatUsd(total)}`}
                disabled={!canPay}
                onComplete={pay}
              />
              {payments.length === 1 && (
                <PillButton
                  title="Pay from another wallet"
                  icon="wallet.pass"
                  variant="plain"
                  size="md"
                  loading={external.isPending}
                  onPress={payExternally}
                />
              )}
            </>
          ) : (
            <PillButton title="Close" variant="glass" onPress={() => router.back()} />
          )}
        </View>
      }
    >
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Text style={[t.title, { color: colors.text }]}>Settle up</Text>
        <IconButton symbol="xmark" label="Close" onPress={() => router.back()} />
      </View>

      <View style={{ marginTop: 18 }}>
        <Segmented
          options={[
            { value: "all", label: myPlan.length ? `Everything · ${formatUsd(myPlan.reduce((a, p) => a + p.amountCents, 0))}` : "Everything" },
            { value: "custom", label: "Custom" },
          ]}
          value={mode}
          onChange={setMode}
        />
      </View>

      {mode === "all" ? (
        myPlan.length === 0 ? (
          <Glass style={{ marginTop: 16 }} contentStyle={{ alignItems: "center", gap: 8, paddingVertical: 22 }}>
            <SymbolView name="checkmark.seal.fill" size={30} tintColor={colors.mint} />
            <Text style={[t.headline, { color: colors.text }]}>You don't owe anyone here</Text>
            <Text style={{ color: colors.textSecondary, textAlign: "center" }}>You can still pay someone with Custom.</Text>
          </Glass>
        ) : (
          <>
            <Text style={styles.hint}>One Face ID pays everyone you owe in this group, using the simplest set of payments.</Text>
            <Glass contentStyle={{ paddingVertical: 6 }}>
              {myPlan.map((p, i) => (
                <View key={p.to.id}>
                  {i > 0 && <Divider />}
                  <View style={styles.row}>
                    <Avatar id={p.to.id} name={p.to.name} uri={p.to.avatarUrl} size={40} />
                    <Text style={[styles.name, { flex: 1 }]}>{p.to.name}</Text>
                    <Money cents={p.amountCents} size={17} />
                  </View>
                </View>
              ))}
            </Glass>
          </>
        )
      ) : (
        <>
          <SectionTitle>Pay</SectionTitle>
          <Glass contentStyle={{ paddingVertical: 6 }}>
            {others.length === 0 && <Text style={{ color: colors.textSecondary, paddingVertical: 12 }}>There's no one else in this group yet.</Text>}
            {[...others]
              .sort((a, b) => suggested(b.id) - suggested(a.id))
              .map((m, i) => {
                const owe = suggested(m.id);
                const on = m.id === recipientId;
                return (
                  <View key={m.id}>
                    {i > 0 && <Divider />}
                    <Pressable
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => {
                        Haptics.selectionAsync();
                        setRecipientId(m.id);
                        setAmountText(owe ? (owe / 100).toFixed(2) : "");
                      }}
                      style={styles.row}
                    >
                      <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={40} />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name}>{m.name}</Text>
                        <Text style={styles.sub}>{owe ? `You owe ${formatUsd(owe)}` : "Not in your plan"}</Text>
                      </View>
                      <SymbolView name={on ? "checkmark.circle.fill" : "circle"} size={24} tintColor={on ? colors.mint : colors.textTertiary} />
                    </Pressable>
                  </View>
                );
              })}
          </Glass>

          {recipient && (
            <>
              <SectionTitle>Amount</SectionTitle>
              <Glass contentStyle={styles.amountRow}>
                <Text style={styles.dollar}>$</Text>
                <TextInput
                  value={amountText}
                  onChangeText={(v) => setAmountText(v.replace(/[^0-9.]/g, ""))}
                  placeholder={suggested(recipient.id) ? (suggested(recipient.id) / 100).toFixed(2) : "0.00"}
                  placeholderTextColor={colors.textTertiary}
                  keyboardType="decimal-pad"
                  keyboardAppearance="dark"
                  selectionColor={colors.iris}
                  accessibilityLabel={`Amount to pay ${recipient.name}`}
                  style={styles.amountInput}
                />
                {suggested(recipient.id) > 0 && (
                  <Pressable accessibilityRole="button" onPress={() => setAmountText((suggested(recipient.id) / 100).toFixed(2))} style={styles.fullChip}>
                    <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Full</Text>
                  </Pressable>
                )}
              </Glass>
            </>
          )}
        </>
      )}

      {impact && (
        <>
          <SectionTitle>After this</SectionTitle>
          <Glass contentStyle={{ gap: 10 }}>
            <Text style={{ color: colors.text, fontWeight: "600" }}>
              {impact.myAfter === 0
                ? "You'll be settled up in this group."
                : impact.myAfter < 0
                  ? `You'll still owe ${formatUsd(-impact.myAfter)}.`
                  : `You'll be owed ${formatUsd(impact.myAfter)} back.`}
            </Text>
            {impact.plan
              .filter((p) => p.fromUserId !== myId)
              .slice(0, 4)
              .map((p) => (
                <Text key={`${p.fromUserId}-${p.toUserId}`} style={{ color: colors.textSecondary }}>
                  {p.toUserId === myId
                    ? `${first(byId.get(p.fromUserId)?.name ?? "Someone")} will owe you ${formatUsd(p.amountCents)}`
                    : `${first(byId.get(p.fromUserId)?.name ?? "Someone")} will owe ${first(byId.get(p.toUserId)?.name ?? "someone")} ${formatUsd(p.amountCents)}`}
                </Text>
              ))}
            {impact.shifted.map((s) => (
              <View key={s.who.id} style={styles.warnBox}>
                <SymbolView name="exclamationmark.triangle.fill" size={14} tintColor="#FFC15C" />
                <Text style={{ color: "#FFD796", flex: 1, fontSize: 13 }}>
                  {first(s.who.name)} will owe {formatUsd(-s.after)} after this{s.before < 0 ? ` (up from ${formatUsd(-s.before)})` : ""}. Let them know before you pay.
                </Text>
              </View>
            ))}
          </Glass>
        </>
      )}

      {payments.length > 0 && (
        <Glass style={{ marginTop: 16 }}>
          <Detail label="Your USDC" value={balance.data === undefined ? "…" : formatUsd(balance.data)} valueColor={shortBy ? colors.rose : undefined} />
          <Detail label="Network fee" value={config.gasSponsored ? "Covered by Tabline" : "Under $0.01 each"} />
          <Detail label="Arrives" value="In seconds" last />
        </Glass>
      )}
      {shortBy > 0 && (
        <View style={{ alignItems: "center", gap: 10, marginTop: 14 }}>
          <Text style={styles.warn}>You need {formatUsd(shortBy)} more USDC, or pay part of it with Custom.</Text>
          <PillButton title="Add funds" icon="plus" size="sm" variant="glass" onPress={() => router.push("/add-funds")} />
        </View>
      )}
      {missingWallet && <Text style={styles.warn}>{first(missingWallet.to.name)} hasn't set up a wallet yet, so they can't be paid in USDC.</Text>}
    </Screen>
  );
}

function Progress({ sent, error }: { sent: Sent[]; error: unknown }) {
  const done = sent.every((s) => s.status === "confirmed" || s.status === "failed") || !!error;
  const ok = sent.filter((s) => s.status === "confirmed" || s.status === "pending");
  const total = ok.reduce((a, s) => a + s.amountCents, 0);
  return (
    <Screen variant="settle" footer={done ? <PillButton title="Done" onPress={() => router.back()} /> : undefined}>
      <View style={{ alignItems: "center", gap: 10, marginTop: 30, marginBottom: 20 }}>
        <View style={[styles.check, !done && { backgroundColor: "rgba(124,92,255,0.6)", shadowColor: colors.iris }]}>
          <SymbolView name={done ? "checkmark" : "arrow.up.right"} size={40} tintColor={done ? "#062B26" : "#fff"} weight="bold" />
        </View>
        <Text style={[t.title, { color: colors.text }]}>{done ? (error ? "Partly paid" : "Settled") : "Paying…"}</Text>
        <Money cents={total} size={44} />
      </View>
      <ErrorText error={error} />
      <Glass contentStyle={{ paddingVertical: 6 }} style={{ marginTop: 12 }}>
        {sent.map((s, i) => (
          <View key={s.to.id}>
            {i > 0 && <Divider />}
            <View style={styles.row}>
              <Avatar id={s.to.id} name={s.to.name} uri={s.to.avatarUrl} size={36} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name}>{s.to.name}</Text>
                <Text style={styles.sub}>
                  {{ waiting: "Waiting", sending: "Sending…", pending: "Confirming on Base…", confirmed: "Paid", failed: "Didn't go through" }[s.status]}
                </Text>
              </View>
              <Money cents={s.amountCents} size={16} />
              {s.txHash && (
                <Pressable accessibilityRole="link" accessibilityLabel="View on Basescan" hitSlop={8} onPress={() => WebBrowser.openBrowserAsync(explorerTx(s.txHash!))}>
                  <SymbolView name="arrow.up.right.square" size={18} tintColor={colors.textTertiary} />
                </Pressable>
              )}
            </View>
          </View>
        ))}
      </Glass>
      {error ? <Text style={styles.warn}>Anything marked Paid went through and is recorded. Try the rest again from Settle up.</Text> : null}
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
  hint: { color: colors.textTertiary, fontSize: 13, lineHeight: 18, marginTop: 14, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 2 },
  amountRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 10 },
  dollar: { color: colors.textSecondary, fontSize: 28, fontWeight: "600" },
  amountInput: { flex: 1, color: colors.text, fontSize: 34, fontWeight: "700", fontVariant: ["tabular-nums"] },
  fullChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)" },
  warnBox: { flexDirection: "row", gap: 8, alignItems: "flex-start", padding: 10, borderRadius: 12, backgroundColor: "rgba(255,193,92,0.12)" },
  detail: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 12, gap: 12 },
  detailBorder: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline },
  warn: { color: colors.textSecondary, fontSize: 14, textAlign: "center", marginTop: 14 },
  check: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.mint,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.mint,
    shadowOpacity: 0.6,
    shadowRadius: 24,
  },
});
