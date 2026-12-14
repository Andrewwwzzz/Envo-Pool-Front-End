import { useMemo, useState } from "react";
import { useAllAdminRewards, useDeleteReward, RewardType } from "@/hooks/useRewards";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Gift, Copy, Trash2, Search, Eye, EyeOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useMarkRedeemed } from "@/hooks/usePoints";
import { fmtDateSG } from "@/lib/sgTime";
import ReasonDialog from "./ReasonDialog";
import DeletedBanner, { getDeletedInfo, isDeleted } from "./DeletedBanner";
import { useAdminCustomers } from "@/hooks/useAdmin";
import { MultiplierEventsTab } from "./MultiplierEventsTab";
import { RewardCatalogTab } from "./RewardCatalogTab";

const TYPE_LABELS: Record<string, string> = {
  free_session: "Free Session",
  wallet_credit: "Wallet Credit",
  free_item: "Free Item",
  booking_discount: "Booking Discount",
};

// Keys are the reasons the server stores (reward.routes normalizeReason, milestones, points shop).
const REASON_LABELS: Record<string, string> = {
  google_review: "Google Review",
  social_follow: "Social Follow",
  birthday: "Birthday",
  referral: "Referral",
  milestone: "Milestone",
  points_exchange: "Points Shop",
  manual: "Manual",
  other: "Other",
};
// Older records may carry the form's own keys.
const LEGACY_REASON_LABELS: Record<string, string> = { reviews: "Google Review", refund: "Refund" };

