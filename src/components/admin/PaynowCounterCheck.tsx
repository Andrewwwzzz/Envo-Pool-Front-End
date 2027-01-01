import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, AlertTriangle } from "lucide-react";
import { usePaynowIncoming, useConfirmCounterPaynow, type IncomingPaynow } from "@/hooks/useAdmin";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { fmtTimeSG } from "@/lib/sgTime";
import { cn } from "@/lib/utils";

// PayNow at the counter, checked on the spot. After a bill is closed as PayNow,
// this polls for bank transfers received since checkout started and shows who
// paid. Confirming one ties the bill to that transfer, so it can't be matched to
// the wrong payment later. "Later" leaves it to be checked the usual way.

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
  forKeys = [],
}: {
  amount: number;
  since: string | null;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  forKeys?: string[]; // the bill being confirmed ("TimerSession:<id>") — not counted as an earlier bill
}) {
  const { data, isError, isLoading } = usePaynowIncoming(amount, since, amount > 0, forKeys);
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

export type PaynowAfterClose = {
  amount: number;
  label: string; // e.g. "Table 3", "Book Now — Table 2", "F&B order"
  since: string; // when staff started the checkout — the customer may pay before the bill is closed
  refs: { refType: "TimerSession" | "Booking" | "FnbOrder"; refId: string }[];
};

// Pops up right after a bill is closed as PayNow. The amount is frozen by then,
// so a running table's price can't creep up while staff wait for the bank.
export function PaynowAfterCloseDialog({ pending, onDone }: { pending: PaynowAfterClose | null; onDone: () => void }) {
  const { toast } = useToast();
  const confirm = useConfirmCounterPaynow();
  const [pick, setPick] = useState<string | null>(null);

  useEffect(() => { setPick(null); }, [pending]);

  const handleConfirm = () => {
    if (!pending || !pick) return;
    confirm.mutate(
      { gmailPaymentId: pick, refs: pending.refs },
      {
        onSuccess: (out) => {
          toast({ title: "PayNow confirmed", description: `${pending.label} — $${pending.amount.toFixed(2)} from ${out.senderName || "the customer"}.` });
          onDone();
        },
        onError: (err: Error) => toast({ title: "Couldn't confirm the PayNow", description: err.message, variant: "destructive" }),
      },
    );
  };

  return (
    <Dialog open={!!pending} onOpenChange={(o) => { if (!o) onDone(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>PayNow ${pending?.amount.toFixed(2)}</DialogTitle>
          <DialogDescription>{pending?.label} is closed. Confirm the customer's PayNow when it shows up.</DialogDescription>
        </DialogHeader>
        {pending && (
          <PaynowCounterCheck
            amount={pending.amount}
            since={pending.since}
            selectedId={pick}
            onSelect={setPick}
            forKeys={pending.refs.map((r) => `${r.refType}:${r.refId}`)}
          />
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onDone}>Later</Button>
          <Button onClick={handleConfirm} disabled={!pick || confirm.isPending}>
            {confirm.isPending ? "Confirming…" : "Confirm payment"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
