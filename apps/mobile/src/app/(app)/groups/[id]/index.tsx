import { formatUsd } from "@tabline/core";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { Background } from "@/components/Background";
import { categories, CategoryIcon, SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, Empty, ErrorText, IconButton, NavBar, SectionTitle } from "@/components/ui";
import type { GroupDetail } from "@/lib/api";
import { exportGroupCsv } from "@/lib/exportGroup";
import { groupGradient } from "@/lib/groups";
import { useCreatePayLink, useDeleteExpense, useGroup, useMe } from "@/lib/queries";
import { colors, type as t } from "@/theme";

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const me = useMe();
  const myId = me.data?.user?.id ?? "";
  const q = useGroup(id);
  const del = useDeleteExpense(id);
  const [view, setView] = useState<"activity" | "balances" | "totals">("activity");
  const payLink = useCreatePayLink(id);
  const requestPayment = (fromUserId: string) =>
    payLink.mutate(fromUserId, {
      onSuccess: ({ url, amountCents }) => {
        const who = data?.members.find((m) => m.id === fromUserId)?.name.split(" ")[0] ?? "there";
        Share.share({
          message: `Hey ${who}, you owe me ${formatUsd(amountCents)} for "${data?.group.name}". Pay in USDC from any wallet, no app needed: ${url}\n(Link works once and expires in 1 hour.)`,
        });
      },
      onError: (e) => Alert.alert("Couldn't create a pay link", e.message),
    });
  const openSettings = () => router.push({ pathname: "/groups/[id]/settings", params: { id } });

  const data = q.data;
  const names = useMemo(() => new Map(data?.members.map((m) => [m.id, m.id === myId ? "You" : m.name.split(" ")[0]!]) ?? []), [data, myId]);
  const myBalance = data?.members.find((m) => m.id === myId)?.balanceCents ?? 0;
  const myPayments = data?.plan.filter((p) => p.fromUserId === myId) ?? [];

  if (!data) {
    return (
      <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 20 }}>
        <Background />
        <NavBar />
        {q.error ? <ErrorText error={q.error} /> : <ActivityIndicator color={colors.text} style={{ marginTop: 80 }} />}
      </View>
    );
  }

  const activity = [
    ...data.expenses.map((e) => ({ kind: "expense" as const, at: e.spentAt, e })),
    ...data.settlements.filter((s) => s.status !== "failed").map((s) => ({ kind: "settlement" as const, at: s.createdAt, s })),
  ].sort((a, b) => b.at.localeCompare(a.at));

  const confirmDelete = (e: GroupDetail["expenses"][number]) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert("Delete expense?", `"${e.description}" will be removed for everyone in the group.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => del.mutate(e.id) },
    ]);
  };

  return (
    <View style={{ flex: 1 }}>
      <Background />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: insets.bottom + 110 }}
        refreshControl={<RefreshControl tintColor={colors.text} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />}
        showsVerticalScrollIndicator={false}
      >
        <NavBar right={<IconButton symbol="gearshape.fill" label="Group settings" onPress={openSettings} />} />

        <View style={{ alignItems: "center", gap: 10, marginBottom: 18 }}>
          <SymbolTile symbol={data.group.symbol as SFSymbol} colors={groupGradient(data.group.symbol)} size={72} />
          <Text style={[t.title, { color: colors.text }]}>{data.group.name}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Members and settings" onPress={openSettings} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <AvatarStack people={data.members} size={26} max={6} />
            <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
              {data.members.length} {data.members.length === 1 ? "member" : "members"}
            </Text>
          </Pressable>
        </View>

        <Glass rounded={30}>
          {data.members.length === 1 ? (
            <View style={{ alignItems: "center", gap: 4, paddingVertical: 6 }}>
              <Text style={[t.caption, { color: colors.textTertiary }]}>You've spent</Text>
              <Money cents={data.expenses.reduce((a, e) => a + e.amountCents, 0)} size={40} />
              <Text style={{ color: colors.textTertiary, fontSize: 13 }}>
                {data.expenses.length} {data.expenses.length === 1 ? "expense" : "expenses"} · just you in this group
              </Text>
            </View>
          ) : myBalance === 0 ? (
            <View style={{ alignItems: "center", gap: 6, paddingVertical: 6 }}>
              <SymbolView name="checkmark.seal.fill" size={28} tintColor={colors.mint} />
              <Text style={[t.headline, { color: colors.text }]}>You're all settled up</Text>
            </View>
          ) : (
            <>
              <Text style={[t.caption, { color: colors.textTertiary }]}>{myBalance > 0 ? "You're owed" : "You owe"}</Text>
              <Money cents={myBalance} tone="auto" abs size={40} style={{ marginTop: 4 }} />
              {myPayments.length > 0 && (
                <PillButton
                  title="Settle up"
                  icon="arrow.up.right"
                  style={{ marginTop: 16 }}
                  onPress={() => router.push({ pathname: "/groups/[id]/settle", params: { id } })}
                />
              )}
            </>
          )}
        </Glass>

        <View style={styles.pills}>
          {(["activity", "balances", "totals"] as const).map((v) => (
            <Pressable
              key={v}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === v }}
              onPress={() => {
                Haptics.selectionAsync();
                setView(v);
              }}
              style={[styles.pill, view === v && styles.pillOn]}
            >
              <Text style={[styles.pillText, view === v && { color: colors.text }]}>{{ activity: "Activity", balances: "Balances", totals: "Totals" }[v]}</Text>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Export all activity as a spreadsheet"
            disabled={activity.length === 0}
            onPress={() => exportGroupCsv(data).catch((e: Error) => Alert.alert("Couldn't export", e.message))}
            style={[styles.pill, { flexDirection: "row", gap: 6 }, activity.length === 0 && { opacity: 0.4 }]}
          >
            <SymbolView name="square.and.arrow.up" size={13} tintColor={colors.textSecondary} />
            <Text style={styles.pillText}>Export</Text>
          </Pressable>
        </View>

        {view === "balances" && (
          <>
            {data.plan.length === 0 ? (
              <Glass contentStyle={{ alignItems: "center", gap: 6, paddingVertical: 18 }}>
                <SymbolView name="checkmark.seal.fill" size={26} tintColor={colors.mint} />
                <Text style={[t.headline, { color: colors.text }]}>Everyone's settled up</Text>
              </Glass>
            ) : (
              <>
                <Text style={styles.caption}>
                  {data.plan.length === 1 ? "1 payment settles everyone" : `${data.plan.length} payments settle everyone`}
                </Text>
            <Glass padded={false}>
              {data.plan.map((p, i) => {
                const mine = p.fromUserId === myId;
                const from = data.members.find((m) => m.id === p.fromUserId)!;
                const to = data.members.find((m) => m.id === p.toUserId)!;
                return (
                  <View key={`${p.fromUserId}-${p.toUserId}`}>
                    {i > 0 && <Divider />}
                    <View style={styles.planRow}>
                      <Avatar id={from.id} name={from.name} uri={from.avatarUrl} size={32} />
                      <SymbolView name="arrow.right" size={12} tintColor={colors.textTertiary} />
                      <Avatar id={to.id} name={to.name} uri={to.avatarUrl} size={32} />
                      <Text style={{ flex: 1, color: colors.textSecondary }} numberOfLines={1}>
                        {names.get(from.id)} {mine ? "pay" : "pays"} {names.get(to.id) === "You" ? "you" : names.get(to.id)}
                      </Text>
                      <Money cents={p.amountCents} size={16} tone={mine ? "rose" : p.toUserId === myId ? "mint" : "neutral"} />
                      {mine && (
                        <PillButton
                          title="Pay"
                          size="sm"
                          onPress={() => router.push({ pathname: "/groups/[id]/settle", params: { id, to: p.toUserId } })}
                        />
                      )}
                      {p.toUserId === myId && (
                        <PillButton
                          title="Request"
                          icon="link"
                          size="sm"
                          variant="glass"
                          loading={payLink.isPending && payLink.variables === p.fromUserId}
                          onPress={() => requestPayment(p.fromUserId)}
                        />
                      )}
                    </View>
                  </View>
                );
              })}
            </Glass>
              </>
            )}
            <Text style={[styles.caption, { marginTop: 18 }]}>Each person's balance</Text>
            <Glass contentStyle={{ paddingVertical: 6 }}>
              {[...data.members]
                .sort((x, y) => y.balanceCents - x.balanceCents)
                .map((m, i) => (
                  <View key={m.id}>
                    {i > 0 && <Divider />}
                    <View style={styles.memberRow}>
                      <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={34} />
                      <Text style={{ flex: 1, color: colors.text, fontWeight: "600" }} numberOfLines={1}>
                        {m.id === myId ? "You" : m.name}
                      </Text>
                      {m.balanceCents === 0 ? (
                        <Text style={{ color: colors.textTertiary }}>settled up</Text>
                      ) : (
                        <View style={{ alignItems: "flex-end" }}>
                          <Text style={{ color: colors.textTertiary, fontSize: 12 }}>{m.balanceCents > 0 ? "gets back" : "owes"}</Text>
                          <Money cents={m.balanceCents} tone="auto" abs size={15} />
                        </View>
                      )}
                    </View>
                  </View>
                ))}
            </Glass>
          </>
        )}

        {view === "totals" && <Totals data={data} myId={myId} />}

        {view === "activity" && (activity.length === 0 ? (
          <Glass>
            <Empty
              symbol="receipt"
              title="No expenses yet"
              body={data.members.length < 2 ? "Log your own spending here, or add people to split with them." : "Add the first expense to start the tab."}
              action={data.members.length < 2 ? <PillButton title="Add members" icon="person.badge.plus" variant="glass" size="md" onPress={openSettings} /> : undefined}
            />
          </Glass>
        ) : (
          <Glass padded={false}>
            {activity.map((a, i) => (
              <View key={a.kind === "expense" ? a.e.id : a.s.id}>
                {i > 0 && <Divider />}
                {a.kind === "expense" ? (
                  <ExpenseRow
                    e={a.e}
                    myId={myId}
                    names={names}
                    onPress={() => router.push({ pathname: "/groups/[id]/expense/[expenseId]", params: { id, expenseId: a.e.id } })}
                    onLongPress={() => confirmDelete(a.e)}
                  />
                ) : (
                  <SettlementRow s={a.s} names={names} />
                )}
              </View>
            ))}
          </Glass>
        ))}
      </ScrollView>

      <View style={[styles.fab, { bottom: insets.bottom + 16 }]}>
        <PillButton
          title="Add expense"
          icon="plus"
          onPress={() => router.push({ pathname: "/groups/[id]/add-expense", params: { id } })}
        />
      </View>
    </View>
  );
}

function Totals({ data, myId }: { data: GroupDetail; myId: string }) {
  const total = data.expenses.reduce((a, e) => a + e.amountCents, 0);
  const myShare = data.expenses.reduce((a, e) => a + (e.shares.find((x) => x.userId === myId)?.cents ?? 0), 0);
  const iPaid = data.expenses.filter((e) => e.paidBy === myId).reduce((a, e) => a + e.amountCents, 0);
  const byPerson = data.members
    .map((m) => ({ m, cents: data.expenses.reduce((a, e) => a + (e.shares.find((x) => x.userId === m.id)?.cents ?? 0), 0) }))
    .sort((a, b) => b.cents - a.cents);
  const byCategory = categories
    .map((c) => ({ c, cents: data.expenses.filter((e) => e.category === c.id).reduce((a, e) => a + e.amountCents, 0) }))
    .filter((x) => x.cents > 0)
    .sort((a, b) => b.cents - a.cents);

  if (total === 0) {
    return (
      <Glass>
        <Empty symbol="chart.bar" title="Nothing spent yet" body="Totals appear once the group has expenses." />
      </Glass>
    );
  }
  return (
    <>
      <View style={{ flexDirection: "row", gap: 10 }}>
        <StatTile label="Group spent" cents={total} />
        <StatTile label="Your share" cents={myShare} />
        <StatTile label="You paid" cents={iPaid} />
      </View>
      <Text style={[styles.caption, { marginTop: 18 }]}>By person</Text>
      <Glass contentStyle={{ gap: 12 }}>
        {byPerson.map(({ m, cents }) => (
          <Bar key={m.id} label={m.id === myId ? "You" : m.name} cents={cents} total={total} />
        ))}
      </Glass>
      <Text style={[styles.caption, { marginTop: 18 }]}>By category</Text>
      <Glass contentStyle={{ gap: 12 }}>
        {byCategory.map(({ c, cents }) => (
          <Bar key={c.id} label={c.label} cents={cents} total={total} color={c.colors[1]} />
        ))}
      </Glass>
    </>
  );
}

function StatTile({ label, cents }: { label: string; cents: number }) {
  return (
    <Glass style={{ flex: 1 }} contentStyle={{ paddingHorizontal: 12, paddingVertical: 14, gap: 4 }}>
      <Text style={{ color: colors.textTertiary, fontSize: 12 }}>{label}</Text>
      <Money cents={cents} size={17} />
    </Glass>
  );
}

function Bar({ label, cents, total, color = colors.iris }: { label: string; cents: number; total: number; color?: string }) {
  const pct = total > 0 ? cents / total : 0;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        <Text style={{ color: colors.text, fontWeight: "600" }} numberOfLines={1}>
          {label}
        </Text>
        <Text style={{ color: colors.textSecondary, fontVariant: ["tabular-nums"] }}>
          {formatUsd(cents)} · {Math.round(pct * 100)}%
        </Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${Math.max(2, pct * 100)}%`, backgroundColor: color }]} />
      </View>
    </View>
  );
}

