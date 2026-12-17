import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  FadeInUp,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AnimatedMark } from "@/components/AnimatedMark";
import { Background } from "@/components/Background";
import { PillButton } from "@/components/PillButton";
import { SPLASH_MARK_OFFSET_Y, SPLASH_MARK_SIZE } from "@/lib/splash";
import { colors, gradientFor } from "@/theme";
import { LinearGradient } from "expo-linear-gradient";

const slides = [
  {
    title: "Split anything.",
    body: "Dinners, trips, rent. Equally, by amount, by % or by shares. Everyone sees the same tab.",
    Visual: SplitVisual,
  },
  {
    title: "Fewer payments.",
    body: "Tabline nets out who owes whom, so a tangle of IOUs becomes the fewest payments possible.",
    Visual: SimplifyVisual,
  },
  {
    title: "Settle in seconds.",
    body: "Pay back in USDC with one slide and Face ID. No bank details. Your wallet, your money.",
    Visual: SettleVisual,
  },
];

/** First thing a signed-out visitor sees: the logo, then three quick, animated reasons to stay. */
export default function Intro() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [page, setPage] = useState(-1); // -1: logo hero
  const last = page === slides.length - 1;

  const go = (next: number) => {
    Haptics.selectionAsync();
    setPage(next);
    if (next >= 0) scroller.current?.scrollTo({ x: next * width, animated: true });
  };

  if (page === -1) return <Hero onStart={() => go(0)} />;

  return (
    <View style={[styles.fill, { paddingTop: insets.top, paddingBottom: insets.bottom + 16 }]}>
      <Background />
      <View style={styles.topBar}>
        <Pressable accessibilityRole="button" hitSlop={12} onPress={() => router.replace("/sign-in")}>
          <Text style={styles.skip}>Skip</Text>
        </Pressable>
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}
      >
        {slides.map((s, i) => (
          <View key={s.title} style={{ width, paddingHorizontal: 28, justifyContent: "center" }}>
            <View style={styles.visual}>{page === i ? <s.Visual /> : null}</View>
            {page === i && (
              <>
                <Animated.Text entering={FadeInDown.delay(150).duration(450)} style={styles.title}>
                  {s.title}
                </Animated.Text>
                <Animated.Text entering={FadeInDown.delay(260).duration(450)} style={styles.body}>
                  {s.body}
                </Animated.Text>
              </>
            )}
          </View>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, gap: 18 }}>
        <View style={styles.dots}>
          {slides.map((s, i) => (
            <View key={s.title} style={[styles.dot, i === page && styles.dotOn]} />
          ))}
        </View>
        <PillButton title={last ? "Create my account" : "Next"} icon={last ? "sparkles" : "arrow.right"} onPress={() => (last ? router.replace("/sign-in") : go(page + 1))} />
      </View>
    </View>
  );
}

/**
 * The opening moment. The logo starts exactly where the iPhone launch image drew it, clicks,
 * then glides up and grows into place while the glow, name and buttons fade in.
 */
function Hero({ onStart }: { onStart: () => void }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const slot = useRef<ComponentRef<typeof View>>(null);
  const [target, setTarget] = useState<{ x: number; y: number } | null>(null);
  const move = useSharedValue(0);
  const glow = useSharedValue(0);
  const HERO = 150;
  const start = { x: width / 2, y: height / 2 + SPLASH_MARK_OFFSET_Y };

  useEffect(() => {
    if (!target) return;
    move.value = withDelay(560, withTiming(1, { duration: 720, easing: Easing.inOut(Easing.cubic) }));
    glow.value = withDelay(420, withTiming(1, { duration: 900 }));
  }, [target, move, glow]);

  const mark = useAnimatedStyle(() => {
    const t = target ?? start;
    const s0 = SPLASH_MARK_SIZE / HERO;
    return {
      transform: [
        { translateX: start.x + (t.x - start.x) * move.value - HERO / 2 },
        { translateY: start.y + (t.y - start.y) * move.value - HERO / 2 },
        { scale: s0 + (1 - s0) * move.value },
      ],
    };
  });
  const glowStyle = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <View style={[styles.fill, { paddingTop: insets.top, paddingBottom: insets.bottom + 16, backgroundColor: colors.midnight }]}>
      <Animated.View style={[StyleSheet.absoluteFill, glowStyle]}>
        <Background />
      </Animated.View>
      <View style={styles.hero}>
        {/* Where the logo ends up; the moving logo below lands on this spot. */}
        <View
          ref={slot}
          style={{ width: HERO, height: HERO }}
          onLayout={() => slot.current?.measureInWindow((x, y, w, h) => setTarget({ x: x + w / 2, y: y + h / 2 }))}
        />
        <Animated.Text entering={FadeInDown.delay(1150).duration(550)} style={styles.brand}>
          Tabline
        </Animated.Text>
        <Animated.Text entering={FadeInDown.delay(1300).duration(550)} style={styles.tagline}>
          Split the bill.{"\n"}Settle it in seconds.
        </Animated.Text>
      </View>
      <Animated.View entering={FadeInUp.delay(1550).duration(550)} style={{ paddingHorizontal: 20, gap: 12 }}>
        <PillButton title="Get started" icon="arrow.right" onPress={onStart} />
        <PillButton title="I already have an account" variant="plain" size="md" onPress={() => router.replace("/sign-in")} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[styles.flyer, mark]}>
        <AnimatedMark size={HERO} mode="pulse" delay={80} />
      </Animated.View>
    </View>
  );
}

