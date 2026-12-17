import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { SymbolView } from "expo-symbols";
import { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { colors, radius } from "@/theme";

const KNOB = 56;
const PAD = 4;

/** Glossy slide-to-pay track. Calls `onComplete` once the knob reaches the end. */
export function SlideToPay({
  label,
  onComplete,
  busy,
  disabled,
}: {
  label: string;
  onComplete: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const max = Math.max(0, width - KNOB - PAD * 2);

  const done = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onComplete();
  };

  const pan = Gesture.Pan()
    .enabled(!disabled && !busy && max > 0)
    .onChange((e) => {
      x.value = Math.min(max, Math.max(0, x.value + e.changeX));
    })
    .onEnd(() => {
      if (x.value > max * 0.85) {
        x.value = withSpring(max, { damping: 20 });
        runOnJS(done)();
      } else {
        x.value = withSpring(0, { damping: 18 });
      }
    });

  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: x.value + KNOB + PAD }));
  const labelStyle = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [0, max * 0.6 || 1], [1, 0]) }));

  // Slide back once a payment attempt finishes (success navigates away; failure lets them retry).
  useEffect(() => {
    if (!busy) x.value = withSpring(0, { damping: 18 });
  }, [busy, x]);

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityActions={[{ name: "activate", label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === "activate" && !disabled && !busy && done()}
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, disabled && { opacity: 0.5 }]}
    >
      <LinearGradient colors={["rgba(255,255,255,0.12)", "rgba(255,255,255,0.05)"]} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.fill, fillStyle]}>
        <LinearGradient colors={colors.irisGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
      <Animated.Text style={[styles.label, labelStyle]}>{label}</Animated.Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.knob, knobStyle]}>
          <LinearGradient colors={["#FFFFFF", "#E5E1FF"]} style={StyleSheet.absoluteFill} />
          {busy ? (
            <ActivityIndicator color={colors.iris} />
          ) : (
            <SymbolView name="chevron.right.2" size={22} tintColor={colors.iris} weight="bold" />
          )}
        </Animated.View>
      </GestureDetector>
      <View style={styles.faceId} pointerEvents="none">
        <SymbolView name="faceid" size={20} tintColor={colors.textTertiary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: KNOB + PAD * 2,
    borderRadius: radius.pill,
    overflow: "hidden",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: "rgba(255,255,255,0.22)",
  },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: radius.pill, overflow: "hidden", opacity: 0.85 },
  label: { position: "absolute", left: 0, right: 0, textAlign: "center", color: colors.text, fontSize: 17, fontWeight: "600" },
  knob: {
    position: "absolute",
    left: PAD,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.iris,
    shadowOpacity: 0.6,
    shadowRadius: 12,
  },
  faceId: { position: "absolute", right: 20 },
});

