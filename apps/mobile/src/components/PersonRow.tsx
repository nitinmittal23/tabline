import { SymbolView } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { SavedPerson } from "@/lib/api";
import { colors } from "@/theme";
import { Avatar } from "./Avatar";

/** One saved person: photo or initials, name, and whether they're on Tabline yet. `right` holds the row's actions. */
export function PersonRow({
  person,
  right,
  onPress,
  onLongPress,
  selected,
}: {
  person: SavedPerson;
  right?: ReactNode;
  onPress?: () => void;
  onLongPress?: () => void;
  selected?: boolean;
}) {
  const body = (
    <View style={styles.row}>
      <Avatar id={person.user?.id ?? person.email} name={person.name} uri={person.user?.avatarUrl} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={styles.name} numberOfLines={1}>
          {person.name}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {person.user ? "On Tabline" : person.email}
        </Text>
      </View>
      {right}
      {selected !== undefined && (
        <SymbolView
          name={selected ? "checkmark.circle.fill" : "circle"}
          size={24}
          tintColor={selected ? colors.mint : colors.textTertiary}
        />
      )}
    </View>
  );
  if (!onPress && !onLongPress) return body;
  return (
    <Pressable
      accessibilityRole={selected === undefined ? "button" : "checkbox"}
      accessibilityState={selected === undefined ? undefined : { checked: selected }}
      accessibilityLabel={person.name}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => pressed && { opacity: 0.7 }}
    >
      {body}
    </Pressable>
  );
}

export function StarButton({ on, onPress, label }: { on: boolean; onPress: () => void; label: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} hitSlop={10} onPress={onPress}>
      <SymbolView name={on ? "star.fill" : "star"} size={20} tintColor={on ? "#FFD15C" : colors.textTertiary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 2 },
});
