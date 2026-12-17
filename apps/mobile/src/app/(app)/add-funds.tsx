import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { SymbolView } from "expo-symbols";
import * as WebBrowser from "expo-web-browser";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Share, StyleSheet, Text, View } from "react-native";
import QRCode from "react-native-qrcode-svg";
import { Glass } from "@/components/Glass";
import { Money } from "@/components/Money";
import { PillButton } from "@/components/PillButton";
import { NavBar, Screen } from "@/components/ui";
import { chain, config } from "@/lib/config";
import { useUsdcBalance, useWallet } from "@/lib/wallet";
import { colors, type as t } from "@/theme";

const testnet = config.chainName === "base-sepolia";

/** Receive USDC: QR code and address for the user's own wallet, and a live balance that ticks up when funds land. */
export default function AddFunds() {
  const { address } = useWallet();
  const balance = useUsdcBalance(address);
  const [copied, setCopied] = useState(false);
  const start = useRef<number | undefined>(undefined);
  if (start.current === undefined && balance.data !== undefined) start.current = balance.data;
  const received = balance.data !== undefined && start.current !== undefined ? balance.data - start.current : 0;

  // Check more often while this screen is open, so a deposit shows up quickly.
  useEffect(() => {
    const id = setInterval(() => balance.refetch(), 6_000);
    return () => clearInterval(id);
  }, [balance.refetch]);

  useEffect(() => {
    if (received > 0) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, [received > 0]);

  const copy = async () => {
    if (!address) return;
    await Clipboard.setStringAsync(address);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <Screen>
      <NavBar title="Add funds" />

      <Glass contentStyle={{ alignItems: "center", gap: 18, paddingVertical: 26 }}>
        <View style={styles.qr}>
          {address ? <QRCode value={address} size={196} color="#0A0B1A" backgroundColor="#FFFFFF" ecl="M" /> : <ActivityIndicator />}
        </View>
        <View style={{ alignItems: "center", gap: 6 }}>
          <Text style={[t.caption, { color: colors.textTertiary }]}>Your USDC address on {chain.name}</Text>
          <Text selectable style={styles.address}>
            {address ? groupAddress(address) : "Creating your wallet…"}
          </Text>
        </View>
        <View style={{ flexDirection: "row", gap: 10, alignSelf: "stretch" }}>
          <PillButton
            title={copied ? "Copied" : "Copy"}
            icon={copied ? "checkmark" : "doc.on.doc"}
            variant="glass"
            size="md"
            disabled={!address}
            onPress={copy}
            style={{ flex: 1 }}
          />
          <PillButton
            title="Share"
            icon="square.and.arrow.up"
            variant="glass"
            size="md"
            disabled={!address}
            onPress={() => address && Share.share({ message: address })}
            style={{ flex: 1 }}
          />
        </View>
      </Glass>

      <Glass style={{ marginTop: 16 }} contentStyle={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <View style={[styles.dot, { backgroundColor: received > 0 ? colors.mint : colors.iris }]} />
        <View style={{ flex: 1 }}>
          <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{received > 0 ? "Funds received" : "Waiting for a deposit"}</Text>
          <Money cents={balance.data ?? 0} size={24} style={{ marginTop: 2 }} />
        </View>
        {received > 0 && <SymbolView name="checkmark.circle.fill" size={26} tintColor={colors.mint} />}
      </Glass>

      <View style={styles.notes}>
        <Note symbol="exclamationmark.shield.fill" text={`Only send USDC on ${chain.name}. Other tokens or networks can't be recovered.`} />
        <Note symbol="lock.fill" text="This wallet is yours. Tabline never holds your money." />
      </View>

      {testnet && (
        <PillButton
          title="Get free test USDC"
          icon="drop.fill"
          variant="mint"
          size="md"
          style={{ marginTop: 20 }}
          onPress={async () => {
            await copy();
            WebBrowser.openBrowserAsync("https://faucet.circle.com");
          }}
        />
      )}
      {testnet && (
        <Text style={{ color: colors.textTertiary, fontSize: 12, textAlign: "center", marginTop: 8 }}>
          Opens Circle's faucet with your address copied. Pick Base Sepolia and paste it.
        </Text>
      )}
    </Screen>
  );
}

function Note({ symbol, text }: { symbol: Parameters<typeof SymbolView>[0]["name"]; text: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 10, alignItems: "flex-start" }}>
      <SymbolView name={symbol} size={15} tintColor={colors.textTertiary} style={{ marginTop: 2 }} />
      <Text style={{ color: colors.textSecondary, fontSize: 13, flex: 1, lineHeight: 18 }}>{text}</Text>
    </View>
  );
}

/** 0x1234 5678 … in groups of four, so people can check it against the sender's screen. */
function groupAddress(a: string) {
  const [first, ...rest] = a.slice(2).match(/.{1,4}/g)!;
  return [`0x${first}`, ...rest].join(" ");
}

const styles = StyleSheet.create({
  qr: { padding: 14, borderRadius: 22, backgroundColor: "#fff" },
  address: { color: colors.text, fontFamily: "Menlo", fontSize: 14, textAlign: "center", lineHeight: 21, maxWidth: 290 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  notes: { gap: 10, marginTop: 20, paddingHorizontal: 4 },
});
