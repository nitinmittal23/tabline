import { useLinkEmail, useLinkWithOAuth, usePrivy } from "@privy-io/expo";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useState } from "react";
import { Alert, Platform, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "@/theme";
import { Glass } from "./Glass";
import { GoogleLogo } from "./GoogleLogo";
import { PillButton } from "./PillButton";
import { Divider } from "./ui";

type Account = { type: string; address?: string; email?: string };

/**
 * Email, Google and Apple linked to this one account. Linking happens inside Privy, so every
 * method opens the same account and the same wallet.
 */
export function SignInMethods() {
  const { user } = usePrivy();
  const oauth = useLinkWithOAuth();
  const linkEmail = useLinkEmail();
  const [busy, setBusy] = useState<string>();
  const [emailStep, setEmailStep] = useState<"idle" | "address" | "code">("idle");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");

  const accounts = (user?.linked_accounts ?? []) as Account[];
  const find = (type: string) => accounts.find((a) => a.type === type);
  const emailAcc = find("email");
  const google = find("google_oauth");
  const apple = find("apple_oauth");

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!/cancel/i.test(msg)) Alert.alert("Couldn't link that", friendly(msg));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Glass contentStyle={{ paddingVertical: 6 }}>
      <Method
        symbol="envelope.fill"
        label="Email"
        detail={emailAcc?.address}
        action={
          !emailAcc && emailStep === "idle" ? <PillButton title="Add" size="sm" variant="glass" onPress={() => setEmailStep("address")} /> : undefined
        }
      />
      {!emailAcc && emailStep !== "idle" && (
        <View style={{ flexDirection: "row", gap: 8, paddingBottom: 10 }}>
          <TextInput
            value={emailStep === "address" ? email : code}
            onChangeText={emailStep === "address" ? setEmail : (v) => setCode(v.replace(/\D/g, "").slice(0, 6))}
            placeholder={emailStep === "address" ? "you@example.com" : "6-digit code"}
            placeholderTextColor={colors.textTertiary}
            autoCapitalize="none"
            keyboardType={emailStep === "address" ? "email-address" : "number-pad"}
            keyboardAppearance="dark"
            autoFocus
            style={styles.input}
          />
          <PillButton
            title={emailStep === "address" ? "Send code" : "Verify"}
            size="sm"
            loading={busy === "email"}
            onPress={() =>
              run("email", async () => {
                if (emailStep === "address") {
                  await linkEmail.sendCode({ email: email.trim() });
                  setEmailStep("code");
                } else {
                  await linkEmail.linkWithCode({ code, email: email.trim() });
                  setEmailStep("idle");
                }
              })
            }
          />
        </View>
      )}
      <Divider />
      <Method
        symbol="g.circle.fill"
        logo={<GoogleLogo size={17} />}
        label="Google"
        detail={google?.email}
        action={
          !google ? <PillButton title="Link" size="sm" variant="glass" loading={busy === "google"} onPress={() => run("google", () => oauth.link({ provider: "google" }))} /> : undefined
        }
      />
      {Platform.OS === "ios" && (
        <>
          <Divider />
          <Method
            symbol="apple.logo"
            label="Apple"
            detail={apple ? (apple.email?.endsWith("privaterelay.appleid.com") ? "Hidden email" : apple.email) : undefined}
            action={
              !apple ? <PillButton title="Link" size="sm" variant="glass" loading={busy === "apple"} onPress={() => run("apple", () => oauth.link({ provider: "apple" }))} /> : undefined
            }
          />
        </>
      )}
    </Glass>
  );
}

function friendly(msg: string) {
  if (/already|linked to another|another user/i.test(msg)) {
    return "That sign-in already belongs to a different Tabline account, so it can't be added here.";
  }
  return msg;
}

function Method({
  symbol,
  logo,
  label,
  detail,
  action,
}: {
  symbol: SFSymbol;
  logo?: React.ReactNode;
  label: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  const linked = !!detail;
  return (
    <View style={styles.row}>
      <View style={styles.icon}>
        {logo ?? <SymbolView name={symbol} size={17} tintColor={colors.text} />}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.detail} numberOfLines={1}>
          {linked ? detail : "Not linked"}
        </Text>
      </View>
      {linked ? <SymbolView name="checkmark.circle.fill" size={20} tintColor={colors.mint} /> : action}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  icon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(255,255,255,0.1)" },
  label: { color: colors.text, fontSize: 15, fontWeight: "600" },
  detail: { color: colors.textTertiary, fontSize: 13, marginTop: 1 },
  input: { flex: 1, height: 38, borderRadius: 12, paddingHorizontal: 12, color: colors.text, backgroundColor: "rgba(255,255,255,0.08)" },
});
