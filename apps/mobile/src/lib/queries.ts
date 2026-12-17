import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi, type ActivityItem, type Friend, type GroupDetail, type GroupSummary, type InvitePreview, type SavedPerson, type SplitMode, type User } from "./api";

export const keys = {
  me: ["me"] as const,
  groups: ["groups"] as const,
  group: (id: string) => ["group", id] as const,
  invite: (token: string) => ["invite", token] as const,
  people: ["people"] as const,
  activity: ["activity"] as const,
};

export function useMe(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.me, queryFn: () => api<{ user: User | null }>("/me"), enabled });
}

export function useSaveMe() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { name: string; email?: string; walletAddress?: string; avatarUrl?: string | null }) =>
      api<{ user: User }>("/me", { method: "PUT", body }),
    onSuccess: (data) => qc.setQueryData(keys.me, data),
  });
}

export function useGroups() {
  const api = useApi();
  return useQuery({
    queryKey: keys.groups,
    queryFn: () =>
      api<{ groups: GroupSummary[]; friends: Friend[]; totals: { owedToMeCents: number; iOweCents: number; netCents: number } }>("/groups"),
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
    mutationFn: (body: { name: string; symbol: string; memberEmails?: string[] }) =>
      api<{ group: { id: string }; added: string[]; needInvite: string[] }>("/groups", { method: "POST", body }),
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
    qc.invalidateQueries({ queryKey: keys.activity });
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

export function useUpdateExpense(groupId: string) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({
    mutationFn: ({ expenseId, ...body }: NewExpense & { expenseId: string }) =>
      api(`/groups/${groupId}/expenses/${expenseId}`, { method: "PUT", body }),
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

export function usePeople() {
  const api = useApi();
  return useQuery({ queryKey: keys.people, queryFn: () => api<{ contacts: SavedPerson[] }>("/contacts") });
}

/** Every people mutation returns the full, freshly sorted list, so the cache is just replaced. */
function usePeopleMutation<V>(fn: (api: ReturnType<typeof useApi>, v: V) => Promise<{ contacts: SavedPerson[] }>) {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({ mutationFn: (v: V) => fn(api, v), onSuccess: (data) => qc.setQueryData(keys.people, data) });
}

export const useSavePeople = () =>
  usePeopleMutation((api, contacts: { email: string; name: string }[]) =>
    api<{ contacts: SavedPerson[] }>("/contacts", { method: "POST", body: { contacts } }),
  );

export const useSetFavorite = () =>
  usePeopleMutation((api, v: { email: string; favorite: boolean }) =>
    api<{ contacts: SavedPerson[] }>(`/contacts/${encodeURIComponent(v.email)}`, { method: "PATCH", body: { favorite: v.favorite } }),
  );

export const useRemovePerson = () =>
  usePeopleMutation((api, email: string) => api<{ contacts: SavedPerson[] }>(`/contacts/${encodeURIComponent(email)}`, { method: "DELETE" }));

function useGroupMutation<V, R = unknown>(groupId: string, fn: (api: ReturnType<typeof useApi>, v: V) => Promise<R>) {
  const api = useApi();
  const invalidate = useInvalidateGroup(groupId);
  return useMutation({ mutationFn: (v: V) => fn(api, v), onSuccess: invalidate });
}

export const useUpdateGroup = (groupId: string) =>
  useGroupMutation(groupId, (api, body: { name?: string; symbol?: string }) => api(`/groups/${groupId}`, { method: "PATCH", body }));

export const useAddMembers = (groupId: string) =>
  useGroupMutation(groupId, (api, emails: string[]) =>
    api<{ added: string[]; needInvite: string[] }>(`/groups/${groupId}/members`, { method: "POST", body: { emails } }),
  );

export const useRemoveMember = (groupId: string) =>
  useGroupMutation(groupId, (api, userId: string) => api(`/groups/${groupId}/members/${userId}`, { method: "DELETE" }));

export const useLeaveGroup = (groupId: string) =>
  useGroupMutation(groupId, (api, _: void) => api(`/groups/${groupId}/members/me`, { method: "DELETE" }));

export const useDeleteGroup = (groupId: string) =>
  useGroupMutation(groupId, (api, _: void) => api(`/groups/${groupId}`, { method: "DELETE" }));

export function useActivity() {
  const api = useApi();
  return useQuery({ queryKey: keys.activity, queryFn: () => api<{ items: ActivityItem[] }>("/activity") });
}

/** Creates a one-time x402 pay link for what `fromUserId` owes me in this group (replaces any older link). */
export function useCreatePayLink(groupId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (fromUserId: string) =>
      api<{ url: string; amountCents: number; expiresAt: string }>(`/pay-requests/${groupId}/${fromUserId}`, { method: "POST" }),
  });
}

/** A one-time pay link for a debt I owe, so I can pay it from MetaMask or any other wallet. */
export function usePayFromAnotherWallet(groupId: string) {
  const api = useApi();
  return useMutation({
    mutationFn: (v: { toUserId: string; amountCents?: number }) =>
      api<{ url: string; amountCents: number; expiresAt: string }>(`/pay-requests/${groupId}/to/${v.toUserId}`, {
        method: "POST",
        body: { amountCents: v.amountCents },
      }),
  });
}
