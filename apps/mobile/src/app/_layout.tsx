import { PrivyProvider, usePrivy } from "@privy-io/expo";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { chain, config } from "@/lib/config";
import { LaunchAnimation } from "@/components/LaunchAnimation";
import { colors } from "@/theme";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 15_000, retry: 1 } },
});

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.midnight }}>
      <SafeAreaProvider>
        <PrivyProvider
          appId={config.privyAppId}
          clientId={config.privyClientId}
          supportedChains={[chain]}
          config={{ embedded: { ethereum: { createOnLogin: "users-without-wallets" } } }}
        >
          <QueryClientProvider client={queryClient}>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.midnight } }}>
              <Stack.Screen name="intro" options={{ animation: "fade" }} />
              <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
            </Stack>
            <Launch />
          </QueryClientProvider>
        </PrivyProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/** The logo animation on every cold start, lifted once Privy knows whether you're signed in. */
function Launch() {
  const { isReady, user } = usePrivy();
  return <LaunchAnimation ready={isReady} signedIn={!!user} />;
}
