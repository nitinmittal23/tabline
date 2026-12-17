import { router, useLocalSearchParams } from "expo-router";
import type { SFSymbol } from "expo-symbols";
import { ActivityIndicator, Text, View } from "react-native";
import { AvatarStack } from "@/components/Avatar";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { PillButton } from "@/components/PillButton";
import { ErrorText, Screen } from "@/components/ui";
import { groupGradient } from "@/lib/groups";
import { useAcceptInvite, useInvite } from "@/lib/queries";
import { colors, type as t } from "@/theme";

/** Opened from an invite link (tabline://i/<token> or https://tabline.app/i/<token>). Joining needs an explicit accept. */
export default function Invite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const invite = useInvite(token);
  const accept = useAcceptInvite(token);
  const goToGroup = (groupId: string) => router.replace(`/groups/${groupId}`);
  const d = invite.data;

  return (
    <Screen
      scroll={false}
      footer={
        d && (
          <View style={{ gap: 10 }}>
            <ErrorText error={accept.error} />
            {d.alreadyMember ? (
              <PillButton title="Open group" onPress={() => goToGroup(d.group.id)} />
            ) : (
              <>
                <PillButton
                  title={`Join ${d.group.name}`}
                  loading={accept.isPending}
                  onPress={() => accept.mutate(undefined, { onSuccess: ({ groupId }) => goToGroup(groupId) })}
                />
                <PillButton title="Not now" variant="plain" size="md" onPress={() => router.replace("/")} />
              </>
            )}
          </View>
        )
      }
    >
      <View style={{ flex: 1, justifyContent: "center" }}>
        {invite.isPending ? (
          <ActivityIndicator color={colors.text} />
        ) : !d ? (
          <View style={{ gap: 16 }}>
            <ErrorText error={invite.error} />
            <PillButton title="Go home" variant="glass" onPress={() => router.replace("/")} />
          </View>
        ) : (
          <Glass rounded={32}>
            <View style={{ alignItems: "center", gap: 12, paddingVertical: 12 }}>
              <SymbolTile symbol={d.group.symbol as SFSymbol} colors={groupGradient(d.group.symbol)} size={80} />
              <Text style={{ color: colors.textSecondary }}>{d.inviterName} invited you to</Text>
              <Text style={[t.title, { color: colors.text, textAlign: "center" }]}>{d.group.name}</Text>
              <AvatarStack people={d.members} size={30} max={6} />
              <Text style={{ color: colors.textTertiary, fontSize: 13 }}>
                {d.members.length} {d.members.length === 1 ? "member" : "members"}
              </Text>
            </View>
          </Glass>
        )}
      </View>
    </Screen>
  );
}
