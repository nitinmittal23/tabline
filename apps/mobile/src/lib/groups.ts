import type { SFSymbol } from "expo-symbols";
import { gradientFor } from "@/theme";

export const groupSymbols: SFSymbol[] = [
  "person.3.fill",
  "house.fill",
  "airplane",
  "fork.knife",
  "beach.umbrella.fill",
  "car.fill",
  "heart.fill",
  "gamecontroller.fill",
  "briefcase.fill",
  "sparkles",
];

/** A group's tile colours follow its icon, so the same icon always looks the same. */
export const groupGradient = (symbol: string) => gradientFor(`group:${symbol}`);
