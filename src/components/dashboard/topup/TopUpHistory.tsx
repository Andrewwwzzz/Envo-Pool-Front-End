import { useState } from "react";
import { ChevronDown } from "lucide-react";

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

// A small dot carries the status colour; the words stay in the text colours.
const STATUS: Record<string, { label: string; dot: string }> = {
  approved: { label: "Added", dot: "bg-primary" },
  pending: { label: "Waiting", dot: "bg-accent" },
  rejected: { label: "Declined", dot: "bg-destructive/80" },
  expired: { label: "Expired", dot: "bg-muted-foreground/50" },
  cancelled: { label: "Cancelled", dot: "bg-muted-foreground/50" },
};

export const money = (n: number) => `$${Number(n || 0).toFixed(2)}`;

export const formatSgt = (d: string) =>
  new Date(d).toLocaleString("en-GB", {
    day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Singapore",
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
    <div className="border-t border-border/60 pt-4">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <span>Past top-ups</span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.5} />
      </button>
      {open && (
        <ul className="mt-3 max-h-64 divide-y divide-border/60 overflow-y-auto">
          {requests.map((r) => {
            const key = String(r.status || "pending").toLowerCase();
            const s = STATUS[key] ?? STATUS.pending;
            return (
              <li key={r._id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="tabular-nums font-medium">{money(r.amount)}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {formatSgt(r.createdAt)} · {r.method === "cash" ? "Cash" : "PayNow"}
                    {r.promoTier ? ` · $${r.promoTier} bonus` : ""}
                  </p>
                  {key === "rejected" && r.rejectionReason && (
                    <p className="mt-1 text-xs text-destructive/90">{r.rejectionReason}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
                    {s.label}
                  </span>
                  {key === "pending" && (
                    <button
                      onClick={() => onCancel(r._id)}
                      disabled={cancellingId === r._id}
                      className="text-xs text-muted-foreground underline-offset-4 hover:text-destructive hover:underline disabled:opacity-50"
                    >
                      {cancellingId === r._id ? "Cancelling…" : "Cancel"}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
