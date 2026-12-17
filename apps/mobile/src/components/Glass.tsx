import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { colors, radius } from "@/theme";

const liquid = isLiquidGlassAvailable();

/**
 * Frosted glass card. Uses iOS 26 Liquid Glass when available, otherwise a blur with a
 * white 16%→6% sheen, a 1px light border and a bright top edge.
 */
export function Glass({
  children,
  style,
  padded = true,
  tint,
  rounded = radius.lg,
  contentStyle,
}: {
  children?: ReactNode;
  /** Outer card: margins, size. */
  style?: StyleProp<ViewStyle>;
  /** Inner layout: gap, alignment, padding overrides. */
  contentStyle?: StyleProp<ViewStyle>;
  padded?: boolean;
  tint?: string;
  rounded?: number;
}) {
  const shape: ViewStyle = { borderRadius: rounded, overflow: "hidden" };
  const inner = <View style={[padded && styles.pad, contentStyle]}>{children}</View>;

  if (liquid) {
    return (
      <GlassView glassEffectStyle="regular" colorScheme="dark" tintColor={tint} style={[shape, style]}>
        {inner}
      </GlassView>
    );
  }
  return (
    <View style={[shape, styles.border, style]}>
      <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      <LinearGradient colors={[colors.glassTop, colors.glassBottom]} style={StyleSheet.absoluteFill} />
      {tint ? <View style={[StyleSheet.absoluteFill, { backgroundColor: tint, opacity: 0.18 }]} /> : null}
      <LinearGradient
        colors={["rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.topEdge}
      />
      {inner}
    </View>
  );
}

const styles = StyleSheet.create({
  pad: { padding: 18 },
  border: { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: colors.hairline },
  topEdge: { position: "absolute", left: 0, right: 0, top: 0, height: 1.5 },
});
