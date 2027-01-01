import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import paynowQr from "@/assets/paynow-qr.png";
import { TopUpHistory, type TopUpRequestRow } from "./topup/TopUpHistory";
import { TopUpStatus } from "./topup/TopUpStatus";

interface PromoTier {
  key: string;
  amount: number;
  reward: "membership" | "membership_locker" | "bonus_credit";
  bonusAmount: number;
  label: string;
}

const MIN_TOPUP = 10;
const POLL_WHILE_CHECKING_MS = 4000;
const POLL_IDLE_MS = 15000;

function usePromoInfo() {
  return useQuery({
    queryKey: ["topup-promo"],
    queryFn: async () => {
      const res = await apiFetch("/api/transactions/topup/promo");
      if (!res.ok) return { active: false, validTo: null as string | null, tiers: [] as PromoTier[] };
      return res.json() as Promise<{ active: boolean; validTo: string | null; tiers: PromoTier[] }>;
    },
  });
}

const isPending = (r?: TopUpRequestRow) => String(r?.status || "").toLowerCase() === "pending";

/**
 * Top up by PayNow in two obvious moves: scan & pay, then say how much you paid.
 * "I've made payment" only appears once an amount is entered; it records the request
 * (which starts the bank check) and switches to a live status screen.
 */
export default function TopUpWalletDialog({ open, onOpenChange, shortId }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  shortId?: string;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user, refreshUser } = useAuth();
  const { data: promo } = usePromoInfo();
  const tiers = promo?.active ? promo.tiers : [];

  const [amount, setAmount] = useState("");
  const [view, setView] = useState<"pay" | "cash" | "cashDone">("pay");
  const [watchId, setWatchId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const creditedRef = useRef<string | null>(null);

  const { data: requests = [] } = useQuery({
    queryKey: ["my-topup-requests"],
    queryFn: async (): Promise<TopUpRequestRow[]> => {
      const res = await apiFetch("/api/transactions/topup/my-requests");
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : data?.requests ?? [];
    },
    enabled: open,
    refetchInterval: (q) => {
      const rows = (q.state.data as TopUpRequestRow[] | undefined) ?? [];
      return rows.some((r) => isPending(r) && r.method === "paynow") ? POLL_WHILE_CHECKING_MS : POLL_IDLE_MS;
    },
  });

  const pendingPaynow = requests.find((r) => isPending(r) && r.method === "paynow");
  const pendingCash = requests.find((r) => isPending(r) && r.method === "cash");
  const watched = watchId ? requests.find((r) => r._id === watchId) : undefined;

  // Reopening while a PayNow payment is still being checked goes straight back to it.
  useEffect(() => {
    if (open && !watchId && pendingPaynow) setWatchId(pendingPaynow._id);
  }, [open, watchId, pendingPaynow]);

  // Credited: refresh the balance shown everywhere, once.
  useEffect(() => {
    if (watched?.status === "approved" && creditedRef.current !== watched._id) {
      creditedRef.current = watched._id;
      refreshUser().catch(() => {});
      qc.invalidateQueries({ queryKey: ["wallet"] });
      qc.invalidateQueries({ queryKey: ["walletHistory"] });
    }
  }, [watched, refreshUser, qc]);

  const amt = Number(amount);
  const validAmount = Number.isFinite(amt) && amt >= MIN_TOPUP;
  const matchedTier = tiers.find((t) => t.amount === amt);
  const tierFor = (r?: TopUpRequestRow) => tiers.find((t) => t.key === r?.promoTier)?.label;

  const reset = () => { setAmount(""); setView("pay"); setWatchId(null); };
  const handleClose = (v: boolean) => { if (!v) reset(); onOpenChange(v); };

  const submit = async (method: "paynow" | "cash") => {
    if (!validAmount) { toast({ title: `Minimum top up is $${MIN_TOPUP}`, variant: "destructive" }); return; }
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/transactions/topup/request", {
        method: "POST",
        body: JSON.stringify({ amount: amt, method, promoTier: matchedTier?.key }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || data?.error || "Failed to submit");
      await qc.invalidateQueries({ queryKey: ["my-topup-requests"] });
      if (method === "paynow") setWatchId(data.request?._id ?? null);
      else setView("cashDone");
    } catch (e: any) {
      toast({ title: e?.message || "Failed to submit", variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  const cancel = async (id: string) => {
    setCancellingId(id);
    try {
      const res = await apiFetch(`/api/transactions/topup/request/${id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to cancel");
      toast({ title: "Top-up cancelled" });
      await qc.invalidateQueries({ queryKey: ["my-topup-requests"] });
      if (id === watchId) reset();
    } catch (e: any) {
      toast({ title: e?.message || "Failed to cancel", variant: "destructive" });
    } finally {
      setCancellingId(null);
    }
  };

  const name = user?.kyc?.name || user?.name;
  const balance = typeof user?.walletBalance === "number" ? user.walletBalance : undefined;
  const bonusUntil = promo?.validTo
    ? new Date(`${promo.validTo}T00:00:00+08:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Asia/Singapore" })
    : null;
  const sectionLabel = "font-sans text-sm font-medium";
  const quietLink = "text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline";

  const amountField = (label: string) => (
    <div className="space-y-2">
      <label htmlFor="topup-amount" className={sectionLabel}>{label}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-2xl text-muted-foreground">$</span>
        <Input
          id="topup-amount" type="number" inputMode="decimal" min={MIN_TOPUP} step="0.01" placeholder="0.00"
          value={amount} onChange={(e) => setAmount(e.target.value)}
          className="h-14 rounded-xl pl-9 text-2xl font-medium tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" aria-label="Amount"
        />
      </div>
      {amount !== "" && !validAmount && <p className="text-sm text-destructive/90">Minimum top up is ${MIN_TOPUP}</p>}
      {matchedTier && <p className="text-sm text-accent">Includes bonus {matchedTier.label}</p>}
    </div>
  );

  let body: ReactNode;
  if (watched) {
    body = (
      <TopUpStatus
        request={watched}
        bonusLabel={tierFor(watched)}
        balance={balance}
        onDone={() => handleClose(false)}
        onCancel={() => cancel(watched._id)}
        cancelling={cancellingId === watched._id}
      />
    );
  } else if (view === "cashDone") {
    const id = shortId || user?.shortId;
    body = (
      <div className="space-y-6">
        <div className="rounded-xl border border-border/60 bg-muted/30 p-5">
          <p className="text-sm text-muted-foreground">Pay at the counter</p>
          <p className="mt-1 text-4xl font-medium tabular-nums tracking-tight">${amt.toFixed(2)}</p>
          {matchedTier && <p className="mt-2 text-sm text-accent">Bonus {matchedTier.label}</p>}
          {id && (
            <div className="mt-5 flex items-center justify-between border-t border-border/60 pt-4 text-sm">
              <span className="text-muted-foreground">Show staff your ID</span>
              <span className="font-mono tabular-nums">#{id}</span>
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground">Staff add it to your wallet as soon as they've received the cash.</p>
        <Button className="h-12 w-full rounded-xl text-base" onClick={() => handleClose(false)}>Done</Button>
      </div>
    );
  } else if (view === "cash") {
    body = (
      <div className="space-y-6">
        {amountField("Cash you'll pay at the counter")}
        <Button className="h-12 w-full rounded-xl text-base" disabled={!validAmount || submitting} loading={submitting} onClick={() => submit("cash")}>
          Request cash top-up
        </Button>
        <div className="border-t border-border/60 pt-4 text-center">
          <button type="button" className={quietLink} onClick={() => setView("pay")}>Pay by PayNow instead</button>
        </div>
      </div>
    );
  } else {
    body = (
      <div className="space-y-6">
        {pendingCash && (
          <div className="flex items-center justify-between gap-4 rounded-xl border border-border/60 px-4 py-3 text-sm">
            <span className="text-muted-foreground"><span className="tabular-nums text-foreground">${Number(pendingCash.amount).toFixed(2)}</span> cash top-up waiting at the counter</span>
            <button className={`${quietLink} shrink-0 hover:text-destructive`} disabled={cancellingId === pendingCash._id} onClick={() => cancel(pendingCash._id)}>
              {cancellingId === pendingCash._id ? "Cancelling…" : "Cancel"}
            </button>
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-baseline justify-between">
            <h3 className={sectionLabel}>Scan to pay</h3>
            <span className="text-xs text-muted-foreground">PayNow</span>
          </div>
          <img src={paynowQr} alt="PayNow QR code" className="mx-auto h-auto w-52 rounded-2xl" />
          <p className="text-center text-sm text-muted-foreground">
            Pay from an account in your name{name ? <><br /><span className="text-foreground">{name}</span></> : null}
          </p>
        </section>

        {tiers.length > 0 && (
          <section className="space-y-2">
            <div className="flex items-baseline justify-between">
              <h3 className={sectionLabel}>Top-up bonus</h3>
              <span className="text-xs text-muted-foreground">Pay the exact amount{bonusUntil ? ` · until ${bonusUntil}` : ""}</span>
            </div>
            <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
              {tiers.map((t) => {
                const on = amt === t.amount;
                return (
                  <button
                    key={t.key} type="button" onClick={() => setAmount(String(t.amount))} aria-pressed={on}
                    className={`flex h-12 w-full items-center justify-between px-4 text-sm transition-colors ${on ? "bg-accent/10" : "hover:bg-muted/40"}`}
                  >
                    <span className="font-medium tabular-nums">${t.amount}</span>
                    <span className={on ? "text-accent" : "text-muted-foreground"}>{t.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <section className="space-y-4">
          {amountField("Amount paid")}
          {validAmount && (
            <Button className="h-12 w-full rounded-xl text-base" disabled={submitting} loading={submitting} onClick={() => submit("paynow")}>
              I've made payment
            </Button>
          )}
        </section>

        <div className="text-center">
          <button type="button" className={quietLink} onClick={() => setView("cash")}>Pay cash at the counter instead</button>
        </div>

        <TopUpHistory requests={requests} onCancel={cancel} cancellingId={cancellingId} />
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader className="space-y-1 text-left">
          <DialogTitle>Top up</DialogTitle>
          <DialogDescription className="tabular-nums">
            {balance !== undefined ? `Wallet balance $${balance.toFixed(2)}` : "Add credit to your wallet"}
          </DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
