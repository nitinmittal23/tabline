import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "@/theme";

type Variant = "primary" | "glass" | "mint" | "plain";

/** Glossy pill button: iris gradient body, white sheen on the top half, soft glow below. */
export function PillButton({
  title,
  onPress,
  variant = "primary",
  icon,
  loading,
  disabled,
  size = "lg",
  style,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: SFSymbol;
  loading?: boolean;
  disabled?: boolean;
  size?: "lg" | "md" | "sm";
  style?: StyleProp<ViewStyle>;
}) {
  const h = size === "lg" ? 56 : size === "md" ? 44 : 34;
  const fontSize = size === "lg" ? 17 : size === "md" ? 15 : 13;
  const fill: readonly [string, string, ...string[]] =
    variant === "primary"
      ? colors.irisGradient
      : variant === "mint"
        ? ["#8FF5E4", "#3FD0BC"]
        : ["rgba(255,255,255,0.18)", "rgba(255,255,255,0.08)"];
  const textColor = variant === "mint" ? "#062B26" : colors.text;
  const off = disabled || loading;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={({ pressed }) => [
        { height: h, borderRadius: radius.pill, opacity: off ? 0.5 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] },
        variant === "primary" && !off && styles.glow,
        style,
      ]}
    >
      <View style={[styles.body, { borderRadius: radius.pill }, variant === "plain" && { backgroundColor: "transparent" }]}>
        {variant !== "plain" && <LinearGradient colors={fill} style={StyleSheet.absoluteFill} />}
        {variant !== "plain" && (
          <LinearGradient
            colors={["rgba(255,255,255,0.45)", "rgba(255,255,255,0.06)"]}
            style={[styles.sheen, { borderTopLeftRadius: radius.pill, borderTopRightRadius: radius.pill }]}
          />
        )}
        <View style={styles.row}>
          {loading ? (
            <ActivityIndicator color={textColor} />
          ) : (
            <>
              {icon && <SymbolView name={icon} size={fontSize + 2} tintColor={textColor} weight="semibold" />}
              <Text style={[styles.label, { fontSize, color: textColor }]}>{title}</Text>
            </>
          )}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    overflow: "hidden",
    justifyContent: "center",
    paddingHorizontal: 22,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "rgba(255,255,255,0.28)",
  },
  sheen: { position: "absolute", left: 0, right: 0, top: 0, height: "52%" },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
  label: { fontWeight: "700", letterSpacing: -0.2 },
  glow: { shadowColor: colors.iris, shadowOpacity: 0.55, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
});
