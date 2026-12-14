import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";

// "free_drink" exists only when issuing: the server stores it as a free_item with freeDrink: true
export type RewardType = "free_session" | "wallet_credit" | "free_item" | "booking_discount" | "free_drink";
export type RewardReason = "reviews" | "social_follow" | "birthday" | "refund" | "other";

export interface Reward {
  id?: string;
  _id?: string;
  code: string;
  type: RewardType;
  value?: number;
  description: string;
  reason: RewardReason;
  expiresAt?: string | null;
  redeemed?: boolean;
  redeemedAt?: string | null;
  usesAllowed?: number;
  usesRemaining?: number;
  multiUse?: boolean;
  freeDrink?: boolean; // Free Drink reward — used from the vending menu
  createdAt?: string;
  userId?: string;
}

export function useAdminRewards(userId?: string) {
  return useQuery({
    queryKey: ["admin-rewards", userId],
    queryFn: async () => {
      const res = await apiFetch(`/api/rewards/admin?userId=${userId}`);
      if (!res.ok) throw new Error("Failed to fetch rewards");
      const data = await res.json();
      return Array.isArray(data) ? data : (data?.rewards ?? []);
    },
    enabled: !!userId,
  });
}

export function useAllAdminRewards(filter: "default" | "deleted" | "all" = "default") {
  return useQuery({
    queryKey: ["admin-rewards", "all", { filter }],
    queryFn: async () => {
      const qs = filter === "default" ? "" : `?filter=${filter}`;
      const res = await apiFetch(`/api/rewards/admin${qs}`);
      if (!res.ok) throw new Error("Failed to fetch rewards");
      const data = await res.json();
      return (Array.isArray(data) ? data : (data?.rewards ?? [])) as any[];
    },
    refetchOnWindowFocus: false,
  });
}

export function useIssueReward() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (payload: {
      userId: string;
      type: RewardType;
      value?: number;
      description: string;
      reason: RewardReason | string;
      expiresAt?: string | null;
      qty?: number;
      multiUse?: boolean;
      unlimited?: boolean;
    }) => {
      const res = await apiFetch("/api/rewards/issue", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to issue reward");
      return data as { rewards?: Reward[]; codes?: string[] } & Reward & { code: string };
    },
    onSuccess: (_d, vars) => {
      queryClient.invalidateQueries({ queryKey: ["admin-rewards", vars.userId] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteReward() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; userId?: string; reason: string }) => {
      const res = await apiFetch(`/api/rewards/${id}/delete`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to delete reward");
      return data;
    },
    onSuccess: (_d, vars) => {
      toast({ title: "Reward deleted" });
      queryClient.invalidateQueries({ queryKey: ["admin-rewards"] });
      if (vars.userId) queryClient.invalidateQueries({ queryKey: ["admin-rewards", vars.userId] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });
}

export function useMyRewards() {
  return useQuery({
    queryKey: ["my-rewards"],
    queryFn: async () => {
      const res = await apiFetch("/api/rewards/my");
      if (!res.ok) return [] as Reward[];
      const data = await res.json().catch(() => []);
      return (Array.isArray(data) ? data : (data?.rewards ?? [])) as Reward[];
    },
  });
}

export function useRedeemCreditReward() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (code: string) => {
      const res = await apiFetch("/api/rewards/redeem-credit", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to redeem reward");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Reward redeemed", description: "Wallet has been credited." });
      queryClient.invalidateQueries({ queryKey: ["my-rewards"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["transaction-history"] });
    },
    onError: (err: Error) => {
      toast({ title: "Redemption failed", description: err.message, variant: "destructive" });
    },
  });
}

// Points-shop-claimed wallet_credit rewards redeem by reward id, not by
// code — they were never issued a code to type in, unlike milestone-granted
// store credit which uses /redeem-credit above.
export function useRedeemStoreCredit() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (rewardId: string) => {
      const res = await apiFetch(`/api/rewards/redeem-store-credit/${rewardId}`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to redeem reward");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Reward redeemed", description: "Wallet has been credited." });
      queryClient.invalidateQueries({ queryKey: ["my-rewards"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
      queryClient.invalidateQueries({ queryKey: ["transaction-history"] });
    },
    onError: (err: Error) => {
      toast({ title: "Redemption failed", description: err.message, variant: "destructive" });
    },
  });
}

// Top-up promo's free 1-month membership — activates the membership
// directly (or adds a month if already a member), no staff step needed.
export function useRedeemMembershipReward() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (rewardId: string) => {
      const res = await apiFetch(`/api/rewards/redeem-membership/${rewardId}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to redeem reward");
      return data as { message: string };
    },
    onSuccess: (data) => {
      toast({ title: "Membership activated", description: data.message });
      queryClient.invalidateQueries({ queryKey: ["my-rewards"] });
      queryClient.invalidateQueries({ queryKey: ["membership"] });
      queryClient.invalidateQueries({ queryKey: ["profile"] });
    },
    onError: (err: Error) => {
      toast({ title: "Redemption failed", description: err.message, variant: "destructive" });
    },
  });
}

export async function validateRewardCode(code: string) {
  const res = await apiFetch(`/api/rewards/validate/${encodeURIComponent(code)}`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || data.message || "Invalid reward code");
  return data as { valid: boolean; reward?: Reward; error?: string };
}
