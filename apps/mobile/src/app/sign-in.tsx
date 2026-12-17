import { useLoginWithEmail, useLoginWithOAuth, usePrivy } from "@privy-io/expo";
import * as AppleAuthentication from "expo-apple-authentication";
import { Redirect, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { Glass } from "@/components/Glass";
import { CodeBoxes } from "@/components/CodeBoxes";
import { GoogleLogo } from "@/components/GoogleLogo";
import { PillButton } from "@/components/PillButton";
import { TablineMark } from "@/components/TablineMark";
import { ErrorText, Field, Screen } from "@/components/ui";
import { colors, type as t } from "@/theme";

export default function SignIn() {
  const { user, isReady } = usePrivy();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const email = useLoginWithEmail();
  const oauth = useLoginWithOAuth();
  const [address, setAddress] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  if (isReady && user) return <Redirect href={(next as "/") ?? "/"} />;

  const run = async (fn: () => Promise<unknown>) => {
    setError(undefined);
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      scroll={false}
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={error} />
          {!sent ? (
            <PillButton
              title="Continue with email"
              icon="envelope.fill"
              loading={busy}
              disabled={!/^\S+@\S+\.\S+$/.test(address)}
              onPress={() => run(async () => {
                await email.sendCode({ email: address.trim() });
                setSent(true);
              })}
            />
          ) : (
            <PillButton
              title="Sign in"
              loading={busy}
              disabled={code.length < 6}
              onPress={() => run(() => email.loginWithCode({ code, email: address.trim() }))}
            />
          )}
          {!sent && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue with Google"
              disabled={busy}
              onPress={() => run(() => oauth.login({ provider: "google" }))}
              style={({ pressed }) => [styles.google, pressed && { opacity: 0.85 }]}
            >
              <GoogleLogo size={20} />
              <Text style={styles.googleText}>Continue with Google</Text>
            </Pressable>
          )}
          {Platform.OS === "ios" && !sent && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
              cornerRadius={28}
              style={{ height: 56 }}
              onPress={() => run(() => oauth.login({ provider: "apple" }))}
            />
          )}
          {sent && <PillButton title="Use a different email" variant="plain" size="md" onPress={() => { setSent(false); setCode(""); }} />}
        </View>
      }
    >
      <View style={styles.hero}>
        <View style={styles.logo}>
          <TablineMark size={104} />
        </View>
        <Text style={[t.hero, { color: colors.text, fontSize: 44 }]}>Tabline</Text>
        <Text style={[t.body, { color: colors.textSecondary, textAlign: "center", maxWidth: 300 }]}>
          Split bills with friends. Settle up in seconds with USDC.
        </Text>
      </View>

      <Glass style={{ marginTop: 32 }}>
        {!sent ? (
          <Field
            label="Email"
            placeholder="you@example.com"
            value={address}
            onChangeText={setAddress}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
        ) : (
          <View style={{ gap: 18, alignItems: "stretch" }}>
            <View style={{ alignItems: "center", gap: 4 }}>
              <Text style={{ color: colors.textSecondary, textAlign: "center" }}>Enter the 6-digit code we sent to</Text>
              <Text style={{ color: colors.text, fontWeight: "600", textAlign: "center" }} numberOfLines={1}>
                {address.trim()}
              </Text>
            </View>
            <CodeBoxes
              value={code}
              onChange={setCode}
              autoFocus
              onComplete={(c) => !busy && run(() => email.loginWithCode({ code: c, email: address.trim() }))}
            />
          </View>
        )}
      </Glass>
      <Text style={styles.fine}>A wallet is created for you on sign-in. Only you control it.</Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  google: {
    height: 56,
    borderRadius: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.22)",
  },
  googleText: { color: "#fff", fontSize: 19, fontWeight: "600", letterSpacing: -0.2 },
  hero: { alignItems: "center", gap: 12, marginTop: 72 },
  logo: { marginBottom: 8 },
  fine: { color: colors.textTertiary, fontSize: 13, textAlign: "center", marginTop: 14 },
});
