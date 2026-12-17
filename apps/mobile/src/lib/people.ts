import { Contact, ContactField, requestPermissionsAsync } from "expo-contacts";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { launchImageLibraryAsync } from "expo-image-picker";
import { Share } from "react-native";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Reads every phone contact that has an email. One entry per email, named after the contact. */
export async function readPhoneContacts(): Promise<{ email: string; name: string }[] | "denied"> {
  const { granted } = await requestPermissionsAsync();
  if (!granted) return "denied";
  const all = await Contact.getAllDetails([ContactField.FULL_NAME, ContactField.EMAILS]);
  const byEmail = new Map<string, { email: string; name: string }>();
  for (const c of all) {
    for (const e of c.emails ?? []) {
      const email = e.address?.trim().toLowerCase();
      if (!email || !EMAIL.test(email) || byEmail.has(email)) continue;
      byEmail.set(email, { email, name: (c.fullName?.trim() || email.split("@")[0]!).slice(0, 80) });
    }
  }
  return [...byEmail.values()];
}

/** Lets the user pick a photo, crops it square and shrinks it to a small JPEG data URL. */
export async function pickProfilePhoto(): Promise<string | null> {
  const res = await launchImageLibraryAsync({ mediaTypes: "images", allowsEditing: true, aspect: [1, 1], quality: 1 });
  const asset = res.canceled ? null : res.assets[0];
  if (!asset) return null;
  const ref = await ImageManipulator.manipulate(asset.uri).resize({ width: 256, height: 256 }).renderAsync();
  const out = await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
  return out.base64 ? `data:image/jpeg;base64,${out.base64}` : null;
}

export function inviteToTabline(name: string) {
  const first = name.split(" ")[0];
  return Share.share({
    message: `Hey ${first}, I'm using Tabline to split expenses and settle up in USDC. Join me so we can share groups: https://tabline.app`,
  });
}

export const isEmail = (s: string) => EMAIL.test(s.trim());
