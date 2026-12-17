import * as Haptics from "expo-haptics";
import { useMemo, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { Glass } from "@/components/Glass";
import { PersonRow, StarButton } from "@/components/PersonRow";
import { PillButton } from "@/components/PillButton";
import { Divider, ErrorText, Field, NavBar, Screen, SectionTitle } from "@/components/ui";
import type { SavedPerson } from "@/lib/api";
import { inviteToTabline, isEmail } from "@/lib/people";
import { useSyncContacts } from "@/lib/useSyncContacts";
import { usePeople, useRemovePerson, useSavePeople, useSetFavorite } from "@/lib/queries";
import { colors } from "@/theme";

/** Long lists stay snappy: search narrows it down past this many rows. */
const SHOWN = 150;

export default function People() {
  const people = usePeople();
  const save = useSavePeople();
  const fav = useSetFavorite();
  const remove = useRemovePerson();
  const { sync, syncing } = useSyncContacts();
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [adding, setAdding] = useState(false);

  const list = people.data?.contacts ?? [];
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q ? list.filter((p) => p.name.toLowerCase().includes(q) || p.email.includes(q)) : list;
    return [
      { title: "Favorites", rows: hits.filter((p) => p.favorite) },
      { title: "On Tabline", rows: hits.filter((p) => !p.favorite && p.user) },
      { title: "Invite to Tabline", rows: hits.filter((p) => !p.favorite && !p.user) },
    ].filter((g) => g.rows.length > 0);
  }, [list, query]);

  const confirmRemove = (p: SavedPerson) =>
    Alert.alert(`Remove ${p.name}?`, "They'll disappear from your people. Groups you share aren't affected.", [
      { text: "Cancel", style: "cancel" },
      { text: "Remove", style: "destructive", onPress: () => remove.mutate(p.email) },
    ]);

  let budget = SHOWN;
  return (
    <Screen>
      <NavBar title="People" />

      {list.length === 0 && !people.isLoading ? (
        <Glass contentStyle={{ gap: 14 }}>
          <Text style={{ color: colors.textSecondary, lineHeight: 21 }}>
            Sync once and you'll never type an email again. Star the people you split with most and they'll show up first when you make a group.
          </Text>
          <PillButton title={syncing ? "Syncing…" : "Sync phone contacts"} icon="person.crop.circle.badge.plus" size="md" loading={syncing} onPress={sync} />
        </Glass>
      ) : (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <PillButton title={syncing ? "Syncing…" : "Sync again"} icon="arrow.triangle.2.circlepath" size="sm" variant="glass" loading={syncing} onPress={sync} style={{ flex: 1 }} />
          <PillButton title="Add by email" icon="plus" size="sm" variant="glass" onPress={() => setAdding((v) => !v)} style={{ flex: 1 }} />
        </View>
      )}

      {(adding || (list.length === 0 && !people.isLoading)) && (
        <>
          <SectionTitle>Add someone</SectionTitle>
          <Glass contentStyle={{ gap: 14 }}>
            <Field label="Name" placeholder="James Carter" value={name} onChangeText={setName} maxLength={80} />
            <Field
              label="Email"
              placeholder="james@example.com"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
            />
            <ErrorText error={save.error} />
            <PillButton
              title="Add"
              size="md"
              disabled={!isEmail(email)}
              loading={save.isPending && !syncing}
              onPress={() => {
                const e = email.trim().toLowerCase();
                save.mutate([{ email: e, name: name.trim() || e.split("@")[0]! }], {
                  onSuccess: () => {
                    setName("");
                    setEmail("");
                    setAdding(false);
                  },
                });
              }}
            />
          </Glass>
        </>
      )}

      {list.length > 8 && (
        <View style={{ marginTop: 20 }}>
          <Field label="Search" placeholder="Name or email" value={query} onChangeText={setQuery} autoCapitalize="none" />
        </View>
      )}

      {people.isLoading ? (
        <ActivityIndicator color={colors.text} style={{ marginTop: 32 }} />
      ) : list.length === 0 ? (
        null
      ) : (
        groups.map((g) => {
          const rows = g.rows.slice(0, Math.max(0, budget));
          budget -= rows.length;
          if (rows.length === 0) return null;
          return (
            <View key={g.title}>
              <SectionTitle>{`${g.title} · ${g.rows.length}`}</SectionTitle>
              <Glass contentStyle={{ paddingVertical: 6 }}>
                {rows.map((p, i) => (
                  <View key={p.email}>
                    {i > 0 && <Divider />}
                    <PersonRow
                      person={p}
                      onLongPress={() => confirmRemove(p)}
                      right={
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
                          {!p.user && (
                            <Pressable accessibilityRole="button" accessibilityLabel={`Invite ${p.name}`} hitSlop={8} onPress={() => inviteToTabline(p.name)} style={styles.invite}>
                              <Text style={{ color: colors.text, fontSize: 13, fontWeight: "600" }}>Invite</Text>
                            </Pressable>
                          )}
                          <StarButton
                            on={p.favorite}
                            label={p.favorite ? `Unfavorite ${p.name}` : `Favorite ${p.name}`}
                            onPress={() => {
                              Haptics.selectionAsync();
                              fav.mutate({ email: p.email, favorite: !p.favorite });
                            }}
                          />
                        </View>
                      }
                    />
                  </View>
                ))}
              </Glass>
            </View>
          );
        })
      )}
      {list.length > 0 && <Text style={{ color: colors.textTertiary, textAlign: "center", marginTop: 12, fontSize: 13 }}>Press and hold someone to remove them.</Text>}
      {budget < 0 || groups.reduce((n, g) => n + g.rows.length, 0) > SHOWN ? (
        <Text style={{ color: colors.textTertiary, textAlign: "center", marginTop: 12 }}>Search to see everyone.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  invite: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 999, backgroundColor: "rgba(124,92,255,0.28)", borderWidth: 1, borderColor: "rgba(168,151,255,0.45)" },
});
