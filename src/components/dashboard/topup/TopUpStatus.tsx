import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { apiFetch } from "@/lib/api";
import { money, type TopUpRequestRow } from "./TopUpHistory";

// After this long without a bank match, the customer is offered "Check again".
export const SHOW_RECHECK_AFTER_MS = 90 * 1000;
const RECHECK_COOLDOWN_SECONDS = 30;
const ADMIN_WHATSAPP = "https://wa.me/6587627064";

const linkClass = "text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-50";

/** The receipt-style card every state shares: what was paid, and how it's going. */
function Slip({ label, amount, bonus, children }: { label: string; amount: number; bonus?: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-border/60 bg-muted/30 p-5">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-4xl font-medium tabular-nums tracking-tight">{money(amount)}</p>
      {bonus && <p className="mt-2 text-sm text-accent">Bonus {bonus}</p>}
      {children}
    </div>
  );
}

/**
 * The PayNow top-up the customer just said they paid: checking, then added to the wallet.
 * The parent polls the request (our own server, not the bank), so this only renders it.
 */
export function TopUpStatus({ request, bonusLabel, balance, onDone, onCancel, cancelling }: {
  request: TopUpRequestRow;
  bonusLabel?: string;
  balance?: number;
  onDone: () => void;
  onCancel: () => void;
  cancelling: boolean;
}) {
  const status = String(request.status || "pending").toLowerCase();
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
      setNote(res.ok ? "Checking with the bank now" : data.error || "Couldn't check right now, try again shortly");
    } catch {
      setNote("Couldn't check right now, try again shortly");
    } finally {
      setChecking(false);
    }
  };

  if (status === "approved") {
    return (
      <div className="space-y-6">
        <Slip label="Added to your wallet" amount={request.amount} bonus={bonusLabel || request.promoRewardNote || undefined}>
          {typeof balance === "number" && (
            <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-4 text-sm">
              <span className="text-muted-foreground">New balance</span>
              <span className="tabular-nums">{money(balance)}</span>
            </div>
          )}
        </Slip>
        <Button className="h-12 w-full rounded-xl text-base" onClick={onDone}>Done</Button>
      </div>
    );
  }

  if (status !== "pending") {
    const text = status === "rejected"
      ? `This top-up wasn't approved${request.rejectionReason ? `: ${request.rejectionReason}` : ""}`
      : status === "expired"
        ? "We didn't receive this payment in time. If you did pay, message us and we'll sort it out"
        : "This top-up was cancelled";
    return (
      <div className="space-y-6">
        <Slip label={status === "cancelled" ? "Cancelled" : status === "expired" ? "Expired" : "Not approved"} amount={request.amount} />
        <p className="text-sm text-muted-foreground">{text}</p>
        <div className="grid gap-2">
          <Button className="h-12 w-full rounded-xl" onClick={onDone}>Close</Button>
          <Button asChild variant="ghost" className="w-full"><a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a></Button>
        </div>
      </div>
    );
  }

  const slow = now - startedAt >= SHOW_RECHECK_AFTER_MS;
  return (
    <div className="space-y-6">
      <Slip label="PayNow top-up" amount={request.amount} bonus={bonusLabel}>
        <div className="mt-5 h-1 overflow-hidden rounded-full bg-border/60">
          {slow ? <div className="h-full w-1/3 bg-muted-foreground/40" /> : <div className="saving-bar h-full w-1/3 bg-accent" />}
        </div>
      </Slip>

      <div className="space-y-1">
        <p className="font-medium">{slow ? "Still waiting for the bank" : "Checking your payment…"}</p>
        <p className="text-sm text-muted-foreground">
          {slow
            ? "The bank hasn't confirmed it yet. This can take a few minutes."
            : "This usually takes under a minute. You can close this, we'll keep checking."}
        </p>
      </div>

      {slow && (
        <div className="space-y-3">
          <Button variant="outline" className="h-12 w-full rounded-xl" onClick={checkAgain} disabled={checking || cooldown > 0} loading={checking}>
            {cooldown > 0 ? `Check again in ${cooldown}s` : "Check again"}
          </Button>
          {note && <p className="text-center text-xs text-muted-foreground">{note}</p>}
          <p className="text-sm text-muted-foreground">
            Paid from someone else's account? Staff will confirm it shortly, or{" "}
            <a href={ADMIN_WHATSAPP} target="_blank" rel="noopener noreferrer" className="text-foreground underline underline-offset-4">message us on WhatsApp</a>.
          </p>
        </div>
      )}

      <div className="flex items-center justify-between border-t border-border/60 pt-4 text-sm">
        <button type="button" className={linkClass} onClick={onDone}>Close</button>
        <button type="button" className={`${linkClass} hover:text-destructive`} onClick={onCancel} disabled={cancelling}>
          {cancelling ? "Cancelling…" : "I didn't pay, cancel"}
        </button>
      </div>
    </div>
  );
}