/** A $120 dinner receipt that fans out into three $40 shares. */
function SplitVisual() {
  const people = [
    { id: "a", name: "You" },
    { id: "b", name: "Maya" },
    { id: "c", name: "Leo" },
  ];
  return (
    <View style={{ alignItems: "center", gap: 18 }}>
      <Animated.View entering={FadeIn.duration(350)} style={styles.receipt}>
        <View style={styles.receiptIcon}>
          <SymbolView name="fork.knife" size={20} tintColor="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Dinner</Text>
          <Text style={styles.cardSub}>You paid</Text>
        </View>
        <Text style={styles.big}>$120</Text>
      </Animated.View>
      <View style={{ flexDirection: "row", gap: 10 }}>
        {people.map((p, i) => (
          <Animated.View key={p.id} entering={FadeInDown.delay(400 + i * 160).springify().damping(12)} style={styles.chip}>
            <LinearGradient colors={gradientFor(p.id)} style={styles.chipAvatar}>
              <Text style={{ color: "#fff", fontWeight: "800" }}>{p.name[0]}</Text>
            </LinearGradient>
            <Text style={styles.chipName}>{p.name}</Text>
            <Text style={styles.chipAmt}>$40</Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
}

/** Five tangled IOUs collapse into two clean payments. */
function SimplifyVisual() {
  const collapse = useSharedValue(0);
  useEffect(() => {
    collapse.value = withDelay(900, withTiming(1, { duration: 600, easing: Easing.inOut(Easing.cubic) }));
  }, [collapse]);
  const many = useAnimatedStyle(() => ({ opacity: 1 - collapse.value, transform: [{ scale: 1 - collapse.value * 0.15 }] }));
  const few = useAnimatedStyle(() => ({ opacity: collapse.value, transform: [{ scale: 0.9 + collapse.value * 0.1 }] }));
  const tangled = ["Maya → Leo $12", "Leo → You $30", "You → Maya $8", "Sam → Leo $15", "Maya → Sam $9"];
  const clean = ["Maya → You $22", "Sam → You $6"];
  return (
    <View style={{ width: "100%", height: 230, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={[styles.ledger, many]}>
        {tangled.map((l, i) => (
          <Animated.View key={l} entering={FadeIn.delay(i * 90)} style={styles.ledgerRow}>
            <SymbolView name="arrow.right" size={12} tintColor={colors.textTertiary} />
            <Text style={styles.ledgerText}>{l}</Text>
          </Animated.View>
        ))}
      </Animated.View>
      <Animated.View style={[styles.ledger, StyleSheet.absoluteFill, { justifyContent: "center", alignItems: "center" }, few]}>
        <Text style={styles.badge}>5 IOUs → 2 payments</Text>
        {clean.map((l) => (
          <View key={l} style={[styles.ledgerRow, styles.cleanRow]}>
            <SymbolView name="checkmark.circle.fill" size={16} tintColor={colors.mint} />
            <Text style={[styles.ledgerText, { color: colors.text, fontWeight: "700" }]}>{l}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

/** A slide-to-pay knob that glides across, then a USDC check lands. */
function SettleVisual() {
  const x = useSharedValue(0);
  const done = useSharedValue(0);
  const track = 260;
  useEffect(() => {
    x.value = withRepeat(
      withSequence(
        withDelay(500, withTiming(1, { duration: 900, easing: Easing.inOut(Easing.cubic) })),
        withDelay(1200, withTiming(0, { duration: 0 })),
      ),
      -1,
    );
    done.value = withRepeat(withSequence(withDelay(1400, withSpring(1, { damping: 9 })), withDelay(700, withTiming(0, { duration: 0 }))), -1);
  }, [x, done]);
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (track - 56) }] }));
  const check = useAnimatedStyle(() => ({ opacity: done.value, transform: [{ scale: 0.5 + done.value * 0.5 }] }));
  return (
    <View style={{ alignItems: "center", gap: 22 }}>
      <View style={{ height: 86, justifyContent: "center", alignItems: "center" }}>
        <Text style={styles.payAmt}>$40.00</Text>
        <Animated.View style={[styles.check, check]}>
          <SymbolView name="checkmark" size={20} tintColor="#062B26" weight="bold" />
        </Animated.View>
      </View>
      <View style={[styles.track, { width: track }]}>
        <Text style={styles.trackText}>Slide to pay Maya</Text>
        <Animated.View style={[styles.knob, knob]}>
          <SymbolView name="chevron.right.2" size={18} tintColor="#fff" weight="bold" />
        </Animated.View>
      </View>
      <View style={styles.usdc}>
        <View style={styles.usdcDot}>
          <Text style={{ color: "#fff", fontSize: 10, fontWeight: "800" }}>$</Text>
        </View>
        <Text style={{ color: colors.text, fontWeight: "600", fontSize: 13 }}>USDC on Base · arrives in seconds</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  flyer: { position: "absolute", left: 0, top: 0, width: 150, height: 150 },
  hero: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  brand: { color: colors.text, fontSize: 52, fontWeight: "800", letterSpacing: -1.6, marginTop: 10 },
  tagline: { color: colors.textSecondary, fontSize: 20, textAlign: "center", lineHeight: 28 },
  topBar: { height: 44, alignItems: "flex-end", justifyContent: "center", paddingHorizontal: 22 },
  skip: { color: colors.textSecondary, fontSize: 16, fontWeight: "600" },
  visual: { height: 280, alignItems: "center", justifyContent: "center", marginBottom: 28 },
  title: { color: colors.text, fontSize: 36, fontWeight: "800", letterSpacing: -1 },
  body: { color: colors.textSecondary, fontSize: 17, lineHeight: 25, marginTop: 10 },
  dots: { flexDirection: "row", justifyContent: "center", gap: 8 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.25)" },
  dotOn: { width: 22, backgroundColor: colors.iris },
  receipt: {
    width: 290,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.14)",
  },
  receiptIcon: { width: 42, height: 42, borderRadius: 12, backgroundColor: "#FF7F8E", alignItems: "center", justifyContent: "center" },
  cardTitle: { color: colors.text, fontSize: 17, fontWeight: "700" },
  cardSub: { color: colors.textTertiary, fontSize: 13 },
  big: { color: colors.text, fontSize: 26, fontWeight: "800" },
  chip: { width: 88, alignItems: "center", gap: 6, paddingVertical: 14, borderRadius: 20, backgroundColor: "rgba(255,255,255,0.07)", borderWidth: 1, borderColor: "rgba(255,255,255,0.12)" },
  chipAvatar: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  chipName: { color: colors.textSecondary, fontSize: 13 },
  chipAmt: { color: colors.mint, fontSize: 18, fontWeight: "800" },
  ledger: { gap: 8 },
  ledgerRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingVertical: 9, borderRadius: 14, backgroundColor: "rgba(255,255,255,0.06)" },
  cleanRow: { backgroundColor: "rgba(94,234,212,0.12)", borderWidth: 1, borderColor: "rgba(94,234,212,0.35)", paddingVertical: 12, minWidth: 220 },
  ledgerText: { color: colors.textSecondary, fontSize: 15, fontVariant: ["tabular-nums"] },
  badge: { color: colors.mint, fontWeight: "800", fontSize: 13, letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 6 },
  payAmt: { color: colors.text, fontSize: 52, fontWeight: "800", letterSpacing: -1.5 },
  check: { position: "absolute", right: -40, top: 6, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.mint, alignItems: "center", justifyContent: "center" },
  track: { height: 60, borderRadius: 30, backgroundColor: "rgba(255,255,255,0.08)", borderWidth: 1, borderColor: "rgba(255,255,255,0.14)", justifyContent: "center", padding: 2 },
  trackText: { position: "absolute", alignSelf: "center", color: colors.textTertiary, fontWeight: "600" },
  knob: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.iris, alignItems: "center", justifyContent: "center", shadowColor: colors.iris, shadowOpacity: 0.6, shadowRadius: 12 },
  usdc: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, height: 30, borderRadius: 15, backgroundColor: "rgba(39,117,202,0.25)", borderWidth: 1, borderColor: "rgba(39,117,202,0.6)" },
  usdcDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.usdc, alignItems: "center", justifyContent: "center" },
});
