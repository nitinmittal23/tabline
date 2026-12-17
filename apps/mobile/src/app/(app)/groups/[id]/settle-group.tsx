import { formatUsd } from "@tabline/core";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, ErrorText, NavBar, Screen, SectionTitle } from "@/components/ui";
import { useGroup, useMe } from "@/lib/queries";
import { colors, type as t } from "@/theme";

const first = (name: string) => name.split(" ")[0]!;

/**
 * The owner's view of settling a whole group: every payment still needed, who has already paid,
 * and one-tap reminders. Nobody's money moves without their own Face ID.
 */
export default function SettleGroup() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useGroup(id);
  const me = useMe();
  const myId = me.data?.user?.id ?? "";
  const data = q.data;

  if (!data) {
    return (
      <Screen>
        <NavBar title="Settle the group" />
        {q.error ? <ErrorText error={q.error} /> : <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />}
      </Screen>
    );
  }

  const name = (uid: string) => data.members.find((m) => m.id === uid)?.name ?? "Someone";
  const member = (uid: string) => data.members.find((m) => m.id === uid);
  const link = `tabline://groups/${id}/settle`;
  const outstanding = data.plan.reduce((a, p) => a + p.amountCents, 0);
  const paid = data.settlements.filter((s) => s.status === "confirmed").slice(0, 8);
  const pending = data.settlements.filter((s) => s.status === "pending");

  const remind = (fromId: string) => {
    const lines = data.plan.filter((p) => p.fromUserId === fromId).map((p) => `${formatUsd(p.amountCents)} to ${first(name(p.toUserId))}`);
    Share.share({
      message: `Hey ${first(name(fromId))}, settling up "${data.group.name}" on Tabline. You owe ${lines.join(" and ")}. One tap to pay: ${link}`,
    });
  };
  const remindAll = () => {
    const lines = data.plan.map((p) => `• ${first(name(p.fromUserId))} → ${first(name(p.toUserId))}: ${formatUsd(p.amountCents)}`);
    Share.share({ message: `Let's settle "${data.group.name}" on Tabline:\n${lines.join("\n")}\n\nOpen Tabline to pay in one tap: ${link}` });
  };

  return (
    <Screen
      footer={
        data.plan.length > 0 ? (
          <View style={{ gap: 10 }}>
            {data.plan.some((p) => p.fromUserId === myId) && (
              <PillButton title="Pay my share" icon="arrow.up.right" onPress={() => router.push({ pathname: "/groups/[id]/settle", params: { id } })} />
            )}
            <PillButton title="Remind everyone" icon="bell.badge" variant="glass" onPress={remindAll} />
          </View>
        ) : undefined
      }
    >
      <NavBar title="Settle the group" />

      <Glass contentStyle={{ alignItems: "center", gap: 6, paddingVertical: 20 }}>
        {data.plan.length === 0 ? (
          <>
            <SymbolView name="checkmark.seal.fill" size={32} tintColor={colors.mint} />
            <Text style={[t.headline, { color: colors.text }]}>Everyone's settled up</Text>
            <Text style={{ color: colors.textSecondary, textAlign: "center" }}>Nothing left to pay in {data.group.name}.</Text>
          </>
        ) : (
          <>
            <Text style={[t.caption, { color: colors.textTertiary }]}>Left to settle</Text>
            <Money cents={outstanding} size={40} />
            <Text style={{ color: colors.textSecondary }}>
              {data.plan.length} {data.plan.length === 1 ? "payment" : "payments"} settles everyone
            </Text>
          </>
        )}
      </Glass>

      {data.plan.length > 0 && (
        <>
          <SectionTitle>Still to pay</SectionTitle>
          <Glass contentStyle={{ paddingVertical: 6 }}>
            {data.plan.map((p, i) => {
              const from = member(p.fromUserId)!;
              const to = member(p.toUserId)!;
              const mine = p.fromUserId === myId;
              const waiting = pending.some((s) => s.fromUserId === p.fromUserId && s.toUserId === p.toUserId);
              return (
                <View key={`${p.fromUserId}-${p.toUserId}`}>
                  {i > 0 && <Divider />}
                  <View style={styles.row}>
                    <Avatar id={from.id} name={from.name} uri={from.avatarUrl} size={34} />
                    <SymbolView name="arrow.right" size={11} tintColor={colors.textTertiary} />
                    <Avatar id={to.id} name={to.name} uri={to.avatarUrl} size={34} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name} numberOfLines={1}>
                        {mine ? "You" : first(from.name)} → {p.toUserId === myId ? "you" : first(to.name)}
                      </Text>
                      <Text style={styles.sub}>{waiting ? "Payment confirming…" : formatUsd(p.amountCents)}</Text>
                    </View>
                    {mine ? (
                      <PillButton title="Pay" size="sm" onPress={() => router.push({ pathname: "/groups/[id]/settle", params: { id, to: p.toUserId } })} />
                    ) : (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remind ${from.name}`} onPress={() => remind(p.fromUserId)} style={styles.remind}>
                        <SymbolView name="bell" size={13} tintColor={colors.text} />
                        <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Remind</Text>
                      </Pressable>
                    )}
                  </View>
                </View>
              );
            })}
          </Glass>
          <Text style={styles.note}>Each person pays from their own wallet with Face ID. Tabline never moves anyone's money for them.</Text>
        </>
      )}

      {paid.length > 0 && (
        <>
          <SectionTitle>Already paid</SectionTitle>
          <Glass contentStyle={{ paddingVertical: 6 }}>
            {paid.map((s, i) => (
              <View key={s.id}>
                {i > 0 && <Divider />}
                <View style={styles.row}>
                  <SymbolView name="checkmark.circle.fill" size={22} tintColor={colors.mint} />
                  <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>
                    {s.fromUserId === myId ? "You" : first(name(s.fromUserId))} paid {s.toUserId === myId ? "you" : first(name(s.toUserId))}
                  </Text>
                  <Money cents={s.amountCents} size={15} />
                </View>
              </View>
            ))}
          </Glass>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10 },
  name: { color: colors.text, fontSize: 15, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 2 },
  remind: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.1)" },
  note: { color: colors.textTertiary, fontSize: 12, textAlign: "center", marginTop: 10, lineHeight: 17 },
});
