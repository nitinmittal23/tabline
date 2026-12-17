import { formatUsd } from "@tabline/core";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { CategoryIcon, categoryFor } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { Divider, ErrorText, NavBar, Screen, SectionTitle } from "@/components/ui";
import type { GroupDetail, SplitMode } from "@/lib/api";
import { useDeleteExpense, useGroup, useMe } from "@/lib/queries";
import { colors } from "@/theme";

const splitLabel: Record<SplitMode, string> = {
  equal: "Split equally",
  exact: "Split by amount",
  percent: "Split by percentage",
  shares: "Split by shares",
  adjust: "Split equally, with adjustments",
};

/** What was typed for this person, when it says more than the amount does. */
function inputNote(mode: SplitMode, v: number | null) {
  if (v === null) return null;
  if (mode === "percent") return `${v / 100}%`;
  if (mode === "shares") return `${v} ${v === 1 ? "share" : "shares"}`;
  if (mode === "adjust" && v !== 0) return `${v > 0 ? "+" : "−"}${formatUsd(Math.abs(v))}`;
  return null;
}

const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });

export default function ExpenseDetail() {
  const { id, expenseId } = useLocalSearchParams<{ id: string; expenseId: string }>();
  const group = useGroup(id);
  const me = useMe();
  const del = useDeleteExpense(id);
  const myId = me.data?.user?.id ?? "";
  const e = group.data?.expenses.find((x) => x.id === expenseId);

  if (!e) {
    return (
      <Screen>
        <NavBar />
        {group.isPending ? (
          <ActivityIndicator color={colors.text} style={{ marginTop: 80 }} />
        ) : (
          <ErrorText error={group.error ?? new Error("This expense was deleted.")} />
        )}
      </Screen>
    );
  }

  const members = new Map(group.data!.members.map((m) => [m.id, m]));
  const nameOf = (uid: string) => (uid === myId ? "You" : (members.get(uid)?.name ?? "Former member"));
  const byName = (uid: string) => (uid === myId ? "you" : nameOf(uid));
  const payer = members.get(e.paidBy);
  const myShare = e.shares.find((s) => s.userId === myId)?.cents ?? 0;
  const left = group.data!.members.filter((m) => !e.shares.some((s) => s.userId === m.id));
  const edit = () => router.push({ pathname: "/groups/[id]/add-expense", params: { id, expenseId: e.id } });

  const confirmDelete = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Alert.alert("Delete expense?", `"${e.description}" will be removed for everyone in the group.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => del.mutate(e.id, { onSuccess: () => router.back() }) },
    ]);
  };

  return (
    <Screen
      footer={
        <View style={{ gap: 10 }}>
          <ErrorText error={del.error} />
          <PillButton title="Edit expense" icon="pencil" onPress={edit} />
        </View>
      }
    >
      <NavBar
        title={group.data!.group.name}
        right={
          <Pressable accessibilityRole="button" accessibilityLabel="Delete expense" onPress={confirmDelete} hitSlop={10}>
            <Text style={{ color: colors.rose, fontSize: 15, fontWeight: "600" }}>Delete</Text>
          </Pressable>
        }
      />

      <View style={styles.hero}>
        <CategoryIcon id={e.category} size={64} />
        <Text style={styles.title} numberOfLines={2}>
          {e.description}
        </Text>
        <Money cents={e.amountCents} size={44} />
        <Text style={styles.meta}>
          {categoryFor(e.category).label} · {day(e.spentAt)}
        </Text>
      </View>

      <Glass contentStyle={{ paddingVertical: 4 }}>
        <View style={styles.row}>
          <Avatar id={e.paidBy} name={payer?.name ?? "?"} uri={payer?.avatarUrl} size={36} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>
              {nameOf(e.paidBy)} paid {formatUsd(e.amountCents)}
            </Text>
            <Text style={styles.sub}>{yourPart(e, myId, myShare, nameOf(e.paidBy))}</Text>
          </View>
        </View>
      </Glass>

      <SectionTitle right={<Text style={styles.sub}>{e.shares.length} {e.shares.length === 1 ? "person" : "people"}</Text>}>
        {splitLabel[e.splitMode]}
      </SectionTitle>
      <Glass padded={false}>
        {[...e.shares]
          .sort((a, b) => b.cents - a.cents)
          .map((s, i) => {
            const m = members.get(s.userId);
            const note = inputNote(e.splitMode, s.inputValue);
            return (
              <View key={s.userId}>
                {i > 0 && <Divider />}
                <View style={[styles.row, { paddingHorizontal: 16 }]}>
                  <Avatar id={s.userId} name={m?.name ?? "?"} uri={m?.avatarUrl} size={34} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{nameOf(s.userId)}</Text>
                    {note && <Text style={styles.sub}>{note}</Text>}
                  </View>
                  <Money cents={s.cents} size={16} />
                </View>
              </View>
            );
          })}
      </Glass>
      {left.length > 0 && (
        <Text style={[styles.sub, { marginTop: 10, marginHorizontal: 4 }]}>
          Not in this one: {left.map((m) => (m.id === myId ? "you" : m.name.split(" ")[0])).join(", ")}
        </Text>
      )}

      <View style={styles.history}>
        <Text style={styles.sub}>
          Added by {byName(e.createdBy)} on {day(e.createdAt)}
        </Text>
        {e.updatedBy && e.updatedAt && (
          <Text style={styles.sub}>
            Last edited by {byName(e.updatedBy)} on {day(e.updatedAt)}
          </Text>
        )}
      </View>
    </Screen>
  );
}

function yourPart(e: GroupDetail["expenses"][number], myId: string, myShare: number, payerName: string) {
  if (e.paidBy === myId) {
    const lent = e.amountCents - myShare;
    if (lent === 0) return "All of it was for you";
    return myShare > 0 ? `Your share is ${formatUsd(myShare)}, so you lent ${formatUsd(lent)}` : `You weren't in it, so you lent all ${formatUsd(lent)}`;
  }
  return myShare > 0 ? `You owe ${payerName} ${formatUsd(myShare)} for this` : "You're not part of this one";
}

const styles = StyleSheet.create({
  hero: { alignItems: "center", gap: 8, marginTop: 10, marginBottom: 24 },
  title: { color: colors.text, fontSize: 22, fontWeight: "700", textAlign: "center", marginTop: 6 },
  meta: { color: colors.textTertiary, fontSize: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 1 },
  history: { alignItems: "center", gap: 4, marginTop: 28 },
});
