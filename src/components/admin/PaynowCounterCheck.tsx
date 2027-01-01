import { useEffect } from "react";
import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { usePaynowIncoming, type IncomingPaynow } from "@/hooks/useAdmin";
import { fmtTimeSG } from "@/lib/sgTime";
import { cn } from "@/lib/utils";

// PayNow at the counter, checked on the spot. While staff have PayNow picked,
// this polls for bank transfers received since the dialog opened and shows who
// paid. Picking one ties the bill to that transfer when it's closed, so it can't
// be matched to the wrong payment later. Staff can still close without one —
// it's then checked the usual way afterwards.

const minsAgo = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  return m === 0 ? "just now" : `${m} min ago`;
};

function TransferRow({ t, selected, onPick, note }: { t: IncomingPaynow; selected: boolean; onPick: () => void; note?: string }) {
  return (
    <button
      type="button"
      onClick={onPick}
      className={cn(
        "w-full flex items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors",
        selected ? "border-emerald-500/60 bg-emerald-500/10" : "border-border hover:bg-muted/50",
      )}
    >
      <CheckCircle2 className={cn("h-4 w-4 shrink-0", selected ? "text-emerald-400" : "text-muted-foreground/50")} />
      <span className="font-semibold tabular-nums">${t.amount.toFixed(2)}</span>
      <span className="truncate">{t.senderName || "Unknown sender"}</span>
      <span className="ml-auto shrink-0 text-xs text-muted-foreground tabular-nums">
        {fmtTimeSG(t.transactionTimestamp)} · {minsAgo(t.transactionTimestamp)}
      </span>
      {note && <span className="sr-only">{note}</span>}
    </button>
  );
}

export function PaynowCounterCheck({
  amount,
  since,
  selectedId,
  onSelect,
}: {
  amount: number;
  since: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { data, isError, isLoading } = usePaynowIncoming(amount, since, amount > 0);
  const matches = data?.matches ?? [];
  const others = data?.others ?? [];
  const exact = matches.filter((m) => m.exact);

  // One clear payment of the exact amount → pick it. If the picked one is gone (used elsewhere), unpick.
  useEffect(() => {
    if (!data) return;
    const all = [...matches, ...others];
    if (selectedId && !all.some((t) => t._id === selectedId)) { onSelect(null); return; }
    if (!selectedId && exact.length === 1 && !exact[0].possiblyForEarlierBill) onSelect(exact[0]._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  if (!(amount > 0)) return null;

  const picked = [...matches, ...others].find((t) => t._id === selectedId) || null;

  return (
    <div className="rounded-lg border border-purple-500/30 bg-purple-500/5 p-3 space-y-2">
      <div className="flex items-center gap-2 text-sm">
        {picked ? (
          <>
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            <span className="font-medium text-emerald-400">Received from {picked.senderName || "unknown sender"}</span>
          </>
        ) : matches.length > 0 ? (
          <>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span className="text-amber-400">PayNow arrived — tap the customer's payment to confirm</span>
          </>
        ) : isError ? (
          <>
            <AlertTriangle className="h-4 w-4 text-amber-400" />
            <span className="text-amber-400">Can't reach the bank check — close as usual, it's checked later</span>
          </>
        ) : (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-purple-400" />
            <span>Waiting for <span className="font-semibold tabular-nums">${amount.toFixed(2)}</span> PayNow…</span>
          </>
        )}
      </div>

      {!isLoading && !isError && matches.length === 0 && !picked && (
        <p className="text-xs text-muted-foreground">Shows here a few seconds after the customer pays.</p>
      )}

      {exact.length > 1 && !picked && (
        <p className="text-xs text-muted-foreground">{exact.length} payments of ${amount.toFixed(2)} — ask the customer's name.</p>
      )}

      {matches.length > 0 && (
        <div className="space-y-1.5">
          {matches.map((t) => (
            <div key={t._id} className="space-y-0.5">
              <TransferRow t={t} selected={t._id === selectedId} onPick={() => onSelect(t._id === selectedId ? null : t._id)} />
              {!t.exact && <p className="pl-9 text-[11px] text-amber-400">Not the exact amount — check before using it</p>}
              {t.exact && t.possiblyForEarlierBill && t._id !== selectedId && (
                <p className="pl-9 text-[11px] text-amber-400">Could be for an earlier bill of the same amount — check the name</p>
              )}
            </div>
          ))}
        </div>
      )}

      {matches.length === 0 && others.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-xs text-muted-foreground">Other PayNow just received (different amount):</p>
          {others.map((t) => (
            <TransferRow key={t._id} t={t} selected={t._id === selectedId} onPick={() => onSelect(t._id === selectedId ? null : t._id)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Toast text after closing: whether the bill got tied to the bank transfer. */
export function paynowLinkNote(link: { linked: boolean; reason?: string; senderName?: string | null } | null | undefined): string {
  if (!link) return "";
  return link.linked
    ? ` PayNow matched to ${link.senderName || "the bank transfer"}.`
    : ` PayNow not matched (${link.reason || "unknown reason"}) — it'll be checked later.`;
}
