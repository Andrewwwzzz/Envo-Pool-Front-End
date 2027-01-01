import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Gift } from "lucide-react";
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
      if (!res.ok) return { active: false, tiers: [] as PromoTier[] };
      return res.json() as Promise<{ active: boolean; validTo: string; tiers: PromoTier[] }>;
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

  const amountBox = (
    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-2xl font-semibold text-muted-foreground">$</span>
      <Input
        type="number" inputMode="decimal" min={MIN_TOPUP} step="0.01" placeholder="0"
        value={amount} onChange={(e) => setAmount(e.target.value)}
        className="h-14 pl-9 text-2xl font-semibold" aria-label="Amount"
      />
    </div>
  );

  let body: ReactNode;
  if (watched) {
    body = (
      <TopUpStatus
        request={watched}
        bonusLabel={tierFor(watched)}
        onDone={() => handleClose(false)}
        onCancel={() => cancel(watched._id)}
        cancelling={cancellingId === watched._id}
      />
    );
  } else if (view === "cashDone") {
    body = (
      <div className="space-y-4">
        <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-4 space-y-2 text-sm">
          <p>Go to the counter{shortId || user?.shortId ? <> with your ID <span className="font-mono font-bold">#{shortId || user?.shortId}</span></> : null} and pay <span className="font-bold">${amt.toFixed(2)}</span> in cash.</p>
          <p className="text-muted-foreground">Staff will add it to your wallet once they've received it.</p>
          {matchedTier && <p className="flex items-center gap-1.5 text-amber-400"><Gift className="h-3.5 w-3.5" /> You'll also get: {matchedTier.label}</p>}
        </div>
        <Button className="w-full h-12" onClick={() => handleClose(false)}>Done</Button>
      </div>
    );
  } else if (view === "cash") {
    body = (
      <div className="space-y-4">
        <p className="font-semibold">How much cash will you pay at the counter?</p>
        {amountBox}
        {matchedTier && <p className="flex items-center gap-1.5 text-sm text-amber-400"><Gift className="h-4 w-4" /> You'll also get: {matchedTier.label}</p>}
        <Button className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white" disabled={!validAmount || submitting} loading={submitting} onClick={() => submit("cash")}>
          Request cash top-up
        </Button>
        <button type="button" className="w-full text-sm text-muted-foreground hover:text-foreground" onClick={() => setView("pay")}>← Pay by PayNow instead</button>
      </div>
    );
  } else {
    body = (
      <div className="space-y-5">
        {pendingCash && (
          <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 p-3 text-sm flex items-center justify-between gap-3">
            <span>You have a ${Number(pendingCash.amount).toFixed(2)} cash top-up waiting at the counter.</span>
            <button className="text-destructive text-xs hover:underline shrink-0" disabled={cancellingId === pendingCash._id} onClick={() => cancel(pendingCash._id)}>
              {cancellingId === pendingCash._id ? "Cancelling…" : "Cancel it"}
            </button>
          </div>
        )}

        <section className="space-y-3">
          <p className="text-lg font-bold"><span className="text-green-500">1.</span> Scan and pay with PayNow</p>
          <div className="flex justify-center">
            <img src={paynowQr} alt="PayNow QR code" className="w-56 h-auto rounded-2xl" />
          </div>
          <p className="text-sm text-center text-muted-foreground">
            Pay from a bank account in <span className="text-foreground font-medium">your own name{user?.kyc?.name || user?.name ? ` (${user?.kyc?.name || user?.name})` : ""}</span> so we can find it automatically.
          </p>
          {tiers.length > 0 && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 space-y-2">
              <p className="text-sm font-semibold flex items-center gap-1.5"><Gift className="h-4 w-4 text-amber-400" /> Bonus when you pay exactly:</p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {tiers.map((t) => (
                  <button key={t.key} type="button" onClick={() => setAmount(String(t.amount))}
                    className={`rounded-md border p-2 text-center transition-colors ${amt === t.amount ? "border-amber-500 bg-amber-500/15" : "border-border hover:border-amber-500/50"}`}>
                    <div className="font-bold">${t.amount}</div>
                    <div className="text-[11px] leading-tight text-amber-400">{t.label}</div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="space-y-3">
          <p className="text-lg font-bold"><span className="text-green-500">2.</span> How much did you pay?</p>
          {amountBox}
          {amount !== "" && !validAmount && <p className="text-sm text-destructive">Minimum top up is ${MIN_TOPUP}.</p>}
          {matchedTier && <p className="flex items-center gap-1.5 text-sm text-amber-400"><Gift className="h-4 w-4" /> You'll also get: {matchedTier.label}</p>}
          {validAmount && (
            <Button className="w-full h-14 text-lg bg-green-600 hover:bg-green-700 text-white" disabled={submitting} loading={submitting} onClick={() => submit("paynow")}>
              I've made payment — ${amt.toFixed(2)}
            </Button>
          )}
        </section>

        <button type="button" className="w-full text-sm text-muted-foreground hover:text-foreground" onClick={() => setView("cash")}>
          Paying cash at the counter instead?
        </button>

        <TopUpHistory requests={requests} onCancel={cancel} cancellingId={cancellingId} />
      </div>
    );
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle>Top Up Wallet</DialogTitle>
          <DialogDescription className="sr-only">Pay by PayNow, then tell us how much you paid.</DialogDescription>
        </DialogHeader>
        {body}
      </DialogContent>
    </Dialog>
  );
}
