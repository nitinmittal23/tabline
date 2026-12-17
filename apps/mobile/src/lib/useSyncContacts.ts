import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Alert } from "react-native";
import { readPhoneContacts } from "./people";
import { useSavePeople } from "./queries";

/** Reads phone contacts with an email and saves them as people, in batches the API accepts. */
export function useSyncContacts() {
  const save = useSavePeople();
  const [syncing, setSyncing] = useState(false);
  const sync = async () => {
    setSyncing(true);
    try {
      const found = await readPhoneContacts();
      if (found === "denied") {
        Alert.alert("Contacts are off", "Allow Tabline to read contacts in Settings to sync people with an email.");
        return;
      }
      if (found.length === 0) {
        Alert.alert("No emails found", "None of your contacts have an email address yet.");
        return;
      }
      for (let i = 0; i < found.length; i += 2000) await save.mutateAsync(found.slice(i, i + 2000));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Alert.alert("Couldn't sync contacts", e instanceof Error ? e.message : String(e));
    } finally {
      setSyncing(false);
    }
  };
  return { sync, syncing };
}

