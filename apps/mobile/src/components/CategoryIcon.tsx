import { LinearGradient } from "expo-linear-gradient";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { StyleSheet, View } from "react-native";

export const categories: { id: string; label: string; symbol: SFSymbol; colors: [string, string] }[] = [
  { id: "food", label: "Food", symbol: "fork.knife", colors: ["#FFB36B", "#FF6F91"] },
  { id: "drinks", label: "Drinks", symbol: "wineglass.fill", colors: ["#F9A8FF", "#B44CFF"] },
  { id: "groceries", label: "Groceries", symbol: "cart.fill", colors: ["#5EEAD4", "#1FA39B"] },
  { id: "transport", label: "Transport", symbol: "car.fill", colors: ["#8BD3FF", "#2A7DE1"] },
  { id: "stay", label: "Stay", symbol: "bed.double.fill", colors: ["#A897FF", "#6247EE"] },
  { id: "fun", label: "Fun", symbol: "ticket.fill", colors: ["#FF6FB5", "#FF8F6B"] },
  { id: "bills", label: "Bills", symbol: "bolt.fill", colors: ["#FFE07A", "#FFA94D"] },
  { id: "general", label: "Other", symbol: "square.grid.2x2.fill", colors: ["#B8BCD9", "#6E7399"] },
];

export function categoryFor(id: string) {
  return categories.find((c) => c.id === id) ?? categories[categories.length - 1]!;
}

/** SF Symbol in a glossy gradient tile. */
export function CategoryIcon({ id, size = 44 }: { id: string; size?: number }) {
  const c = categoryFor(id);
  return <SymbolTile symbol={c.symbol} colors={c.colors} size={size} />;
}

export function SymbolTile({ symbol, colors, size = 44 }: { symbol: SFSymbol; colors: [string, string]; size?: number }) {
  const r = size * 0.3;
  return (
    <View style={{ width: size, height: size, borderRadius: r, overflow: "hidden" }} accessibilityElementsHidden>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
      <LinearGradient
        colors={["rgba(255,255,255,0.4)", "rgba(255,255,255,0)"]}
        style={{ position: "absolute", top: 0, left: 0, right: 0, height: size / 2 }}
      />
      <View style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
        <SymbolView name={symbol} size={size * 0.48} tintColor="#fff" weight="semibold" />
      </View>
    </View>
  );
}
