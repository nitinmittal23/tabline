import { usePrivy } from "@privy-io/expo";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { Text, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { ErrorText, Field, NavBar, Screen, SectionTitle } from "@/components/ui";
import { chain } from "@/lib/config";
import { useMe, useSaveMe } from "@/lib/queries";
import { useUsdcBalance, useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

export default function Profile() {
  const { logout } = usePrivy();
  const qc = useQueryClient();
  const me = useMe();
  const save = useSaveMe();
  const { address } = useWallet();
  const balance = useUsdcBalance(address);
  const user = me.data?.user;
  const [name, setName] = useState(user?.name ?? "");
  const [copied, setCopied] = useState(false);

  return (
    <Screen>
      <NavBar title="Profile" />
      <View style={{ alignItems: "center", gap: 8, marginVertical: 16 }}>
        <Avatar id={user?.id ?? "me"} name={user?.name ?? "?"} size={84} />
        <Text style={[t.title, { color: colors.text }]}>{user?.name}</Text>
        {user?.email && <Text style={{ color: colors.textSecondary }}>{user.email}</Text>}
      </View>

      <SectionTitle>Wallet</SectionTitle>
      <Glass>
        <Text style={[t.caption, { color: colors.textTertiary }]}>USDC balance on {chain.name}</Text>
        <Money cents={balance.data ?? 0} size={36} style={{ marginTop: 6 }} />
        <Text selectable style={{ color: colors.textSecondary, marginTop: 12, fontFamily: "Menlo", fontSize: 13 }}>
          {address ?? "Creating your wallet…"}
        </Text>
        <PillButton
          title={copied ? "Copied" : "Copy address to add USDC"}
          icon={copied ? "checkmark" : "doc.on.doc"}
          variant="glass"
          size="md"
          style={{ marginTop: 14 }}
          disabled={!address}
          onPress={async () => {
            await Clipboard.setStringAsync(address!);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          }}
        />
        <Text style={{ color: colors.textTertiary, fontSize: 12, marginTop: 10 }}>
          Only send USDC on Base to this address. Tabline never holds your money; this wallet is yours.
        </Text>
      </Glass>

      <SectionTitle>Name</SectionTitle>
      <Glass>
        <Field label="Shown to friends" value={name} onChangeText={setName} maxLength={40} />
        <ErrorText error={save.error} />
        <PillButton
          title="Save"
          size="md"
          style={{ marginTop: 12 }}
          disabled={!name.trim() || name.trim() === user?.name}
          loading={save.isPending}
          onPress={() => save.mutate({ name: name.trim() })}
        />
      </Glass>

      <PillButton
        title="Sign out"
        variant="plain"
        size="md"
        style={{ marginTop: 28 }}
        onPress={async () => {
          await logout();
          qc.clear();
          router.replace("/sign-in");
        }}
      />
    </Screen>
  );
}
