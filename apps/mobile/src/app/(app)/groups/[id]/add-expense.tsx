import { computeShares, formatUsd, parseAmount, SplitError, type SplitInput } from "@tabline/core";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { categories, CategoryIcon } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { PillButton } from "@/components/PillButton";
import { Segmented } from "@/components/Segmented";
import { Divider, ErrorText, Field, NavBar, Screen, SectionTitle } from "@/components/ui";
import type { SplitMode } from "@/lib/api";
import { useAddExpense, useGroup, useMe } from "@/lib/queries";
import { colors, radius } from "@/theme";

const modes: { value: SplitMode; label: string }[] = [
  { value: "equal", label: "Equal" },
  { value: "exact", label: "$" },
  { value: "percent", label: "%" },
  { value: "shares", label: "Shares" },
  { value: "adjust", label: "+/−" },
];

const modeHints: Record<SplitMode, string> = {
  equal: "Everyone ticked pays the same.",
  exact: "Type exactly how much each person owes.",
  percent: "Give each person a percentage. They need to add up to 100%.",
  shares: "Split by shares, like 2 for a couple and 1 for everyone else.",
  adjust: "Split equally, then add or take off a bit per person (say +$6 for an extra drink).",
};

/** "-4.50" → -450, "+2" → 200, "" → 0. Null when it isn't a valid amount. */
function parseSigned(raw: string): number | null {
  const neg = raw.trim().startsWith("-");
  const cents = parseAmount(raw.replace(/^[+-]/, "") || "0");
  return cents === null ? null : neg ? -cents : cents;
}

export default function AddExpense() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const me = useMe();
  const add = useAddExpense(id);
  const members = group.data?.members ?? [];
  const myId = me.data?.user?.id ?? "";

  const [amountText, setAmountText] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("food");
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [mode, setMode] = useState<SplitMode>("equal");
  const [included, setIncluded] = useState<Record<string, boolean>>({});
  const [values, setValues] = useState<Record<string, string>>({});

  const amount = parseAmount(amountText) ?? 0;
  const payer = paidBy ?? myId;
  const isIn = (uid: string) => included[uid] ?? true;

  const inputs: SplitInput[] = useMemo(() => {
    if (mode === "equal") return members.filter((m) => isIn(m.id)).map((m) => ({ userId: m.id }));
    return members.map((m) => {
      const raw = values[m.id] ?? "";
      if (mode === "exact") return { userId: m.id, value: parseAmount(raw || "0") ?? -1 };
      if (mode === "percent") return { userId: m.id, value: Math.round(Number(raw || "0") * 100) };
      if (mode === "adjust") return { userId: m.id, value: parseSigned(raw) ?? Number.NaN };
      return { userId: m.id, value: raw === "" ? 1 : Number(raw) };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, members, included, values]);

  const preview = useMemo(() => {
    if (amount <= 0) return { shares: null, error: null };
    try {
      return { shares: new Map(computeShares(amount, mode, inputs).map((s) => [s.userId, s.cents])), error: null };
    } catch (e) {
      return { shares: null, error: e instanceof SplitError ? e.message : "Check the split" };
    }
  }, [amount, mode, inputs]);

  const remaining = useMemo(() => {
    if (mode === "exact") return amount - inputs.reduce((a, i) => a + Math.max(0, i.value ?? 0), 0);
    if (mode === "percent") return 10_000 - inputs.reduce((a, i) => a + (i.value ?? 0), 0);
    return null;
  }, [mode, amount, inputs]);

  const canSave = amount > 0 && description.trim().length > 0 && !!preview.shares && !!myId;

  const save = () =>
    add.mutate(
      { description: description.trim(), category, amountCents: amount, paidBy: payer, splitMode: mode, splits: inputs },
      {
        onSuccess: () => {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          router.back();
        },
      },
    );

  return (
    <Screen
      footer={
        <View style={{ gap: 10 }}>
          <ErrorText error={add.error ?? (amount > 0 ? preview.error : null)} />
          <PillButton title="Save expense" disabled={!canSave} loading={add.isPending} onPress={save} />
        </View>
      }
    >
      <NavBar title="Add expense" />

      <View style={styles.amountWrap}>
        <Text style={styles.currency}>$</Text>
        <TextInput
          value={amountText}
          onChangeText={(v) => setAmountText(v.replace(/[^0-9.]/g, ""))}
          placeholder="0.00"
          placeholderTextColor={colors.textTertiary}
          keyboardType="decimal-pad"
          keyboardAppearance="dark"
          selectionColor={colors.iris}
          autoFocus
          accessibilityLabel="Amount in dollars"
          style={styles.amount}
        />
      </View>

      <Glass>
        <Field label="What was it for?" placeholder="Dinner, groceries, taxi" value={description} onChangeText={setDescription} maxLength={80} />
      </Glass>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingVertical: 14 }}>
        {categories.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            accessibilityLabel={c.label}
            accessibilityState={{ selected: c.id === category }}
            onPress={() => setCategory(c.id)}
            style={[styles.chip, c.id === category && styles.chipOn]}
          >
            <CategoryIcon id={c.id} size={26} />
            <Text style={{ color: colors.text, fontWeight: "600", fontSize: 14 }}>{c.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle>Paid by</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
        {members.map((m) => (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityState={{ selected: m.id === payer }}
            onPress={() => setPaidBy(m.id)}
            style={[styles.chip, m.id === payer && styles.chipOn]}
          >
            <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={26} />
            <Text style={{ color: colors.text, fontWeight: "600", fontSize: 14 }}>{m.id === myId ? "You" : m.name.split(" ")[0]}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <SectionTitle
        right={
          remaining !== null && amount > 0 ? (
            <Text style={{ color: remaining === 0 ? colors.mint : colors.rose, fontSize: 12, fontWeight: "600" }}>
              {mode === "exact" ? `${formatUsd(Math.abs(remaining))} ${remaining >= 0 ? "left" : "over"}` : `${Math.abs(remaining) / 100}% ${remaining >= 0 ? "left" : "over"}`}
            </Text>
          ) : undefined
        }
      >
        Split
      </SectionTitle>
      <Segmented options={modes} value={mode} onChange={setMode} />
      <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: 10, lineHeight: 18 }}>{modeHints[mode]}</Text>

      <Glass padded={false} style={{ marginTop: 14 }}>
        {members.map((m, i) => {
          const share = preview.shares?.get(m.id) ?? 0;
          return (
            <View key={m.id}>
              {i > 0 && <Divider />}
              <View style={styles.memberRow}>
                <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: "600", fontSize: 16 }}>{m.id === myId ? "You" : m.name}</Text>
                  <Text style={{ color: colors.textTertiary, fontSize: 13, fontVariant: ["tabular-nums"] }}>{formatUsd(share)}</Text>
                </View>
                {mode === "equal" ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isIn(m.id) }}
                    accessibilityLabel={`Include ${m.name}`}
                    onPress={() => setIncluded((s) => ({ ...s, [m.id]: !isIn(m.id) }))}
                    hitSlop={10}
                  >
                    <SymbolView
                      name={isIn(m.id) ? "checkmark.circle.fill" : "circle"}
                      size={26}
                      tintColor={isIn(m.id) ? colors.iris : colors.textTertiary}
                    />
                  </Pressable>
                ) : mode === "shares" ? (
                  <Stepper
                    value={values[m.id] === undefined ? 1 : Number(values[m.id])}
                    onChange={(n) => setValues((s) => ({ ...s, [m.id]: String(n) }))}
                  />
                ) : (
                  <View style={styles.smallInputWrap}>
                    {(mode === "exact" || mode === "adjust") && <Text style={styles.affix}>$</Text>}
                    <TextInput
                      value={values[m.id] ?? ""}
                      onChangeText={(v) =>
                        setValues((s) => ({ ...s, [m.id]: mode === "adjust" ? v.replace(/[^0-9.+-]/g, "") : v.replace(/[^0-9.]/g, "") }))
                      }
                      placeholder={mode === "adjust" ? "+0" : "0"}
                      placeholderTextColor={colors.textTertiary}
                      keyboardType={mode === "adjust" ? "numbers-and-punctuation" : "decimal-pad"}
                      keyboardAppearance="dark"
                      accessibilityLabel={`${m.name} ${mode === "exact" ? "amount" : mode === "adjust" ? "adjustment" : "percent"}`}
                      style={styles.smallInput}
                    />
                    {mode === "percent" && <Text style={styles.affix}>%</Text>}
                  </View>
                )}
              </View>
            </View>
          );
        })}
      </Glass>
    </Screen>
  );
}

