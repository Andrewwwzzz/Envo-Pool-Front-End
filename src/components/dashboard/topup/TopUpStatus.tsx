import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckCircle2, Clock, Gift, Loader2, XCircle } from "lucide-react";
import { apiFetch } from "@/lib/api";
import type { TopUpRequestRow } from "./TopUpHistory";

// After this long without a bank match, the customer is offered "Check again".
export const SHOW_RECHECK_AFTER_MS = 90 * 1000;
const RECHECK_COOLDOWN_SECONDS = 30;
const ADMIN_WHATSAPP = "https://wa.me/6587627064";

/**
 * The PayNow top-up the customer just said they paid: checking → added to wallet.
 * The parent polls the request (our own server, not the bank), so this only renders it.
 */
export function TopUpStatus({ request, bonusLabel, onDone, onCancel, cancelling }: {
  request: TopUpRequestRow;
  bonusLabel?: string;
  onDone: () => void;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const status = String(request.status || "pending").toLowerCase();
  const amount = `$${Number(request.amount || 0).toFixed(2)}`;
  const startedAt = new Date(request.createdAt).getTime();
  const [now, setNow] = useState(Date.now());
  const [cooldown, setCooldown] = useState(0);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    if (status !== "pending") return;
    const t = setInterval(() => { setNow(Date.now()); setCooldown((c) => Math.max(0, c - 1)); }, 1000);
    return () => clearInterval(t);
  }, [status]);

  const checkAgain = async () => {
    setChecking(true);
    setNote(null);
    try {
      const res = await apiFetch(`/api/transactions/topup/request/${request._id}/check`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      setCooldown(Number(data.retryAfterSeconds) || RECHECK_COOLDOWN_SECONDS);
      setNote(res.ok ? "Checking with the bank now…" : data.error || "Couldn't check right now — try again shortly.");
    } catch {
      setNote("Couldn't check right now — try again shortly.");
    } finally {
      setChecking(false);
    }
  };

  if (status === "approved") {
    return (
      <div className="space-y-5 text-center py-2">
        <CheckCircle2 className="mx-auto h-16 w-16 text-green-500" />
        <div>
          <p className="text-2xl font-bold">{amount} added</p>
          <p className="text-muted-foreground mt-1">Your wallet has been topped up.</p>
        </div>
        {(request.promoRewardNote || bonusLabel) && (
          <p className="flex items-center justify-center gap-1.5 text-amber-400 text-sm">
            <Gift className="h-4 w-4" /> Bonus: {bonusLabel || request.promoRewardNote}
          </p>
        )}
        <Button className="w-full h-12 text-base" onClick={onDone}>Done</Button>
      </div>
    );
  }

  if (status !== "pending") {
    const text = status === "rejected"
      ? `This top-up wasn't approved${request.rejectionReason ? `: ${request.rejectionReason}` : "."}`
      : status === "expired"
        ? "We didn't receive this payment in time. If you did pay, message us and we'll sort it out."
        : "This top-up was cancelled.";
    return (
      <div className="space-y-5 text-center py-2">
        <XCircle className="mx-auto h-14 w-14 text-muted-foreground" />
        <p className="text-muted-foreground">{text}</p>
        <div className="grid gap-2">
          <Button asChild variant="outline" className="w-full"><a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></Button>
          <Button className="w-full" onClick={onDone}>Close</Button>
        </div>
      </div>
    );
  }

  const slow = now - startedAt >= SHOW_RECHECK_AFTER_MS;
  return (
    <div className="space-y-5 text-center py-2">
      {slow ? <Clock className="mx-auto h-14 w-14 text-amber-400" /> : <Loader2 className="mx-auto h-14 w-14 animate-spin text-green-500" />}
      <div>
        <p className="text-xl font-bold">{slow ? "Still waiting for the bank" : "Checking your payment…"}</p>
        <p className="text-muted-foreground mt-1">
          {slow
            ? `We haven't received the bank's confirmation for ${amount} yet. This can take a few minutes.`
            : `Looking for your PayNow payment of ${amount}. This usually takes under a minute — you can keep this open.`}
        </p>
      </div>
      {bonusLabel && (
        <p className="flex items-center justify-center gap-1.5 text-amber-400 text-sm"><Gift className="h-4 w-4" /> You'll also get: {bonusLabel}</p>
      )}
      {slow && (
        <div className="grid gap-2">
          <Button className="w-full h-12 text-base" onClick={checkAgain} disabled={checking || cooldown > 0} loading={checking}>
            {cooldown > 0 ? `Check again in ${cooldown}s` : "Check again"}
          </Button>
          {note && <p className="text-xs text-muted-foreground">{note}</p>}
          <p className="text-xs text-muted-foreground">
            Paid from someone else's account (e.g. a friend)? It can't match automatically — staff will verify it, or message us.
          </p>
          <Button asChild variant="outline" className="w-full"><a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></Button>
        </div>
      )}
      <div className="flex justify-center gap-4 text-sm">
        <button type="button" className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline" onClick={onDone}>Close — we'll keep checking</button>
        <button type="button" className="text-destructive/80 hover:text-destructive underline-offset-4 hover:underline disabled:opacity-50" onClick={onCancel} disabled={cancelling}>
          {cancelling ? "Cancelling…" : "I didn't pay — cancel"}
        </button>
      </div>
    </div>
  );
}