function ExpenseRow({
  e,
  myId,
  names,
  onPress,
  onLongPress,
}: {
  e: GroupDetail["expenses"][number];
  myId: string;
  names: Map<string, string>;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const myShare = e.shares.find((s) => s.userId === myId)?.cents ?? 0;
  const iPaid = e.paidBy === myId;
  const lent = iPaid ? e.amountCents - myShare : 0;
  const borrowed = !iPaid ? myShare : 0;
  const date = new Date(e.spentAt);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityHint="Opens the details. Long press to delete"
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: "rgba(255,255,255,0.05)" }]}
    >
      <CategoryIcon id={e.category} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[t.callout, { color: colors.text }]} numberOfLines={1}>
          {e.description}
        </Text>
        <Text style={{ color: colors.textTertiary, fontSize: 13 }}>
          {names.get(e.paidBy) ?? "Someone"} paid {formatUsd(e.amountCents)} · {date.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
        </Text>
      </View>
      <View style={{ alignItems: "flex-end" }}>
        {lent > 0 ? (
          <>
            <Text style={styles.small}>you lent</Text>
            <Money cents={lent} tone="mint" size={15} />
          </>
        ) : borrowed > 0 ? (
          <>
            <Text style={styles.small}>you borrowed</Text>
            <Money cents={borrowed} tone="rose" size={15} />
          </>
        ) : myShare > 0 ? (
          <>
            <Text style={styles.small}>your share</Text>
            <Money cents={myShare} size={15} />
          </>
        ) : (
          <Text style={styles.small}>not involved</Text>
        )}
      </View>
    </Pressable>
  );
}

