import { router } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, radius, type as t } from "@/theme";
import { Background } from "./Background";

/** Full-screen scaffold: glow background, safe areas, optional scroll and sticky footer. */
export function Screen({
  children,
  footer,
  scroll = true,
  variant,
}: {
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  variant?: "default" | "settle";
}) {
  const insets = useSafeAreaInsets();
  const body = { paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: footer ? 24 : insets.bottom + 24 };
  return (
    <View style={{ flex: 1 }}>
      <Background variant={variant} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        {scroll ? (
          <ScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1 }, body]}>{children}</View>
        )}
        {footer ? <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 12, paddingTop: 8 }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </View>
  );
}

export function IconButton({ symbol, label, onPress }: { symbol: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]}
    >
      <SymbolView name={symbol} size={18} tintColor={colors.text} weight="semibold" />
    </Pressable>
  );
}

export function NavBar({ title, right, back = true }: { title?: string; right?: ReactNode; back?: boolean }) {
  return (
    <View style={styles.nav}>
      <View style={{ width: 40 }}>
        {back && <IconButton symbol="chevron.left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />}
      </View>
      <Text style={[t.headline, { color: colors.text }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={{ minWidth: 40, alignItems: "flex-end" }}>{right}</View>
    </View>
  );
}

export function SectionTitle({ children, right }: { children: string; right?: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={[t.caption, { color: colors.textTertiary }]}>{children}</Text>
      {right}
    </View>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={[t.caption, { color: colors.textTertiary }]}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.iris}
        keyboardAppearance="dark"
        accessibilityLabel={label}
        {...props}
        style={[styles.input, props.style]}
      />
    </View>
  );
}

export function Row({ children, onPress, label }: { children: ReactNode; onPress?: () => void; label?: string }) {
  const content = <View style={styles.row}>{children}</View>;
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => pressed && { opacity: 0.7 }}>
      {content}
    </Pressable>
  );
}

export function Divider() {
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline, marginLeft: 58 }} />;
}

export function ErrorText({ error }: { error?: unknown }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return <Text style={{ color: colors.danger, fontSize: 14, textAlign: "center" }}>{msg}</Text>;
}

export function Empty({ symbol, title, body, action }: { symbol: SFSymbol; title: string; body: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: "center", gap: 10, paddingVertical: 32 }}>
      <SymbolView name={symbol} size={34} tintColor={colors.textTertiary} />
      <Text style={[t.headline, { color: colors.text }]}>{title}</Text>
      <Text style={{ color: colors.textSecondary, textAlign: "center", maxWidth: 280 }}>{body}</Text>
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", height: 48, marginBottom: 8 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.1)",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.hairline,
  },
  section: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 28, marginBottom: 10 },
  input: {
    height: 52,
    borderRadius: radius.md,
    paddingHorizontal: 16,
    color: colors.text,
    fontSize: 17,
    backgroundColor: "rgba(255,255,255,0.07)",
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: colors.hairline,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12 },
});
