import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { AnimatedMark } from "./AnimatedMark";
import { Background } from "./Background";

let playedThisLaunch = false;

/**
 * On a cold start, covers the screen until Privy knows who you are. Signed in: plays the logo
 * animation once, then lifts away into Home. Signed out: steps aside straight away, because the
 * intro opens with the same logo animation and two in a row would jump.
 */
export function LaunchAnimation({ ready, signedIn }: { ready: boolean; signedIn: boolean }) {
  const [visible, setVisible] = useState(!playedThisLaunch);
  const [markDone, setMarkDone] = useState(false);
  const fade = useSharedValue(1);

  useEffect(() => {
    if (!visible || !ready) return;
    if (!signedIn) {
      playedThisLaunch = true;
      setVisible(false);
      return;
    }
    if (!markDone) return;
    playedThisLaunch = true;
    fade.value = withTiming(0, { duration: 380, easing: Easing.out(Easing.quad) }, (finished) => {
      if (finished) runOnJS(setVisible)(false);
    });
  }, [visible, ready, signedIn, markDone, fade]);

  const overlay = useAnimatedStyle(() => ({ opacity: fade.value }));
  const lift = useAnimatedStyle(() => ({ transform: [{ scale: 1 + (1 - fade.value) * 0.25 }] }));

  if (!visible) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center", zIndex: 100 }, overlay]}>
      <Background />
      {/* Only start the logo once we know it's a signed-in launch. */}
      {ready && signedIn && (
        <Animated.View style={lift}>
          <AnimatedMark size={132} delay={60} onDone={() => setMarkDone(true)} />
        </Animated.View>
      )}
    </Animated.View>
  );
}