function reasonLabel(reason?: string): string {
  if (!reason) return "—";
  return REASON_LABELS[reason] || LEGACY_REASON_LABELS[reason] || reason.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

function formatValue(r: any): string {
  const t = r.type as RewardType;
  const v = Number(r.value);
  // One session = 30 minutes (booking.routes applies value × 30 min).
  if (t === "free_session") return Number.isFinite(v) ? `${v} session${v === 1 ? "" : "s"} (${v * 30} min)` : "—";
  if (t === "wallet_credit") return Number.isFinite(v) ? `$${v.toFixed(2)}` : "—";
  if (t === "booking_discount") return Number.isFinite(v) ? `${v}% off` : "—";
  return "—";
}

function getUser(r: any): { id?: string; name: string; email: string } {
  const u = r.user || r.userId;
  if (u && typeof u === "object") {
    return {
      id: u._id || u.id,
      name: u.legalName || u.name || u.email || "—",
      email: u.email || "",
    };
  }
  return {
    id: typeof u === "string" ? u : (r.userIdString || undefined),
    name: r.userName || r.userLegalName || "—",
    email: r.userEmail || "",
  };
}

function getIssuedBy(r: any): string {
  // Milestones and Points Shop items are claimed by the customer in the app; the
  // server stamps an admin account on them, which isn't who issued them.
  if (r.reason === "milestone" || r.reason === "points_exchange") return "Customer (app)";
  const ib = r.issuedBy || r.createdBy;
  if (ib && typeof ib === "object") return ib.name || ib.email || "—";
  return typeof ib === "string" ? ib : "—";
}

// A code that still has uses left but is past its expiry date can't be used —
// the server refuses it — so it shows Expired rather than Active (B34).
function isExpired(r: any): boolean {
  return hasUsesLeft(r) && !!r.expiresAt && new Date(r.expiresAt).getTime() < Date.now();
}

function getUsage(r: any): { label: string; tone: "active" | "redeemed" | "muted" } {
  if (isExpired(r)) return { label: "Expired", tone: "redeemed" };
  if (r.unlimited) {
    const used = Number(r.usesCount ?? r.usesUsed ?? 0);
    return { label: `Unlimited · ${used} used`, tone: "active" };
  }
  const allowed = Number(r.usesAllowed);
  const remaining = Number(r.usesRemaining);
  if (Number.isFinite(allowed) && allowed > 1) {
    const used = Number.isFinite(remaining) ? allowed - remaining : 0;
    if (Number.isFinite(remaining) && remaining <= 0) {
      return { label: `${allowed}/${allowed} used`, tone: "redeemed" };
    }
    return { label: `${used}/${allowed} used`, tone: "active" };
  }
  return r.redeemed
    ? { label: "Redeemed", tone: "redeemed" }
    : { label: "Active", tone: "active" };
}

function hasUsesLeft(r: any): boolean {
  if (r.unlimited) return true;
  const allowed = Number(r.usesAllowed);
  const remaining = Number(r.usesRemaining);
  if (Number.isFinite(allowed) && allowed > 1) {
    return !Number.isFinite(remaining) || remaining > 0;
  }
  return !r.redeemed;
}

function isActive(r: any): boolean {
  return hasUsesLeft(r) && !isExpired(r);
}

export default function RewardsTab({
  onCustomerClick,
}: {
  onCustomerClick?: (info: { id?: string; email: string; name: string }) => void;
}) {
  const { toast } = useToast();
  // Normal view: active rewards only. "Show Deleted": deleted rewards only.
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: rewards, isLoading } = useAllAdminRewards(showDeleted ? "all" : "default");
  const markRedeemed = useMarkRedeemed();
  const { data: customers = [] } = useAdminCustomers("");
  const deleteReward = useDeleteReward();
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [detailRecord, setDetailRecord] = useState<any | null>(null);

  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [reasonFilter, setReasonFilter] = useState<string>("all");
  const [search, setSearch] = useState("");


  const filtered = useMemo(() => {
    const list = rewards || [];
    const q = search.trim().toLowerCase();
    return list.filter((r: any) => {
      if (showDeleted ? !isDeleted(r) : isDeleted(r)) return false;
      if (typeFilter !== "all" && r.type !== typeFilter) return false;
      if (reasonFilter !== "all" && r.reason !== reasonFilter) return false;
      if (statusFilter === "active" && !isActive(r)) return false;
      if (statusFilter === "redeemed" && hasUsesLeft(r)) return false;
      if (statusFilter === "expired" && !isExpired(r)) return false;
      if (q) {
        const u = getUser(r);
        const hay = `${r.code || ""} ${u.name} ${u.email}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [rewards, typeFilter, statusFilter, reasonFilter, search, showDeleted]);


  const summary = useMemo(() => {
    const list = (rewards || []).filter((r: any) => !isDeleted(r));
    let total = list.length;
    let active = 0;
    let redeemed = 0;
    let walletGiven = 0;
    for (const r of list) {
      if (isActive(r)) active++;
      else if (!isExpired(r)) redeemed++;
      if (r.type === "wallet_credit" && r.redeemed) {
        walletGiven += Number(r.value) || 0;
      }
    }
    return { total, active, redeemed, walletGiven };
  }, [rewards]);

  return (
    <div className="space-y-4">
      <Tabs defaultValue="codes">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="codes">Reward Codes</TabsTrigger>
          <TabsTrigger value="catalog">Reward Catalog</TabsTrigger>
          <TabsTrigger value="multipliers">Multiplier Events</TabsTrigger>
        </TabsList>
        <TabsContent value="catalog" className="mt-4">
          <RewardCatalogTab />
        </TabsContent>
        <TabsContent value="multipliers" className="mt-4">
          <MultiplierEventsTab />
        </TabsContent>
        <TabsContent value="codes" className="mt-4">
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-accent" /> Rewards
          </CardTitle>
          <Button
            size="sm"
            variant={showDeleted ? "secondary" : "outline"}
            onClick={() => setShowDeleted((v) => !v)}
          >
            {showDeleted ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
            {showDeleted ? "Back to Rewards" : "Show Deleted"}
          </Button>

        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Summary */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <SummaryCard label="Total Issued" value={summary.total.toString()} />
          <SummaryCard label="Active" value={summary.active.toString()} />
          <SummaryCard label="Redeemed" value={summary.redeemed.toString()} />
          <SummaryCard label="Wallet Credit Given" value={`$${summary.walletGiven.toFixed(2)}`} />
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative md:col-span-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search code, name, email…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
            />
          </div>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger><SelectValue placeholder="Type" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="free_session">Free Session</SelectItem>
              <SelectItem value="wallet_credit">Wallet Credit</SelectItem>
              <SelectItem value="free_item">Free Item</SelectItem>
              <SelectItem value="booking_discount">Booking Discount</SelectItem>
            </SelectContent>
          </Select>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger><SelectValue placeholder="Status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="redeemed">Redeemed</SelectItem>
              <SelectItem value="expired">Expired</SelectItem>
            </SelectContent>
          </Select>
          <Select value={reasonFilter} onValueChange={setReasonFilter}>
            <SelectTrigger><SelectValue placeholder="Reason" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Reasons</SelectItem>
              {Object.keys(REASON_LABELS).map(k => (
                <SelectItem key={k} value={k}>{REASON_LABELS[k]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Table */}
        {isLoading && !(rewards as any[] | undefined)?.length ? (
          <p className="text-muted-foreground text-sm">Loading rewards…</p>
        ) : !filtered.length ? (
          <p className="text-muted-foreground text-sm">{showDeleted ? "No deleted rewards." : "No rewards match these filters."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2 pr-4">Code</th>
                  <th className="pb-2 pr-4">Customer</th>
                  <th className="pb-2 pr-4">Type</th>
                  <th className="pb-2 pr-4">Value</th>
                  <th className="pb-2 pr-4">Reason</th>
                  <th className="pb-2 pr-4">Issued By</th>
                  <th className="pb-2 pr-4">Issued On</th>
                  <th className="pb-2 pr-4">Expires</th>
                  <th className="pb-2 pr-4">Usage</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r: any) => {
                  const u = getUser(r);
                  const usage = getUsage(r);
                  const active = isActive(r);
                  const deleted = isDeleted(r);
                  const rowCls = deleted
                    ? "border-b border-border last:border-0 text-muted-foreground cursor-pointer hover:bg-muted/30"
                    : "border-b border-border last:border-0";
                  return (
                    <tr
                      key={r._id || r.id || r.code}
                      className={rowCls}
                      onClick={deleted ? () => setDetailRecord(r) : undefined}
                    >
                      <td className="py-2 pr-4">
                        <div className="flex items-center gap-1">
                          <span className={`font-mono text-xs ${deleted ? "line-through" : ""}`}>{r.code}</span>
                          {!deleted && (
                            <Button
                              size="sm" variant="ghost" className="h-6 w-6 p-0"
                              onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(r.code); toast({ title: "Code copied" }); }}
                            >
                              <Copy className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                      </td>
                      <td className="py-2 pr-4">
                        <button
                          className="text-left hover:underline"
                          onClick={(e) => { e.stopPropagation(); onCustomerClick?.(u); }}
                          disabled={!u.email && !u.id}
                        >
                          <div className="font-medium">{u.name}</div>
                          <div className="text-xs text-muted-foreground">{u.email || "—"}</div>
                        </button>
                      </td>
                      <td className="py-2 pr-4">
                        {r.freeDrink ? (
                          <Badge variant="outline" className="whitespace-nowrap">Free Drink</Badge>
                        ) : r.type === "free_item" && r.description ? (
                          // Catalog item names can be long — let them wrap so the row's actions stay on screen.
                          <Badge variant="outline" className="max-w-[12rem] whitespace-normal leading-snug rounded-md">{r.description}</Badge>
                        ) : (
                          <Badge variant="outline" className="capitalize whitespace-nowrap">
                            {TYPE_LABELS[r.type] || r.type}
                          </Badge>
                        )}
                      </td>
                      <td className={`py-2 pr-4 whitespace-nowrap ${deleted ? "line-through" : ""}`}>{formatValue(r)}</td>
                      <td className="py-2 pr-4">{reasonLabel(r.reason)}</td>
                      <td className="py-2 pr-4">{getIssuedBy(r)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">{fmtDateSG(r.createdAt || r.created_at)}</td>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {r.expiresAt ? fmtDateSG(r.expiresAt) : <span className="text-muted-foreground">No expiry</span>}
                      </td>
                      <td className="py-2 pr-4">
                        {deleted
                          ? <Badge variant="outline" className="bg-muted whitespace-nowrap">Deleted</Badge>
                          : usage.tone === "redeemed"
                            ? <Badge variant="outline" className="bg-muted whitespace-nowrap">{usage.label}</Badge>
                            : <Badge className="whitespace-nowrap">{usage.label}</Badge>}
                      </td>
                      <td className="py-2 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {r.tangible && !r.redeemed && !deleted && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-xs text-green-400 border-green-400/30 hover:bg-green-400/10 whitespace-nowrap"
                              disabled={markRedeemed.isPending}
                              onClick={(e) => { e.stopPropagation(); markRedeemed.mutate(r.id || r._id); }}
                              title="Mark as collected by customer"
                            >
                              ✓ Collected
                            </Button>
                          )}
                          {!deleted && active && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                              onClick={(e) => { e.stopPropagation(); setDeleteTarget(r); }}
                              disabled={deleteReward.isPending}
                              title="Delete reward"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>

      <ReasonDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete reward?"
        description="This action cannot be undone."
        label="Reason for deletion"
        placeholder="e.g. issued in error"
        confirmLabel="Delete"
        destructive
        loading={deleteReward.isPending}
        onConfirm={async (reason) => {
          if (!deleteTarget) return;
          try {
            await deleteReward.mutateAsync({ id: deleteTarget._id || deleteTarget.id, reason });
            setDeleteTarget(null);
          } catch {}
        }}
      />

      <Dialog open={!!detailRecord} onOpenChange={(o) => !o && setDetailRecord(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reward {detailRecord?.code}</DialogTitle>
          </DialogHeader>
          {detailRecord && (
            <div className="space-y-3">
              <DeletedBanner info={getDeletedInfo(detailRecord, customers)} />
              <div className="opacity-70 text-sm space-y-1.5">
                <Row label="Code" value={detailRecord.code} mono />
                <Row label="Type" value={detailRecord.freeDrink ? "Free Drink" : TYPE_LABELS[detailRecord.type] || detailRecord.type} />
                <Row label="Value" value={formatValue(detailRecord)} />
                <Row label="Reason" value={reasonLabel(detailRecord.reason)} />
                <Row label="Customer" value={`${getUser(detailRecord).name} (${getUser(detailRecord).email || "—"})`} />
                <Row label="Issued By" value={getIssuedBy(detailRecord)} />
                <Row label="Issued On" value={fmtDateSG(detailRecord.createdAt || detailRecord.created_at)} />
                <Row label="Description" value={detailRecord.description || "—"} />
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}

function Row({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className={mono ? "font-mono text-xs" : ""}>{value}</span>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold text-foreground mt-1">{value}</p>
    </div>
  );
}
