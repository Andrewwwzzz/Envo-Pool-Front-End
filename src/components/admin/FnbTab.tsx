import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  CheckCircle2, XCircle, Clock, Plus, Pencil, RotateCcw, AlertTriangle,
  Gift, TrendingUp, Package, History, ChevronDown, ChevronUp, DollarSign,
  ShoppingBag, BarChart3, ArrowUpCircle, ArrowDownCircle, Eye, EyeOff, Trash2, Minus, X, Star, ImageIcon,
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import {
  useAdminFnbOrders, useAdminMenu, useServeOrder, useCancelFnbOrder,
  useCreateProduct, useUpdateProduct, useRestockProduct, useDeleteProduct, useSetProductImage, productImageSrc,
  useFnbStatus, useSetFnbStatus, usePlaceStaffOrder, usePlaceStaffCart, useSaveFoodBundle, useEditFnbOrderPaymentMethod,
  FnbProduct, CATEGORY_LABELS, CATEGORY_COLORS, getCategoryGroup, CategoryGroup, CATEGORY_GROUP_TABS,
  priceOf,
} from "@/hooks/useFnb";
import { fmtDateTimeSG, getSGDateStr, nowSG } from "@/lib/sgTime";
import { foodBundleSavings, cartUnits } from "@/lib/fnbBundle";
import { useAdminGmailPayments, useAdminCustomers } from "@/hooks/useAdmin";
import { PayNowVerifyIcon } from "@/components/admin/PayNowVerifyIcon";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useRestoreRecord, useHardDelete, useAdminTables } from "@/hooks/useAdmin";
import { PinDialog } from "@/components/admin/PinDialog";
import { PaynowAfterCloseDialog, type PaynowAfterClose } from "@/components/admin/PaynowCounterCheck";

// ─── Analytics hook (enhanced) ───────────────────────────────────────────────
function useFnbAnalytics(day?: string) {
  return useQuery({
    queryKey: ["fnb-analytics", day],
    queryFn: async () => {
      const url = day ? `/api/fnb/analytics?day=${day}` : "/api/fnb/analytics";
      const res = await apiFetch(url);
      if (!res.ok) throw new Error("Failed to load analytics");
      return res.json();
    },
  });
}

// ─── Stock log hook ───────────────────────────────────────────────────────────
function useStockLogs(productId: string | null) {
  return useQuery({
    queryKey: ["fnb-stock-logs", productId],
    queryFn: async () => {
      const res = await apiFetch(`/api/fnb/stock/logs/${productId}`);
      if (!res.ok) throw new Error("Failed to load logs");
      return res.json();
    },
    enabled: !!productId,
  });
}

// ─── Adjust stock hook ────────────────────────────────────────────────────────
function useAdjustStock() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ id, quantity, description }: { id: string; quantity: number; description?: string }) => {
      const res = await apiFetch(`/api/fnb/products/${id}/adjust`, {
        method: "POST",
        body: JSON.stringify({ quantity, description }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to adjust stock");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Stock adjusted" });
      qc.invalidateQueries({ queryKey: ["fnb-menu-admin"] });
      qc.invalidateQueries({ queryKey: ["fnb-stock-logs"] });
    },
    onError: (err: Error) => {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    },
  });
}

