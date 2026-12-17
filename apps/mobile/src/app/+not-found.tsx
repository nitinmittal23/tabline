import { router } from "expo-router";
import { Text, View } from "react-native";
import { PillButton } from "@/components/PillButton";
import { Screen } from "@/components/ui";
import { colors, type as t } from "@/theme";

export default function NotFound() {
  return (
    <Screen scroll={false}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 16 }}>
        <Text style={[t.title, { color: colors.text }]}>Nothing here</Text>
        <PillButton title="Go home" variant="glass" size="md" onPress={() => router.replace("/")} />
      </View>
    </Screen>
  );
}
