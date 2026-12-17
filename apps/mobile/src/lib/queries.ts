import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi, type GroupDetail, type GroupSummary, type InvitePreview, type SplitMode, type User } from "./api";

export const keys = {
  me: ["me"] as const,
  groups: ["groups"] as const,
  group: (id: string) => ["group", id] as const,
  invite: (token: string) => ["invite", token] as const,
};

export function useMe(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.me, queryFn: () => api<{ user: User | null }>("/me"), enabled });
}

export function useSaveMe() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; email?: string; walletAddress?: string }) =>
      api<{ user: User }>("/me", { method: "PUT", body }),
    onSuccess: (data) => qc.setQueryData(keys.me, data),
  });
}

export function useGroups() {
  const api = useApi();
  return useQuery({
    queryKey: keys.groups,
    queryFn: () =>
      api<{ groups: GroupSummary[]; totals: { owedToMeCents: number; iOweCents: number; netCents: number } }>("/groups"),
  });
}

export function useGroup(id: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.group(id), queryFn: () => api<GroupDetail>(`/groups/${id}`) });
}

export function useCreateGroup() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; symbol: string }) => api<{ group: { id: string } }>("/groups", { method: "POST", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.groups }),
  });
}

export function useCreateInvite(groupId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: () => api<{ url: string; token: string }>(`/groups/${groupId}/invites`, { method: "POST" }),
  });
}

export function useInvite(token: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.invite(token), queryFn: () => api<InvitePreview>(`/invites/${token}`), retry: false });
}

export function useAcceptInvite(token: string) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<{ groupId: string }>(`/invites/${token}/accept`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.groups }),
  });
}

export type NewExpense = {
  description: string;
  category: string;
  amountCents: number;
  paidBy: string;
  splitMode: SplitMode;
  splits: { userId: string; value?: number }[];
};

function useInvalidateGroup(groupId: string) {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: keys.group(groupId) });
    qc.invalidateQueries({ queryKey: keys.groups });
  };
}

export function useAddExpense(groupId: string) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (body: NewExpense) => api(`/groups/${groupId}/expenses`, { method: "POST", body }),
    onSuccess: invalidate,
  });
}

export function useDeleteExpense(groupId: string) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (expenseId: string) => api(`/groups/${groupId}/expenses/${expenseId}`, { method: "DELETE" }),
    onSuccess: invalidate,
  });
}

type Settlement = GroupDetail["settlements"][number];

export function useRecordSettlement(groupId: string) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (body: { toUserId: string; amountCents: number; txHash: string }) =>
      api<{ settlement: Settlement }>(`/groups/${groupId}/settlements`, { method: "POST", body }),
    onSuccess: invalidate,
  });
}

export function useVerifySettlement(groupId: string) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: (settlementId: string) =>
      api<{ settlement: Settlement }>(`/groups/${groupId}/settlements/${settlementId}/verify`, { method: "POST" }),
    onSuccess: invalidate,
  });
}
