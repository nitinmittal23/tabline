import { formatUsd } from "@tabline/core";
import { Text, type StyleProp, type TextStyle } from "react-native";
import { colors, type as t } from "@/theme";

/** Amount with tabular digits. `tone` colours by meaning: positive = owed to you (mint), negative = you owe (rose). */
export function Money({
  cents,
  tone = "neutral",
  size = 17,
  style,
  abs,
}: {
  cents: number;
  tone?: "neutral" | "auto" | "mint" | "rose";
  size?: number;
  style?: StyleProp<TextStyle>;
  abs?: boolean;
}) {
  const color =
    tone === "mint"
      ? colors.mint
      : tone === "rose"
        ? colors.rose
        : tone === "auto"
          ? cents > 0
            ? colors.mint
            : cents < 0
              ? colors.rose
              : colors.textSecondary
          : colors.text;
  return (
    <Text style={[t.money, { color, fontSize: size, letterSpacing: size > 30 ? -1 : -0.2 }, style]}>
      {formatUsd(abs ? Math.abs(cents) : cents)}
    </Text>
  );
}

/** Splitwise-style sentence for a balance. */
export function balanceLabel(cents: number) {
  if (cents > 0) return "you are owed";
  if (cents < 0) return "you owe";
  return "settled up";
}
