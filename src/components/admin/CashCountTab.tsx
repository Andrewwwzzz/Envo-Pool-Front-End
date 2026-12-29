import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api";
import { fmtTimeSG, fmtDateTimeSG } from "@/lib/sgTime";
import { Wallet, CheckCircle2, AlertTriangle, History, Pencil, Trash2, RotateCcw, HandCoins } from "lucide-react";

type Phase = "opening" | "closing";
type ShiftType = "morning" | "night";

interface CountValues {
  shiftType: ShiftType;
  date: string; // "" = use server default
  counted: string;
  cashAfterMidnight: string;
  reason: string;
  overrideExpected: boolean;
  expectedOverride: string;
  bypassPrerequisite: boolean;
}

// First business date whose night runs to 06:00 (server: usesSixAmCutoff).
const SIX_AM_CUTOFF_FROM = "2026-11-24";

const EMPTY_VALUES: CountValues = {
  shiftType: "morning", date: "", counted: "", cashAfterMidnight: "", reason: "",
  overrideExpected: false, expectedOverride: "", bypassPrerequisite: false,
};

function useCashCountContext(phase: Phase, shiftType: ShiftType, date: string, excludeId?: string) {
  return useQuery({
    queryKey: ["cashcount-context", phase, shiftType, date, excludeId],
    queryFn: async () => {
      const params = new URLSearchParams({ phase, shiftType });
      if (date) params.set("date", date);
      if (excludeId) params.set("excludeId", excludeId);
      const r = await apiFetch(`/api/cashcount/context?${params.toString()}`);
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    refetchInterval: 60000,
  });
}

function useCashCountChecklist() {
  return useQuery({
    queryKey: ["cashcount-checklist"],
    queryFn: async () => {
      const r = await apiFetch(`/api/cashcount/checklist`);
      if (!r.ok) throw new Error(await r.text());
      return r.json() as Promise<{ date: string; slots: { shiftType: ShiftType; phase: Phase; filled: boolean; submittedBy: string | null; submittedAt: string | null; discrepancy: number | null }[] }>;
    },
    refetchInterval: 60000,
  });
}

function CashCountChecklist() {
  const { data } = useCashCountChecklist();
  if (!data) return null;
  const missing = data.slots.filter((s) => !s.filled);

  return (
    <Card className={missing.length > 0 ? "border-amber-500/40 bg-amber-950/10" : "border-emerald-500/40 bg-emerald-950/10"}>
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2">
          <p className="text-sm font-medium">Today's Shifts — {data.date}</p>
          {missing.length === 0 ? (
            <Badge variant="outline" className="bg-emerald-500/15 text-emerald-500 border-emerald-500/40">All 4 logged</Badge>
          ) : (
            <Badge variant="outline" className="bg-amber-500/15 text-amber-400 border-amber-500/40">{missing.length} missing</Badge>
          )}
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {data.slots.map((s) => (
            <div key={`${s.shiftType}-${s.phase}`} className={`rounded-md border p-2 text-xs ${s.filled ? "border-border/50 bg-muted/20" : "border-amber-500/40 bg-amber-950/20"}`}>
              <div className="capitalize font-medium">{s.shiftType} {s.phase}</div>
              {s.filled ? (
                <div className="text-muted-foreground mt-0.5">
                  {s.submittedBy || "Logged"}
                  {s.submittedAt && <span className="block">{fmtTimeSG(s.submittedAt)}</span>}
                </div>
              ) : (
                <div className="text-amber-400 mt-0.5">Not logged</div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

function useCashCountHistory(showDeleted: boolean) {
  return useQuery<any[]>({
    queryKey: ["cashcount-history", showDeleted],
    queryFn: async () => {
      const r = await apiFetch(`/api/cashcount?limit=100${showDeleted ? "&deleted=true" : ""}`);
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
  });
}

function useCashPayouts(showDeleted: boolean) {
  return useQuery<any[]>({
    queryKey: ["cashcount-payouts", showDeleted],
    queryFn: async () => {
      const r = await apiFetch(`/api/cashcount/payouts?limit=100${showDeleted ? "&deleted=true" : ""}`);
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
  });
}

// Cash paid out (D6): recording, deleting or restoring a payout changes what the
// drawer should hold, so the counting previews and the history refresh too.
function usePayoutMutation(path: (id: string) => string, method: "POST" | "DELETE") {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body?: Record<string, unknown> }) => {
      const r = await apiFetch(path(id || ""), { method, ...(body ? { body: JSON.stringify(body) } : {}) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || "Failed"), { data });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cashcount-context"] });
      qc.invalidateQueries({ queryKey: ["cashcount-payouts"] });
      qc.invalidateQueries({ queryKey: ["cashcount-history"] });
    },
  });
}

function useSubmitCashCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const r = await apiFetch(`/api/cashcount`, { method: "POST", body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || "Failed to submit"), { data });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cashcount-context"] });
      qc.invalidateQueries({ queryKey: ["cashcount-history"] });
      qc.invalidateQueries({ queryKey: ["cashcount-checklist"] });
    },
  });
}

function useEditCashCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: Record<string, unknown> }) => {
      const r = await apiFetch(`/api/cashcount/${id}`, { method: "PATCH", body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(data.error || "Failed to save"), { data });
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cashcount-context"] });
      qc.invalidateQueries({ queryKey: ["cashcount-history"] });
      qc.invalidateQueries({ queryKey: ["cashcount-checklist"] });
    },
  });
}

function useDeleteCashCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const r = await apiFetch(`/api/cashcount/${id}`, { method: "DELETE" });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cashcount-context"] });
      qc.invalidateQueries({ queryKey: ["cashcount-history"] });
      qc.invalidateQueries({ queryKey: ["cashcount-checklist"] });
    },
  });
}

function useRestoreCashCount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const r = await apiFetch(`/api/cashcount/${id}/restore`, { method: "POST" });
      if (!r.ok) throw new Error(await r.text());
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["cashcount-context"] });
      qc.invalidateQueries({ queryKey: ["cashcount-history"] });
      qc.invalidateQueries({ queryKey: ["cashcount-checklist"] });
    },
  });
}

// Shared counting form used both for a fresh submission and for editing an
// existing entry — the live preview (expected amount, tally/mismatch) works
// the same way in both cases.
function CashCountForm({
  phase,
  values,
  onChange,
  excludeId,
  allowOverride,
  canBypassPrerequisite,
  prefillAfterMidnight,
  onSubmit,
  submitLabel,
  isPending,
}: {
  phase: Phase;
  values: CountValues;
  onChange: (v: CountValues) => void;
  excludeId?: string;
  allowOverride?: boolean;
  canBypassPrerequisite?: boolean;
  prefillAfterMidnight?: boolean;
  onSubmit: (payload: Record<string, unknown>) => Promise<void>;
  submitLabel: string;
  isPending: boolean;
}) {
  const { toast } = useToast();
  const { shiftType, date, counted, cashAfterMidnight, reason, overrideExpected, expectedOverride, bypassPrerequisite } = values;
  const isNightClosing = phase === "closing" && shiftType === "night";

  const { data: context, isLoading: contextLoading } = useCashCountContext(phase, shiftType, date, excludeId);
  // From 24 Nov 2026 the night's sales day runs to 06:00, so the whole count belongs to it — no after-midnight split.
  const nightDate = context?.date || date;
  const splitsAfterMidnight = isNightClosing && !!nightDate && nightDate < SIX_AM_CUTOFF_FROM;

  const countedNum = parseFloat(counted);
  const hasCounted = counted.trim() !== "" && !isNaN(countedNum);
  const afterMidnightNum = splitsAfterMidnight && cashAfterMidnight.trim() !== "" && !isNaN(parseFloat(cashAfterMidnight))
    ? parseFloat(cashAfterMidnight)
    : 0;
  // The after-midnight portion is physically in the drawer (counted) but
  // belongs to that next day's Cash Top-Ups — it must be excluded from this
  // shift's tally, or a late top-up would look like an unexplained gain.
  const tallyPreview = hasCounted ? Math.round((countedNum - afterMidnightNum) * 100) / 100 : null;
  const hasValidOverride = allowOverride && overrideExpected && expectedOverride.trim() !== "" && !isNaN(parseFloat(expectedOverride));
  const expected = hasValidOverride ? parseFloat(expectedOverride) : (context?.expectedAmount ?? 0);
  const previewDiscrepancy = tallyPreview !== null && context ? Math.round((tallyPreview - expected) * 100) / 100 : null;
  const hasMismatch = previewDiscrepancy !== null && Math.abs(previewDiscrepancy) >= 0.01;

  const set = (patch: Partial<CountValues>) => onChange({ ...values, ...patch });

  // Night closing after midnight (D5): pre-fill "collected after midnight" from the cash recorded since 00:00,
  // until staff type their own figure. A fresh form (after submitting) starts pre-filling again.
  const [afterMidnightTouched, setAfterMidnightTouched] = useState(false);
  const [afterMidnightPrefilled, setAfterMidnightPrefilled] = useState(false);
  const suggestedAfterMidnight = splitsAfterMidnight ? Number(context?.suggestedAfterMidnight || 0) : 0;
  useEffect(() => {
    if (counted === "" && cashAfterMidnight === "") { setAfterMidnightTouched(false); setAfterMidnightPrefilled(false); }
  }, [counted, cashAfterMidnight]);
  useEffect(() => {
    if (!prefillAfterMidnight || !splitsAfterMidnight || afterMidnightTouched || suggestedAfterMidnight <= 0) return;
    const v = suggestedAfterMidnight.toFixed(2);
    if (cashAfterMidnight !== v) { onChange({ ...values, cashAfterMidnight: v }); setAfterMidnightPrefilled(true); }
  }, [prefillAfterMidnight, splitsAfterMidnight, afterMidnightTouched, suggestedAfterMidnight, cashAfterMidnight]);

  const handleSubmit = async () => {
    if (!hasCounted || countedNum < 0) {
      toast({ title: "Enter the cash counted in the drawer", variant: "destructive" });
      return;
    }
    if (hasMismatch && !reason.trim()) {
      toast({ title: "There's a discrepancy — please write down the reason", variant: "destructive" });
      return;
    }
    if (bypassPrerequisite && !reason.trim()) {
      toast({ title: "Bypassing shift order requires a reason", description: "Note why the earlier entry is missing", variant: "destructive" });
      return;
    }
    await onSubmit({
      shiftType,
      countedAmount: countedNum,
      reason: reason.trim(),
      ...(date ? { date } : {}),
      ...(splitsAfterMidnight && cashAfterMidnight.trim() !== "" ? { cashAfterMidnight: parseFloat(cashAfterMidnight) } : {}),
      ...(hasValidOverride ? { expectedAmountOverride: parseFloat(expectedOverride) } : {}),
      ...(canBypassPrerequisite && bypassPrerequisite ? { bypassPrerequisite: true } : {}),
    });
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Shift</Label>
          <div className="flex gap-2">
            <Button type="button" size="sm" variant={shiftType === "morning" ? "default" : "outline"} className="flex-1" onClick={() => set({ shiftType: "morning", date: "" })}>Morning</Button>
            <Button type="button" size="sm" variant={shiftType === "night" ? "default" : "outline"} className="flex-1" onClick={() => set({ shiftType: "night", date: "" })}>Night</Button>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>{isNightClosing ? "Total Cash in Drawer" : "Cash in Drawer"} (SGD)</Label>
          <Input type="number" min="0" step="0.01" placeholder="0.00" value={counted} onChange={(e) => set({ counted: e.target.value })} />
        </div>
      </div>

      {(phase === "closing" || canBypassPrerequisite) && (
        <div className="space-y-1.5">
          <Label>Business Date <span className="text-muted-foreground text-xs">(the day this shift's sales count toward)</span></Label>
          <Input type="date" value={date || context?.date || ""} onChange={(e) => set({ date: e.target.value })} />
          {isNightClosing && (
            <p className="text-xs text-muted-foreground">
              Closing after midnight? This still defaults to last night's date — change it if that's wrong.
            </p>
          )}
        </div>
      )}

      {!contextLoading && context && (
        <div className="rounded-lg border border-border/50 bg-muted/20 p-3 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{phase === "opening" ? "Should tally with" : "Previous closing"}</span>
            <span className="font-medium">${context.baselineAmount.toFixed(2)}</span>
          </div>
          <div className="text-muted-foreground">{context.baselineLabel}</div>
          {phase === "closing" && (
            <div className="flex justify-between pt-1 border-t border-border/40 mt-1">
              <span className="text-muted-foreground">+ Cash Top-Ups for {context.date}</span>
              <span className="font-medium">${context.topUpsToday.toFixed(2)}</span>
            </div>
          )}
          {context.paidOut > 0 && (
            <div className="flex justify-between">
              <span className="text-muted-foreground">− Cash paid out{phase === "closing" ? ` for ${context.date}` : " since then"}</span>
              <span className="font-medium">${context.paidOut.toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-semibold pt-1 border-t border-border/40 mt-1">
            <span>Expected Amount</span>
            <span>${context.expectedAmount.toFixed(2)}</span>
          </div>
          {isNightClosing && context.priorShiftDiscrepancy !== undefined && Math.abs(context.priorShiftDiscrepancy) >= 0.01 && (
            <p className="text-amber-400 pt-1">
              Morning shift had a ${Math.abs(context.priorShiftDiscrepancy).toFixed(2)} discrepancy — check if it's the same issue.
            </p>
          )}
        </div>
      )}

      {allowOverride && phase === "closing" && (
        <div className="space-y-1.5">
          <label className="flex items-center gap-2 text-xs">
            <Checkbox checked={overrideExpected} onCheckedChange={(v) => set({ overrideExpected: v === true })} />
            Override expected amount
          </label>
          {overrideExpected && (
            <Input type="number" step="0.01" placeholder="0.00" value={expectedOverride} onChange={(e) => set({ expectedOverride: e.target.value })} />
          )}
        </div>
      )}

      {splitsAfterMidnight && (
        <div className="space-y-1.5">
          <Label>Of that, collected after midnight <span className="text-muted-foreground text-xs">(optional)</span></Label>
          <Input type="number" min="0" step="0.01" placeholder="0.00" value={cashAfterMidnight} onChange={(e) => { setAfterMidnightTouched(true); setAfterMidnightPrefilled(false); set({ cashAfterMidnight: e.target.value }); }} />
          {afterMidnightPrefilled && (
            <p className="text-xs text-amber-400">
              Pre-filled from cash recorded after midnight — check it against the drawer and correct it if it's different.
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            It's already in the drawer total above, but it belongs to the next day's Cash Top-Ups — this excludes it from this shift's tally so a late top-up doesn't look like an unexplained gain.
          </p>
        </div>
      )}

      {splitsAfterMidnight && hasCounted && afterMidnightNum > 0 && (
        <div className="flex justify-between text-xs px-1">
          <span className="text-muted-foreground">Cash Sales for this shift's tally</span>
          <span className="font-medium">${tallyPreview!.toFixed(2)}</span>
        </div>
      )}

      {hasCounted && context && (
        <div className={`rounded-lg p-3 text-sm font-medium flex items-center gap-2 ${hasMismatch ? "bg-destructive/10 text-destructive border border-destructive/30" : "bg-green-500/10 text-green-400 border border-green-500/30"}`}>
          {hasMismatch ? <AlertTriangle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
          {hasMismatch
            ? `Off by $${Math.abs(previewDiscrepancy!).toFixed(2)} ${previewDiscrepancy! > 0 ? "(over)" : "(short)"}`
            : "Tallies — no discrepancy"}
        </div>
      )}

      {hasMismatch && (
        <div className="space-y-1.5">
          <Label>Reason for Discrepancy</Label>
          <Input placeholder="e.g. miscounted change, unrecorded cash sale..." value={reason} onChange={(e) => set({ reason: e.target.value })} />
        </div>
      )}

      {canBypassPrerequisite && (
        <div className="space-y-1.5 rounded-lg border border-amber-500/30 bg-amber-950/10 p-3">
          <label className="flex items-center gap-2 text-xs">
            <Checkbox checked={bypassPrerequisite} onCheckedChange={(v) => set({ bypassPrerequisite: v === true })} />
            Bypass shift order (admin/master only)
          </label>
          <p className="text-[11px] text-muted-foreground">
            Use this to backfill a missed entry out of order — e.g. staff forgot to log a morning closing and night shift is stuck. Requires a reason.
          </p>
          {bypassPrerequisite && (
            <Input placeholder="Why is the earlier entry missing?" value={reason} onChange={(e) => set({ reason: e.target.value })} />
          )}
        </div>
      )}

      <Button onClick={handleSubmit} disabled={isPending || !hasCounted} className="w-full">
        {isPending ? "Saving..." : submitLabel}
      </Button>
    </div>
  );
}

function CashCountCard({ phase, canBypassPrerequisite }: { phase: Phase; canBypassPrerequisite: boolean }) {
  const { toast } = useToast();
  const [values, setValues] = useState<CountValues>(EMPTY_VALUES);
  const submit = useSubmitCashCount();

  const title = phase === "opening" ? "Start of Shift — Verify Drawer" : "End of Shift — Cash Count";
  const Icon = phase === "opening" ? CheckCircle2 : Wallet;

  return (
    <Card className="card-premium">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Icon className="h-4 w-4 text-accent" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <CashCountForm
          phase={phase}
          values={values}
          onChange={setValues}
          canBypassPrerequisite={canBypassPrerequisite}
          prefillAfterMidnight
          submitLabel="Submit"
          isPending={submit.isPending}
          onSubmit={async (payload) => {
            try {
              const result = await submit.mutateAsync({ phase, ...payload });
              toast({
                title: Math.abs(result.discrepancy) < 0.01
                  ? "Tallies — cash count logged"
                  : `Discrepancy of $${Math.abs(result.discrepancy).toFixed(2)} logged`,
              });
              setValues(EMPTY_VALUES);
            } catch (e: any) {
              toast({ title: "Couldn't submit", description: e?.data?.error || e.message, variant: "destructive" });
            }
          }}
        />
      </CardContent>
    </Card>
  );
}

// Cash taken out of the drawer on purpose (a prize, petty cash). Recorded here
// so the cash count expects it to be gone instead of showing a shortage.
function CashPayoutCard() {
  const { toast } = useToast();
  const [shiftType, setShiftType] = useState<ShiftType>("morning");
  const [date, setDate] = useState("");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { data: context } = useCashCountContext("closing", shiftType, "");
  const record = usePayoutMutation(() => "/api/cashcount/payouts", "POST");
  const amountNum = parseFloat(amount);
  const canSave = amountNum > 0 && !!reason.trim() && !record.isPending;

  return (
    <Card className="card-premium">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <HandCoins className="h-4 w-4 text-accent" /> Cash Paid Out
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-xs text-muted-foreground">
          Paid cash out of the drawer — a prize, petty cash? Record it here so the cash count expects it to be gone. It's recorded in Logs.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <Label>Shift</Label>
            <div className="flex gap-2">
              <Button type="button" size="sm" variant={shiftType === "morning" ? "default" : "outline"} className="flex-1" onClick={() => { setShiftType("morning"); setDate(""); }}>Morning</Button>
              <Button type="button" size="sm" variant={shiftType === "night" ? "default" : "outline"} className="flex-1" onClick={() => { setShiftType("night"); setDate(""); }}>Night</Button>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Amount Paid Out (SGD)</Label>
            <Input type="number" min="0" step="0.01" placeholder="0.00" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Business Date</Label>
            <Input type="date" value={date || context?.date || ""} onChange={(e) => setDate(e.target.value)} />
          </div>
        </div>
        <div className="space-y-1.5">
          <Label>Reason (required)</Label>
          <Input placeholder="e.g. Tournament prize — 1st place" value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
        <Button
          className="w-full"
          disabled={!canSave}
          loading={record.isPending}
          onClick={() => record.mutate(
            { body: { shiftType, amount: amountNum, reason: reason.trim(), ...(date ? { date } : {}) } },
            {
              onSuccess: () => {
                toast({ title: "Cash paid out recorded", description: `${amountNum.toFixed(2)} — the cash count now expects it to be gone.` });
                setAmount(""); setReason(""); setDate("");
              },
              onError: (e: any) => toast({ title: "Couldn't record it", description: e?.data?.error || e.message, variant: "destructive" }),
            },
          )}
        >
          {record.isPending ? "Saving..." : "Record Cash Paid Out"}
        </Button>
      </CardContent>
    </Card>
  );
}

function EditCashCountDialog({ entry, onClose }: { entry: any | null; onClose: () => void }) {
  const { toast } = useToast();
  const editMutation = useEditCashCount();
  const [values, setValues] = useState<CountValues>(EMPTY_VALUES);

  useEffect(() => {
    if (entry) {
      setValues({
        shiftType: entry.shiftType,
        date: entry.date,
        counted: String(entry.countedAmount),
        cashAfterMidnight: entry.cashAfterMidnight ? String(entry.cashAfterMidnight) : "",
        reason: entry.reason || "",
        overrideExpected: !!entry.isOverridden,
        expectedOverride: entry.isOverridden ? String(entry.expectedAmount) : "",
        bypassPrerequisite: false,
      });
    }
  }, [entry]);

  if (!entry) return null;

  return (
    <Dialog open={!!entry} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit Cash Count — {entry.date}</DialogTitle>
        </DialogHeader>
        <CashCountForm
          phase={entry.phase}
          values={values}
          onChange={setValues}
          excludeId={entry._id}
          allowOverride
          submitLabel="Save Changes"
          isPending={editMutation.isPending}
          onSubmit={async (payload) => {
            try {
              await editMutation.mutateAsync({ id: entry._id, body: payload });
              toast({ title: "Cash count entry updated" });
              onClose();
            } catch (e: any) {
              toast({ title: "Couldn't save", description: e?.data?.error || e.message, variant: "destructive" });
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CashCountHistory({ isMaster }: { isMaster: boolean }) {
  const { toast } = useToast();
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: counts = [], isLoading: countsLoading } = useCashCountHistory(showDeleted);
  const { data: payouts = [], isLoading: payoutsLoading } = useCashPayouts(showDeleted);
  const isLoading = countsLoading || payoutsLoading;
  // Counts and cash paid out in one timeline, newest first.
  const entries = [...counts, ...payouts.map((p: any) => ({ ...p, _payout: true }))]
    .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const deletePayout = usePayoutMutation((id) => `/api/cashcount/payouts/${id}`, "DELETE");
  const restorePayout = usePayoutMutation((id) => `/api/cashcount/payouts/${id}/restore`, "POST");
  const [editing, setEditing] = useState<any | null>(null);
  const deleteMutation = useDeleteCashCount();
  const restoreMutation = useRestoreCashCount();

  return (
    <Card className="card-premium">
      <CardHeader className="flex flex-row items-center justify-between flex-wrap gap-2">
        <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" /> Cash Count History</CardTitle>
        {isMaster && (
          <Button
            size="sm"
            variant={showDeleted ? "destructive" : "outline"}
            className="gap-1.5 text-xs h-7"
            onClick={() => setShowDeleted((v) => !v)}
          >
            <Trash2 className="h-3 w-3" />
            {showDeleted ? "Back to History" : "Show Deleted"}
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading…</p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">
            {showDeleted ? "No deleted entries." : "No cash counts logged yet."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="pb-2 pr-4 font-medium">Date</th>
                  <th className="pb-2 pr-4 font-medium">Shift</th>
                  <th className="pb-2 pr-4 font-medium">Phase</th>
                  <th className="pb-2 pr-4 font-medium text-right">Counted</th>
                  <th className="pb-2 pr-4 font-medium text-right">Expected</th>
                  <th className="pb-2 pr-4 font-medium">Result</th>
                  <th className="pb-2 pr-4 font-medium">Reason</th>
                  <th className="pb-2 pr-4 font-medium">By</th>
                  {isMaster && <th className="pb-2 w-8"></th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {entries.map((e: any) => {
                  if (e._payout) {
                    return (
                      <tr key={e._id}>
                        <td className="py-2 pr-4 whitespace-nowrap">
                          {e.date}
                          {e.createdAt && <div className="text-[10px] text-muted-foreground">{fmtTimeSG(e.createdAt)}</div>}
                        </td>
                        <td className="py-2 pr-4 capitalize">{e.shiftType}</td>
                        <td className="py-2 pr-4">
                          <Badge variant="outline" className="bg-amber-500/10 text-amber-400 border-amber-500/30">Cash paid out</Badge>
                        </td>
                        <td className="py-2 pr-4 text-right font-mono">−${Number(e.amount).toFixed(2)}</td>
                        <td className="py-2 pr-4 text-right text-muted-foreground">—</td>
                        <td className="py-2 pr-4 text-muted-foreground">—</td>
                        <td className="py-2 pr-4 text-muted-foreground max-w-[200px] truncate" title={e.reason}>{e.reason}</td>
                        <td className="py-2 pr-4 text-muted-foreground whitespace-nowrap">{e.recordedBy?.name || e.recordedBy?.username || "—"}</td>
                        {isMaster && (
                          <td className="py-2">
                            {showDeleted ? (
                              <Button size="icon" variant="ghost" className="h-7 w-7 text-green-500 hover:text-green-400" title="Restore"
                                disabled={restorePayout.isPending}
                                onClick={() => restorePayout.mutate({ id: e._id }, {
                                  onSuccess: () => toast({ title: "Cash paid out restored" }),
                                  onError: (err: any) => toast({ title: "Couldn't restore", description: err.message, variant: "destructive" }),
                                })}>
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <Button size="icon" variant="ghost" className="h-7 w-7" title="Delete"
                                disabled={deletePayout.isPending}
                                onClick={() => deletePayout.mutate({ id: e._id }, {
                                  onSuccess: () => toast({ title: "Cash paid out deleted" }),
                                  onError: (err: any) => toast({ title: "Couldn't delete", description: err.message, variant: "destructive" }),
                                })}>
                                <Trash2 className="h-3.5 w-3.5 text-destructive" />
                              </Button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  }
                  const tallies = Math.abs(e.discrepancy) < 0.01;
                  return (
                    <tr key={e._id}>
                      <td className="py-2 pr-4 whitespace-nowrap">
                        {e.date}
                        {e.createdAt && (
                          <div className="text-[10px] text-muted-foreground">{fmtTimeSG(e.createdAt)}</div>
                        )}
                      </td>
                      <td className="py-2 pr-4 capitalize">{e.shiftType}</td>
                      <td className="py-2 pr-4 capitalize">
                        {e.phase}
                        {e.prerequisiteBypassed && (
                          <Badge variant="outline" className="ml-1.5 bg-amber-500/10 text-amber-400 border-amber-500/30 text-[10px] px-1 py-0" title="Submitted out of shift order">
                            bypassed
                          </Badge>
                        )}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono">
                        ${e.countedAmount.toFixed(2)}
                        {e.cashAfterMidnight > 0 && (
                          <div className="text-[10px] text-muted-foreground font-sans">
                            incl. ${e.cashAfterMidnight.toFixed(2)} after midnight
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-4 text-right font-mono text-muted-foreground">
                        ${e.expectedAmount.toFixed(2)}
                        {e.paidOut > 0 && (
                          <div className="text-[10px] font-sans">after −${e.paidOut.toFixed(2)} paid out</div>
                        )}
                        {e.isOverridden && (
                          <div className="text-[10px] font-sans" title={`System calculated $${e.systemExpectedAmount?.toFixed(2)}`}>
                            overridden
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-4">
                        {tallies ? (
                          <Badge variant="outline" className="bg-green-500/10 text-green-400 border-green-500/30">Tally</Badge>
                        ) : (
                          <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/30">
                            {e.discrepancy > 0 ? "+" : "-"}${Math.abs(e.discrepancy).toFixed(2)}
                          </Badge>
                        )}
                      </td>
                      <td className="py-2 pr-4 text-muted-foreground max-w-[200px] truncate" title={e.reason}>{e.reason || "—"}</td>
                      <td className="py-2 pr-4 text-muted-foreground whitespace-nowrap">
                        {e.submittedBy?.name || e.submittedBy?.username || "—"}
                        {e.editedBy && (
                          <div className="text-[10px]" title={e.editedAt ? fmtDateTimeSG(e.editedAt) : ""}>
                            edited by {e.editedBy?.name || e.editedBy?.username}
                          </div>
                        )}
                      </td>
                      {isMaster && (
                        <td className="py-2">
                          <div className="flex items-center gap-1">
                            {showDeleted ? (
                              <Button
                                size="icon" variant="ghost" className="h-7 w-7 text-green-500 hover:text-green-400"
                                title="Restore"
                                disabled={restoreMutation.isPending}
                                onClick={() => restoreMutation.mutate(e._id, {
                                  onSuccess: () => toast({ title: "Cash count entry restored" }),
                                  onError: (err: any) => toast({ title: "Couldn't restore", description: err.message, variant: "destructive" }),
                                })}
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            ) : (
                              <>
                                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setEditing(e)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="icon" variant="ghost" className="h-7 w-7"
                                  disabled={deleteMutation.isPending}
                                  onClick={() => deleteMutation.mutate(e._id, {
                                    onSuccess: () => toast({ title: "Cash count entry deleted" }),
                                    onError: (err: any) => toast({ title: "Couldn't delete", description: err.message, variant: "destructive" }),
                                  })}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
      <EditCashCountDialog entry={editing} onClose={() => setEditing(null)} />
    </Card>
  );
}

export function CashCountTab() {
  const { user } = useAuth();
  const isMaster = (user as any)?.isMaster ?? false;
  // Bypassing shift order is for master/admin accounts only — never staff.
  const canBypassPrerequisite = (user as any)?.role === "admin";

  return (
    <div className="space-y-6">
      <CashCountChecklist />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <CashCountCard phase="opening" canBypassPrerequisite={canBypassPrerequisite} />
        <CashCountCard phase="closing" canBypassPrerequisite={canBypassPrerequisite} />
      </div>
      <CashPayoutCard />
      <CashCountHistory isMaster={isMaster} />
    </div>
  );
}
