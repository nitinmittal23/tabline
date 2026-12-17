import { Platform } from "react-native";

/** Tabline "Glass" theme: midnight base, soft colour glows, frosted cards, glossy iris pills. */
export const colors = {
  midnight: "#0A0B1A",
  midnightRaised: "#12142A",
  iris: "#7C5CFF",
  aqua: "#3DD9EB",
  bloom: "#FF6FB5",
  irisGradient: ["#A897FF", "#7B61FF", "#6247EE"] as const,
  /** Owed to you */
  mint: "#5EEAD4",
  /** You owe */
  rose: "#FF8FA8",
  usdc: "#2775CA",
  pearl: "#F6F5FB",
  text: "#F6F5FB",
  textSecondary: "rgba(246,245,251,0.66)",
  textTertiary: "rgba(246,245,251,0.42)",
  hairline: "rgba(255,255,255,0.14)",
  glassTop: "rgba(255,255,255,0.16)",
  glassBottom: "rgba(255,255,255,0.06)",
  danger: "#FF6B81",
} as const;

export const radius = { sm: 12, md: 18, lg: 26, xl: 32, pill: 999 } as const;
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

const display = Platform.select({ ios: "System", default: undefined });

export const type = {
  hero: { fontFamily: display, fontSize: 48, fontWeight: "700", letterSpacing: -1.2, fontVariant: ["tabular-nums"] },
  title: { fontFamily: display, fontSize: 30, fontWeight: "700", letterSpacing: -0.6 },
  headline: { fontSize: 17, fontWeight: "600", letterSpacing: -0.2 },
  body: { fontSize: 16, fontWeight: "400" },
  callout: { fontSize: 15, fontWeight: "500" },
  footnote: { fontSize: 13, fontWeight: "500" },
  caption: { fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase" },
  money: { fontVariant: ["tabular-nums"], fontWeight: "600" },
} as const;

/** Stable gradient per person, picked from their id/name. */
const avatarGradients: [string, string][] = [
  ["#A897FF", "#6247EE"],
  ["#3DD9EB", "#2A7DE1"],
  ["#FF6FB5", "#B44CFF"],
  ["#5EEAD4", "#1FA39B"],
  ["#FFB36B", "#FF6F91"],
  ["#8BD3FF", "#7C5CFF"],
  ["#F9A8FF", "#FF6FB5"],
];

export function gradientFor(key: string): [string, string] {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return avatarGradients[h % avatarGradients.length]!;
}
