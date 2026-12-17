import { usePrivy } from "@privy-io/expo";
import { Redirect, Stack, usePathname } from "expo-router";
import { useEffect, useRef } from "react";
import { ActivityIndicator, View } from "react-native";
import { Background } from "@/components/Background";
import { useMe, useSaveMe } from "@/lib/queries";
import { useWallet } from "@/lib/wallet";
import { colors } from "@/theme";

function Loading() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Background />
      <ActivityIndicator color={colors.text} />
    </View>
  );
}

/** Everything inside needs a Privy session and a Tabline profile. */
export default function AppLayout() {
  const { user, isReady } = usePrivy();
  const pathname = usePathname();
  const me = useMe(isReady && !!user);
  const { address } = useWallet();
  const save = useSaveMe();
  const synced = useRef(false);

  // Keep the server's copy of my wallet address in sync (it's created right after first login).
  useEffect(() => {
    const profile = me.data?.user;
    if (!profile || !address || synced.current) return;
    if (profile.walletAddress?.toLowerCase() !== address.toLowerCase()) {
      synced.current = true;
      save.mutate({ name: profile.name, walletAddress: address });
    }
  }, [me.data, address, save]);

  if (!isReady) return <Loading />;
  if (!user) return <Redirect href={pathname !== "/" ? { pathname: "/sign-in", params: { next: pathname } } : "/intro"} />;
  if (me.isPending) return <Loading />;
  if (me.data && !me.data.user && pathname !== "/welcome") {
    return <Redirect href={{ pathname: "/welcome", params: pathname !== "/" ? { next: pathname } : {} }} />;
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.midnight } }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="groups/new" options={{ presentation: "modal" }} />
      <Stack.Screen name="groups/[id]/add-expense" options={{ presentation: "modal" }} />
      <Stack.Screen name="groups/[id]/expense/[expenseId]" options={{ presentation: "modal" }} />
      <Stack.Screen name="groups/[id]/settle" options={{ presentation: "fullScreenModal", animation: "fade" }} />
      <Stack.Screen name="groups/[id]/settle-group" options={{ presentation: "modal" }} />
    </Stack>
  );
}
