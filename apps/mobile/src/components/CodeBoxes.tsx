import { useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "@/theme";

/**
 * A one-time code shown as one box per digit. A single hidden input does the typing, so paste
 * and iOS "From Mail / Messages" autofill fill every box at once.
 */
export function CodeBoxes({
  value,
  onChange,
  length = 6,
  autoFocus,
  onComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  length?: number;
  autoFocus?: boolean;
  onComplete?: (code: string) => void;
}) {
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  const active = Math.min(value.length, length - 1);

  return (
    <Pressable accessibilityRole="none" onPress={() => input.current?.focus()} style={styles.row}>
      {Array.from({ length }, (_, i) => {
        const on = focused && i === active;
        return (
          <View key={i} style={[styles.box, value[i] ? styles.filled : null, on && styles.active]}>
            <Text style={styles.digit}>{value[i] ?? ""}</Text>
            {on && !value[i] && <View style={styles.caret} />}
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(v) => {
          const next = v.replace(/\D/g, "").slice(0, length);
          onChange(next);
          if (next.length === length) onComplete?.(next);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        keyboardAppearance="dark"
        maxLength={length}
        autoFocus={autoFocus}
        caretHidden
        accessibilityLabel={`${length}-digit code`}
        style={styles.hidden}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  box: {
    flex: 1,
    aspectRatio: 0.82,
    maxHeight: 60,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.12)",
  },
  filled: { backgroundColor: "rgba(255,255,255,0.1)", borderColor: "rgba(255,255,255,0.22)" },
  active: { borderColor: colors.iris, backgroundColor: "rgba(124,92,255,0.16)" },
  digit: { color: colors.text, fontSize: 26, fontWeight: "700", fontVariant: ["tabular-nums"] },
  caret: { position: "absolute", width: 2, height: 26, borderRadius: 1, backgroundColor: colors.iris },
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0 },
});
