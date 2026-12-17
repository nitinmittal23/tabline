import { usePrivy } from "@privy-io/expo";
import { useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { ActionSheetIOS, ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SymbolView } from "expo-symbols";
import { Avatar, AvatarStack } from "@/components/Avatar";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { SignInMethods } from "@/components/SignInMethods";
import { Screen, SectionTitle } from "@/components/ui";
import { chain } from "@/lib/config";
import { pickProfilePhoto } from "@/lib/people";
import { usePeople, useMe, useSaveMe } from "@/lib/queries";
import { useSyncContacts } from "@/lib/useSyncContacts";
import { useUsdcBalance, useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

export default function Account() {
  const { logout } = usePrivy();
  const qc = useQueryClient();
  const me = useMe();
  const save = useSaveMe();
  const { address } = useWallet();
  const balance = useUsdcBalance(address);
  const user = me.data?.user;
  const [name, setName] = useState(user?.name ?? "");
  const [editing, setEditing] = useState(false);
  const saveName = () => {
    const next = name.trim();
    if (!next || next === user?.name) return setEditing(false);
    save.mutate({ name: next }, { onSuccess: () => setEditing(false), onError: (e) => Alert.alert("Couldn't save your name", e.message) });
  };
  const [copied, setCopied] = useState(false);
  const people = usePeople();
  const copyAddress = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const { sync, syncing } = useSyncContacts();
  const saved = people.data?.contacts ?? [];
  const favorites = saved.filter((p) => p.favorite);
  const onTabline = saved.filter((p) => p.user).length;

  const setPhoto = (avatarUrl: string | null) =>
    user && save.mutate({ name: user.name, avatarUrl }, { onError: (e) => Alert.alert("Couldn't update your photo", e.message) });
  const changePhoto = async () => {
    const choose = async () => {
      const url = await pickProfilePhoto().catch((e: Error) => {
        Alert.alert("Couldn't open your photos", e.message);
        return null;
      });
      if (url) setPhoto(url);
    };
    if (!user?.avatarUrl) return choose();
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ["Choose a new photo", "Remove photo", "Cancel"], destructiveButtonIndex: 1, cancelButtonIndex: 2 },
      (i) => (i === 0 ? choose() : i === 1 ? setPhoto(null) : undefined),
    );
  };

  return (
    <Screen>
      <Text style={[t.title, { color: colors.text, marginTop: 8 }]}>Account</Text>
      <View style={{ alignItems: "center", gap: 8, marginVertical: 16 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change profile photo" onPress={changePhoto}>
          <Avatar id={user?.id ?? "me"} name={user?.name ?? "?"} uri={user?.avatarUrl} size={96} />
          <View style={{ position: "absolute", right: -2, bottom: -2, width: 32, height: 32, borderRadius: 16, backgroundColor: colors.iris, borderWidth: 3, borderColor: colors.midnight, alignItems: "center", justifyContent: "center" }}>
            <SymbolView name="camera.fill" size={14} tintColor="#fff" />
          </View>
        </Pressable>
        {editing ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <TextInput
              value={name}
              onChangeText={setName}
              autoFocus
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={saveName}
              selectionColor={colors.iris}
              keyboardAppearance="dark"
              accessibilityLabel="Your name"
              style={[t.title, { color: colors.text, minWidth: 160, textAlign: "center", borderBottomWidth: 1, borderColor: colors.hairline, paddingVertical: 2 }]}
            />
            {save.isPending ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Save name" hitSlop={10} onPress={saveName}>
                <SymbolView name="checkmark.circle.fill" size={28} tintColor={colors.mint} />
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit your name"
            hitSlop={8}
            onPress={() => {
              setName(user?.name ?? "");
              setEditing(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <Text style={[t.title, { color: colors.text }]}>{user?.name}</Text>
            <SymbolView name="pencil" size={16} tintColor={colors.textTertiary} weight="semibold" />
          </Pressable>
        )}
        {user?.email && <Text style={{ color: colors.textSecondary }}>{user.email}</Text>}
      </View>

      <SectionTitle right={saved.length ? <Text style={{ color: colors.iris, fontWeight: "600" }} onPress={() => router.push("/people")}>See all</Text> : undefined}>
        People
      </SectionTitle>
      <Glass>
        {saved.length === 0 ? (
          <Text style={{ color: colors.textSecondary }}>
            Sync your contacts so you can add friends to groups without typing their email every time.
          </Text>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="See all people" onPress={() => router.push("/people")} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            {favorites.length > 0 && (
              <AvatarStack people={favorites.map((f) => ({ id: f.user?.id ?? f.email, name: f.name, avatarUrl: f.user?.avatarUrl }))} size={32} max={5} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontWeight: "600" }}>
                {saved.length} {saved.length === 1 ? "person" : "people"} · {favorites.length} favorite{favorites.length === 1 ? "" : "s"}
              </Text>
              <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: 2 }}>{onTabline} already on Tabline</Text>
            </View>
            <SymbolView name="chevron.right" size={14} tintColor={colors.textTertiary} />
          </Pressable>
        )}
        <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
          <PillButton title={syncing ? "Syncing…" : "Sync contacts"} icon="arrow.triangle.2.circlepath" size="md" variant="glass" loading={syncing} onPress={sync} style={{ flex: 1 }} />
          <PillButton title={saved.length ? "Favorites" : "Add people"} icon={saved.length ? "star.fill" : "plus"} size="md" variant="glass" onPress={() => router.push("/people")} style={{ flex: 1 }} />
        </View>
      </Glass>

      <SectionTitle>Sign-in methods</SectionTitle>
      <SignInMethods />
      <Text style={{ color: colors.textTertiary, fontSize: 12, marginTop: 8, paddingHorizontal: 4 }}>
        Link all the ways you sign in, so email, Google and Apple open this same account and wallet.
      </Text>

      <SectionTitle>Wallet</SectionTitle>
      <Glass contentStyle={{ gap: 16 }}>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={[t.caption, { color: colors.textTertiary }]}>USDC balance</Text>
          <View style={styles.network}>
            <View style={styles.networkDot} />
            <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: "600" }}>{chain.name}</Text>
          </View>
        </View>
        <Money cents={balance.data ?? 0} size={40} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Copy wallet address"
          disabled={!address}
          onPress={copyAddress}
          style={({ pressed }) => [styles.addressRow, pressed && { opacity: 0.7 }]}
        >
          <Text style={{ color: colors.textSecondary, fontFamily: "Menlo", fontSize: 14, flex: 1 }}>
            {address ? `${address.slice(0, 6)}…${address.slice(-4)}` : "Creating your wallet…"}
          </Text>
          <SymbolView name={copied ? "checkmark" : "doc.on.doc"} size={15} tintColor={copied ? colors.mint : colors.textTertiary} />
          <Text style={{ color: copied ? colors.mint : colors.textTertiary, fontSize: 13, fontWeight: "600" }}>{copied ? "Copied" : "Copy"}</Text>
        </Pressable>
        <PillButton title="Add funds" icon="plus" size="md" disabled={!address} onPress={() => router.push("/add-funds")} />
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
      {/* Room for the tab bar. */}
      <View style={{ height: 80 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  network: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)" },
  networkDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mint },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
});
