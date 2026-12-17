import { formatUsd } from "@tabline/core";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Background } from "@/components/Background";
import { CategoryIcon } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { Divider, Empty, ErrorText, SectionTitle } from "@/components/ui";
import type { ActivityItem } from "@/lib/api";
import { useActivity, useMe } from "@/lib/queries";
import { colors, type as t } from "@/theme";

/** Everything that happened across your groups, newest first, grouped by day. */
export default function Activity() {
  const insets = useSafeAreaInsets();
  const q = useActivity();
  const me = useMe();
  const myId = me.data?.user?.id ?? "";
  const items = q.data?.items ?? [];

  const days: { label: string; items: ActivityItem[] }[] = [];
  for (const item of items) {
    const label = dayLabel(new Date(item.at));
    const last = days[days.length - 1];
    if (last?.label === label) last.items.push(item);
    else days.push({ label, items: [item] });
  }

  return (
    <View style={{ flex: 1 }}>
      <Background />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl tintColor={colors.text} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[t.title, { color: colors.text, marginTop: 8 }]}>Activity</Text>
        <ErrorText error={q.error} />
        {q.isPending ? (
          <ActivityIndicator color={colors.text} style={{ marginTop: 40 }} />
        ) : items.length === 0 ? (
          <Glass style={{ marginTop: 16 }}>
            <Empty symbol="list.bullet.rectangle" title="Nothing yet" body="Expenses and payments from all your groups show up here." />
          </Glass>
        ) : (
          days.map((d) => (
            <View key={d.label}>
              <SectionTitle>{d.label}</SectionTitle>
              <Glass padded={false}>
                {d.items.map((item, i) => (
                  <View key={item.id}>
                    {i > 0 && <Divider />}
                    <Row item={item} myId={myId} />
                  </View>
                ))}
              </Glass>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

function Row({ item, myId }: { item: ActivityItem; myId: string }) {
  const who = (p: { id: string; name: string }) => (p.id === myId ? "You" : p.name.split(" ")[0]);
  const open = () =>
    item.kind === "expense"
      ? router.push({ pathname: "/groups/[id]/expense/[expenseId]", params: { id: item.group.id, expenseId: item.id } })
      : router.push(`/groups/${item.group.id}`);

  if (item.kind === "payment") {
    const mine = item.from.id === myId || item.to.id === myId;
    return (
      <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
        <View style={styles.payIcon}>
          <SymbolView name="arrow.left.arrow.right" size={16} tintColor="#062B26" weight="bold" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.title} numberOfLines={1}>
            {who(item.from)} paid {item.to.id === myId ? "you" : who(item.to)}
          </Text>
          <Text style={styles.sub} numberOfLines={1}>
            {item.group.name}
            {item.status === "pending" ? " · confirming" : ""}
          </Text>
        </View>
        <Money cents={item.amountCents} size={15} tone={mine ? (item.to.id === myId ? "mint" : "neutral") : "neutral"} />
      </Pressable>
    );
  }

  return (
    <Pressable accessibilityRole="button" onPress={open} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <CategoryIcon id={item.category} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.title} numberOfLines={1}>
          {item.description}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {who(item.paidBy)} paid {formatUsd(item.amountCents)} · {item.group.name}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {item.myEffectCents > 0 ? (
          <>
            <Text style={styles.small}>you lent</Text>
            <Money cents={item.myEffectCents} tone="mint" size={15} />
          </>
        ) : item.myEffectCents < 0 ? (
          <>
            <Text style={styles.small}>you borrowed</Text>
            <Money cents={-item.myEffectCents} tone="rose" size={15} />
          </>
        ) : item.myShareCents > 0 ? (
          <>
            <Text style={styles.small}>your share</Text>
            <Money cents={item.myShareCents} size={15} />
          </>
        ) : (
          <Text style={styles.small}>not involved</Text>
        )}
      </View>
    </Pressable>
  );
}

function dayLabel(d: Date) {
  const today = new Date();
  const yesterday = new Date(Date.now() - 86_400_000);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  pressed: { backgroundColor: "rgba(255,255,255,0.05)" },
  title: { color: colors.text, fontSize: 15, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13 },
  small: { color: colors.textTertiary, fontSize: 12 },
  payIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.mint },
});
