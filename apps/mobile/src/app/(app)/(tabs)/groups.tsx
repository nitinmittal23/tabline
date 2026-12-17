import { formatUsd } from "@tabline/core";
import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvatarStack } from "@/components/Avatar";
import { Background } from "@/components/Background";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { balanceLabel, Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, Empty, ErrorText } from "@/components/ui";
import { groupGradient } from "@/lib/groups";
import { useGroups } from "@/lib/queries";
import { colors, type as t } from "@/theme";

export default function Groups() {
  const insets = useSafeAreaInsets();
  const groups = useGroups();
  const list = groups.data?.groups ?? [];

  return (
    <View style={{ flex: 1 }}>
      <Background />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 100 }}
        refreshControl={<RefreshControl tintColor={colors.text} refreshing={groups.isRefetching} onRefresh={() => void groups.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text style={[t.title, { color: colors.text }]}>Groups</Text>
          <PillButton title="New group" icon="plus" size="sm" onPress={() => router.push("/groups/new")} />
        </View>

        <ErrorText error={groups.error} />
        {!groups.isPending && list.length === 0 ? (
          <Glass style={{ marginTop: 16 }}>
            <Empty symbol="person.3.fill" title="No groups yet" body="Make a group for a trip, your flat or dinner, then add the people you split with." />
          </Glass>
        ) : (
          list.length > 0 && (
            <Glass padded={false} style={{ marginTop: 16 }}>
              {list.map((g, i) => (
                <View key={g.id}>
                  {i > 0 && <Divider />}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${g.name}, ${balanceLabel(g.myBalanceCents)} ${formatUsd(Math.abs(g.myBalanceCents))}`}
                    onPress={() => router.push(`/groups/${g.id}`)}
                    style={({ pressed }) => [styles.row, pressed && { backgroundColor: "rgba(255,255,255,0.05)" }]}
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
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 14 },
});
