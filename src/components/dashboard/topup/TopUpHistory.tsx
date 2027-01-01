import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Gift, ChevronDown } from "lucide-react";
import { TOPUP_EXPIRED_BADGE_CLASS } from "@/lib/topUpStatus";

export interface TopUpRequestRow {
  _id: string;
  amount: number;
  method?: string | null;
  status?: string;
  createdAt: string;
  promoTier?: string | null;
  promoRewardNote?: string | null;
  rejectionReason?: string | null;
}

const statusClass = (s?: string) => {
  const v = String(s || "").toLowerCase();
  if (v === "approved") return "bg-green-500/10 text-green-400 border-green-500/30";
  if (v === "rejected") return "bg-destructive/10 text-destructive border-destructive/30";
  if (v === "cancelled") return "bg-muted text-muted-foreground border-border";
  if (v === "expired") return TOPUP_EXPIRED_BADGE_CLASS;
  return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
};
const statusText = (s?: string) => {
  const v = String(s || "pending").toLowerCase();
  return v.charAt(0).toUpperCase() + v.slice(1);
};
const methodText = (m?: string | null) => (m === "cash" ? "Cash" : m === "paynow" ? "PayNow" : "—");

export const formatSgt = (d: string) =>
  new Date(d).toLocaleString("en-GB", {
    day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Singapore",
  });

/** Past top-ups, folded away so the pay screen stays short. */
export function TopUpHistory({ requests, onCancel, cancellingId }: {
  requests: TopUpRequestRow[];
  onCancel: (id: string) => void;
  cancellingId: string | null;
}) {
  const [open, setOpen] = useState(false);
  if (!requests.length) return null;
  return (
    <div className="pt-3 border-t border-border/50">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between text-sm text-muted-foreground hover:text-foreground">
        <span>My top-up history ({requests.length})</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="mt-2 space-y-1 max-h-60 overflow-y-auto">
          {requests.map((r) => {
            const pending = String(r.status || "").toLowerCase() === "pending";
            return (
              <div key={r._id} className="flex items-start justify-between gap-3 py-2 text-sm border-b border-border/50 last:border-0">
                <div className="min-w-0">
                  <p className="font-medium">${Number(r.amount || 0).toFixed(2)} <span className="text-xs text-muted-foreground font-normal">· {methodText(r.method)}</span></p>
                  <p className="text-xs text-muted-foreground">{formatSgt(r.createdAt)}</p>
                  {String(r.status).toLowerCase() === "rejected" && r.rejectionReason && (
                    <p className="text-xs text-destructive mt-1">Reason: {r.rejectionReason}</p>
                  )}
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <Badge variant="outline" className={statusClass(r.status)}>{statusText(r.status)}</Badge>
                  {r.promoTier && (
                    <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30 gap-1">
                      <Gift className="h-2.5 w-2.5" /> ${r.promoTier} bonus
                    </Badge>
                  )}
                  {pending && (
                    <button onClick={() => onCancel(r._id)} disabled={cancellingId === r._id} className="text-xs text-destructive hover:underline disabled:opacity-50">
                      {cancellingId === r._id ? "Cancelling…" : "Cancel"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
