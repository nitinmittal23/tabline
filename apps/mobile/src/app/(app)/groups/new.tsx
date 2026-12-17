import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { PillButton } from "@/components/PillButton";
import { ErrorText, Field, NavBar, Screen, SectionTitle } from "@/components/ui";
import { groupGradient, groupSymbols } from "@/lib/groups";
import { useCreateGroup } from "@/lib/queries";
import { colors } from "@/theme";

export default function NewGroup() {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState(groupSymbols[0]!);
  const create = useCreateGroup();

  return (
    <Screen
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={create.error} />
          <PillButton
            title="Create group"
            disabled={!name.trim()}
            loading={create.isPending}
            onPress={() =>
              create.mutate({ name: name.trim(), symbol }, { onSuccess: ({ group }) => router.replace(`/groups/${group.id}?invite=1`) })
            }
          />
        </View>
      }
    >
      <NavBar title="New group" />
      <View style={{ alignItems: "center", marginVertical: 20 }}>
        <SymbolTile symbol={symbol} colors={groupGradient(symbol)} size={88} />
      </View>
      <Glass>
        <Field label="Group name" placeholder="Goa trip, Flat 4B, Friday dinners" value={name} onChangeText={setName} autoFocus maxLength={40} />
      </Glass>
      <SectionTitle>Icon</SectionTitle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {groupSymbols.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={s}
            accessibilityState={{ selected: s === symbol }}
            onPress={() => setSymbol(s)}
            style={{ padding: 3, borderRadius: 18, borderWidth: 2, borderColor: s === symbol ? colors.text : "transparent" }}
          >
            <SymbolTile symbol={s} colors={groupGradient(s)} size={50} />
          </Pressable>
        ))}
      </View>
      <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: 20, textAlign: "center" }}>
        You'll get a link to invite friends next.
      </Text>
    </Screen>
  );
}
