import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { SPLASH_MARK_OFFSET_Y, SPLASH_MARK_SIZE } from "@/lib/splash";
import { colors } from "@/theme";
import { AnimatedMark } from "./AnimatedMark";
import { Background } from "./Background";

let playedThisLaunch = false;

/**
 * Picks up exactly where the iPhone launch image leaves off (same logo, same spot, same plain
 * background), so there's no cut. Signed in: the links click, the glow fades in, and it lifts
 * away into Home. Signed out: steps aside the moment we know, and the intro carries the logo on.
 */
export function LaunchAnimation({ ready, signedIn }: { ready: boolean; signedIn: boolean }) {
  const [visible, setVisible] = useState(!playedThisLaunch);
  const [markDone, setMarkDone] = useState(false);
  const fade = useSharedValue(1);
  const glow = useSharedValue(0);

  useEffect(() => {
    if (!visible || !ready) return;
    if (!signedIn) {
      playedThisLaunch = true;
      setVisible(false);
      return;
    }
    glow.value = withTiming(1, { duration: 500 });
    if (!markDone) return;
    playedThisLaunch = true;
    fade.value = withTiming(0, { duration: 420, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished) runOnJS(setVisible)(false);
    });
  }, [visible, ready, signedIn, markDone, fade, glow]);

  const overlay = useAnimatedStyle(() => ({ opacity: fade.value }));
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: SPLASH_MARK_OFFSET_Y }, { scale: 1 + (1 - fade.value) * 0.6 }] }));

  if (!visible) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.center, overlay]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.midnight }]} />
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <Background />
      </Animated.View>
      <Animated.View style={lift}>
        {/* Static until we know who's here, matching the launch image pixel for pixel. */}
        <AnimatedMark size={SPLASH_MARK_SIZE} mode={ready && signedIn ? "pulse" : "static"} key={ready && signedIn ? "pulse" : "static"} onDone={() => setMarkDone(true)} />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({ center: { alignItems: "center", justifyContent: "center", zIndex: 100 } });
