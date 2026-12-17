import { StyleSheet, View } from "react-native";
import Svg, { Defs, RadialGradient, Rect, Stop } from "react-native-svg";
import { colors } from "@/theme";

/** Midnight canvas with three soft glows (iris, aqua, bloom). Sits behind every screen. */
export function Background({ variant = "default" }: { variant?: "default" | "settle" }) {
  const glows =
    variant === "settle"
      ? [
          { id: "a", cx: "50%", cy: "18%", r: "60%", color: colors.iris, o: 0.55 },
          { id: "b", cx: "10%", cy: "70%", r: "50%", color: colors.aqua, o: 0.22 },
          { id: "c", cx: "95%", cy: "60%", r: "45%", color: colors.bloom, o: 0.25 },
        ]
      : [
          { id: "a", cx: "15%", cy: "8%", r: "55%", color: colors.iris, o: 0.5 },
          { id: "b", cx: "100%", cy: "30%", r: "45%", color: colors.aqua, o: 0.22 },
          { id: "c", cx: "70%", cy: "100%", r: "55%", color: colors.bloom, o: 0.2 },
        ];
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.midnight }]} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          {glows.map((g) => (
            <RadialGradient key={g.id} id={g.id} cx={g.cx} cy={g.cy} rx={g.r} ry={g.r} fx={g.cx} fy={g.cy}>
              <Stop offset="0" stopColor={g.color} stopOpacity={g.o} />
              <Stop offset="1" stopColor={g.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {glows.map((g) => (
          <Rect key={g.id} width="100%" height="100%" fill={`url(#${g.id})`} />
        ))}
      </Svg>
    </View>
  );
}
