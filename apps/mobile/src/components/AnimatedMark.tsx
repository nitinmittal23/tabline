import { useEffect } from "react";
import { StyleSheet } from "react-native";
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming } from "react-native-reanimated";
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Rect, Stop } from "react-native-svg";

/*
 * The Linked T, built in layers so it can animate: the iris link slides in from the left, the mint
 * link from the right, they lock together with a little bounce, then the three ledger dots drop in.
 * Geometry matches TablineMark (viewBox 180 240 664 600).
 */

const VIEWBOX = "180 240 664 600";
const link = { y: 250, width: 332, height: 170, rx: 85, fill: "none", strokeWidth: 64 } as const;

function Gradients() {
  return (
    <Defs>
      <LinearGradient id="am-a" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#C4B8FF" />
        <Stop offset="0.5" stopColor="#7B61FF" />
        <Stop offset="1" stopColor="#5136E0" />
      </LinearGradient>
      <LinearGradient id="am-b" x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#A7F5E9" />
        <Stop offset="0.5" stopColor="#5EEAD4" />
        <Stop offset="1" stopColor="#1FB5A0" />
      </LinearGradient>
      <ClipPath id="am-low">
        <Rect x={430} y={335} width={160} height={140} />
      </ClipPath>
    </Defs>
  );
}

function Layer({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
      <Gradients />
      <G transform="translate(0,40)">{children}</G>
    </Svg>
  );
}

/**
 * `assemble`: links fly in from the sides and lock, dots drop in.
 * `pulse`: starts fully assembled (matching the iPhone launch image), the links tug apart and
 * snap back together with a click, and the dots hop. Used right after the launch image so the
 * hand-off has no visible cut.
 * `static`: the finished mark, no motion.
 */
export function AnimatedMark({
  size = 120,
  delay = 0,
  mode = "assemble",
  onDone,
}: {
  size?: number;
  delay?: number;
  mode?: "assemble" | "pulse" | "static";
  onDone?: () => void;
}) {
  const assembled = mode !== "assemble";
  const left = useSharedValue(assembled ? 0 : -1);
  const right = useSharedValue(assembled ? 0 : 1);
  const linksIn = useSharedValue(assembled ? 1 : 0);
  const d0 = useSharedValue(assembled ? 1 : 0);
  const d1 = useSharedValue(assembled ? 1 : 0);
  const d2 = useSharedValue(assembled ? 1 : 0);
  const dots = [d0, d1, d2];
  const pop = useSharedValue(1);

  useEffect(() => {
    if (mode === "static") return;
    if (mode === "pulse") {
      const tug = (to: number) => withDelay(delay, withSequence(withTiming(to, { duration: 170, easing: Easing.out(Easing.quad) }), withSpring(0, { damping: 9, stiffness: 220 })));
      left.value = tug(-0.16);
      right.value = tug(0.16);
      pop.value = withDelay(delay + 200, withSequence(withTiming(1.07, { duration: 110 }), withSpring(1, { damping: 8 })));
      dots.forEach((d, i) => {
        d.value = withDelay(delay + 260 + i * 90, withSequence(withTiming(0.6, { duration: 110 }), withSpring(1, { damping: 9, stiffness: 200 })));
      });
      if (onDone) {
        const t = setTimeout(onDone, delay + 720);
        return () => clearTimeout(t);
      }
      return;
    }
    const ease = Easing.out(Easing.cubic);
    linksIn.value = withDelay(delay, withTiming(1, { duration: 380, easing: ease }));
    left.value = withDelay(delay, withSpring(0, { damping: 13, stiffness: 140, mass: 0.8 }));
    right.value = withDelay(delay, withSpring(0, { damping: 13, stiffness: 140, mass: 0.8 }));
    // A small "click" as the links lock.
    pop.value = withDelay(delay + 430, withSequence(withTiming(1.06, { duration: 120 }), withSpring(1, { damping: 8 })));
    dots.forEach((d, i) => {
      d.value = withDelay(delay + 560 + i * 120, withSpring(1, { damping: 10, stiffness: 160 }));
    });
    if (onDone) {
      const t = setTimeout(onDone, delay + 1150);
      return () => clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shift = size * 0.42;
  const leftStyle = useAnimatedStyle(() => ({ opacity: linksIn.value, transform: [{ translateX: left.value * shift }] }));
  const rightStyle = useAnimatedStyle(() => ({ opacity: linksIn.value, transform: [{ translateX: right.value * shift }] }));
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const drop = (v: number) => {
    "worklet";
    return { opacity: v, transform: [{ translateY: (1 - v) * -size * 0.12 }, { scale: 0.6 + v * 0.4 }] };
  };
  const dotStyles = [
    useAnimatedStyle(() => drop(d0.value)),
    useAnimatedStyle(() => drop(d1.value)),
    useAnimatedStyle(() => drop(d2.value)),
  ];
  const dotSpec = [
    { cy: 540, r: 38, o: 1 },
    { cy: 650, r: 31, o: 0.7 },
    { cy: 750, r: 25, o: 0.45 },
  ];

  return (
    <Animated.View style={[{ width: size, height: size }, popStyle]}>
      {/* Mint link, full ring (sits under the iris link at the top crossing). */}
      <Animated.View style={[StyleSheet.absoluteFill, rightStyle]}>
        <Layer size={size}>
          <Rect x={478} {...link} stroke="url(#am-b)" />
        </Layer>
      </Animated.View>
      <Animated.View style={[StyleSheet.absoluteFill, leftStyle]}>
        <Layer size={size}>
          <Rect x={214} {...link} stroke="url(#am-a)" />
        </Layer>
      </Animated.View>
      {/* Mint again over the bottom crossing, so the two links interlock. */}
      <Animated.View style={[StyleSheet.absoluteFill, rightStyle]}>
        <Layer size={size}>
          <G clipPath="url(#am-low)">
            <Rect x={478} {...link} stroke="url(#am-b)" />
          </G>
        </Layer>
      </Animated.View>
      {dotSpec.map((d, i) => (
        <Animated.View key={i} style={[StyleSheet.absoluteFill, dotStyles[i]]}>
          <Layer size={size}>
            <Circle cx={512} cy={d.cy} r={d.r} fill="#EDE8FF" fillOpacity={d.o} />
          </Layer>
        </Animated.View>
      ))}
    </Animated.View>
  );
}
