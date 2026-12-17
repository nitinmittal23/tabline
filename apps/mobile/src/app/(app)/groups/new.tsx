import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { SymbolTile } from "@/components/CategoryIcon";
import { Glass } from "@/components/Glass";
import { PersonRow } from "@/components/PersonRow";
import { PillButton } from "@/components/PillButton";
import { Divider, ErrorText, Field, NavBar, Screen, SectionTitle } from "@/components/ui";
import { groupGradient, groupSymbols } from "@/lib/groups";
import { useCreateGroup, usePeople } from "@/lib/queries";
import { colors } from "@/theme";

/** How many people to list before asking the user to search. Favorites always come first. */
const SHOWN = 8;

export default function NewGroup() {
  const [name, setName] = useState("");
  const [symbol, setSymbol] = useState(groupSymbols[0]!);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const create = useCreateGroup();
  const people = usePeople();

  const all = people.data?.contacts ?? [];
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q ? all.filter((p) => p.name.toLowerCase().includes(q) || p.email.includes(q)) : all;
    // Keep picked people visible even when they fall outside the first few.
    return [...hits.slice(0, SHOWN), ...hits.slice(SHOWN).filter((p) => picked.has(p.email))];
  }, [all, query, picked]);

  const toggle = (email: string) => {
    Haptics.selectionAsync();
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(email)) next.delete(email);
      else next.add(email);
      return next;
    });
  };

  const pickedPeople = all.filter((p) => picked.has(p.email));
  const joining = pickedPeople.filter((p) => p.user).length;
  const inviting = pickedPeople.length - joining;

  return (
    <Screen
      footer={
        <View style={{ gap: 12 }}>
          <ErrorText error={create.error} />
          <PillButton
            title={picked.size ? `Create group with ${picked.size + 1}` : "Create group"}
            disabled={!name.trim()}
            loading={create.isPending}
            onPress={() =>
              create.mutate(
                { name: name.trim(), symbol, memberEmails: [...picked] },
                {
                  onSuccess: ({ group, needInvite }) =>
                    // Only open the invite share sheet when someone still needs the link.
                    router.replace(needInvite.length || picked.size === 0 ? `/groups/${group.id}?invite=1` : `/groups/${group.id}`),
                },
              )
            }
          />
        </View>
      }
    >
      <NavBar title="New group" />
      <View style={{ alignItems: "center", marginVertical: 20 }}>
        <SymbolTile symbol={symbol} colors={groupGradient(symbol)} size={88} />
      </View>
      <Glass>
        <Field label="Group name" placeholder="Ski trip, Flat 4B, Friday dinners" value={name} onChangeText={setName} autoFocus maxLength={40} />
      </Glass>

      <SectionTitle
        right={
          <Text accessibilityRole="button" style={{ color: colors.iris, fontWeight: "600", fontSize: 13 }} onPress={() => router.push("/people")}>
            Manage people
          </Text>
        }
      >
        {picked.size ? `Add members · ${picked.size} selected` : "Add members"}
      </SectionTitle>
      {all.length > 0 && (
        <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: -4, marginBottom: 10 }}>Tap people to add them to this group.</Text>
      )}
      {all.length === 0 ? (
        <Glass>
          <Text style={{ color: colors.textSecondary }}>
            Sync your contacts or star a few favorites, and you can add them here with one tap.
          </Text>
          <PillButton title="Add people" icon="person.crop.circle.badge.plus" variant="glass" size="md" style={{ marginTop: 12 }} onPress={() => router.push("/people")} />
        </Glass>
      ) : (
        <Glass contentStyle={{ paddingVertical: 6 }}>
          {all.length > SHOWN && (
            <View style={{ paddingTop: 10, paddingBottom: 4 }}>
              <Field label="Search people" placeholder="Name or email" value={query} onChangeText={setQuery} autoCapitalize="none" />
            </View>
          )}
          {shown.map((p, i) => (
            <View key={p.email}>
              {i > 0 && <Divider />}
              <PersonRow person={p} selected={picked.has(p.email)} onPress={() => toggle(p.email)} />
            </View>
          ))}
          {shown.length === 0 && <Text style={{ color: colors.textTertiary, paddingVertical: 12 }}>No one matches "{query}".</Text>}
        </Glass>
      )}
      {picked.size > 0 && (
        <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: 10, textAlign: "center" }}>
          {[joining && `${joining} on Tabline will join right away`, inviting && `${inviting} will get your invite link`].filter(Boolean).join(" · ")}
        </Text>
      )}

      <SectionTitle>Icon</SectionTitle>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {groupSymbols.map((s) => (
          <Pressable
            key={s}
            accessibilityRole="button"
            accessibilityLabel={s}
            accessibilityState={{ selected: s === symbol }}
            onPress={() => setSymbol(s)}
            style={{ padding: 3, borderRadius: 18, borderWidth: 2, borderColor: s === symbol ? colors.text : "transparent" }}
          >
            <SymbolTile symbol={s} colors={groupGradient(s)} size={50} />
          </Pressable>
        ))}
      </View>
      {picked.size === 0 && (
        <Text style={{ color: colors.textTertiary, fontSize: 13, marginTop: 20, textAlign: "center" }}>
          You can also invite friends with a link after creating the group.
        </Text>
      )}
    </Screen>
  );
}
