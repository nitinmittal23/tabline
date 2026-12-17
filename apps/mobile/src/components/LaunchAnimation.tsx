import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { AnimatedMark } from "./AnimatedMark";
import { Background } from "./Background";

let playedThisLaunch = false;

/**
 * Plays the logo animation once per cold start, over whatever is loading underneath, then
 * lifts away. Waits for `ready` so the screen behind it is never a spinner.
 */
export function LaunchAnimation({ ready }: { ready: boolean }) {
  const [visible, setVisible] = useState(!playedThisLaunch);
  const [markDone, setMarkDone] = useState(false);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!visible || !markDone || !ready) return;
    playedThisLaunch = true;
    fade.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) runOnJS(setVisible)(false);
    });
  }, [visible, markDone, ready, fade]);

  const overlay = useAnimatedStyle(() => ({ opacity: fade.value }));
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (1 - fade.value) * 0.25 }] }));

  if (!visible) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", zIndex: 100 }, overlay]}>
      <Background />
      <Animated.View style={lift}>
        <AnimatedMark size={132} delay={120} onDone={() => setMarkDone(true)} />
      </Animated.View>
    </Animated.View>
  );
}
