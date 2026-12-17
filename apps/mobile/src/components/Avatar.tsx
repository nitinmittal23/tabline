import { LinearGradient } from "expo-linear-gradient";
import { Image, StyleSheet, Text, View } from "react-native";
import { colors, gradientFor } from "@/theme";

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "?") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase();
}

export function Avatar({
  id,
  name,
  size = 40,
  ring,
  uri,
}: {
  id: string;
  name: string;
  size?: number;
  ring?: boolean;
  /** Profile photo; falls back to initials on a gradient. */
  uri?: string | null;
}) {
  return (
    <View
      accessibilityLabel={name}
      style={[
        { width: size, height: size, borderRadius: size / 2 },
        ring && { borderWidth: 2, borderColor: colors.midnight },
        styles.shadow,
      ]}
    >
      <LinearGradient
        colors={gradientFor(id)}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]}
      />
      <LinearGradient
        colors={["rgba(255,255,255,0.35)", "rgba(255,255,255,0)"]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: size / 2, borderTopLeftRadius: size / 2, borderTopRightRadius: size / 2 }}
      />
      <View style={styles.center}>
        <Text style={{ color: "#fff", fontWeight: "700", fontSize: size * 0.38 }}>{initials(name)}</Text>
      </View>
      {uri ? <Image source={{ uri }} style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} /> : null}
    </View>
  );
}

export function AvatarStack({ people, size = 28, max = 4 }: { people: { id: string; name: string; avatarUrl?: string | null }[]; size?: number; max?: number }) {
  const shown = people.slice(0, max);
  const extra = people.length - shown.length;
  return (
    <View style={{ flexDirection: "row" }}>
      {shown.map((p, i) => (
        <View key={p.id} style={{ marginLeft: i === 0 ? 0 : -size * 0.32 }}>
          <Avatar id={p.id} name={p.name} size={size} ring uri={p.avatarUrl} />
        </View>
      ))}
      {extra > 0 && (
        <View style={[styles.more, { width: size, height: size, borderRadius: size / 2, marginLeft: -size * 0.32 }]}>
          <Text style={{ color: colors.text, fontSize: size * 0.36, fontWeight: "700" }}>+{extra}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center" },
  shadow: { shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  more: {
    backgroundColor: "rgba(255,255,255,0.16)",
    borderWidth: 2,
    borderColor: colors.midnight,
    alignItems: "center",
    justifyContent: "center",
  },
});