function Stepper({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const btn = (symbol: "minus" | "plus", next: number, label: string) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        Haptics.selectionAsync();
        onChange(Math.max(0, Math.min(99, next)));
      }}
      style={styles.stepBtn}
      hitSlop={6}
    >
      <SymbolView name={symbol} size={13} tintColor={colors.text} weight="bold" />
    </Pressable>
  );
  return (
    <View style={styles.stepper}>
      {btn("minus", value - 1, "One share less")}
      <Text style={{ color: colors.text, fontWeight: "700", minWidth: 22, textAlign: "center", fontVariant: ["tabular-nums"] }}>{value}</Text>
      {btn("plus", value + 1, "One share more")}
    </View>
  );
}

const styles = StyleSheet.create({
  amountWrap: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginVertical: 22 },
  currency: { color: colors.textSecondary, fontSize: 40, fontWeight: "600", marginRight: 4 },
  amount: { color: colors.text, fontSize: 60, fontWeight: "700", letterSpacing: -2, minWidth: 120, fontVariant: ["tabular-nums"] },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 6,
    paddingRight: 14,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.hairline,
  },
  chipOn: { backgroundColor: "rgba(124,92,255,0.3)", borderColor: "rgba(168,151,255,0.8)" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  smallInputWrap: {
    flexDirection: "row",
    alignItems: "center",
    height: 38,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.08)",
    minWidth: 92,
  },
  smallInput: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "600", textAlign: "right", fontVariant: ["tabular-nums"] },
  affix: { color: colors.textTertiary, fontSize: 15, marginHorizontal: 2 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.12)",
  },
});