// Photo picker for the product dialog. Nothing uploads until Save:
// file = new photo chosen, removed = existing photo cleared.
function ProductPhotoField({ currentSrc, file, removed, onPick, onRemove }: {
  currentSrc: string | null;
  file: File | null;
  removed: boolean;
  onPick: (f: File) => void;
  onRemove: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const shown = preview ?? (removed ? null : currentSrc);

  return (
    <div className="space-y-1.5">
      <Label className="text-xs">Photo</Label>
      <div className="flex items-center gap-3">
        <div className="h-20 w-20 rounded-md border border-border/50 bg-muted/30 overflow-hidden flex items-center justify-center shrink-0">
          {shown ? <img src={shown} alt="" className="h-full w-full object-cover" /> : <ImageIcon className="h-6 w-6 text-muted-foreground" />}
        </div>
        <div className="flex flex-col gap-1.5">
          <Button type="button" size="sm" variant="outline" onClick={() => inputRef.current?.click()}>
            {shown ? "Replace photo" : "Choose photo"}
          </Button>
          {shown && (
            <Button type="button" size="sm" variant="ghost" className="text-destructive" onClick={onRemove}>
              Remove
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">Cropped to a square and shrunk automatically. Plain background, item centred looks best.</p>
    </div>
  );
}

const EMPTY_FORM = {
  name: "",
  category: "soft_drinks" as FnbProduct["category"],
  costPrice: "",
  sellingPrice: "",
  happyHourPrice: "",
  stock: "",
  lowStockThreshold: "5",
  piecesPerUnit: "1",
  stockFromProductId: "",
  isRedeemable: false,
  isAlcohol: false,
  isSignature: false,
  hasSauceOptions: false,
  isActive: true,
  sortOrder: "0",
};

const LOG_TYPE_STYLES: Record<string, { label: string; color: string; icon: any }> = {
  restock:        { label: "Restock",         color: "text-green-400",  icon: ArrowUpCircle },
  sale:           { label: "Sold",             color: "text-blue-400",   icon: ShoppingBag },
  free_redemption:{ label: "Free (Membership)",color: "text-amber-400",  icon: Gift },
  adjustment:     { label: "Adjustment",       color: "text-purple-400", icon: BarChart3 },
  cancelled_order:{ label: "Cancelled",        color: "text-red-400",    icon: XCircle },
};

function FnbCountdown({ resumeAt }: { resumeAt: string }) {
  const [remaining, setRemaining] = useState("");
  useEffect(() => {
    const tick = () => {
      const diff = new Date(resumeAt).getTime() - Date.now();
      if (diff <= 0) { setRemaining(""); return; }
      const m = Math.floor(diff / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setRemaining(` · reopens in ${m}:${String(s).padStart(2, "0")}`);
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [resumeAt]);
  return <span className="text-orange-400 font-mono">{remaining}</span>;
}

// ─── Place Order dialog — quick counter order for a walk-in guest,
// optionally charged to a running table's tab instead of paid immediately ──
type CartLine = { product: FnbProduct; qty: number; sauce: "chilli" | "ketchup" | null; nacho: boolean };
const lineKey = (l: Pick<CartLine, "product" | "sauce" | "nacho">) => `${l.product._id}|${l.sauce ?? ""}|${l.nacho ? "1" : "0"}`;

// Any N Finger Food items for a fixed price (admins only) — applied automatically to carts.
function FoodBundleCard() {
  const { data: fnbStatus } = useFnbStatus();
  const save = useSaveFoodBundle();
  const config = fnbStatus?.foodBundle;
  const [size, setSize] = useState("");
  const [price, setPrice] = useState("");
  useEffect(() => {
    if (config) { setSize(String(config.size)); setPrice(config.price.toFixed(2)); }
  }, [config?.size, config?.price]);
  if (!config) return null;
  const changed = Number(size) !== config.size || Number(price) !== config.price;
  return (
    <Card className="border-border/50">
      <CardContent className="p-4 flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="font-semibold text-sm">Food bundle — {config.enabled ? "On" : "Off"}</p>
          <p className="text-xs text-muted-foreground mt-0.5">Any {config.size} Finger Food items in one order for ${config.price.toFixed(2)} (customer app and Place Order).</p>
        </div>
        <div className="flex items-center gap-2">
          <Input className="h-8 w-14" type="number" min={2} max={10} value={size} onChange={(e) => setSize(e.target.value)} aria-label="Items in the bundle" />
          <span className="text-xs text-muted-foreground">for $</span>
          <Input className="h-8 w-20" type="number" min={0} step="0.10" value={price} onChange={(e) => setPrice(e.target.value)} aria-label="Bundle price" />
          {changed && (
            <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ enabled: config.enabled, size: Number(size), price: Number(price) })}>Save</Button>
          )}
          <Switch checked={config.enabled} disabled={save.isPending} onCheckedChange={(on) => save.mutate({ enabled: on, size: config.size, price: config.price })} aria-label="Food bundle on or off" />
        </div>
      </CardContent>
    </Card>
  );
}

function PlaceOrderDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const { data: tables = [] } = useAdminTables();
  const { data: products = [] } = useAdminMenu();
  const placeOrder = usePlaceStaffOrder();
  const placeCart = usePlaceStaffCart();
  const { data: fnbStatus } = useFnbStatus();

  const runningTables = tables.filter((t: any) => !!t.timer_started_at);
  const availableProducts = products.filter((p) => p.isActive && p.stock >= Math.max(1, p.piecesPerUnit || 1));

  const [tableId, setTableId] = useState<string>("");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [payment, setPayment] = useState<"charge_to_table" | "cash" | "paynow" | "wallet" | "free">("charge_to_table");
  const [submitting, setSubmitting] = useState(false);
  // PayNow: after the order is placed (amount fixed), wait for the bank transfer and confirm it.
  const [checkoutStartedAt, setCheckoutStartedAt] = useState<string>(new Date().toISOString());
  const [afterClose, setAfterClose] = useState<PaynowAfterClose | null>(null);
  const [sauceModalProduct, setSauceModalProduct] = useState<FnbProduct | null>(null);
  const [sauceChoice, setSauceChoice] = useState<"chilli" | "ketchup" | null>(null);

  // Customer — optional for cash/paynow/charge-to-table (defaults to a
  // shared guest account), but required to pay via wallet since that has to
  // be a real customer's balance.
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  // Customers appear only once 2+ letters are typed (D26).
  const searchReady = customerSearch.trim().length >= 2;
  const { data: customers = [], isFetching: customersLoading } = useAdminCustomers(searchReady ? customerSearch : "");
  const [pickedCustomer, setPickedCustomer] = useState<any | null>(null);
  const selectedCustomer = pickedCustomer && pickedCustomer.id === customerId ? pickedCustomer : customers.find((c: any) => c.id === customerId);

  useEffect(() => {
    if (open) {
      setTableId("");
      setSearch("");
      setCart([]);
      setPayment("charge_to_table");
      setCustomerSearch("");
      setCustomerId("");
      setCustomerName("");
      setCheckoutStartedAt(new Date().toISOString());
    }
  }, [open]);

  useEffect(() => {
    if (!tableId && payment === "charge_to_table") setPayment("cash");
  }, [tableId, payment]);

  useEffect(() => {
    if (!customerId && payment === "wallet") setPayment("cash");
  }, [customerId, payment]);

  // Free redemption is a single membership-benefit item, not a general
  // payment method — falls back to cash if the cart stops being exactly
  // one item, or the customer (whose membership it checks) is cleared.
  const canRedeemFree = !!customerId && cart.length === 1 && cart[0].qty === 1;
  useEffect(() => {
    if (payment === "free" && !canRedeemFree) setPayment("cash");
  }, [payment, canRedeemFree]);

  const filteredProducts = search.trim()
    ? availableProducts.filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
    : availableProducts;

  const selectedTable = runningTables.find((t: any) => t.id === tableId);
  const listTotal = cart.reduce((s, l) => s + (priceOf(l.product)) * l.qty, 0);
  // Any 3 Finger Food items are a bundle — not for a free redemption (a single item). The server prices it.
  const foodBundle = fnbStatus?.foodBundle;
  const bundle = payment === "free"
    ? { savings: 0, bundles: 0 }
    : foodBundleSavings(cartUnits(cart.map((l) => ({ category: l.product.category, price: priceOf(l.product), qty: l.qty }))), foodBundle);
  const total = Math.round((listTotal - bundle.savings) * 100) / 100;

  const addLineToCart = (line: Omit<CartLine, "qty">) => {
    setCart((prev) => {
      const key = lineKey(line);
      const existing = prev.find((l) => lineKey(l) === key);
      if (existing) return prev.map((l) => (lineKey(l) === key ? { ...l, qty: l.qty + 1 } : l));
      return [...prev, { ...line, qty: 1 }];
    });
  };
  const addToCart = (product: FnbProduct) => {
    if (product.hasSauceOptions) {
      setSauceChoice(null);
      setSauceModalProduct(product);
      return;
    }
    addLineToCart({ product, sauce: null, nacho: false });
  };
  const confirmSauceModal = () => {
    if (!sauceModalProduct) return;
    addLineToCart({ product: sauceModalProduct, sauce: sauceChoice, nacho: false });
    setSauceModalProduct(null);
  };
  const changeQty = (key: string, delta: number) => {
    setCart((prev) => prev
      .map((l) => (lineKey(l) === key ? { ...l, qty: l.qty + delta } : l))
      .filter((l) => l.qty > 0));
  };

  const tableLabel = tableId ? `Table ${selectedTable?.table_number}` : undefined;

  const handleSubmit = async () => {
    if (cart.length === 0) return;
    setSubmitting(true);
    try {
      if (payment === "free") {
        // A free redemption is always exactly one item (canRedeemFree).
        const line = cart[0];
        await placeOrder.mutateAsync({
          productId: line.product._id,
          ...(line.product.hasSauceOptions ? { selectedSauce: line.sauce ?? undefined } : {}),
          ...(customerId ? { userId: customerId } : {}),
          isFreeRedemption: true, tableId: tableId || undefined, tableName: tableLabel,
        });
        toast({ title: "1 item ordered" });
      } else {
        // The whole cart in one go — all or nothing, and the server applies food bundles.
        const out = await placeCart.mutateAsync({
          items: cart.map((l) => ({
            productId: l.product._id,
            quantity: l.qty,
            ...(l.product.hasSauceOptions && l.sauce ? { selectedSauce: l.sauce } : {}),
          })),
          ...(customerId ? { userId: customerId } : {}),
          paymentMethod: payment,
          ...(payment === "charge_to_table" ? { tableRefId: tableId } : {}),
          tableId: tableId || undefined,
          tableName: tableLabel,
        });
        toast({ title: out.message, description: out.savings > 0 ? `Food bundle: −$${out.savings.toFixed(2)}` : undefined });
        const placed = ((out as any).orders || []) as { _id: string }[];
        if (payment === "paynow" && placed.length > 0 && out.total > 0) {
          setAfterClose({
            amount: out.total,
            label: tableLabel ? `F&B order (${tableLabel})` : "F&B order",
            since: checkoutStartedAt,
            refs: placed.map((o) => ({ refType: "FnbOrder" as const, refId: String(o._id) })),
          });
        }
      }
      onOpenChange(false);
    } catch (err) {
      toast({ title: "Order failed — nothing was charged", description: (err as Error).message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
    <PaynowAfterCloseDialog pending={afterClose} onDone={() => setAfterClose(null)} />
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Place Order</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label className="text-xs">Table <span className="text-muted-foreground">(optional — for charge-to-table)</span></Label>
            <Select value={tableId || "none"} onValueChange={(v) => setTableId(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="No table — pay now" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No table — pay now</SelectItem>
                {runningTables.map((t: any) => (
                  <SelectItem key={t.id} value={t.id}>Table {t.table_number}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Add Items</Label>
            <Input placeholder="Search menu..." value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="max-h-40 overflow-y-auto rounded-md border border-border divide-y divide-border/50">
              {filteredProducts.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => addToCart(p)}
                  className="w-full flex items-center justify-between px-3 py-2 text-sm hover:bg-muted text-left"
                >
                  <span className="flex items-center gap-1.5">
                    {p.isSignature && <Star className="h-3 w-3 text-amber-400 fill-amber-400 shrink-0" />}
                    {p.name}
                    {/* Age-restricted: staff check the customer's ID at the counter (B7) — a marker only, nothing is blocked. */}
                    {p.isAlcohol && <Badge className="bg-red-500/20 text-red-400 text-xs">18+ Alcohol</Badge>}
                  </span>
                  <span className="text-muted-foreground">{p.happyHourActive && <span className="text-amber-400 mr-1">HH</span>}${priceOf(p).toFixed(2)}</span>
                </button>
              ))}
              {filteredProducts.length === 0 && (
                <div className="px-3 py-2 text-xs text-muted-foreground">No items found</div>
              )}
            </div>
          </div>

          {cart.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs">Order</Label>
              <div className="rounded-md border border-border divide-y divide-border/50">
                {cart.map((l) => {
                  const key = lineKey(l);
                  const unitPrice = priceOf(l.product);
                  return (
                    <div key={key} className="flex items-center justify-between px-3 py-2 text-sm">
                      <div className="flex-1 min-w-0">
                        <p className="truncate">
                          {l.product.name}
                          {l.product.isAlcohol && <Badge className="ml-1.5 bg-red-500/20 text-red-400 text-xs">18+ Alcohol</Badge>}
                        </p>
                        {l.sauce && (
                          <p className="text-xs text-muted-foreground capitalize">
                            {l.sauce} sauce{l.nacho ? " + nacho cheese" : ""}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => changeQty(key, -1)}><Minus className="h-3 w-3" /></Button>
                        <span className="w-5 text-center">{l.qty}</span>
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => changeQty(key, 1)}><Plus className="h-3 w-3" /></Button>
                        <span className="w-16 text-right text-muted-foreground">${(unitPrice * l.qty).toFixed(2)}</span>
                        <Button size="icon" variant="ghost" className="h-6 w-6" onClick={() => changeQty(key, -l.qty)}><X className="h-3 w-3 text-destructive" /></Button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {bundle.savings > 0 && (
                <div className="flex justify-between text-sm text-green-400 px-1">
                  <span>Food bundle{bundle.bundles > 1 ? ` × ${bundle.bundles}` : ""} (any {foodBundle?.size} for ${foodBundle?.price.toFixed(2)})</span>
                  <span>−${bundle.savings.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-semibold px-1">
                <span>Total</span>
                <span>${total.toFixed(2)}</span>
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label className="text-xs">Customer <span className="text-muted-foreground">(optional — required for Wallet payment)</span></Label>
            {selectedCustomer ? (
              <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{customerName}</p>
                  <p className="text-xs text-muted-foreground">Balance: ${Number(selectedCustomer.wallet_balance ?? 0).toFixed(2)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => { setCustomerId(""); setCustomerName(""); }}>Change</Button>
              </div>
            ) : (
              <>
                <Input placeholder="Search name or email..." value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
                {customerSearch.trim() && !searchReady && (
                  <p className="px-1 text-xs text-muted-foreground">Type the customer's name or email to find them.</p>
                )}
                {searchReady && customersLoading && customers.length === 0 && (
                  <p className="px-1 text-xs text-muted-foreground">Searching…</p>
                )}
                {searchReady && !(customersLoading && customers.length === 0) && (
                  <div className="max-h-32 overflow-y-auto rounded-md border border-border">
                    {customers.slice(0, 20).map((c: any) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => { setCustomerId(c.id); setPickedCustomer(c); setCustomerName(c.name || c.legal_name || c.email); setCustomerSearch(""); }}
                        className="w-full text-left px-3 py-2 text-sm hover:bg-muted"
                      >
                        <div className="font-medium">{c.name || c.legal_name || "—"}</div>
                        <div className="text-xs text-muted-foreground">{c.email} · ${Number(c.wallet_balance ?? 0).toFixed(2)}</div>
                      </button>
                    ))}
                    {customers.length === 0 && (
                      <div className="px-3 py-2 text-xs text-muted-foreground">No customers found</div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="space-y-1.5">
            <Label className="text-xs">Payment</Label>
            <div className="grid grid-cols-5 gap-2">
              <Button type="button" size="sm" variant={payment === "charge_to_table" ? "default" : "outline"} disabled={!tableId} onClick={() => setPayment("charge_to_table")}>
                Table
              </Button>
              <Button type="button" size="sm" variant={payment === "wallet" ? "default" : "outline"} disabled={!customerId} onClick={() => setPayment("wallet")}>
                Wallet
              </Button>
              <Button type="button" size="sm" variant={payment === "cash" ? "default" : "outline"} onClick={() => setPayment("cash")}>Cash</Button>
              <Button type="button" size="sm" variant={payment === "paynow" ? "default" : "outline"} onClick={() => setPayment("paynow")}>PayNow</Button>
              <Button type="button" size="sm" variant={payment === "free" ? "default" : "outline"} disabled={!canRedeemFree} onClick={() => setPayment("free")}>
                <Gift className="h-3.5 w-3.5 mr-1" />Free
              </Button>
            </div>
            {payment === "charge_to_table" && (
              <p className="text-xs text-muted-foreground">Added to Table {selectedTable?.table_number}'s bill — settled together when the table closes.</p>
            )}
            {payment === "wallet" && selectedCustomer && total > Number(selectedCustomer.wallet_balance ?? 0) && !selectedCustomer.allow_negative_balance && (
              <p className="text-xs text-destructive">Exceeds {customerName}'s wallet balance — order will fail unless their account allows a negative balance.</p>
            )}
            {payment === "free" && (
              <p className="text-xs text-muted-foreground">Redeems {customerName}'s membership free-item benefit for this item — fails if their plan doesn't cover it or they've already redeemed today.</p>
            )}
            {!canRedeemFree && customerId && cart.length > 1 && (
              <p className="text-xs text-muted-foreground">Free redemption only applies to a single item — reduce the cart to one item to use it.</p>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={cart.length === 0 || submitting}>
            {submitting ? "Placing..." : `Place Order — $${total.toFixed(2)}`}
          </Button>
        </DialogFooter>
      </DialogContent>

      {/* Sauce choice — required for hasSauceOptions items before adding to cart */}
      <Dialog open={!!sauceModalProduct} onOpenChange={(o) => !o && setSauceModalProduct(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{sauceModalProduct?.name}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">Sauce (free) <span className="text-muted-foreground">— optional</span></Label>
              <div className="grid grid-cols-3 gap-2">
                <Button type="button" size="sm" variant={sauceChoice === null ? "default" : "outline"} onClick={() => setSauceChoice(null)}>None</Button>
                <Button type="button" size="sm" variant={sauceChoice === "chilli" ? "default" : "outline"} onClick={() => setSauceChoice("chilli")}>Chilli</Button>
                <Button type="button" size="sm" variant={sauceChoice === "ketchup" ? "default" : "outline"} onClick={() => setSauceChoice("ketchup")}>Ketchup</Button>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSauceModalProduct(null)}>Cancel</Button>
            <Button onClick={confirmSauceModal}>Add to Cart</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Dialog>
    </>
  );
}

const EDITABLE_PAYMENT_METHODS = ["wallet", "cash", "paynow", "charge_to_table"] as const;
type EditablePaymentMethod = (typeof EDITABLE_PAYMENT_METHODS)[number];

// Corrects which channel an already-placed order was paid through (e.g.
// staff logged it as cash but the customer actually paid PayNow, or it
// should have gone on the table's tab instead). Free membership/reward
// redemptions aren't editable here — their points/stock logic is separate.
function EditPaymentMethodDialog({
  open,
  onOpenChange,
  order,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  order: { _id: string; productName: string; paymentMethod: string; totalPrice: number } | null;
}) {
  const editPayment = useEditFnbOrderPaymentMethod();
  const { data: tables = [] } = useAdminTables();
  const runningTables = tables.filter((t: any) => !!t.timer_started_at);

  const [method, setMethod] = useState<EditablePaymentMethod>("cash");
  const [tableId, setTableId] = useState("");
  const [reason, setReason] = useState("");

  useEffect(() => {
    if (open && order) {
      setReason("");
      setMethod((EDITABLE_PAYMENT_METHODS as readonly string[]).includes(order.paymentMethod) ? (order.paymentMethod as EditablePaymentMethod) : "cash");
      setTableId("");
    }
  }, [open, order]);

  if (!order) return null;
  const selectedTable = runningTables.find((t: any) => t.id === tableId);

  const submit = () => {
    if (method === order.paymentMethod || (method === "charge_to_table" && !tableId) || !reason.trim()) return;
    editPayment.mutate(
      {
        orderId: order._id,
        paymentMethod: method,
        reason: reason.trim(),
        ...(method === "charge_to_table" ? { tableRefId: tableId, tableName: `Table ${selectedTable?.table_number}` } : {}),
      },
      { onSuccess: () => onOpenChange(false) }
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Edit Payment Method</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">
            {order.productName} — currently paid via <strong className="capitalize">{order.paymentMethod.replace(/_/g, " ")}</strong>, ${order.totalPrice?.toFixed(2)}
          </p>
          <div className="grid grid-cols-2 gap-2">
            {EDITABLE_PAYMENT_METHODS.map((m) => (
              <Button key={m} type="button" size="sm" variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
                {m === "wallet" ? "Wallet" : m === "cash" ? "Cash" : m === "paynow" ? "PayNow" : "Charge to Table"}
              </Button>
            ))}
          </div>
          {method === "charge_to_table" && (
            <div className="space-y-1.5">
              <Label className="text-xs">Table</Label>
              <Select value={tableId || "none"} onValueChange={(v) => setTableId(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Select a running table" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Select a running table</SelectItem>
                  {runningTables.map((t: any) => (
                    <SelectItem key={t.id} value={t.id}>Table {t.table_number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {method !== order.paymentMethod && method !== "charge_to_table" && order.paymentMethod !== "charge_to_table" && (
            <p className="text-xs text-muted-foreground">This reverses the original charge and applies a new one — both are logged so revenue totals stay accurate.</p>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs">Reason (required)</Label>
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Customer paid cash instead" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button onClick={submit} disabled={method === order.paymentMethod || (method === "charge_to_table" && !tableId) || !reason.trim() || editPayment.isPending}>
            {editPayment.isPending ? "Saving..." : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const FNB_SIX_AM_FROM = Date.parse("2026-11-25T00:00:00+08:00");

export function FnbTab() {
  const { user } = useAuth();
  const isMaster = (user as any)?.isMaster === true;
  // Adding and editing products (and their photos and prices): admins, or staff
  // with the F&B tab (owner, 17 Nov 2026). Deleting a product stays admin-only.
  const canDeleteProducts = user?.role === "admin";
  const canManageProducts = canDeleteProducts || (user?.role === "staff" && (user?.staffPermissions ?? []).includes("fnb"));
  const restore = useRestoreRecord();
  const hardDelete = useHardDelete();
  const [hardDeleteTarget, setHardDeleteTarget] = useState<{ type: string; id: string } | null>(null);
  // From the 24 Nov 2026 night on, orders up to 06:00 belong to the night before (server: getOperatingDay).
  const today = Date.now() >= FNB_SIX_AM_FROM ? getSGDateStr(new Date(Date.now() - 6 * 60 * 60 * 1000)) : getSGDateStr(nowSG());
  const [viewDay, setViewDay] = useState(today);
  const [orderFilter, setOrderFilter] = useState("all");
  const [cancelDialog, setCancelDialog] = useState<{ id: string; name: string; price: number; paymentMethod: string; pointsSpent: number } | null>(null);
  const [editPaymentOrder, setEditPaymentOrder] = useState<{ _id: string; productName: string; paymentMethod: string; totalPrice: number } | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelRefund, setCancelRefund] = useState(false);
  const [hideDeleted, setHideDeleted] = useState(true);
  const [categoryGroupFilter, setCategoryGroupFilter] = useState<"all" | CategoryGroup>("all");
  const [productDialog, setProductDialog] = useState<"create" | "edit" | "restock" | "adjust" | "logs" | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<FnbProduct | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [restockQty, setRestockQty] = useState("1");
  const [adjustQty, setAdjustQty] = useState("0");
  const [adjustNote, setAdjustNote] = useState("");

  // F&B status
  const { data: fnbStatus } = useFnbStatus();
  const setFnbStatus = useSetFnbStatus();
  const [pauseOpen, setPauseOpen] = useState(false);
  const [pauseNotice, setPauseNotice] = useState("Back in a moment — toilet break!");
  const [pauseMins, setPauseMins] = useState<number | "">(15);
  const [placeOrderOpen, setPlaceOrderOpen] = useState(false);

  const { data: orders = [], isLoading: ordersLoading } = useAdminFnbOrders(orderFilter, viewDay);
  const { data: gmailPayments } = useAdminGmailPayments(true);
  const { data: analytics } = useFnbAnalytics(viewDay);
  const { data: allProducts = [] } = useAdminMenu(!hideDeleted);
  // "Show Deleted" (hideDeleted = false) lists only deleted products.
  const products = allProducts.filter((p) => (hideDeleted ? !(p as any).isDeleted : (p as any).isDeleted))
    .filter((p) => categoryGroupFilter === "all" || getCategoryGroup(p.category) === categoryGroupFilter);
  const { data: stockLogs = [] } = useStockLogs(productDialog === "logs" ? selectedProduct?._id ?? null : null);

  const serveOrder = useServeOrder();
  const cancelOrder = useCancelFnbOrder();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const restockProduct = useRestockProduct();
  const deleteProduct = useDeleteProduct();
  const [deleteProductTarget, setDeleteProductTarget] = useState<FnbProduct | null>(null);
  const adjustStock = useAdjustStock();

  const setProductImage = useSetProductImage();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);

  const openCreate = () => { setForm(EMPTY_FORM); setSelectedProduct(null); setPhotoFile(null); setPhotoRemoved(false); setProductDialog("create"); };
  const openEdit = (p: FnbProduct) => {
    setSelectedProduct(p);
    setPhotoFile(null);
    setPhotoRemoved(false);
    setForm({
      name: p.name, category: p.category,
      costPrice: String(p.costPrice), sellingPrice: String(p.sellingPrice),
      happyHourPrice: p.happyHourPrice != null ? String(p.happyHourPrice) : "",
      stock: String(p.stock), lowStockThreshold: String(p.lowStockThreshold),
      piecesPerUnit: String(p.piecesPerUnit ?? 1),
      stockFromProductId: p.stockFromProductId ? String(p.stockFromProductId) : "",
      isRedeemable: p.isRedeemable, isAlcohol: p.isAlcohol, isSignature: !!p.isSignature, hasSauceOptions: !!p.hasSauceOptions, isActive: p.isActive, sortOrder: String(p.sortOrder),
    });
    setProductDialog("edit");
  };
  const openRestock = (p: FnbProduct) => { setSelectedProduct(p); setRestockQty("1"); setProductDialog("restock"); };
  const openAdjust = (p: FnbProduct) => { setSelectedProduct(p); setAdjustQty("0"); setAdjustNote(""); setProductDialog("adjust"); };
  const openLogs = (p: FnbProduct) => { setSelectedProduct(p); setProductDialog("logs"); };

  const handleSaveProduct = () => {
    const payload = {
      name: form.name, category: form.category,
      costPrice: Number(form.costPrice), sellingPrice: Number(form.sellingPrice),
      happyHourPrice: form.happyHourPrice.trim() === "" ? null : Number(form.happyHourPrice),
      stock: Number(form.stock), lowStockThreshold: Number(form.lowStockThreshold),
      piecesPerUnit: Math.max(1, Number(form.piecesPerUnit) || 1),
      stockFromProductId: form.stockFromProductId || null,
      isRedeemable: form.isRedeemable, isAlcohol: form.isAlcohol, isSignature: form.isSignature, hasSauceOptions: form.hasSauceOptions, isActive: form.isActive, sortOrder: Number(form.sortOrder),
    };
    // Photo goes up after the product itself saves (a new product needs its id first)
    const savePhoto = (id: string, hadPhoto: boolean) => {
      if (photoFile) setProductImage.mutate({ id, file: photoFile });
      else if (photoRemoved && hadPhoto) setProductImage.mutate({ id, file: null });
    };
    if (productDialog === "create") {
      createProduct.mutate(payload, {
        onSuccess: (data) => { if (data?.product?._id) savePhoto(data.product._id, false); setProductDialog(null); },
      });
    } else if (productDialog === "edit" && selectedProduct) {
      const { _id, imageUrl } = selectedProduct;
      updateProduct.mutate({ id: _id, ...payload }, {
        onSuccess: () => { savePhoto(_id, !!imageUrl); setProductDialog(null); },
      });
    }
  };

  const handleRestock = () => {
    if (!selectedProduct) return;
    restockProduct.mutate({ id: selectedProduct._id, quantity: Number(restockQty) }, { onSuccess: () => setProductDialog(null) });
  };

  const handleAdjust = () => {
    if (!selectedProduct) return;
    adjustStock.mutate(
      { id: selectedProduct._id, quantity: Number(adjustQty), description: adjustNote.trim() },
      { onSuccess: () => setProductDialog(null) }
    );
  };

  const handleCancel = () => {
    if (!cancelDialog) return;
    cancelOrder.mutate(
      { orderId: cancelDialog.id, reason: cancelReason, refund: cancelRefund },
      { onSettled: () => { setCancelDialog(null); setCancelReason(""); setCancelRefund(false); } }
    );
  };

  const statusBadge = (status: string) => {
    if (status === "pending") return <Badge className="bg-yellow-500/20 text-yellow-400"><Clock className="h-3 w-3 mr-1" />Pending</Badge>;
    if (status === "served") return <Badge className="bg-green-500/20 text-green-400"><CheckCircle2 className="h-3 w-3 mr-1" />Served</Badge>;
    return <Badge className="bg-red-500/20 text-red-400"><XCircle className="h-3 w-3 mr-1" />Cancelled</Badge>;
  };

  // Customers often order a few items separately, then pay for all of them
  // in one PayNow transfer — no single order's price matches that transfer
  // on its own. Sums this order + other paynow orders on the same table
  // within the same match window the verify icon uses, so the combined
  // total can be tried as a fallback when the lone price doesn't match.
  const PAYNOW_GROUP_WINDOW_MINUTES = 20;
  const computeGroupAmount = (order: any) => {
    if (order.paymentMethod !== "paynow" || !order.tableName || !order.createdAt) return undefined;
    const t = new Date(order.createdAt).getTime();
    const windowMs = PAYNOW_GROUP_WINDOW_MINUTES * 60 * 1000;
    const group = (orders as any[]).filter((o) => {
      if (o.paymentMethod !== "paynow" || o.tableName !== order.tableName) return false;
      const ot = new Date(o.createdAt).getTime();
      return Math.abs(ot - t) <= windowMs;
    });
    if (group.length <= 1) return undefined;
    return Math.round(group.reduce((sum, o) => sum + (o.totalPrice || 0), 0) * 100) / 100;
  };

  const paymentBadge = (method: string, price: number, orderedAt?: string | Date | null, groupAmount?: number, orderId?: string) => {
    if (method === "free_membership") return (
      <span className="inline-flex items-center gap-1 text-amber-400 text-xs font-medium">
        <Gift className="h-3 w-3" /> Free — Membership
      </span>
    );
    if (method === "free_reward") return (
      <span className="inline-flex items-center gap-1 text-purple-400 text-xs font-medium">
        <Gift className="h-3 w-3" /> Free — Reward
      </span>
    );
    const methodLabel = method === "cash" ? "Cash" : method === "paynow" ? "PayNow" : method === "charge_to_table" ? "Table Tab" : "Wallet";
    const methodBadgeClass =
      method === "wallet" ? "bg-green-500/10 text-green-400 border-green-500/30"
      : method === "paynow" ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
      : method === "charge_to_table" ? "bg-amber-500/10 text-amber-400 border-amber-500/30"
      : "bg-blue-500/10 text-blue-400 border-blue-500/30";
    return (
      <span className="inline-flex items-center gap-1.5">
        <span className="text-green-400 text-xs font-medium">${price?.toFixed(2)}</span>
        <Badge variant="outline" className={methodBadgeClass}>{methodLabel}</Badge>
        <PayNowVerifyIcon paymentMethod={method} amount={price} timestamp={orderedAt} gmailPayments={gmailPayments} groupAmount={groupAmount} refType="FnbOrder" refId={orderId} />
      </span>
    );
  };

  // derived analytics
  const paidRevenue = analytics?.paidRevenue ?? analytics?.revenue ?? 0;
  const chargedToTableRevenue = analytics?.chargedToTableRevenue ?? 0;
  const directRevenue = analytics?.directRevenue ?? Math.max(0, paidRevenue - chargedToTableRevenue);
  const freeCount = analytics?.freeCount ?? 0;
  const freeCostValue = analytics?.freeCostValue ?? 0;
  const paidCount = analytics?.paidCount ?? analytics?.orderCount ?? 0;
  const totalOrders = analytics?.orderCount ?? paidCount + freeCount;

  return (
    <div className="space-y-4">

      {/* ── F&B Status banner + controls ── */}
      <Card className={fnbStatus?.isOpen === false ? "border-orange-500/60 bg-orange-950/20" : "border-green-600/40 bg-green-950/10"}>
        <CardContent className="p-4">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className={`h-3 w-3 rounded-full ${fnbStatus?.isOpen === false ? "bg-orange-400 animate-pulse" : "bg-green-400"}`} />
              <div>
                <p className="font-semibold text-sm">
                  F&B Counter — {fnbStatus?.isOpen === false ? "Paused" : "Open"}
                </p>
                {fnbStatus?.isOpen === false && (
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {fnbStatus.notice || "Temporarily unavailable"}
                    {fnbStatus.resumeAt && (
                      <FnbCountdown resumeAt={fnbStatus.resumeAt} />
                    )}
                  </p>
                )}
              </div>
            </div>
            <div className="flex gap-2">
              <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={() => setPlaceOrderOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" /> Place Order
              </Button>
              {fnbStatus?.isOpen === false ? (
                <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white" onClick={() => setFnbStatus.mutate({ isOpen: true })} disabled={setFnbStatus.isPending}>
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Reopen F&B
                </Button>
              ) : (
                <Button size="sm" variant="outline" className="border-orange-500 text-orange-400 hover:bg-orange-950/30" onClick={() => { setPauseNotice("Back in a moment — toilet break!"); setPauseMins(15); setPauseOpen(true); }}>
                  <Clock className="h-3.5 w-3.5 mr-1" /> Pause F&B
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {canDeleteProducts && <FoodBundleCard />}

      <PlaceOrderDialog open={placeOrderOpen} onOpenChange={setPlaceOrderOpen} />
      <EditPaymentMethodDialog open={!!editPaymentOrder} onOpenChange={(o) => !o && setEditPaymentOrder(null)} order={editPaymentOrder} />

      {/* Pause dialog */}
      <Dialog open={pauseOpen} onOpenChange={setPauseOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>Pause F&B Counter</DialogTitle></DialogHeader>
          <div className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label>Notice shown to customers</Label>
              <Input value={pauseNotice} onChange={e => setPauseNotice(e.target.value)} placeholder="e.g. Back in 15 mins — toilet break!" />
            </div>
            <div className="space-y-1.5">
              <Label>Auto-resume after</Label>
              <div className="flex gap-2 flex-wrap">
                {[5, 10, 15, 30].map(m => (
                  <Button key={m} size="sm" variant={pauseMins === m ? "default" : "outline"} className="h-7 text-xs" onClick={() => setPauseMins(m)}>
                    {m} min
                  </Button>
                ))}
                <Button size="sm" variant={pauseMins === "" ? "default" : "outline"} className="h-7 text-xs" onClick={() => setPauseMins("")}>
                  Manual
                </Button>
              </div>
              {pauseMins !== "" && (
                <p className="text-xs text-muted-foreground">Counter reopens automatically after {pauseMins} minutes.</p>
              )}
              {pauseMins === "" && (
                <p className="text-xs text-muted-foreground">You will need to reopen manually.</p>
              )}
            </div>
          </div>
          <DialogFooter className="gap-2 mt-2">
            <Button variant="ghost" onClick={() => setPauseOpen(false)}>Cancel</Button>
            <Button
              className="bg-orange-500 hover:bg-orange-600 text-white"
              disabled={setFnbStatus.isPending}
              onClick={() => {
                setFnbStatus.mutate({ isOpen: false, notice: pauseNotice, resumeInMinutes: pauseMins === "" ? 0 : Number(pauseMins) });
                setPauseOpen(false);
              }}
            >
              <Clock className="h-3.5 w-3.5 mr-1" /> Pause Now
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Day selector ── */}
      <div className="flex items-center gap-2">
        <Label className="text-xs text-muted-foreground whitespace-nowrap">Viewing day:</Label>
        <Input
          type="date"
          value={viewDay}
          onChange={(e) => setViewDay(e.target.value)}
          className="w-40 h-8 text-xs"
          max={today}
        />
        {viewDay !== today && (
          <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => setViewDay(today)}>
            Back to Today
          </Button>
        )}
      </div>

      {/* ── Analytics cards ── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <DollarSign className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Paid Revenue</p>
            </div>
            <p className="text-xl font-bold text-accent">${paidRevenue.toFixed(2)}</p>
            <p className="text-xs text-muted-foreground mt-1">{paidCount} paid orders</p>
            {chargedToTableRevenue > 0 && (
              <p className="text-[11px] text-muted-foreground mt-1.5 pt-1.5 border-t border-border/50">
                ${directRevenue.toFixed(2)} at counter · ${chargedToTableRevenue.toFixed(2)} charged to table
                <span className="block text-amber-400/90">already in Cash Count — don't add again</span>
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <Gift className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Free Given</p>
            </div>
            <p className="text-xl font-bold text-amber-400">{freeCount}</p>
            <p className="text-xs text-muted-foreground mt-1">Cost: ${freeCostValue.toFixed(2)}</p>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <Package className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Stock Cost</p>
            </div>
            <p className="text-xl font-bold text-foreground">${(analytics?.stockCostValue || 0).toFixed(2)}</p>
            <p className="text-xs text-muted-foreground mt-1">on hand</p>
          </CardContent>
        </Card>

        <Card className="border-border/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-1.5 mb-1">
              <TrendingUp className="h-3.5 w-3.5 text-muted-foreground" />
              <p className="text-xs text-muted-foreground">Stock Retail</p>
            </div>
            <p className="text-xl font-bold text-foreground">${(analytics?.stockRetailValue || 0).toFixed(2)}</p>
            <p className="text-xs text-muted-foreground mt-1">{totalOrders} total orders</p>
          </CardContent>
        </Card>
      </div>

      {/* ── Top items breakdown ── */}
      {analytics?.topItems?.length > 0 && (
        <Card className="border-border/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Top Items — {viewDay === today ? "Today" : viewDay}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-4 text-xs text-muted-foreground pb-1 border-b border-border/30">
              <span>Item</span>
              <span className="text-right">Sold (paid)</span>
              <span className="text-right text-amber-400/80">Free</span>
              <span className="text-right">Revenue</span>
            </div>
            {analytics.topItems.map((item: any) => (
              <div key={item._id} className="grid grid-cols-4 items-center text-sm">
                <span className="text-foreground truncate pr-2">{item.name}</span>
                <span className="text-right text-muted-foreground">{item.paidCount ?? item.count}</span>
                <span className="text-right text-amber-400">{item.freeCount ?? 0}</span>
                <span className="text-right text-accent">${item.revenue.toFixed(2)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Live Orders</TabsTrigger>
          <TabsTrigger value="products">Products & Stock</TabsTrigger>
        </TabsList>

        {/* ── LIVE ORDERS ── */}
        <TabsContent value="orders" className="space-y-4 mt-4">
          <div className="flex gap-2 flex-wrap">
            {["all", "pending", "served", "cancelled"].map((f) => (
              <Button
                key={f}
                size="sm"
                variant={orderFilter === f ? "default" : "outline"}
                className={orderFilter === f ? "bg-accent text-accent-foreground" : ""}
                onClick={() => setOrderFilter(f)}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Button>
            ))}
          </div>

          {ordersLoading ? (
            <p className="text-muted-foreground text-sm">Loading orders...</p>
          ) : orders.length === 0 ? (
            <p className="text-muted-foreground text-sm">No orders found.</p>
          ) : (
            <div className="space-y-2">
              {orders.map((order: any) => (
                <Card key={order._id} className="border-border/50">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-semibold text-foreground">{order.productName}</p>
                          {statusBadge(order.status)}
                          {order.bundleId && <Badge variant="outline" className="border-green-600/50 text-green-400 text-[10px]">Food bundle</Badge>}
                        </div>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {order.userId?.name || "Unknown"} · {order.tableName || "No table"}
                        </p>
                        {(order.selectedSauce || order.nachoCheeseAddOn) && (
                          <p className="text-xs text-amber-400 mt-0.5 capitalize">
                            {[order.selectedSauce ? `${order.selectedSauce} sauce` : null, order.nachoCheeseAddOn ? "+ nacho cheese" : null]
                              .filter(Boolean)
                              .join(" ")}
                          </p>
                        )}
                        <div className="flex items-center gap-2 mt-0.5">
                          {paymentBadge(order.paymentMethod, order.totalPrice, order.createdAt, computeGroupAmount(order), order._id)}
                          {order.status !== "cancelled" && (EDITABLE_PAYMENT_METHODS as readonly string[]).includes(order.paymentMethod) && (
                            <button
                              type="button"
                              onClick={() => setEditPaymentOrder({ _id: order._id, productName: order.productName, paymentMethod: order.paymentMethod, totalPrice: order.totalPrice })}
                              className="text-muted-foreground hover:text-foreground"
                              title="Edit payment method"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          )}
                          <span className="text-xs text-muted-foreground">· {fmtDateTimeSG(order.createdAt)}</span>
                        </div>
                      </div>
                      {order.status === "pending" && (
                        <div className="flex gap-2 flex-shrink-0">
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 text-white"
                            onClick={() => serveOrder.mutate(order._id)}
                            disabled={serveOrder.isPending}
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" /> Served
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => { setCancelDialog({ id: order._id, name: order.productName, price: order.totalPrice || 0, paymentMethod: order.paymentMethod, pointsSpent: order.pointsSpent || 0 }); setCancelReason(""); setCancelRefund(false); }}
                          >
                            <XCircle className="h-4 w-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* ── PRODUCTS & STOCK ── */}
        <TabsContent value="products" className="space-y-4 mt-4">
          <div className="flex justify-between items-center gap-2 flex-wrap">
            <div>
              <p className="text-sm text-muted-foreground">{products.length} {hideDeleted ? "products" : "deleted products"}</p>
              {!canManageProducts && (
                <p className="text-xs text-muted-foreground">Adding or editing products needs the F&amp;B permission — ask an admin.</p>
              )}
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={hideDeleted ? "outline" : "secondary"}
                onClick={() => setHideDeleted((v) => !v)}
              >
                {hideDeleted ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
                {hideDeleted ? "Show Deleted" : "Back to Products"}
              </Button>
              {canManageProducts && (
                <Button size="sm" className="bg-accent text-accent-foreground hover:bg-accent/90" onClick={openCreate}>
                  <Plus className="h-4 w-4 mr-1" /> Add Product
                </Button>
              )}
            </div>
          </div>

          <div className="flex gap-2 flex-wrap">
            {CATEGORY_GROUP_TABS.map(({ value: tab, label }) => (
              <Button
                key={tab}
                size="sm"
                variant={categoryGroupFilter === tab ? "default" : "outline"}
                onClick={() => setCategoryGroupFilter(tab)}
                className={categoryGroupFilter === tab ? "bg-accent text-accent-foreground" : ""}
              >
                {label}
              </Button>
            ))}
          </div>

          <div className="space-y-2">
            {products.map((p) => {
              const lowStock = !p.stockFromProductId && p.stock <= p.lowStockThreshold;
              const margin = p.sellingPrice > 0 ? ((p.sellingPrice - p.costPrice) / p.sellingPrice * 100) : 0;
              const deleted = !!(p as any).isDeleted;
              return (
                <Card key={p._id} className={`border-border/50 ${deleted ? "opacity-50" : lowStock ? "border-red-500/30" : ""}`}>
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="h-12 w-12 rounded-md border border-border/50 bg-muted/30 overflow-hidden flex items-center justify-center shrink-0">
                        {p.imageUrl
                          ? <img src={productImageSrc(p)!} alt="" className="h-full w-full object-cover" loading="lazy" />
                          : <ImageIcon className="h-4 w-4 text-muted-foreground/60" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {!deleted && p.isSignature && <Star className="h-4 w-4 text-amber-400 fill-amber-400 shrink-0" />}
                          <p className={`font-semibold ${deleted ? "line-through text-muted-foreground" : "text-foreground"}`}>{p.name}</p>
                          {deleted && <Badge variant="outline" className="text-xs text-destructive border-destructive/40">Deleted</Badge>}
                          {!deleted && <Badge className={`text-xs ${CATEGORY_COLORS[p.category]}`}>{CATEGORY_LABELS[p.category]}</Badge>}
                          {!deleted && !p.isActive && <Badge variant="outline" className="text-muted-foreground text-xs">Inactive</Badge>}
                          {!deleted && p.isRedeemable && <Badge className="bg-amber-500/20 text-amber-400 text-xs"><Gift className="h-2.5 w-2.5 mr-0.5" />Redeemable</Badge>}
                          {!deleted && p.isAlcohol && <Badge className="bg-red-500/20 text-red-400 text-xs">18+ Alcohol</Badge>}
                          {!deleted && p.hasSauceOptions && <Badge variant="outline" className="text-xs">Sauce Options</Badge>}
                        </div>

                        {/* Price + margin row */}
                        <div className="flex items-center gap-4 mt-1.5 text-xs">
                          <span className="text-muted-foreground">Cost <span className="text-foreground font-medium">${p.costPrice.toFixed(2)}</span></span>
                          <span className="text-muted-foreground">Sell <span className="text-accent font-medium">${p.sellingPrice.toFixed(2)}</span></span>
                          {p.happyHourPrice != null && <span className="text-muted-foreground">Happy hour <span className={`font-medium ${p.happyHourActive ? "text-amber-400" : "text-foreground"}`}>${Number(p.happyHourPrice).toFixed(2)}</span>{p.happyHourActive ? " (now)" : ""}</span>}
                          <span className="text-muted-foreground">Margin <span className={`font-medium ${margin >= 40 ? "text-green-400" : margin >= 20 ? "text-yellow-400" : "text-red-400"}`}>{margin.toFixed(0)}%</span></span>
                        </div>

                        {/* Stock row */}
                        <div className="flex items-center gap-3 mt-1 text-xs">
                          {p.stockFromProductId ? (
                            <span className="text-muted-foreground">
                              Uses stock of <span className="text-foreground font-medium">{p.stockFromName || "another product"}</span>
                              {" "}— {p.piecesPerUnit} per sale · {p.stock} left = <span className={Math.floor(p.stock / Math.max(1, p.piecesPerUnit)) === 0 ? "text-red-400 font-medium" : "text-foreground font-medium"}>{Math.floor(p.stock / Math.max(1, p.piecesPerUnit))} sale{Math.floor(p.stock / Math.max(1, p.piecesPerUnit)) === 1 ? "" : "s"}</span>
                            </span>
                          ) : (<>
                          <span className={`flex items-center gap-1 font-medium ${lowStock ? "text-red-400" : "text-foreground"}`}>
                            {lowStock && <AlertTriangle className="h-3 w-3" />}
                            Stock: {p.stock}
                          </span>
                          <span className="text-muted-foreground">Alert at ≤{p.lowStockThreshold}</span>
                          <span className="text-muted-foreground">On-hand value: <span className="text-foreground">${((p.stock / Math.max(1, p.piecesPerUnit || 1)) * p.costPrice).toFixed(2)}</span></span>
                          {p.piecesPerUnit > 1 && (
                            <span className="text-muted-foreground">−{p.piecesPerUnit} pcs/sale</span>
                          )}
                          </>)}
                        </div>
                      </div>

                      {deleted && isMaster && (
                        <div className="flex gap-1.5 flex-shrink-0">
                          <Button size="sm" variant="outline" className="border-green-500/50 text-green-400 hover:bg-green-500/10" onClick={() => restore.mutate({ type: "fnb-product", id: p._id })} disabled={restore.isPending}>
                            <RotateCcw className="h-3.5 w-3.5 mr-1" /> Restore
                          </Button>
                          <Button size="sm" variant="outline" className="border-destructive/50 text-destructive hover:bg-destructive/10" onClick={() => setHardDeleteTarget({ type: "fnb-product", id: p._id })} disabled={hardDelete.isPending}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                      {!deleted && (
                        <div className="flex gap-1.5 flex-shrink-0 flex-wrap justify-end">
                          <Button size="sm" variant="outline" title="Stock history" onClick={() => openLogs(p)}>
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          {!p.stockFromProductId && (<>
                          <Button size="sm" variant="outline" title="Restock" onClick={() => openRestock(p)}>
                            <RotateCcw className="h-3.5 w-3.5" />
                          </Button>
                          <Button size="sm" variant="outline" title="Adjust stock" onClick={() => openAdjust(p)}>
                            <BarChart3 className="h-3.5 w-3.5" />
                          </Button>
                          </>)}
                          {canManageProducts && (
                            <>
                              <Button size="sm" variant="outline" title="Edit" onClick={() => openEdit(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              {canDeleteProducts && (
                                <Button size="sm" variant="outline" title="Delete" onClick={() => setDeleteProductTarget(p)}>
                                  <XCircle className="h-3.5 w-3.5 text-destructive" />
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
            {products.length === 0 && (
              <p className="text-muted-foreground text-sm text-center py-8">No products yet. Add your first item.</p>
            )}
          </div>
        </TabsContent>
      </Tabs>

      {/* ── Delete product dialog ── */}
      <Dialog open={!!deleteProductTarget} onOpenChange={(o) => !o && setDeleteProductTarget(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Delete Product</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground py-2">
            Delete <span className="font-medium text-foreground">{deleteProductTarget?.name}</span>? It will be hidden from the menu immediately. This cannot be undone.
          </p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteProductTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={deleteProduct.isPending}
              onClick={async () => {
                if (!deleteProductTarget?._id) return;
                await deleteProduct.mutateAsync(deleteProductTarget._id);
                setDeleteProductTarget(null);
              }}
            >
              {deleteProduct.isPending ? <RotateCcw className="h-4 w-4 animate-spin mr-2" /> : null}
              Delete Product
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Cancel dialog ── */}
      <Dialog open={!!cancelDialog} onOpenChange={() => setCancelDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Cancel Order</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">Cancel <span className="text-foreground font-medium">{cancelDialog?.name}</span>? Stock will be restored.</p>
            <div className="space-y-1.5">
              <Label className="text-xs">Reason <span className="text-red-400">*</span></Label>
              <Input placeholder="e.g. Out of stock" value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} />
            </div>
            {/* A Table order hasn't been paid yet — cancelling takes it off the table's bill, so there is nothing to refund. */}
            {cancelDialog?.paymentMethod === "charge_to_table" && (
              <p className="rounded-lg border border-border/50 p-3 text-xs text-muted-foreground">
                This order is on the table's bill and hasn't been paid yet. Cancelling takes it off the bill — there's nothing to refund.
              </p>
            )}
            {cancelDialog && cancelDialog.paymentMethod !== "charge_to_table" && (cancelDialog.price > 0 || (cancelDialog.paymentMethod === "free_reward" && cancelDialog.pointsSpent > 0)) && (
              <div className="flex items-center justify-between rounded-lg border border-border/50 p-3">
                <div>
                  <p className="text-sm font-medium">
                    {cancelDialog.paymentMethod === "wallet" ? "Refund to wallet"
                      : cancelDialog.paymentMethod === "free_reward" ? "Refund points"
                      : "Mark as refunded"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {cancelDialog.paymentMethod === "wallet"
                      ? `$${cancelDialog.price.toFixed(2)} credited back to customer's wallet`
                      : cancelDialog.paymentMethod === "free_reward"
                      ? `${cancelDialog.pointsSpent} points credited back to the customer — they paid points for this, not cash`
                      : `$${cancelDialog.price.toFixed(2)} paid in ${cancelDialog.paymentMethod === "paynow" ? "PayNow" : "cash"} — hand it back to the customer, this just corrects the accounting`}
                  </p>
                </div>
                <Switch checked={cancelRefund} onCheckedChange={setCancelRefund} />
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelDialog(null)}>Back</Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelOrder.isPending || !cancelReason.trim()}>
              {cancelOrder.isPending ? "Cancelling..." : "Cancel Order"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Create/Edit product dialog ── */}
      <Dialog open={productDialog === "create" || productDialog === "edit"} onOpenChange={() => setProductDialog(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{productDialog === "create" ? "Add Product" : "Edit Product"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Coca Cola" />
            </div>
            <ProductPhotoField
              currentSrc={productDialog === "edit" && selectedProduct ? productImageSrc(selectedProduct) : null}
              file={photoFile}
              removed={photoRemoved}
              onPick={(f) => { setPhotoFile(f); setPhotoRemoved(false); }}
              onRemove={() => { setPhotoFile(null); setPhotoRemoved(true); }}
            />
            <div className="space-y-1.5">
              <Label className="text-xs">Category</Label>
              <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v as any })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="soft_drinks">Soft Drinks</SelectItem>
                  <SelectItem value="beer">Alcohol</SelectItem>
                  <SelectItem value="finger_food">Finger Food</SelectItem>
                  <SelectItem value="snacks">Snacks</SelectItem>
                  <SelectItem value="others">Others</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Cost Price ($)</Label>
                <Input type="number" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Selling Price ($)</Label>
                <Input type="number" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Happy Hour Price ($, optional)</Label>
              <Input type="number" value={form.happyHourPrice} placeholder="Leave blank for no happy-hour price" onChange={(e) => setForm({ ...form, happyHourPrice: e.target.value })} />
              <p className="text-xs text-muted-foreground">Charged instead of the selling price during the daily happy hour.</p>
            </div>
            {/* Live margin preview */}
            {form.costPrice && form.sellingPrice && Number(form.sellingPrice) > 0 && (
              <p className="text-xs text-muted-foreground">
                Gross margin:{" "}
                <span className="text-accent font-medium">
                  {(((Number(form.sellingPrice) - Number(form.costPrice)) / Number(form.sellingPrice)) * 100).toFixed(1)}%
                </span>
                {" "}· Profit per unit:{" "}
                <span className="text-accent font-medium">
                  ${(Number(form.sellingPrice) - Number(form.costPrice)).toFixed(2)}
                </span>
              </p>
            )}
            <div className="grid grid-cols-2 gap-3">
              {/* Opening stock is set once, when the product is created; after that stock only moves via Restock / Adjust Stock. */}
              {productDialog === "create" && !form.stockFromProductId && (
                <div className="space-y-1.5">
                  <Label className="text-xs">Opening Stock</Label>
                  <Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} />
                </div>
              )}
              <div className={productDialog === "create" && !form.stockFromProductId ? "space-y-1.5" : "col-span-2 space-y-1.5"}>
                <Label className="text-xs">Low Stock Alert At</Label>
                <Input type="number" value={form.lowStockThreshold} onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })} />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Takes Stock From</Label>
              <Select value={form.stockFromProductId || "own"} onValueChange={(v) => setForm({ ...form, stockFromProductId: v === "own" ? "" : v })}>
                <SelectTrigger className="h-9"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="own">Its own stock</SelectItem>
                  {allProducts
                    .filter((o) => !(o as { isDeleted?: boolean }).isDeleted && !o.stockFromProductId && o._id !== selectedProduct?._id)
                    .map((o) => <SelectItem key={o._id} value={o._id}>{o.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                For bundles: a "Tiger bucket of 5" takes its stock from "Tiger (single bottle)", so every sale comes off one count. Restock the single item only.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{form.stockFromProductId ? "Taken Per Sale" : "Pieces Per Unit Sold"}</Label>
              <Input type="number" min={1} value={form.piecesPerUnit} onChange={(e) => setForm({ ...form, piecesPerUnit: e.target.value })} />
              <p className="text-xs text-muted-foreground">
                {form.stockFromProductId ? "How many of that item one sale uses — 3 for a bucket of 3, 5 for a bucket of 5." : "How many stock pieces one sale deducts — e.g. a \"Beer Bucket\" sold as 1 unit but tracked as 5 bottles in stock."}
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Sort Order</Label>
              <Input type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Free drink redeemable</Label>
                <p className="text-xs text-muted-foreground">Regular membership's daily free drink (Staff membership gets any drink)</p>
              </div>
              <Switch checked={form.isRedeemable} onCheckedChange={(v) => setForm({ ...form, isRedeemable: v })} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Age-restricted (alcohol)</Label>
                <p className="text-xs text-muted-foreground">Requires buyer to be 18+</p>
              </div>
              <Switch checked={form.isAlcohol} onCheckedChange={(v) => setForm({ ...form, isAlcohol: v })} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Signature item ⭐</Label>
                <p className="text-xs text-muted-foreground">Starred as a house specialty on the menu</p>
              </div>
              <Switch checked={form.isSignature} onCheckedChange={(v) => setForm({ ...form, isSignature: v })} />
            </div>
            <div className="flex items-center justify-between">
              <div>
                <Label className="text-sm">Sauce options</Label>
                <p className="text-xs text-muted-foreground">Chilli or ketchup (free) at order time</p>
              </div>
              <Switch checked={form.hasSauceOptions} onCheckedChange={(v) => setForm({ ...form, hasSauceOptions: v })} />
            </div>
            <div className="flex items-center justify-between">
              <Label className="text-sm">Active (show on menu)</Label>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm({ ...form, isActive: v })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProductDialog(null)}>Cancel</Button>
            <Button
              className="bg-accent text-accent-foreground hover:bg-accent/90"
              onClick={handleSaveProduct}
              disabled={createProduct.isPending || updateProduct.isPending}
            >
              {productDialog === "create" ? "Create" : "Save"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Restock dialog ── */}
      <Dialog open={productDialog === "restock"} onOpenChange={() => setProductDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Restock — {selectedProduct?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-lg bg-muted/30 p-3 text-sm">
              Current stock: <span className="font-bold text-foreground">{selectedProduct?.stock}</span>
              {selectedProduct && Number(restockQty) > 0 && (
                <span className="text-muted-foreground"> → <span className="text-green-400 font-bold">{selectedProduct.stock + Number(restockQty)}</span></span>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Quantity to add</Label>
              <Input type="number" min="1" value={restockQty} onChange={(e) => setRestockQty(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProductDialog(null)}>Cancel</Button>
            <Button
              className="bg-accent text-accent-foreground hover:bg-accent/90"
              onClick={handleRestock}
              disabled={restockProduct.isPending}
            >
              {restockProduct.isPending ? "Restocking..." : "Add Stock"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Manual adjust dialog ── */}
      <Dialog open={productDialog === "adjust"} onOpenChange={() => setProductDialog(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Adjust Stock — {selectedProduct?.name}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="rounded-lg bg-muted/30 p-3 text-sm">
              Current stock: <span className="font-bold text-foreground">{selectedProduct?.stock}</span>
              {selectedProduct && adjustQty !== "" && adjustQty !== "0" && (
                <span className="text-muted-foreground"> → <span className={`font-bold ${Number(adjustQty) < 0 ? "text-red-400" : "text-green-400"}`}>{Math.max(0, selectedProduct.stock + Number(adjustQty))}</span></span>
              )}
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Quantity (use negative to remove, e.g. -2 for wastage)</Label>
              <Input
                type="number"
                value={adjustQty}
                onChange={(e) => setAdjustQty(e.target.value)}
                placeholder="e.g. -2 for wastage, 5 for found items"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Note (required)</Label>
              <Input value={adjustNote} onChange={(e) => setAdjustNote(e.target.value)} placeholder="e.g. Damaged, stock count correction..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProductDialog(null)}>Cancel</Button>
            <Button
              className="bg-accent text-accent-foreground hover:bg-accent/90"
              onClick={handleAdjust}
              disabled={adjustStock.isPending || adjustQty === "" || adjustQty === "0" || !adjustNote.trim()}
            >
              {adjustStock.isPending ? "Saving..." : "Save Adjustment"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Stock log dialog ── */}
      <Dialog open={productDialog === "logs"} onOpenChange={() => setProductDialog(null)}>
        <DialogContent className="max-h-[80vh] overflow-y-auto max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-4 w-4" /> Stock History — {selectedProduct?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {stockLogs.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-4">No stock movements recorded.</p>
            ) : stockLogs.map((log: any) => {
              const meta = LOG_TYPE_STYLES[log.type] ?? { label: log.type, color: "text-muted-foreground", icon: BarChart3 };
              const Icon = meta.icon;
              const isIn = log.quantity > 0;
              return (
                <div key={log._id} className="flex items-start gap-3 p-3 rounded-lg bg-muted/20 border border-border/30">
                  <Icon className={`h-4 w-4 mt-0.5 flex-shrink-0 ${meta.color}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-medium ${meta.color}`}>{meta.label}</span>
                      <span className={`text-sm font-bold ${isIn ? "text-green-400" : "text-red-400"}`}>
                        {isIn ? "+" : ""}{log.quantity}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{log.description}</p>
                    <div className="flex items-center justify-between mt-1">
                      <span className="text-xs text-muted-foreground">
                        After: <span className="text-foreground font-medium">{log.stockAfter}</span>
                      </span>
                      <span className="text-xs text-muted-foreground">{fmtDateTimeSG(log.createdAt)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setProductDialog(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <PinDialog
        open={!!hardDeleteTarget}
        onOpenChange={(v) => { if (!v) setHardDeleteTarget(null); }}
        title="Permanently Delete"
        description="This will irreversibly remove the record from the database. Enter your master PIN to confirm."
        confirmLabel="Delete Forever"
        loading={hardDelete.isPending}
        onConfirm={(pin) => {
          if (!hardDeleteTarget) return;
          hardDelete.mutate({ ...hardDeleteTarget, pin }, {
            onSuccess: () => setHardDeleteTarget(null),
          });
        }}
      />
    </div>
  );
}
