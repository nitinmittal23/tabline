import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { GroupDetail } from "@/lib/api";
import { useAddMembers, usePeople } from "@/lib/queries";
import { colors } from "@/theme";
import { Avatar } from "./Avatar";
import { Glass } from "./Glass";
import { PersonRow } from "./PersonRow";
import { Divider } from "./ui";

type Member = GroupDetail["members"][number];

/** "Paid by" row: shows who paid, opens a sheet to pick any member or add someone from your people. */
export function PayerPicker({
  groupId,
  members,
  myId,
  value,
  onChange,
}: {
  groupId: string;
  members: Member[];
  myId: string;
  value: string;
  onChange: (userId: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const insets = useSafeAreaInsets();
  const people = usePeople();
  const addMembers = useAddMembers(groupId);
  const payer = members.find((m) => m.id === value);
  const memberIds = new Set(members.map((m) => m.id));
  const addable = (people.data?.contacts ?? []).filter((p) => p.user && !memberIds.has(p.user.id));
  const label = (m: Member) => (m.id === myId ? "You" : m.name);

  const pick = (id: string) => {
    Haptics.selectionAsync();
    onChange(id);
    setOpen(false);
  };

  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`Paid by ${payer ? label(payer) : "you"}. Change`} onPress={() => setOpen(true)}>
        <Glass contentStyle={styles.row}>
          {payer && <Avatar id={payer.id} name={payer.name} uri={payer.avatarUrl} size={32} />}
          <Text style={[styles.name, { flex: 1 }]}>{payer ? label(payer) : "You"}</Text>
          <Text style={{ color: colors.textTertiary, fontSize: 14 }}>Change</Text>
          <SymbolView name="chevron.up.chevron.down" size={13} tintColor={colors.textTertiary} />
        </Glass>
      </Pressable>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>Who paid?</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => setOpen(false)}>
              <Text style={{ color: colors.iris, fontWeight: "600", fontSize: 16 }}>Done</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 18 }}>
            <Glass contentStyle={{ paddingVertical: 6 }}>
              {members.map((m, i) => (
                <View key={m.id}>
                  {i > 0 && <Divider />}
                  <Pressable accessibilityRole="radio" accessibilityState={{ checked: m.id === value }} onPress={() => pick(m.id)} style={styles.memberRow}>
                    <Avatar id={m.id} name={m.name} uri={m.avatarUrl} size={40} />
                    <Text style={[styles.name, { flex: 1 }]}>{label(m)}</Text>
                    {m.id === value && <SymbolView name="checkmark.circle.fill" size={24} tintColor={colors.mint} />}
                  </Pressable>
                </View>
              ))}
            </Glass>

            <View>
              <Text style={styles.caption}>Add someone to the group</Text>
              <Glass contentStyle={{ paddingVertical: 6 }}>
                {addable.length === 0 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setOpen(false);
                      router.push({ pathname: "/groups/[id]/settings", params: { id: groupId } });
                    }}
                    style={styles.memberRow}
                  >
                    <View style={styles.plus}>
                      <SymbolView name="plus" size={16} tintColor={colors.text} weight="bold" />
                    </View>
                    <Text style={[styles.name, { color: colors.iris, flex: 1 }]}>Invite people to this group</Text>
                  </Pressable>
                ) : (
                  addable.slice(0, 20).map((p, i) => (
                    <View key={p.email}>
                      {i > 0 && <Divider />}
                      <PersonRow
                        person={p}
                        onPress={() =>
                          addMembers.mutate([p.email], {
                            onSuccess: () => p.user && pick(p.user.id),
                            onError: (e) => Alert.alert("Couldn't add them", e.message),
                          })
                        }
                        right={<SymbolView name="plus.circle.fill" size={24} tintColor={colors.iris} />}
                      />
                    </View>
                  ))
                )}
              </Glass>
              <Text style={[styles.caption, { marginTop: 8, textTransform: "none", letterSpacing: 0 }]}>
                Only people already on Tabline can be added here. Invite everyone else from the group's settings.
              </Text>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  name: { color: colors.text, fontSize: 16, fontWeight: "600" },
  sheet: { flex: 1, backgroundColor: colors.midnight, paddingHorizontal: 20, paddingTop: 18 },
  sheetHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 18 },
  sheetTitle: { color: colors.text, fontSize: 20, fontWeight: "700" },
  memberRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10 },
  caption: { color: colors.textTertiary, fontSize: 12, fontWeight: "600", letterSpacing: 0.6, textTransform: "uppercase", marginBottom: 8 },
  plus: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(124,92,255,0.3)" },
});
