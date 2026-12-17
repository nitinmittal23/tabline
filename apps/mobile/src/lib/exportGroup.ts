import { File, Paths } from "expo-file-system";
import { Share } from "react-native";
import type { GroupDetail } from "./api";

const money = (cents: number) => (cents / 100).toFixed(2);
const cell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * Every expense and payment in the group as a CSV, oldest first, with one column per member
 * showing their share. Opens the share sheet so it can go to Files, Mail, Numbers or Excel.
 */
export async function exportGroupCsv(data: GroupDetail) {
  const name = new Map(data.members.map((m) => [m.id, m.name]));
  const header = ["Date", "Type", "Description", "Category", "Paid by", "Paid to", "Amount (USD)", "Split", ...data.members.map((m) => `${m.name} share`)];

  const rows = [
    ...data.expenses.map((e) => {
      const share = new Map(e.shares.map((s) => [s.userId, s.cents]));
      return {
        at: e.spentAt,
        cells: [
          "Expense",
          e.description,
          e.category,
          name.get(e.paidBy) ?? "",
          "",
          money(e.amountCents),
          e.splitMode,
          ...data.members.map((m) => (share.has(m.id) ? money(share.get(m.id)!) : "")),
        ],
      };
    }),
    ...data.settlements
      .filter((s) => s.status === "confirmed")
      .map((s) => ({
        at: s.createdAt,
        cells: ["Payment", "Settle up (USDC)", "", name.get(s.fromUserId) ?? "", name.get(s.toUserId) ?? "", money(s.amountCents), "", ...data.members.map(() => "")],
      })),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const lines = [
    header.map(cell).join(","),
    ...rows.map((r) => [new Date(r.at).toISOString().slice(0, 10), ...r.cells].map(cell).join(",")),
    "",
    ["Balance", ...data.members.map((m) => `${m.name}: ${money(m.balanceCents)}`)].map(cell).join(","),
  ];

  const safe = data.group.name.replace(/[^\w -]+/g, "").trim() || "Group";
  const file = new File(Paths.cache, `${safe} - Tabline.csv`);
  if (file.exists) file.delete();
  file.create();
  await file.write(lines.join("\n"));
  await Share.share({ url: file.uri, title: `${data.group.name} expenses` });
}
