import { formatUsd } from "@tabline/core";
import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { SymbolView, type SFSymbol } from "expo-symbols";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, Share, StyleSheet, Text, TextInput, View } from "react-native";
import { Avatar } from "@/components/Avatar";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { PersonRow } from "@/components/PersonRow";
import { PillButton } from "@/components/PillButton";
import { Divider, ErrorText, NavBar, Screen, SectionTitle } from "@/components/ui";
import { groupGradient } from "@/lib/groups";
import {
  useAddMembers,
  useCreateInvite,
  useDeleteGroup,
  useGroup,
  useLeaveGroup,
  useMe,
  usePeople,
  useRemoveMember,
  useUpdateGroup,
} from "@/lib/queries";
import { colors, type as t } from "@/theme";

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const q = useGroup(id);
  const me = useMe();
  const myId = me.data?.user?.id ?? "";
  const people = usePeople();
  const update = useUpdateGroup(id);
  const addMembers = useAddMembers(id);
  const remove = useRemoveMember(id);
  const leave = useLeaveGroup(id);
  const destroy = useDeleteGroup(id);
  const makeInvite = useCreateInvite(id);

  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [adding, setAdding] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [link, setLink] = useState<string>();
  const [copied, setCopied] = useState(false);

  const data = q.data;
  const memberIds = useMemo(() => new Set(data?.members.map((m) => m.id)), [data]);
  const candidates = (people.data?.contacts ?? []).filter((p) => !p.user || !memberIds.has(p.user.id));
  const mine = data?.members.find((m) => m.id === myId);
  const iAmOwner = mine?.role === "owner";
  const settled = (mine?.balanceCents ?? 0) === 0;

  if (!data) {
    return (
      <Screen>
        <NavBar title="Group settings" />
        {q.error ? <ErrorText error={q.error} /> : <ActivityIndicator color={colors.text} style={{ marginTop: 60 }} />}
      </Screen>
    );
  }

  const saveName = () => {
    const next = name.trim();
    if (!next || next === data.group.name) return setEditing(false);
    update.mutate({ name: next }, { onSuccess: () => setEditing(false), onError: (e) => Alert.alert("Couldn't rename the group", e.message) });
  };

  const getLink = async () => {
    if (link) return link;
    const { url } = await makeInvite.mutateAsync();
    setLink(url);
    return url;
  };
  const copyLink = async () => {
    try {
      await Clipboard.setStringAsync(await getLink());
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (e) {
      Alert.alert("Couldn't make an invite link", e instanceof Error ? e.message : String(e));
    }
  };
  const shareLink = async () => {
    try {
      const url = await getLink();
      Share.share({ message: `Join "${data.group.name}" on Tabline to split expenses: ${url}` });
    } catch (e) {
      Alert.alert("Couldn't make an invite link", e instanceof Error ? e.message : String(e));
    }
  };

  const confirmRemove = (m: (typeof data.members)[number]) =>
    Alert.alert(`Remove ${m.name}?`, "They'll lose access to this group. Past expenses stay on record.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate(m.id, { onError: (e) => Alert.alert("Couldn't remove them", e.message) }) },
    ]);

  const confirmLeave = () =>
    Alert.alert("Leave this group?", "You can rejoin later with an invite link.", [
      { text: "Cancel", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => leave.mutate(undefined, { onSuccess: () => router.dismissTo("/"), onError: (e) => Alert.alert("Couldn't leave", e.message) }) },
    ]);

  const confirmDelete = () =>
    Alert.alert(`Delete "${data.group.name}"?`, "The group disappears for everyone. This can't be undone.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete", style: "destructive", onPress: () => destroy.mutate(undefined, { onSuccess: () => router.dismissTo("/"), onError: (e) => Alert.alert("Couldn't delete the group", e.message) }) },
    ]);

  const submitAdd = () =>
    addMembers.mutate([...picked], {
      onSuccess: ({ added, needInvite }) => {
        setPicked(new Set());
        setAdding(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (needInvite.length) {
          Alert.alert(
            added.length ? `Added ${added.length}` : "Not on Tabline yet",
            `${needInvite.length === 1 ? "1 person isn't" : `${needInvite.length} people aren't`} on Tabline yet. Send them the group link so they can join.`,
            [{ text: "Later", style: "cancel" }, { text: "Share link", onPress: shareLink }],
          );
        }
      },
      onError: (e) => Alert.alert("Couldn't add people", e.message),
    });

  return (
    <Screen>
      <NavBar title="Group settings" />

      <View style={{ alignItems: "center", gap: 12, marginBottom: 8 }}>
        <SymbolTile symbol={data.group.symbol as SFSymbol} colors={groupGradient(data.group.symbol)} size={72} />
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
              accessibilityLabel="Group name"
              style={[t.title, styles.nameInput]}
            />
            {update.isPending ? (
              <ActivityIndicator color={colors.text} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="Save group name" hitSlop={10} onPress={saveName}>
                <SymbolView name="checkmark.circle.fill" size={28} tintColor={colors.mint} />
              </Pressable>
            )}
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Rename group"
            hitSlop={8}
            onPress={() => {
              setName(data.group.name);
              setEditing(true);
            }}
            style={{ flexDirection: "row", alignItems: "center", gap: 8 }}
          >
            <Text style={[t.title, { color: colors.text }]}>{data.group.name}</Text>
            <SymbolView name="pencil" size={16} tintColor={colors.textTertiary} weight="semibold" />
          </Pressable>
        )}
      </View>

      <SectionTitle>{`Members · ${data.members.length}`}</SectionTitle>
      <Glass contentStyle={{ paddingVertical: 6 }}>
        {data.members.map((m, i) => (
          <View key={m.id}>
            {i > 0 && <Divider />}
            <View style={styles.row}>
              <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={40} />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {m.id === myId ? `${m.name} (you)` : m.name}
                  </Text>
                  {m.role === "owner" && <Text style={styles.tag}>Owner</Text>}
                </View>
                <Text style={[styles.sub, m.balanceCents > 0 && { color: colors.mint }, m.balanceCents < 0 && { color: colors.danger }]}>
                  {m.balanceCents === 0 ? "Settled up" : m.balanceCents > 0 ? `Gets back ${formatUsd(m.balanceCents)}` : `Owes ${formatUsd(-m.balanceCents)}`}
                </Text>
              </View>
              {iAmOwner && m.id !== myId && m.role !== "owner" && (
                m.balanceCents === 0 ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${m.name}`} hitSlop={10} onPress={() => confirmRemove(m)}>
                    <SymbolView name="minus.circle.fill" size={22} tintColor={colors.danger} />
                  </Pressable>
                ) : (
                  // Only settled-up members can be removed, so no balance ever disappears.
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${m.name} can't be removed until they're settled up`}
                    hitSlop={10}
                    onPress={() =>
                      Alert.alert(
                        `${m.name.split(" ")[0]} isn't settled up`,
                        `They ${m.balanceCents < 0 ? "still owe" : "are still owed"} ${formatUsd(Math.abs(m.balanceCents))} in this group. They can be removed once their balance is $0.`,
                      )
                    }
                  >
                    <SymbolView name="lock.fill" size={18} tintColor={colors.textTertiary} />
                  </Pressable>
                )
              )}
            </View>
          </View>
        ))}
        <Divider />
        <Pressable accessibilityRole="button" onPress={() => setAdding((v) => !v)} style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}>
          <View style={styles.addIcon}>
            <SymbolView name={adding ? "chevron.up" : "plus"} size={16} tintColor={colors.text} weight="bold" />
          </View>
          <Text style={[styles.name, { color: colors.iris }]}>{adding ? "Hide people" : "Add members"}</Text>
        </Pressable>
      </Glass>

      {adding && (
        <Glass style={{ marginTop: 12 }} contentStyle={{ paddingVertical: 6 }}>
          {candidates.length === 0 ? (
            <View style={{ paddingVertical: 12, gap: 12 }}>
              <Text style={{ color: colors.textSecondary }}>Everyone in your people is already here. Sync contacts or add someone by email first.</Text>
              <PillButton title="Manage people" variant="glass" size="md" onPress={() => router.push("/people")} />
            </View>
          ) : (
            <>
              {candidates.slice(0, 30).map((p, i) => (
                <View key={p.email}>
                  {i > 0 && <Divider />}
                  <PersonRow
                    person={p}
                    selected={picked.has(p.email)}
                    onPress={() => {
                      Haptics.selectionAsync();
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (next.has(p.email)) next.delete(p.email);
                        else next.add(p.email);
                        return next;
                      });
                    }}
                  />
                </View>
              ))}
              <PillButton
                title={picked.size ? `Add ${picked.size}` : "Select people to add"}
                size="md"
                disabled={!picked.size}
                loading={addMembers.isPending}
                onPress={submitAdd}
                style={{ marginVertical: 12 }}
              />
            </>
          )}
        </Glass>
      )}

      <SectionTitle>Invite with a link</SectionTitle>
      <Glass contentStyle={{ gap: 14 }}>
        <Text style={{ color: colors.textSecondary, lineHeight: 20 }}>
          Anyone with the link can preview the group and tap Join. Links last 14 days.
        </Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <PillButton title={copied ? "Copied" : "Copy link"} icon={copied ? "checkmark" : "link"} variant="glass" size="md" loading={makeInvite.isPending && !link} onPress={copyLink} style={{ flex: 1 }} />
          <PillButton title="Share link" icon="square.and.arrow.up" variant="glass" size="md" onPress={shareLink} style={{ flex: 1 }} />
        </View>
      </Glass>

      <View style={{ marginTop: 28, gap: 10 }}>
        <PillButton
          title={settled ? "Leave group" : "Settle up to leave"}
          icon={settled ? undefined : "lock.fill"}
          variant="plain"
          size="md"
          disabled={!settled}
          loading={leave.isPending}
          onPress={confirmLeave}
        />
        {iAmOwner && (
          <Pressable accessibilityRole="button" onPress={confirmDelete} style={({ pressed }) => [styles.danger, pressed && { opacity: 0.7 }]}>
            {destroy.isPending ? <ActivityIndicator color={colors.danger} /> : <Text style={{ color: colors.danger, fontWeight: "600", fontSize: 15 }}>Delete group</Text>}
          </Pressable>
        )}
        <Text style={{ color: colors.textTertiary, fontSize: 12, textAlign: "center" }}>
          {iAmOwner ? "People need to be settled up before they can leave, be removed, or the group can be deleted." : "You need to be settled up before you can leave."}
        </Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600", flexShrink: 1 },
  sub: { color: colors.textTertiary, fontSize: 13, marginTop: 2 },
  tag: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    overflow: "hidden",
    backgroundColor: "rgba(255,255,255,0.1)",
  },
  addIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(124,92,255,0.3)" },
  nameInput: { color: colors.text, minWidth: 160, textAlign: "center", borderBottomWidth: 1, borderColor: colors.hairline, paddingVertical: 2 },
  danger: { height: 44, alignItems: "center", justifyContent: "center", borderRadius: 22, borderWidth: 1, borderColor: "rgba(255,107,129,0.4)" },
});
