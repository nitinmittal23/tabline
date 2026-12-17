import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { Background } from "@/components/Background";
import { Glass } from "@/components/Glass";
import { balanceLabel, Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, Empty, ErrorText, SectionTitle } from "@/components/ui";
import type { Friend } from "@/lib/api";
import { useGroups, useMe } from "@/lib/queries";
import { colors, type as t } from "@/theme";

/** Home: where you stand overall, and with each friend across all your groups. */
export default function Home() {
  const insets = useSafeAreaInsets();
  const me = useMe();
  const groups = useGroups();
  const totals = groups.data?.totals;
  const friends = groups.data?.friends ?? [];
  const owing = friends.filter((f) => f.netCents !== 0);
  const settled = friends.filter((f) => f.netCents === 0);

  return (
    <View style={{ flex: 1 }}>
      <Background />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl tintColor={colors.text} refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={{ marginTop: 8 }}>
          <Text style={[t.footnote, { color: colors.textSecondary }]}>Hi {me.data?.user?.name.split(" ")[0] ?? "there"}</Text>
          <Text style={[t.title, { color: colors.text }]}>Tabline</Text>
        </View>

        <Glass style={{ marginTop: 16 }} rounded={30}>
          <Text style={[t.caption, { color: colors.textTertiary }]}>Overall, {balanceLabel(totals?.netCents ?? 0)}</Text>
          {groups.isPending ? (
            <ActivityIndicator color={colors.text} style={{ marginVertical: 22, alignSelf: "flex-start" }} />
          ) : (
            <Money cents={totals?.netCents ?? 0} tone="auto" size={48} abs style={{ marginTop: 6 }} />
          )}
          <View style={styles.splitRow}>
            <Stat symbol="arrow.down.left" label="You are owed" cents={totals?.owedToMeCents ?? 0} color={colors.mint} />
            <View style={styles.vr} />
            <Stat symbol="arrow.up.right" label="You owe" cents={totals?.iOweCents ?? 0} color={colors.rose} />
          </View>
        </Glass>

        <ErrorText error={groups.error} />

        {!groups.isPending && friends.length === 0 ? (
          <Glass style={{ marginTop: 24 }}>
            <Empty
              symbol="person.2.fill"
              title="No friends here yet"
              body="Make a group for a trip, your flat or dinner. Everyone you split with shows up here."
              action={<PillButton title="New group" icon="plus" size="md" variant="glass" onPress={() => router.push("/groups/new")} />}
            />
          </Glass>
        ) : (
          <>
            {owing.length > 0 && <FriendList title="Balances" friends={owing} />}
            {settled.length > 0 && <FriendList title={owing.length ? "Settled up" : "Friends"} friends={settled} />}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function FriendList({ title, friends }: { title: string; friends: Friend[] }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <Glass contentStyle={{ paddingVertical: 6 }}>
        {friends.map((f, i) => (
          <View key={f.id}>
            {i > 0 && <Divider />}
            <View style={styles.row}>
              <Avatar id={f.id} name={f.name} uri={f.avatarUrl} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {f.name}
                </Text>
                <Text style={styles.sub}>
                  {f.groupCount} {f.groupCount === 1 ? "group" : "groups"} together
                </Text>
              </View>
              {f.netCents === 0 ? (
                <Text style={styles.sub}>settled up</Text>
              ) : (
                <View style={{ alignItems: "flex-end" }}>
                  <Text style={styles.small}>{f.netCents > 0 ? "owes you" : "you owe"}</Text>
                  <Money cents={f.netCents} tone="auto" abs size={16} />
                </View>
              )}
            </View>
          </View>
        ))}
      </Glass>
    </>
  );
}

function Stat({ symbol, label, cents, color }: { symbol: SFSymbol; label: string; cents: number; color: string }) {
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <SymbolView name={symbol} size={12} tintColor={color} weight="bold" />
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{label}</Text>
      </View>
      <Money cents={cents} size={20} style={{ color }} />
    </View>
  );
}

const styles = StyleSheet.create({
  splitRow: { flexDirection: "row", marginTop: 18, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  vr: { width: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginHorizontal: 16 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 2 },
  small: { color: colors.textTertiary, fontSize: 12 },
});
