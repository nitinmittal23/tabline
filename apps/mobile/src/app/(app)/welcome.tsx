import { usePrivy } from "@privy-io/expo";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { PillButton } from "@/components/PillButton";
import { ErrorText, Field, Screen } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useSaveMe } from "@/lib/queries";
import { useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

export default function Welcome() {
  const { user, logout } = usePrivy();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { address } = useWallet();
  const save = useSaveMe();
  const [name, setName] = useState("");

  return (
    <Screen
      scroll={false}
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={save.error} />
          {save.error instanceof ApiError && save.error.status === 409 && (
            <PillButton
              title="Sign out and use my other sign-in"
              variant="glass"
              size="md"
              onPress={async () => {
                await logout();
                router.replace("/sign-in");
              }}
            />
          )}
          <PillButton
            title="Let's go"
            disabled={!name.trim()}
            loading={save.isPending}
            onPress={() =>
              save.mutate(
                { name: name.trim(), walletAddress: address },
                { onSuccess: () => router.replace((next as "/") ?? "/") },
              )
            }
          />
        </View>
      }
    >
      <View style={{ alignItems: "center", gap: 12, marginTop: 64 }}>
        <Avatar id={user?.id ?? "me"} name={name || "?"} size={88} />
        <Text style={[t.title, { color: colors.text }]}>What should friends call you?</Text>
        <Text style={{ color: colors.textSecondary, textAlign: "center" }}>This is how you'll show up in groups and on payments.</Text>
      </View>
      <Glass style={{ marginTop: 28 }}>
        <Field label="Your name" placeholder="Aisha Khan" value={name} onChangeText={setName} autoFocus textContentType="name" maxLength={40} />
      </Glass>
    </Screen>
  );
}
