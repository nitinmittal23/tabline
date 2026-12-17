import { formatUsd } from "@tabline/core";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { Background } from "@/components/Background";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { balanceLabel, Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, Empty, ErrorText, SectionTitle } from "@/components/ui";
import { useGroups, useMe } from "@/lib/queries";
import { groupGradient } from "@/lib/groups";
import { colors, type as t } from "@/theme";

export default function Home() {
  const insets = useSafeAreaInsets();
  const me = useMe();
  const groups = useGroups();
  const totals = groups.data?.totals;
  const list = groups.data?.groups ?? [];

  // Friends across all groups, most recent groups first.
  const friends = new Map<string, { id: string; name: string; avatarUrl: string | null }>();
  for (const g of list) for (const m of g.members) if (m.id !== me.data?.user?.id && !friends.has(m.id)) friends.set(m.id, m);

  return (
    <View style={{ flex: 1 }}>
      <Background />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 110 }}
        refreshControl={<RefreshControl tintColor={colors.text} refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View>
            <Text style={[t.footnote, { color: colors.textSecondary }]}>Hi {me.data?.user?.name.split(" ")[0] ?? "there"}</Text>
            <Text style={[t.title, { color: colors.text }]}>Tabline</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Profile and wallet" onPress={() => router.push("/profile")}>
            <Avatar id={me.data?.user?.id ?? "me"} name={me.data?.user?.name ?? "?"} uri={me.data?.user?.avatarUrl} size={40} />
          </Pressable>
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

        {friends.size > 0 && (
          <>
            <SectionTitle>Friends</SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 16 }}>
              {[...friends.values()].map((f) => (
                <View key={f.id} style={{ alignItems: "center", gap: 6, width: 60 }}>
                  <Avatar id={f.id} name={f.name} uri={f.avatarUrl} size={54} />
                  <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 12 }}>
                    {f.name.split(" ")[0]}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </>
        )}

        <SectionTitle>Groups</SectionTitle>
        <ErrorText error={groups.error} />
        {!groups.isPending && list.length === 0 ? (
          <Glass>
            <Empty
              symbol="person.3.fill"
              title="No groups yet"
              body="Make a group for a trip, your flat or dinner, then invite friends with a link."
            />
          </Glass>
        ) : (
          list.length > 0 && (
            <Glass padded={false}>
              {list.map((g, i) => (
                <View key={g.id}>
                  {i > 0 && <Divider />}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${g.name}, ${balanceLabel(g.myBalanceCents)} ${formatUsd(Math.abs(g.myBalanceCents))}`}
                    onPress={() => router.push(`/groups/${g.id}`)}
                    style={({ pressed }) => [styles.groupRow, pressed && { backgroundColor: "rgba(255,255,255,0.05)" }]}
                  >
                    <SymbolTile symbol={g.symbol as SFSymbol} colors={groupGradient(g.symbol)} size={44} />
                    <View style={{ flex: 1, gap: 4 }}>
                      <Text style={[t.headline, { color: colors.text }]} numberOfLines={1}>
                        {g.name}
                      </Text>
                      <AvatarStack people={g.members} size={20} />
                    </View>
                    <View style={{ alignItems: "flex-end" }}>
                      <Text style={{ color: colors.textTertiary, fontSize: 12 }}>{balanceLabel(g.myBalanceCents)}</Text>
                      {g.myBalanceCents !== 0 && <Money cents={g.myBalanceCents} tone="auto" abs size={16} />}
                    </View>
                    <SymbolView name="chevron.right" size={13} tintColor={colors.textTertiary} />
                  </Pressable>
                </View>
              ))}
            </Glass>
          )
        )}
      </ScrollView>

      <View style={[styles.fab, { bottom: insets.bottom + 16 }]}>
        <PillButton title="New group" icon="plus" onPress={() => router.push("/groups/new")} />
      </View>
    </View>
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
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  splitRow: { flexDirection: "row", marginTop: 18, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  vr: { width: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginHorizontal: 16 },
  groupRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
  fab: { position: "absolute", left: 20, right: 20 },
});
