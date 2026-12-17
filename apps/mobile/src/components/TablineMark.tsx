import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Rect, Stop } from "react-native-svg";

/** The Tabline mark: two interlocking links form the bar of a T, a fading dotted ledger forms the stem. */
export function TablineMark({ size = 96 }: { size?: number }) {
  const link = { y: 250, width: 332, height: 170, rx: 85, fill: "none", strokeWidth: 64 } as const;
  return (
    <Svg width={size} height={size} viewBox="180 240 664 600">
      <Defs>
        <LinearGradient id="tm-a" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#C4B8FF" />
          <Stop offset="0.5" stopColor="#7B61FF" />
          <Stop offset="1" stopColor="#5136E0" />
        </LinearGradient>
        <LinearGradient id="tm-b" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#A7F5E9" />
          <Stop offset="0.5" stopColor="#5EEAD4" />
          <Stop offset="1" stopColor="#1FB5A0" />
        </LinearGradient>
        <ClipPath id="tm-low">
          <Rect x={430} y={335} width={160} height={140} />
        </ClipPath>
      </Defs>
      <G transform="translate(0,40)">
        <Rect x={478} {...link} stroke="url(#tm-b)" />
        <Rect x={214} {...link} stroke="url(#tm-a)" />
        <G clipPath="url(#tm-low)">
          <Rect x={478} {...link} stroke="url(#tm-b)" />
        </G>
        <Circle cx={512} cy={540} r={38} fill="#EDE8FF" />
        <Circle cx={512} cy={650} r={31} fill="#EDE8FF" fillOpacity={0.7} />
        <Circle cx={512} cy={750} r={25} fill="#EDE8FF" fillOpacity={0.45} />
      </G>
    </Svg>
  );
}