function SettlementRow({ s, names }: { s: GroupDetail["settlements"][number]; names: Map<string, string> }) {
  const to = names.get(s.toUserId) ?? "someone";
  return (
    <View style={styles.row}>
      <View style={styles.usdc}>
        <Text style={{ color: "#fff", fontWeight: "800", fontSize: 13 }}>$</Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[t.callout, { color: colors.text }]} numberOfLines={1}>
          {names.get(s.fromUserId) ?? "Someone"} paid {to === "You" ? "you" : to}
        </Text>
        <Text style={{ color: colors.textTertiary, fontSize: 13 }}>
          {s.status === "pending" ? "Confirming on Base…" : "Settled up in USDC"}
        </Text>
      </View>
      <Money cents={s.amountCents} size={15} tone={s.status === "pending" ? "neutral" : "mint"} />
    </View>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 22, marginBottom: 12 },
  pill: { paddingHorizontal: 12, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.07)", borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.hairline },
  pillOn: { backgroundColor: "rgba(124,92,255,0.32)", borderColor: "rgba(168,151,255,0.8)" },
  pillText: { color: colors.textSecondary, fontSize: 14, fontWeight: "600" },
  caption: { color: colors.textTertiary, fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  track: { height: 8, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.08)", overflow: "hidden" },
  fill: { height: 8, borderRadius: 4 },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 13 },
  planRow: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 12 },
  small: { color: colors.textTertiary, fontSize: 12 },
  usdc: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.usdc, alignItems: "center", justifyContent: "center" },
  fab: { position: "absolute", left: 20, right: 20 },
});
