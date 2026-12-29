import { useState, useEffect, useRef, useMemo } from "react";
import TablesTab from "@/components/admin/TablesTab";
import { useToast } from "@/hooks/use-toast";
import AdminBookingDetailDialog from "@/components/admin/AdminBookingDetailDialog";
import CustomerRewardsSection from "@/components/admin/CustomerRewardsSection";
import RewardsTab from "@/components/admin/RewardsTab";
import { useDeviceState, useDeviceControl } from "@/hooks/useDeviceControl";
import { fmtDateSG, fmtTimeSG, fmtDateTimeSG, sgSlotToUTC, getSGDateStr } from "@/lib/sgTime";

import { useAuth } from "@/contexts/AuthContext";

import { Navigate, Link } from "react-router-dom";
import {
  useAdminStats,
  useAdminBookings,
  useDeleteBooking,
  useUpdateBookingStatus,
  useAdminTables,
  useAdminTimerSessions,
  useAdminPricingRules,
  useAdminPromoCodes,
  useAdminCustomers,
  useAdminCreateCustomer,
  useChangeInvoicePaymentMethod,
  useUpdateCustomerWallet,
  useUpdateCustomerProfile,
  useUpdateCustomerEmail,
  useDeleteCustomer,
  useCustomerBookings,
  useCustomerWalletHistory,
  
  useTableMaintenance,
  useScheduleMaintenance,
  useDeleteMaintenance,
  useRestoreRecord,
  useHardDelete,
} from "@/hooks/useAdmin";
import { PinDialog } from "@/components/admin/PinDialog";
import LogsTab from "@/components/admin/LogsTab";
import TournamentsTab from "@/components/admin/TournamentsTab";
import AnnouncementsTab from "@/components/admin/AnnouncementsTab";
import IncentivesTab from "@/components/admin/IncentivesTab";
import RosterTab from "@/components/admin/RosterTab";
import { useShiftStatus } from "@/hooks/useShift";
import StaffTab from "@/components/admin/StaffTab";
import { CashCountTab } from "@/components/admin/CashCountTab";
import MembershipTab from "@/components/admin/MembershipTab";
import LockersTab from "@/components/admin/LockersTab";
import { FnbTab } from "@/components/admin/FnbTab";
import { VendingTab } from "@/components/admin/VendingTab";
import { useVendingStatus } from "@/hooks/useVending";
import { useAdminFnbOrders } from "@/hooks/useFnb";
import { useAdminPublicHolidays } from "@/hooks/usePricing";
import { useAdminCampaigns } from "@/hooks/useCampaign";
import { OperatingHoursSection } from "@/components/admin/OperatingHoursSection";
import { useAdminTransactions } from "@/hooks/useAdminLogs";
import { useAdminGmailPayments, useAdminGmailPaymentLinks, useAdminPaynowOverrides } from "@/hooks/useAdmin";
import { linkText, suggestionText, isLinked, canOpen, automaticMatches, LINK_KIND_LABEL, type PaynowLink } from "@/lib/paynowLinks";
import { PayNowVerifyIcon, findMatchingGmailPayment, findMixedBillMatch } from "@/components/admin/PayNowVerifyIcon";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { LogOut, ArrowLeft, DollarSign, Calendar, CalendarDays, BarChart3, Trash2, Search, Users, Timer, Play, Square, Wrench, FileText, ScrollText, Pencil, X, Check, MoreHorizontal, Clock, TrendingUp, Power, PowerOff, RotateCcw, Loader2, Wifi, WifiOff, Download, Copy, XCircle, Eye, EyeOff, AlertTriangle, Key, RefreshCw, Mail, UserPlus, Plus } from "lucide-react";
import ReasonDialog from "@/components/admin/ReasonDialog";
import { ChargeWalletDialog } from "@/components/admin/ChargeWalletDialog";
import { Checkbox } from "@/components/ui/checkbox";
import DeletedBanner, { getDeletedInfo, isDeleted as isRecordDeleted } from "@/components/admin/DeletedBanner";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders, apiFetch } from "@/lib/api";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import { getTableLabel } from "@/lib/tableLabel";
import { topUpCanBeCredited, topUpLateCreditDeadline, TOPUP_EXPIRED_BADGE_CLASS } from "@/lib/topUpStatus";
import { useActiveWalkinSessions, useForceStopWalkin, useStoppedWalkinSessions } from "@/hooks/useWalkin";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ShiftClockWidget } from "@/components/admin/ShiftClockWidget";
import { InboxBell } from "@/components/InboxBell";
import { AdminNav, type AdminSection, type AdminPage } from "@/components/admin/AdminNav";
import { TodayPanel } from "@/components/admin/TodayPanel";
import { MoveBookingDialog } from "@/components/admin/MoveBookingDialog";
import { ArrowRightLeft } from "lucide-react";
import { LayoutDashboard, LayoutGrid, Coffee, Wallet, Crown, UserCog, Megaphone, Settings, Trophy, CalendarClock } from "lucide-react";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const Admin = () => {
  const { user, loading, signOut } = useAuth();
  // null until the user picks something — then the home screen depends on
  // the role (see homeTab below).
  const [tabChoice, setTab] = useState<string | null>(null);
  const [pendingCustomerEmail, setPendingCustomerEmail] = useState<string | null>(null);
  const { data: pendingFnbOrders = [] } = useAdminFnbOrders("pending");
  const { data: pendingTopUps = [] } = useAdminTopUps("pending", !!user?.isAdmin);
  // Staff: outside a rostered shift (±2h) the server refuses changes; say so up top.
  const { data: shiftStatus } = useShiftStatus(user?.role === "staff");
  // Vending orders the machine never confirmed, shown as a badge on the tab
  // (hooks run before the early returns below, so this can't use `can` yet)
  const { data: vendingStatus } = useVendingStatus(user?.role === "admin" || (user?.staffPermissions ?? []).includes("vending"));

  if (loading) return <div className="flex min-h-screen items-center justify-center text-muted-foreground">Loading...</div>;
  if (!user) return <Navigate to="/auth" replace />;
  if (!user.isAdmin) return <Navigate to="/booking" replace />;

  const isAdmin = user.role === "admin";
  const isStaff = user.role === "staff";
  const isMaster = isAdmin && user.isMaster;
  const perms = new Set<string>(user.staffPermissions ?? []);
  const can = (key: string) => isAdmin || perms.has(key);

  const goToCustomer = (info: { email: string }) => {
    if (!info.email) return;
    setPendingCustomerEmail(info.email);
    setTab("customers");
  };

  const fnbPending = pendingFnbOrders.length;
  const topupPending = Array.isArray(pendingTopUps) ? pendingTopUps.length : 0;

  // Sections, each holding one or more pages (the page values match the
  // <TabsContent> blocks below). Pages the account can't use are left out,
  // and a section with no pages left disappears.
  const page = (show: boolean, value: string, label: string, badge?: number): AdminPage | false => show && { value, label, badge };
  const sections: AdminSection[] = ([
    { key: "today", label: "Today", icon: LayoutDashboard, pages: [page(can("overview"), "overview", "Today")] },
    { key: "tables", label: "Tables", icon: LayoutGrid, pages: [page(can("tables"), "tables", "Tables")] },
    { key: "fnb", label: "F&B", icon: Coffee, pages: [page(can("fnb"), "fnb", "F&B", fnbPending), page(can("vending"), "vending", "Vending", vendingStatus?.openOrders?.needs_review || 0)] },
    { key: "payments", label: "Payments", icon: Wallet, pages: [page(can("topups"), "topups", "Top Ups", topupPending), page(can("cashcount"), "cashcount", "Cash Count")] },
    { key: "bookings", label: "Bookings", icon: CalendarDays, pages: [page(can("bookings"), "bookings", "Bookings"), page(can("invoices"), "invoices", "Invoices")] },
    { key: "customers", label: "Customers", icon: Users, pages: [page(can("customers"), "customers", "Customers")] },
    { key: "members", label: "Members", icon: Crown, pages: [page(can("membership"), "membership", "Membership"), page(can("lockers"), "lockers", "Lockers"), page(can("rewards"), "rewards", "Rewards")] },
    { key: "tournaments", label: "Tournaments", icon: Trophy, pages: [page(can("tournaments"), "tournaments", "Tournaments")] },
    { key: "marketing", label: "Marketing", icon: Megaphone, pages: [page(can("promos"), "promos", "Promos"), page(isAdmin, "campaigns", "Campaigns"), page(isAdmin, "announcements", "Announcements")] },
    { key: "settings", label: "Settings", icon: Settings, pages: [page(can("pricing"), "pricing", "Pricing")] },
    { key: "team", label: "Team", icon: UserCog, pages: [page(isMaster, "staff", "Staff"), page(true, "incentives", "Incentives"), page(can("logs"), "logs", "Logs")] },
    { key: "roster", label: "Roster", icon: CalendarClock, pages: [page(can("roster"), "roster", "Roster")] },
  ] as { key: string; label: string; icon: AdminSection["icon"]; pages: (AdminPage | false)[] }[])
    .map((s) => ({ ...s, pages: s.pages.filter(Boolean) as AdminPage[] }))
    .filter((s) => s.pages.length > 0);

  // Home screen: staff start on Tables (where they spend the day), admins
  // on Today. Falls back to whatever the account can open.
  const allPages = sections.flatMap((s) => s.pages.map((p) => p.value));
  const homeTab = isStaff && allPages.includes("tables") ? "tables" : allPages.includes("overview") ? "overview" : allPages[0];
  const tab = tabChoice && allPages.includes(tabChoice) ? tabChoice : homeTab;

  return (
    <div className="min-h-screen bg-background">
      <header className="md:border-b border-border px-3 sm:px-6 pt-2 md:py-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-3 min-w-0">
            <Link to="/booking">
              <Button variant="ghost" size="sm" className="px-2 sm:px-3" aria-label="Back">
                <ArrowLeft className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">Back</span>
              </Button>
            </Link>
            <h1 className="text-base sm:text-xl font-semibold text-foreground tracking-tight truncate">
              {isMaster ? "Master Dashboard" : isStaff ? "Staff Dashboard" : "Admin Dashboard"}
            </h1>
          </div>
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {(isAdmin || isStaff) && <div className="hidden md:block"><ShiftClockWidget /></div>}
            <InboxBell />
            <Button variant="ghost" size="sm" className="px-2 sm:px-3" onClick={signOut} aria-label="Sign out">
              <LogOut className="h-4 w-4 sm:mr-2" /><span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
        </div>
        {/* Phones: shift controls get their own row instead of squeezing the header. */}
        {(isAdmin || isStaff) && <div className="md:hidden mt-2"><ShiftClockWidget /></div>}
      </header>
      {isStaff && shiftStatus && shiftStatus.canAct === false && (
        <div className="mx-auto max-w-6xl px-3 sm:px-6 mt-3">
          <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm text-amber-700 dark:text-amber-300">
            View only: you're outside your rostered shift. Changes are allowed from 2 hours before your shift starts until 2 hours after it ends. Ask an admin if you need to be added to the roster.
          </div>
        </div>
      )}

      <main className="admin-main mx-auto max-w-6xl px-3 pb-6 sm:p-6">
        <AutoLabelTables />
        <Tabs value={tab} onValueChange={setTab} className="space-y-4 sm:space-y-6">
          <AdminNav sections={sections} tab={tab} onChange={setTab} />

          {can("overview") && (
            <TabsContent value="overview" className="space-y-4 sm:space-y-6">
              <TodayPanel can={can} fnbPending={fnbPending} topupPending={topupPending} onGo={(p) => { setTab(p); window.scrollTo({ top: 0 }); }} />
              <OverviewTab />
            </TabsContent>
          )}
          {can("tables") && <TabsContent value="tables"><TablesTab /></TabsContent>}
          {can("fnb") && <TabsContent value="fnb"><FnbTab /></TabsContent>}
          {can("vending") && <TabsContent value="vending"><VendingTab /></TabsContent>}
          {can("topups") && <TabsContent value="topups"><TopUpsTab /></TabsContent>}
          {can("customers") && (
            <TabsContent value="customers">
              <CustomersTab
                pendingEmail={pendingCustomerEmail}
                onPendingHandled={() => setPendingCustomerEmail(null)}
              />
            </TabsContent>
          )}
          {can("invoices") && <TabsContent value="invoices"><InvoicesTab /></TabsContent>}
          {can("bookings") && <TabsContent value="bookings"><BookingsTab /></TabsContent>}
          {can("membership") && <TabsContent value="membership"><MembershipTab /></TabsContent>}
          {can("rewards") && <TabsContent value="rewards"><RewardsTab onCustomerClick={goToCustomer} /></TabsContent>}
          {can("pricing") && <TabsContent value="pricing"><PricingTab /></TabsContent>}
          {can("promos") && <TabsContent value="promos"><PromosTab /></TabsContent>}
          {isAdmin && <TabsContent value="campaigns"><CampaignsTab /></TabsContent>}
          {can("lockers") && <TabsContent value="lockers"><LockersTab /></TabsContent>}
          {can("tournaments") && <TabsContent value="tournaments"><TournamentsTab /></TabsContent>}
          {can("cashcount") && <TabsContent value="cashcount"><CashCountTab /></TabsContent>}
          {/* Every admin and staff account can see everyone's incentives. */}
          <TabsContent value="incentives"><IncentivesTab /></TabsContent>
          {can("roster") && <TabsContent value="roster"><RosterTab /></TabsContent>}
          {isMaster && <TabsContent value="staff"><StaffTab /></TabsContent>}
          {isAdmin && <TabsContent value="announcements"><AnnouncementsTab /></TabsContent>}
          {can("logs") && <TabsContent value="logs"><LogsTab /></TabsContent>}
        </Tabs>
      </main>
    </div>
  );
};

// On phones, admin tables are shown as cards (see .admin-main rules in
// index.css). Each value is labelled with its column heading — this copies
// the <th> text onto every <td> as data-label, and keeps doing so as rows
// change, so no table needs to be edited by hand.
function AutoLabelTables() {
  useEffect(() => {
    const root = document.querySelector(".admin-main");
    if (!root) return;
    const label = () => {
      root.querySelectorAll("table").forEach((table) => {
        const headRow = table.querySelector("thead tr");
        if (!headRow) return;
        const labels: string[] = [];
        headRow.querySelectorAll("th").forEach((th) => {
          const span = Number(th.getAttribute("colspan")) || 1;
          // Drop sort arrows (↕ ▲ ▼ etc.) from sortable headings.
          const text = (th.textContent || "").replace(/[↕↑↓⇅▲▼△▽⬍]/g, "").trim();
          for (let i = 0; i < span; i++) labels.push(text);
        });
        table.querySelectorAll("tbody tr").forEach((tr) => {
          let col = 0;
          Array.from(tr.children).forEach((td) => {
            const span = Number(td.getAttribute("colspan")) || 1;
            const text = span === 1 ? labels[col] ?? "" : "";
            if (td.getAttribute("data-label") !== text) td.setAttribute("data-label", text);
            col += span;
          });
        });
      });
    };
    label();
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => { queued = false; label(); });
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);
  return null;
}

type PeriodKey = "today" | "yesterday" | "this_week" | "this_month" | "last_month" | "this_year" | "all_time" | "custom";

const SALES_DAY_6AM_FROM = Date.parse("2026-11-24T06:00:00+08:00");

function getPeriodRange(period: PeriodKey): { from: string; to: string } {
  const toISO = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  // From 24 Nov 2026 a sales day runs 06:00 → 05:59 (server: businessDayBounds),
  // so until 6am "Today" is still last night.
  const now = Date.now() >= SALES_DAY_6AM_FROM ? new Date(Date.now() - 6 * 60 * 60 * 1000) : new Date();
  if (period === "today") {
    return { from: toISO(now), to: toISO(now) };
  }
  if (period === "yesterday") {
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return { from: toISO(y), to: toISO(y) };
  }
  if (period === "this_week") {
    // Week starts Monday
    const day = now.getDay(); // 0=Sun..6=Sat
    const diffToMonday = (day + 6) % 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
    const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6);
    return { from: toISO(monday), to: toISO(sunday) };
  }
  if (period === "this_month") {
    return { from: toISO(new Date(now.getFullYear(), now.getMonth(), 1)), to: toISO(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
  }
  if (period === "last_month") {
    return { from: toISO(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: toISO(new Date(now.getFullYear(), now.getMonth(), 0)) };
  }
  if (period === "this_year") {
    return { from: toISO(new Date(now.getFullYear(), 0, 1)), to: toISO(new Date(now.getFullYear(), 11, 31)) };
  }
  return { from: "2000-01-01", to: toISO(now) };
}

function OverviewTab() {
  const { toast } = useToast();
  const { user: me } = useAuth();
  // Staff see yesterday and today only (the server clamps the stats the same way); the sales report is the master's.
  const staffView = me?.role === "staff";
  const masterView = me?.role === "admin" && !!me?.isMaster;
  // Staff get the overview only around a rostered shift (the server refuses it otherwise).
  const { data: myShift } = useShiftStatus(staffView);
  const staffLocked = staffView && !!myShift && myShift.canAct === false;
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const presetRange = getPeriodRange(period === "custom" ? "today" : period);
  const { from, to } = period === "custom"
    ? { from: customFrom || presetRange.from, to: customTo || presetRange.to }
    : presetRange;

  const { data: stats } = useAdminStats(from, to) as { data: any };
  const { data: bookings } = useAdminBookings() as { data: any };
  // The full transaction list is only a fallback for older stats responses
  // without the top-up totals — the stats endpoint returns them, so it isn't
  // downloaded (it's every transaction ever, re-fetched every 10 s).
  const statsLackTopups = !!stats && typeof stats.walletTopups !== "number";
  const { data: transactions } = useAdminTransactions(statsLackTopups) as { data: any };
  const { data: tablesList } = useAdminTables();

  const [reportFrom, setReportFrom] = useState(from);
  const [reportTo, setReportTo] = useState(to);
  useEffect(() => { setReportFrom(from); setReportTo(to); }, [from, to]);
  const [generating, setGenerating] = useState(false);

  const inRange = (raw: any): boolean => {
    if (!raw) return false;
    const d = new Date(raw);
    if (isNaN(d.getTime())) return false;
    const startD = new Date(`${from}T00:00:00+08:00`);
    const endD = new Date(`${to}T23:59:59+08:00`);
    return d >= startD && d <= endD;
  };

  // Average booking value — booking amounts only (from the server, not all revenue).
  const avgBookingValue = Number(stats?.avgBookingValue ?? 0);
  // Cards show "…" until the figures for the selected period arrive (not $0.00 / 0).
  const money = (v: unknown) => (v === undefined || v === null || v === false ? "…" : `$${Number(v).toFixed(2)}`);
  const count = (v: unknown) => (v === undefined || v === null ? "…" : String(v));

  // Most booked table (client-side from bookings in range)
  const mostBookedTable = (() => {
    // If backend returns a raw ObjectId/string, resolve it through tablesList
    // The server works this out from the same bookings as Total Bookings (paid,
    // not cancelled) — use its answer, including "none", whenever it's given.
    if (stats && "mostBookedTable" in stats) {
      const raw = stats.mostBookedTable;
      if (!raw) return "—";
      // If it already looks like a friendly label, keep it
      const label = typeof raw === "string" && /^Table\s/i.test(raw) ? raw : getTableLabel(raw, tablesList as any);
      return stats.mostBookedTableCount ? `${label} (${stats.mostBookedTableCount})` : label;
    }
    const counts: Record<string, number> = {};
    for (const b of bookings || []) {
      const created = b.createdAt || b.created_at || b.startTime || b.start_time;
      if (!inRange(created)) continue;
      const name = getTableLabel(b.tableId, tablesList as any, b);
      counts[name] = (counts[name] || 0) + 1;
    }
    let best: { name: string; count: number } | null = null;
    for (const [name, count] of Object.entries(counts)) {
      if (!best || count > best.count) best = { name, count };
    }
    return best ? `${best.name} (${best.count})` : "—";
  })();

  // Cash & PayNow top-ups this period (excludes reward-code credits — not real money in)
  const walletTopups = (() => {
    if (typeof stats?.walletTopups === "number") return stats.walletTopups;
    const txs = Array.isArray(transactions) ? transactions : (transactions?.transactions ?? []);
    let total = 0;
    for (const t of txs) {
      const type = String(t.type || "").toLowerCase();
      if (type !== "topup" && type !== "top_up" && type !== "wallet_topup") continue;
      const method = String(t.method || "").toLowerCase();
      if (method && method !== "cash" && method !== "paynow") continue;
      const date = t.createdAt || t.created_at;
      if (!inRange(date)) continue;
      const status = String(t.status || "").toLowerCase();
      if (status && status !== "approved" && status !== "completed" && status !== "success") continue;
      total += Number(t.amount || 0);
    }
    return total;
  })();

  // PayNow vs Cash top-up breakdown this period
  const topupsByMethod = (method: "paynow" | "cash") => {
    const statsKey = method === "paynow" ? "paynowTopups" : "cashTopups";
    if (typeof (stats as any)?.[statsKey] === "number") return (stats as any)[statsKey];
    const txs = Array.isArray(transactions) ? transactions : (transactions?.transactions ?? []);
    let total = 0;
    for (const t of txs) {
      const type = String(t.type || "").toLowerCase();
      if (type !== "topup" && type !== "top_up" && type !== "wallet_topup") continue;
      if (String(t.method || "").toLowerCase() !== method) continue;
      const date = t.createdAt || t.created_at;
      if (!inRange(date)) continue;
      const status = String(t.status || "").toLowerCase();
      if (status && status !== "approved" && status !== "completed" && status !== "success") continue;
      total += Number(t.amount || 0);
    }
    return total;
  };
  const paynowTopups = topupsByMethod("paynow");
  const cashTopups = topupsByMethod("cash");

  const handleDownload = async () => {
    setGenerating(true);
    try {
      // Same server as every other request (was hard-wired to production).
      const res = await apiFetch(`/api/admin/report/sales?from=${reportFrom}&to=${reportTo}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to generate report");
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `EnvoPool-Report-${reportFrom}-to-${reportTo}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    } catch (e) {
      toast({ title: "Error", description: "Failed to generate report. Please try again.", variant: "destructive" });
    } finally {
      setGenerating(false);
    }
  };

  const periodOptions: { key: PeriodKey; label: string }[] = [
    { key: "today", label: "Today" },
    { key: "yesterday", label: "Yesterday" },
    ...(staffView ? [] : [
      { key: "this_week", label: "This Week" },
      { key: "this_month", label: "This Month" },
      { key: "all_time", label: "All Time" },
    ] as { key: PeriodKey; label: string }[]),
  ];

  if (staffLocked) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          The overview is available from 2 hours before your rostered shift until 2 hours after it ends.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          {periodOptions.map((opt) => (
            <Button
              key={opt.key}
              size="sm"
              variant={period === opt.key ? "default" : "outline"}
              onClick={() => setPeriod(opt.key)}
            >
              {opt.label}
            </Button>
          ))}
          <div className="flex items-center gap-1 ml-1" style={staffView ? { display: "none" } : undefined}>
            <Input
              type="date"
              value={from}
              onChange={(e) => { setCustomFrom(e.target.value); setCustomTo(customTo || to); setPeriod("custom"); }}
              className="h-8 w-[140px] text-xs"
            />
            <span className="text-xs text-muted-foreground">–</span>
            <Input
              type="date"
              value={to}
              onChange={(e) => { setCustomTo(e.target.value); setCustomFrom(customFrom || from); setPeriod("custom"); }}
              className="h-8 w-[140px] text-xs"
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{from} → {to}</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        <Card><CardContent className="pt-6 text-center">
          <DollarSign className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats?.totalRevenue)}</p>
          <p className="text-sm text-muted-foreground">Total Revenue</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <Users className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{count(stats?.totalUsers)}</p>
          <p className="text-sm text-muted-foreground">Total Users</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <Calendar className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{count(stats?.totalBookings)}</p>
          <p className="text-sm text-muted-foreground">Total Bookings</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <BarChart3 className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{count(stats?.totalTransactions)}</p>
          <p className="text-sm text-muted-foreground">Total Transactions</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <TrendingUp className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats && avgBookingValue)}</p>
          <p className="text-sm text-muted-foreground">Avg Booking Value</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <Calendar className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-lg font-bold truncate">{stats ? mostBookedTable : "…"}</p>
          <p className="text-sm text-muted-foreground">Most Booked Table</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <DollarSign className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats && walletTopups)}</p>
          <p className="text-sm text-muted-foreground">Cash + PayNow received</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <DollarSign className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats && paynowTopups)}</p>
          <p className="text-sm text-muted-foreground">PayNow received (recorded)</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <DollarSign className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats && cashTopups)}</p>
          <p className="text-sm text-muted-foreground">Cash received</p>
        </CardContent></Card>
        <Card><CardContent className="pt-6 text-center">
          <Mail className="h-6 w-6 mx-auto text-primary mb-2" />
          <p className="text-2xl font-bold">{money(stats?.bankPaynowReceived)}</p>
          <p className="text-sm text-muted-foreground">Bank PayNow Received</p>
        </CardContent></Card>
      </div>

      <Card style={masterView ? undefined : { display: "none" }}>
        <CardHeader>
          <CardTitle>Sales Report</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="report-from">From</Label>
              <Input id="report-from" type="date" value={reportFrom} onChange={(e) => setReportFrom(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="report-to">To</Label>
              <Input id="report-to" type="date" value={reportTo} onChange={(e) => setReportTo(e.target.value)} />
            </div>
          </div>
          <Button
            onClick={handleDownload}
            disabled={generating}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {generating ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Generating...</>
            ) : (
              <><Download className="mr-2 h-4 w-4" /> Download PDF Report</>
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

type BookingFilter = "all" | "today" | "upcoming" | "completed" | "cancelled";

function BookingsTab() {
  const [filter, setFilter] = useState<BookingFilter>("all");
  const [search, setSearch] = useState("");
  const { data: bookings, isLoading } = useAdminBookings(false);
  const { data: tablesList } = useAdminTables();
  const { data: gmailPayments } = useAdminGmailPayments(true);
  const updateStatus = useUpdateBookingStatus();
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [cancelRefund, setCancelRefund] = useState(false);
  const [cancelRefundTo, setCancelRefundTo] = useState<"original" | "wallet">("original");
  const [cancelReason, setCancelReason] = useState("");
  // D109: refunding a session that has already ended — admins only, with a reason (the server enforces both).
  const [cancelOverrideReason, setCancelOverrideReason] = useState("");
  const { user: bookingsAuthUser } = useAuth();
  const canOverrideEndedRefund = bookingsAuthUser?.role === "admin";
  const [moveTarget, setMoveTarget] = useState<any | null>(null);

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const todayEnd = new Date(now);
  todayEnd.setHours(23, 59, 59, 999);

  const getField = (b: any, ...keys: string[]) => {
    for (const k of keys) if (b[k] !== undefined) return b[k];
    return undefined;
  };
  const getBookingId = (b: any) => b._id || b.id;

  const filtered = (bookings || []).filter((b: any) => {
    if (b.isDeleted === true) return false;
    const startDate = new Date(getField(b, "startTime", "start_time"));
    const endDate = new Date(getField(b, "endTime", "end_time"));
    switch (filter) {
      case "today": if (!(startDate >= todayStart && startDate <= todayEnd)) return false; break;
      case "upcoming": if (!(startDate > now && (b.status === "confirmed" || b.status === "pending_payment"))) return false; break;
      case "completed": if (!(b.status === "completed" || (b.status === "confirmed" && endDate < now))) return false; break;
      case "cancelled": if (b.status !== "cancelled") return false; break;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    const u = b.userId || b.user || {};
    const tableName = getTableLabel(b.tableId, tablesList as any, b).toLowerCase();
    const dateStr = (fmtDateSG(getField(b, "startTime", "start_time")) || "").toLowerCase();
    const haystack = [
      typeof u === "object" ? u.name : "",
      typeof u === "object" ? u.email : "",
      typeof u === "object" ? u.shortId : "",
      b.customerName, b.customerEmail, b.shortId,
      tableName,
      b._id, b.id,
      dateStr,
    ].filter(Boolean).join(" ").toLowerCase();
    return haystack.includes(q);
  });

  return (
    <>
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle>All Bookings</CardTitle>
          <div className="flex flex-wrap gap-1.5">
            {(["all", "today", "upcoming", "completed", "cancelled"] as BookingFilter[]).map((f) => (
              <Button key={f} size="sm" variant={filter === f ? "default" : "outline"} onClick={() => setFilter(f)} className="capitalize text-xs h-7 px-2.5">
                {f}
              </Button>
            ))}
          </div>
        </div>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, email, short ID, table, booking ID, or date (e.g. 14/05)"
            className="pl-9 h-9"
          />
        </div>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left">
              <th className="pb-2 pr-4">Table</th>
              <th className="pb-2 pr-4">Date</th>
              <th className="pb-2 pr-4">Time</th>
              <th className="pb-2 pr-4">Duration</th>
              <th className="pb-2 pr-4">Price</th>
              <th className="pb-2 pr-4">Payment</th>
              <th className="pb-2 pr-4">Status</th>
              <th className="pb-2">Actions</th>
            </tr></thead>
            <tbody>
              {isLoading && (bookings || []).length === 0 ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`sk-${i}`} className="border-b border-border last:border-0">
                    {Array.from({ length: 8 }).map((__, j) => (
                      <td key={j} className="py-3 pr-4"><Skeleton className="h-4 w-20" /></td>
                    ))}
                  </tr>
                ))
              ) : (
              <>
              {filtered.map((b) => {
                const bookingId = getBookingId(b);
                const canCancel = b.status === "confirmed";
                return (
                  <tr key={bookingId} className="border-b border-border last:border-0 cursor-pointer hover:bg-muted/50 transition-colors" onClick={() => setSelectedBooking(b)}>
                    <td className="py-3 pr-4">{getTableLabel(b.tableId, tablesList as any, b)}</td>
                    <td className="py-3 pr-4">{fmtDateSG(getField(b, "startTime", "start_time"))}</td>
                    <td className="py-3 pr-4">{fmtTimeSG(getField(b, "startTime", "start_time"))} – {fmtTimeSG(getField(b, "endTime", "end_time"))}</td>
                    <td className="py-3 pr-4">{(() => { const s = b.startTime || b.start_time; const e = b.endTime || b.end_time; const mins = s && e ? Math.round((new Date(e).getTime() - new Date(s).getTime()) / 60000) : 0; const h = Math.floor(mins / 60); const m = mins % 60; return m > 0 ? `${h}h ${m}m` : `${h}h`; })()}</td>
                    <td className="py-3 pr-4">${(getField(b, "amount", "finalPrice", "final_price", "price") ?? 0).toFixed(2)}</td>
                    <td className="py-3 pr-4">
                      {(() => {
                        const method: string = getField(b, "paymentMethod", "payment_method", "inferredPaymentMethod") ?? (b.paymentStatus === "paid" ? "paynow" : "");
                        if (!method) return <span className="text-muted-foreground">—</span>;
                        const label = method === "wallet" ? "Wallet" : method === "paynow" ? "PayNow" : method === "cash" ? "Cash" : method;
                        const cls =
                          method === "wallet" ? "bg-green-500/10 text-green-400 border-green-500/30"
                          : method === "paynow" ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                          : method === "cash" ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                          : "bg-muted text-muted-foreground border-border";
                        const amount = getField(b, "amount", "finalPrice", "final_price", "price") ?? 0;
                        const paidTimestamp = b.paidAt || getField(b, "createdAt", "created_at");
                        return (
                          <>
                            <Badge variant="outline" className={cls}>{label}</Badge>
                            <PayNowVerifyIcon paymentMethod={method} amount={amount} timestamp={paidTimestamp} gmailPayments={gmailPayments} refType="Booking" refId={b._id || b.id} />
                          </>
                        );
                      })()}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="outline" className={`capitalize ${
                        b.status === "refunded" ? "text-orange-600 border-orange-300" :
                        b.status === "no_show" ? "text-red-600 border-red-300" :
                        b.status === "cancelled" ? "text-destructive border-destructive/30" : ""
                      }`}>{b.status === "no_show" ? "No Show" : b.status === "pending_payment" ? "Pending Payment" : b.status}</Badge>
                    </td>
                    <td className="py-3">
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        {canCancel && new Date(getField(b, "endTime", "end_time")) > new Date() && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Move to another table (same time, price and payment)"
                            onClick={() => setMoveTarget(b)}
                            className="gap-1"
                          >
                            <ArrowRightLeft className="h-4 w-4" /> Move
                          </Button>
                        )}
                        {canCancel && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title="Cancel booking"
                            onClick={() => { setCancelTargetId(bookingId); setCancelReason(""); }}
                            disabled={updateStatus.isPending}
                            className="text-destructive hover:text-destructive gap-1"
                          >
                            <X className="h-4 w-4" /> Cancel
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="py-8 text-center text-muted-foreground">No bookings found</td></tr>
              )}
              </>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>

    <MoveBookingDialog booking={moveTarget} onOpenChange={(o) => { if (!o) setMoveTarget(null); }} />

    <AdminBookingDetailDialog
      booking={selectedBooking}
      open={!!selectedBooking}
      onOpenChange={(open) => { if (!open) setSelectedBooking(null); }}
      onCancel={(bookingId) => {
        setCancelTargetId(bookingId);
        setCancelReason("");
        setSelectedBooking(null);
      }}
    />

    <Dialog open={!!cancelTargetId} onOpenChange={(o) => { if (!o) { setCancelTargetId(null); setCancelReason(""); setCancelRefund(false); setCancelRefundTo("original"); setCancelOverrideReason(""); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Cancel Booking</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">Please provide a reason for cancelling this booking.</p>
        <p className="text-xs rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-amber-600 dark:text-amber-400">
          Customer just changing table? Use <span className="font-semibold">Move</span> instead — cancelling and rebooking records the payment twice.
        </p>
        <Textarea
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Reason for cancellation (min 5 characters)"
          rows={4}
          maxLength={500}
        />
        {(() => {
          // A booking paid by PayNow / cash is refunded the same way (the
          // PayNow / cash figures go down with it); wallet bookings go back
          // to the wallet. D109: never-paid bookings have nothing to refund;
          // a session that has ended is refunded only by an admin, with a reason.
          const target = (bookings || []).find((b: any) => getBookingId(b) === cancelTargetId);
          const method: string = target ? getField(target, "paymentMethod", "payment_method") ?? "" : "";
          const amount = target ? Number(getField(target, "amount", "finalPrice", "final_price", "price") ?? 0) : 0;
          const direct = method === "paynow" || method === "cash";
          const label = method === "paynow" ? "PayNow" : "cash";
          const unpaid = !target || target.status === "pending_payment";
          const ended = !!target && new Date(getField(target, "endTime", "end_time")) <= new Date();
          if (unpaid) {
            return (
              <p className="rounded-lg border border-border/50 p-3 text-xs text-muted-foreground">
                This booking hasn't been paid, so there's nothing to refund — cancelling just frees the slot.
              </p>
            );
          }
          return (
            <div className="rounded-lg border border-border/50 p-3 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium">Refund ${amount.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">
                    {ended && !canOverrideEndedRefund
                      ? "This session has already ended — only an admin can refund it."
                      : direct
                        ? `Paid by ${label}. Give the money back by ${label} — or turn this on if the customer never actually paid, so it's taken off the ${label} figures.`
                        : "Return the booking amount to the customer's wallet."}
                  </p>
                </div>
                <Switch checked={cancelRefund} onCheckedChange={setCancelRefund} disabled={ended && !canOverrideEndedRefund} />
              </div>
              {direct && cancelRefund && (
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" size="sm" variant={cancelRefundTo === "original" ? "default" : "outline"} onClick={() => setCancelRefundTo("original")}>
                    Refund by {label}
                  </Button>
                  <Button type="button" size="sm" variant={cancelRefundTo === "wallet" ? "default" : "outline"} onClick={() => setCancelRefundTo("wallet")}>
                    Credit their wallet
                  </Button>
                  {cancelRefundTo === "wallet" && (
                    <p className="col-span-2 text-xs text-muted-foreground">Keeps the {label} payment and gives the customer wallet credit instead. Not for the Guest Account.</p>
                  )}
                </div>
              )}
              {ended && canOverrideEndedRefund && cancelRefund && (
                <div className="space-y-1.5">
                  <p className="text-xs text-amber-600 dark:text-amber-400">This session has already ended. Refunding it needs a reason — it's saved in the logs.</p>
                  <Textarea
                    value={cancelOverrideReason}
                    onChange={(e) => setCancelOverrideReason(e.target.value)}
                    placeholder="Why refund a session that has already been played? (min 5 characters)"
                    rows={2}
                    maxLength={300}
                  />
                </div>
              )}
            </div>
          );
        })()}
        <DialogFooter>
          <Button variant="outline" onClick={() => { setCancelTargetId(null); setCancelReason(""); setCancelOverrideReason(""); }}>Go Back</Button>
          <Button
            variant="destructive"
            disabled={(() => {
              const target = (bookings || []).find((b: any) => getBookingId(b) === cancelTargetId);
              const unpaid = !target || target.status === "pending_payment";
              const ended = !!target && new Date(getField(target, "endTime", "end_time")) <= new Date();
              const needsOverride = !unpaid && ended && cancelRefund;
              return cancelReason.trim().length < 5 || updateStatus.isPending || (needsOverride && cancelOverrideReason.trim().length < 5);
            })()}
            onClick={() => {
              if (!cancelTargetId) return;
              const target = (bookings || []).find((b: any) => getBookingId(b) === cancelTargetId);
              const unpaid = !target || target.status === "pending_payment";
              const ended = !!target && new Date(getField(target, "endTime", "end_time")) <= new Date();
              const refund = !unpaid && cancelRefund;
              updateStatus.mutate(
                { bookingId: cancelTargetId, status: "cancelled", reason: cancelReason.trim(), refund, refundTo: cancelRefundTo,
                  ...(refund && ended ? { overrideReason: cancelOverrideReason.trim() } : {}) },
                { onSuccess: () => { setCancelTargetId(null); setCancelReason(""); setCancelRefund(false); setCancelRefundTo("original"); setCancelOverrideReason(""); } },
              );
            }}
          >
            Confirm Cancellation
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    </>
  );
}

function InvoiceDetailDialog({ session, onClose, onDelete }: { session: any | null; onClose: () => void; onDelete?: () => void }) {
  const { toast } = useToast();
  const [nowTick, setNowTick] = useState(Date.now());
  const propWalkin = !!session?._walkin || !!session?.userId;
  const propId = session ? String(session._id || session.id || "") : "";

  // Payment method correction (timer-session invoices only)
  const changePaymentMethod = useChangeInvoicePaymentMethod();
  const [editingMethod, setEditingMethod] = useState(false);
  const [methodDraft, setMethodDraft] = useState<"cash" | "paynow" | "wallet">("cash");
  const [methodCustomerId, setMethodCustomerId] = useState("");
  const [methodCustomerSearch, setMethodCustomerSearch] = useState("");
  const [methodAllowNegative, setMethodAllowNegative] = useState(false);
  const [methodReason, setMethodReason] = useState("");
  const { data: methodCustomers = [] } = useAdminCustomers(methodCustomerSearch);

  // Re-fetch latest session details (especially for walk-in sessions) so that when
  // the session is stopped/force-stopped elsewhere, the modal reflects the new
  // status, end time, and final amount instead of stale "In Progress" / $0.00.
  const { data: fresh, refetch: refetchSession } = useQuery({
    queryKey: ["session-detail", propId],
    enabled: !!session && propWalkin && !!propId,
    refetchInterval: 5000,
    staleTime: 0,
    queryFn: async () => {
      const res = await apiFetch(`/api/sessions/${propId}`);
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      return data?.session ?? data ?? null;
    },
  });

  // Listen for stop / force-stop socket events and immediately re-fetch.
  useEffect(() => {
    if (!session || !propWalkin || !propId) return;
    const handler = (e: Event) => {
      const detail: any = (e as CustomEvent).detail || {};
      const evtId = String(detail?.sessionId || detail?._id || detail?.id || "");
      if (!evtId || evtId === propId) refetchSession();
    };
    window.addEventListener("walkin_session_stopped", handler);
    window.addEventListener("walkin_session_force_stopped", handler);
    return () => {
      window.removeEventListener("walkin_session_stopped", handler);
      window.removeEventListener("walkin_session_force_stopped", handler);
    };
  }, [session, propWalkin, propId, refetchSession]);

  const merged = fresh ? { ...session, ...fresh } : session;
  const walkin = !!merged?._walkin || !!merged?.userId;
  const isActive = !!merged && walkin && (merged.status === "active" || (!merged.endedAt && !merged.endTime && !merged.ended_at));

  useEffect(() => {
    if (!isActive) return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [isActive]);

  useEffect(() => {
    setEditingMethod(false);
    setMethodDraft((merged?.paymentMethod === "cash" || merged?.paymentMethod === "paynow" || merged?.paymentMethod === "wallet") ? merged.paymentMethod : "cash");
    const existingCustomerId = typeof merged?.customerId === "object" ? (merged?.customerId?._id || merged?.customerId?.id) : merged?.customerId;
    setMethodCustomerId(existingCustomerId ? String(existingCustomerId) : "");
    setMethodCustomerSearch("");
    setMethodAllowNegative(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propId]);

  if (!session) return null;
  const s = merged;
  const id = String(s._id || s.id || "");
  const shortId = id.slice(-8).toUpperCase();
  const isDeleted = s.isDeleted === true;
  const startedAt = s.startedAt || s.started_at || s.startTime;
  const endedAtRaw = s.endedAt || s.ended_at || s.endTime;
  const createdAt = s.createdAt || s.created_at || startedAt;

  const startMs = startedAt ? new Date(startedAt).getTime() : 0;
  const endMs = endedAtRaw ? new Date(endedAtRaw).getTime() : (isActive ? nowTick : 0);
  const durationSecondsCalc = startMs && endMs ? Math.max(0, Math.floor((endMs - startMs) / 1000)) : 0;
  const durationSeconds = Number(s.durationSeconds ?? s.duration_seconds ?? (s.durationMinutes ? s.durationMinutes * 60 : 0)) || durationSecondsCalc;

  const h = Math.floor(durationSeconds / 3600);
  const m = Math.floor((durationSeconds % 3600) / 60);
  const sec = durationSeconds % 60;
  const durationLabel = h > 0
    ? `${h}h ${m}m ${sec}s`
    : `${m}m ${sec}s`;

  const rate = Number(s.hourlyRate ?? s.hourly_rate ?? 0);
  const liveAmount = isActive ? Number(s.runningCost ?? 0) : 0;
  const amount = isActive
    ? liveAmount
    : Number(s.amountCharged ?? s.amount_charged ?? s.total_cost ?? s.totalCost ?? s.runningCost ?? 0);
  const baseTotal = Number(s.baseTotal ?? s.base_total ?? 0);
  const membershipDiscountAmount = Number(s.membershipDiscountAmount ?? s.membershipDiscount ?? s.membership_discount_amount ?? s.membership_discount ?? 0);
  const membershipDiscountPercent = Number(s.membershipDiscountPercent ?? s.membership_discount_percent ?? 0);
  const freeMinutesCredit = Number(s.freeMinutesCredit ?? s.free_minutes_credit ?? 0);
  const freeMinutesApplied = Math.round(Number(s.freeMinutesApplied ?? s.free_minutes_applied ?? 0));
  // Manual admin discount applied at table-close time (walk-in/timer sessions)
  const manualGrossAmount = Number(s.grossAmount ?? s.gross_amount ?? 0);
  const manualDiscountPercent = Number(s.discountPercent ?? s.discount_percent ?? 0);
  const manualDiscountAmount = Number(s.discountAmount ?? s.discount_amount ?? 0);
  const hasManualDiscount = !isActive && manualDiscountAmount > 0;
  // F&B ordered "charge to table" during this session, rolled into the same
  // final bill — shown here so staff can see exactly which orders were
  // actually paid as part of this invoice vs. still outstanding elsewhere.
  const fnbTotal = Number(s.fnbTotal ?? s.fnb_total ?? 0);
  const fnbOrders: any[] = [
    ...(Array.isArray(s.fnbOrderIds) ? s.fnbOrderIds.filter((o: any) => o && typeof o === "object") : []),
    // Vending drinks charged to the table, shaped like F&B lines (a refunded drink was never billed)
    ...((Array.isArray(s.vendingOrderIds) ? s.vendingOrderIds : []) as unknown[])
      .filter((o): o is { _id: string; productName: string; priceCents?: number; status: string } => !!o && typeof o === "object")
      .map((v) => ({
        _id: v._id, productName: `${v.productName} (vending)`, quantity: 1, totalPrice: (v.priceCents ?? 0) / 100,
        status: ["refunded", "failed", "expired"].includes(v.status) ? "cancelled" : v.status,
      })),
  ];
  const hasDiscountBreakdown = !isActive && (membershipDiscountAmount > 0 || freeMinutesCredit > 0 || hasManualDiscount);
  // Before discounts. Walk-ins store baseTotal; staff-opened invoices store grossAmount (Subtotal showed $0.00 for them).
  const subtotal = hasManualDiscount ? manualGrossAmount
    : baseTotal > 0 ? baseTotal
    : manualGrossAmount > 0 ? manualGrossAmount
    : amount + membershipDiscountAmount + freeMinutesCredit;
  // Invoices from before closedBy was recorded hold the closer in startedBy.
  const closedBy = s.closedBy?.name || s.closedBy?.email || s.startedBy?.name || s.startedBy?.email || "—";
  const openedBy = s.closedBy ? (s.startedBy?.name || s.startedBy?.email || "—") : "—";
  // Who the charge belongs to — walk-in sessions are always a real logged-in
  // customer; admin-opened sessions are only tied to a customer if one was
  // selected at counter, otherwise it's an anonymous walk-in on the Guest Account.
  const customerName = walkin
    ? ((typeof s.userId === "object"
        ? s.userId?.name || s.userId?.username || s.userId?.email
        : null) || s.userName || s.customerName || "—")
    : ((typeof s.customerId === "object" && s.customerId && s.customerId?.name !== "Guest Account"
        ? s.customerId?.name || s.customerId?.email
        : null) || "Guest");
  const tableName = s.tableName || (s.tables?.table_number ? `Table ${s.tables.table_number}` : (s.tableId ? getTableLabel(s.tableId) : "—"));

  // pricingSegments: prefer explicit segments array; otherwise fall back to single segment from rate+duration.
  const rawSegments: any[] = Array.isArray(s.pricingSegments)
    ? s.pricingSegments
    : Array.isArray(s.pricing_segments)
    ? s.pricing_segments
    : Array.isArray(s.segments)
    ? s.segments
    : [];
  const segments = rawSegments.length
    ? rawSegments.map((seg: any) => {
        const sStart = seg.startTime || seg.start_time || seg.startedAt || seg.from;
        const sEnd = seg.endTime || seg.end_time || seg.endedAt || seg.to;
        const sRate = Number(seg.rate ?? seg.hourlyRate ?? seg.hourly_rate ?? 0);
        const segStartMs = sStart ? new Date(sStart).getTime() : 0;
        const segEndMs = sEnd ? new Date(sEnd).getTime() : 0;
        const segSeconds = Number(seg.durationSeconds ?? seg.duration_seconds ??
          (segStartMs && segEndMs ? Math.max(0, Math.floor((segEndMs - segStartMs) / 1000)) : 0));
        const sMins = Math.floor(segSeconds / 60);
        const sSecs = segSeconds % 60;
        const sCost = Number(seg.segmentCost ?? seg.cost ?? seg.amount ?? (sRate * (segSeconds / 3600)));
        return { sStart, sEnd, sRate, segSeconds, sMins, sSecs, sCost };
      })
    : (rate > 0 && startedAt
        ? [{
            sStart: startedAt,
            sEnd: endedAtRaw,
            sRate: rate,
            segSeconds: durationSeconds,
            sMins: Math.floor(durationSeconds / 60),
            sSecs: durationSeconds % 60,
            sCost: amount,
          }]
        : []);

  const copyId = () => { if (id) navigator.clipboard.writeText(id); };

  const endLabel = isActive
    ? "In Progress"
    : endedAtRaw ? fmtDateTimeSG(endedAtRaw) : "—";

  return (
    <Dialog open={!!session} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto bg-card border-border">
        <DialogHeader>
          <DialogTitle className="text-lg gold-gradient">
            {walkin ? "Walk-in Session Details" : "Invoice Details"}
          </DialogTitle>
          <DialogDescription className="sr-only">Session details</DialogDescription>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {isDeleted && (
            <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm space-y-1">
              <div className="font-semibold text-destructive">This invoice has been deleted</div>
              {(s.deletionReason || s.deletedReason) && <div><span className="text-muted-foreground">Reason: </span>{s.deletionReason || s.deletedReason}</div>}
              {(s.deletedBy?.name || s.deletedBy?.email || typeof s.deletedBy === "string") && (
                <div><span className="text-muted-foreground">Deleted by: </span>{s.deletedBy?.name || s.deletedBy?.email || s.deletedBy}</div>
              )}
              {s.deletedAt && <div><span className="text-muted-foreground">Deleted at: </span>{fmtDateTimeSG(s.deletedAt)}</div>}
            </div>
          )}

          {/* Session Information */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Session Information</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-muted-foreground">Invoice ID</div>
                <div className="flex items-center gap-2">
                  <div className="font-mono font-medium">#{shortId}</div>
                  <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={copyId} aria-label="Copy invoice ID">
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Status</div>
                {isDeleted ? (
                  <Badge variant="outline" className="bg-destructive/15 text-destructive border-destructive/40">Deleted</Badge>
                ) : isActive ? (
                  <Badge variant="outline" className="bg-accent/15 text-accent border-accent/40">In Progress</Badge>
                ) : (
                  <Badge variant="outline" className="bg-emerald-500/15 text-emerald-500 border-emerald-500/40">Completed</Badge>
                )}
              </div>
              {walkin && (
                <div className="col-span-2">
                  <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30">Walk-in</Badge>
                </div>
              )}
              <div className="col-span-2">
                <div className="text-muted-foreground">Created</div>
                <div className="font-medium">{createdAt ? fmtDateTimeSG(createdAt) : "—"}</div>
              </div>
            </div>
          </section>

          <Separator className="bg-border/50" />

          {/* Table & Time */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Table &amp; Time</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-muted-foreground">Table</div>
                <div className="font-medium">{tableName}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Date</div>
                <div className="font-medium">{startedAt ? fmtDateSG(startedAt) : "—"}</div>
              </div>
              <div>
                <div className="text-muted-foreground">Start time</div>
                <div className="font-medium tabular-nums">{startedAt ? fmtDateTimeSG(startedAt) : "—"}</div>
              </div>
              <div>
                <div className="text-muted-foreground">End time</div>
                <div className={`font-medium tabular-nums ${isActive ? "text-accent" : ""}`}>{endLabel}</div>
              </div>
            </div>
          </section>

          <Separator className="bg-border/50" />

          {/* Payment */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Payment Details</h3>

            {segments.length > 0 ? (
              <div className="rounded-md border border-border/50 p-3 space-y-1.5 text-sm">
                {segments.map((seg, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-3">
                    <span className="text-muted-foreground tabular-nums">
                      {seg.sStart ? fmtTimeSG(seg.sStart) : "—"} – {seg.sEnd ? fmtTimeSG(seg.sEnd) : (isActive ? "now" : "—")}
                      <span className="ml-2 text-xs opacity-70">
                        @ ${seg.sRate.toFixed(2)}/hr
                      </span>
                    </span>
                    <span className="tabular-nums font-medium">= ${Number(seg.sCost).toFixed(2)}</span>
                  </div>
                ))}
                <Separator className="bg-border/50 my-1" />
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Total duration</span>
                  <span className="tabular-nums">{durationLabel}</span>
                </div>
                {fnbTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">F&amp;B charged to table</span>
                    <span className="tabular-nums">${fnbTotal.toFixed(2)}</span>
                  </div>
                )}
                {hasDiscountBreakdown && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="tabular-nums">${subtotal.toFixed(2)}</span>
                    </div>
                    {membershipDiscountAmount > 0 && (
                      <div className="flex justify-between text-primary">
                        <span>
                          Membership discount{membershipDiscountPercent > 0 ? ` (${Math.round(membershipDiscountPercent)}% off)` : ""}
                        </span>
                        <span className="tabular-nums">−${membershipDiscountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {freeMinutesCredit > 0 && (
                      <div className="flex justify-between text-primary">
                        <span>Free {freeMinutesApplied > 0 ? `${freeMinutesApplied} ` : ""}mins (membership benefit)</span>
                        <span className="tabular-nums">−${freeMinutesCredit.toFixed(2)}</span>
                      </div>
                    )}
                    {hasManualDiscount && (
                      <div className="flex justify-between text-primary">
                        <span>Discount{manualDiscountPercent > 0 ? ` (${Math.round(manualDiscountPercent)}% off)` : ""}</span>
                        <span className="tabular-nums">−${manualDiscountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    <Separator className="bg-border/50 my-1" />
                  </>
                )}
                <div className="flex justify-between font-bold text-base">
                  <span>{isActive ? "Running Total" : (hasDiscountBreakdown ? "Total Charged" : "Amount Charged")}</span>
                  <span className={isDeleted ? "line-through text-muted-foreground tabular-nums" : "gold-gradient tabular-nums"}>
                    ${amount.toFixed(2)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-border/50 p-3 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Duration</span>
                  <span className="tabular-nums">{durationLabel}</span>
                </div>
                {fnbTotal > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">F&amp;B charged to table</span>
                    <span className="tabular-nums">${fnbTotal.toFixed(2)}</span>
                  </div>
                )}
                <Separator className="bg-border/50 my-1" />
                {hasDiscountBreakdown && (
                  <>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Subtotal</span>
                      <span className="tabular-nums">${subtotal.toFixed(2)}</span>
                    </div>
                    {membershipDiscountAmount > 0 && (
                      <div className="flex justify-between text-primary">
                        <span>
                          Membership discount{membershipDiscountPercent > 0 ? ` (${Math.round(membershipDiscountPercent)}% off)` : ""}
                        </span>
                        <span className="tabular-nums">−${membershipDiscountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    {freeMinutesCredit > 0 && (
                      <div className="flex justify-between text-primary">
                        <span>Free {freeMinutesApplied > 0 ? `${freeMinutesApplied} ` : ""}mins (membership benefit)</span>
                        <span className="tabular-nums">−${freeMinutesCredit.toFixed(2)}</span>
                      </div>
                    )}
                    {hasManualDiscount && (
                      <div className="flex justify-between text-primary">
                        <span>Discount{manualDiscountPercent > 0 ? ` (${Math.round(manualDiscountPercent)}% off)` : ""}</span>
                        <span className="tabular-nums">−${manualDiscountAmount.toFixed(2)}</span>
                      </div>
                    )}
                    <Separator className="bg-border/50 my-1" />
                  </>
                )}
                <div className="flex justify-between font-bold text-base">
                  <span>{isActive ? "Running Total" : (hasDiscountBreakdown ? "Total Charged" : "Amount Charged")}</span>
                  <span className={isDeleted ? "line-through text-muted-foreground tabular-nums" : "gold-gradient tabular-nums"}>
                    ${amount.toFixed(2)}
                  </span>
                </div>
              </div>
            )}

            {(() => {
              const realMethod: string = s.paymentMethod || (walkin ? "wallet" : "cash");
              const methodLabel = realMethod === "wallet" ? "Wallet" : realMethod === "paynow" ? "PayNow" : realMethod === "cash" ? "Cash" : "Unpaid";
              const methodBadgeClass =
                realMethod === "wallet" ? "bg-green-500/10 text-green-400 border-green-500/30"
                : realMethod === "paynow" ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                : realMethod === "cash" ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                : "bg-destructive/10 text-destructive border-destructive/30";
              const canEditMethod = !walkin && !isActive && !isDeleted;
              const selectedMethodCustomer = methodCustomers.find((c: any) => c.id === methodCustomerId);
              const methodWalletBalance = selectedMethodCustomer?.wallet_balance ?? 0;
              const methodWillGoNegative = methodDraft === "wallet" && !!selectedMethodCustomer && amount > methodWalletBalance;
              const methodAccountAllowsNegative = !!selectedMethodCustomer?.allow_negative_balance;
              const methodEffectiveAllowNegative = methodAllowNegative || methodAccountAllowsNegative;

              const handleSaveMethod = () => {
                if (methodDraft === realMethod) { setEditingMethod(false); return; }
                if (methodReason.trim().length < 5) {
                  toast({ title: "Reason required", description: "Say why the payment method is changing (at least 5 characters).", variant: "destructive" });
                  return;
                }
                if (methodDraft === "wallet" && !methodCustomerId) {
                  toast({ title: "Select a customer", description: "A customer must be selected to charge the wallet.", variant: "destructive" });
                  return;
                }
                if (methodDraft === "wallet" && methodWillGoNegative && !methodEffectiveAllowNegative) {
                  toast({ title: "Insufficient wallet balance", description: "Check 'Allow negative balance' to proceed anyway.", variant: "destructive" });
                  return;
                }
                changePaymentMethod.mutate(
                  { sessionId: id, newMethod: methodDraft, customerId: methodDraft === "wallet" ? methodCustomerId : undefined, allowNegative: methodEffectiveAllowNegative, reason: methodReason.trim() },
                  {
                    onSuccess: () => {
                      toast({ title: "Payment method updated", description: `Changed from ${methodLabel} to ${methodDraft === "wallet" ? "Wallet" : methodDraft === "paynow" ? "PayNow" : "Cash"}.` });
                      setEditingMethod(false);
                      setMethodReason("");
                    },
                    onError: (err: Error) => {
                      toast({ title: "Failed to change payment method", description: err.message, variant: "destructive" });
                    },
                  }
                );
              };

              return (
                <div className="space-y-2 pt-1">
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <div className="text-muted-foreground">Method</div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className={methodBadgeClass}>{methodLabel}</Badge>
                        {canEditMethod && !editingMethod && (
                          <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={() => { setMethodReason(""); setEditingMethod(true); }} aria-label="Change payment method">
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div>
                      <div className="text-muted-foreground">Paid At</div>
                      <div className="font-medium">{endLabel}</div>
                    </div>
                  </div>

                  {editingMethod && (
                    <div className="rounded-md border border-border/50 p-3 space-y-3">
                      <div className="grid grid-cols-3 gap-2">
                        {(["cash", "paynow", "wallet"] as const).map((m) => (
                          <Button key={m} type="button" size="sm" variant={methodDraft === m ? "default" : "outline"} onClick={() => setMethodDraft(m)}>
                            {m === "wallet" ? "Wallet" : m === "paynow" ? "PayNow" : "Cash"}
                          </Button>
                        ))}
                      </div>

                      {methodDraft === "wallet" && (
                        <div className="space-y-2">
                          <Label className="text-xs">Customer</Label>
                          {selectedMethodCustomer ? (
                            <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                              <div>
                                <p className="font-medium">{selectedMethodCustomer.name || selectedMethodCustomer.legal_name || selectedMethodCustomer.email}</p>
                                <p className="text-xs text-muted-foreground">Balance: ${methodWalletBalance.toFixed(2)}</p>
                              </div>
                              <Button size="sm" variant="ghost" onClick={() => setMethodCustomerId("")}>Change</Button>
                            </div>
                          ) : (
                            <>
                              <Input placeholder="Search name or email" value={methodCustomerSearch} onChange={(e) => setMethodCustomerSearch(e.target.value)} className="h-8 text-sm" />
                              <div className="max-h-32 overflow-y-auto rounded-md border border-border">
                                {methodCustomers.slice(0, 20).map((c: any) => (
                                  <button key={c.id} type="button" onClick={() => setMethodCustomerId(c.id)} className="w-full text-left px-3 py-2 text-sm hover:bg-muted">
                                    <div className="font-medium">{c.name || c.legal_name || "—"}</div>
                                    <div className="text-xs text-muted-foreground">{c.email} · ${Number(c.wallet_balance ?? 0).toFixed(2)}</div>
                                  </button>
                                ))}
                                {methodCustomerSearch && methodCustomers.length === 0 && (
                                  <div className="px-3 py-2 text-xs text-muted-foreground">No customers found</div>
                                )}
                              </div>
                            </>
                          )}
                          {methodWillGoNegative && methodAccountAllowsNegative && (
                            <div className="flex items-start gap-2 rounded-md border border-border px-3 py-2 text-xs">
                              <AlertTriangle className="h-3.5 w-3.5 mt-0.5 text-muted-foreground shrink-0" />
                              <p className="text-muted-foreground">Charge exceeds wallet balance — this account allows a negative balance, so it'll proceed automatically.</p>
                            </div>
                          )}
                          {methodWillGoNegative && !methodAccountAllowsNegative && (
                            <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2">
                              <p className="text-xs text-destructive">Charge exceeds this customer's wallet balance.</p>
                              <label className="flex items-center gap-2 text-xs">
                                <Checkbox checked={methodAllowNegative} onCheckedChange={(v) => setMethodAllowNegative(v === true)} />
                                Allow negative balance
                              </label>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="space-y-1">
                        <Label className="text-xs">Reason for the change</Label>
                        <Textarea
                          value={methodReason}
                          onChange={(e) => setMethodReason(e.target.value)}
                          placeholder="e.g. Customer paid cash, not wallet (min 5 characters)"
                          rows={2}
                          maxLength={300}
                          className="text-sm"
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <Button variant="outline" size="sm" onClick={() => setEditingMethod(false)} disabled={changePaymentMethod.isPending}>Cancel</Button>
                        <Button size="sm" onClick={handleSaveMethod} disabled={changePaymentMethod.isPending || (methodDraft !== realMethod && methodReason.trim().length < 5)}>
                          {changePaymentMethod.isPending ? "Saving..." : "Save"}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </section>

          {fnbOrders.length > 0 && (
            <>
              <Separator className="bg-border/50" />
              <section className="space-y-2">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">F&amp;B Charged to Table</h3>
                <div className="rounded-md border border-border/50 divide-y divide-border/50 text-sm">
                  {fnbOrders.map((o: any) => (
                    <div key={o._id || o.id} className="flex items-center justify-between px-3 py-1.5">
                      <span>
                        {o.productName}
                        {o.quantity > 1 ? ` x${o.quantity}` : ""}
                        {o.status === "cancelled" && (
                          <Badge variant="outline" className="ml-1.5 bg-destructive/10 text-destructive border-destructive/30 text-[10px] py-0 px-1.5">Cancelled</Badge>
                        )}
                      </span>
                      <span className="tabular-nums text-muted-foreground">${Number(o.totalPrice ?? 0).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  {isDeleted
                    ? "This invoice was deleted — these orders' payment status may need separate review."
                    : "These orders were settled together with this invoice — paid in full as part of the total above."}
                </p>
              </section>
            </>
          )}

          <Separator className="bg-border/50" />

          {/* Customer */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Customer</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-muted-foreground">{walkin ? "Customer" : "Charged to"}</div>
                <div className="font-medium">{customerName}</div>
              </div>
              {!walkin && (
                <>
                  <div>
                    <div className="text-muted-foreground">Opened by</div>
                    <div className="font-medium">{openedBy}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Closed by</div>
                    <div className="font-medium">{closedBy}</div>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>

        {!isDeleted && !isActive && onDelete && (
          <DialogFooter className="pt-2">
            <Button variant="destructive" onClick={onDelete}>
              <Trash2 className="h-4 w-4 mr-1" /> Delete Invoice
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}



function InvoicesTab() {
  const { user: authUser } = useAuth();
  const isMaster = authUser?.isMaster ?? false;
  // Deleting (voiding) an invoice is admin-only (D9).
  const canVoid = authUser?.role === "admin";
  const [showDeleted, setShowDeleted] = useState(false);
  const { data, isLoading } = useAdminTimerSessions(showDeleted);
  const timerSessions: any[] = Array.isArray(data) ? data : (data?.sessions || data?.timerSessions || []);
  const { data: gmailPayments } = useAdminGmailPayments(true);
  const { data: stoppedWalkinsData } = useStoppedWalkinSessions(true, showDeleted);
  const stoppedWalkins: any[] = Array.isArray(stoppedWalkinsData) ? stoppedWalkinsData : [];
  // Merge stopped walk-ins into the sessions list with a marker.
  const sessions: any[] = [
    ...timerSessions.map((s) => ({ ...s, _walkin: false })),
    ...stoppedWalkins.map((s) => ({
      ...s,
      _walkin: true,
      startedAt: s.startedAt ?? s.startTime,
      endedAt: s.stoppedAt ?? s.endedAt ?? s.endTime,
      durationSeconds:
        s.durationSeconds ??
        (s.durationMinutes ? s.durationMinutes * 60 : undefined) ??
        (s.startedAt && (s.stoppedAt || s.endedAt)
          ? Math.max(0, Math.floor((new Date(s.stoppedAt || s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000))
          : 0),
      amountCharged: s.amountCharged ?? s.totalCost ?? s.runningCost ?? 0,
      tableName: s.tableName || (s.tableId ? getTableLabel(s.tableId) : ""),
      startedBy:
        typeof s.userId === "object"
          ? { name: s.userId?.name || s.userId?.username, email: s.userId?.email }
          : undefined,
    })),
  ]
    // "Show Deleted" lists only deleted invoices, not everything.
    .filter((s) => !showDeleted || isRecordDeleted(s))
    .sort(
      (a, b) =>
        new Date(b.startedAt || b.started_at || 0).getTime() -
        new Date(a.startedAt || a.started_at || 0).getTime(),
    );
  const { toast } = useToast();
  const qc = useQueryClient();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteTargetIsWalkin, setDeleteTargetIsWalkin] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [selectedSession, setSelectedSession] = useState<any | null>(null);
  const restore = useRestoreRecord();
  const hardDelete = useHardDelete();
  const [hardDeleteTarget, setHardDeleteTarget] = useState<{ type: string; id: string } | null>(null);

  const handleDelete = async (id: string, reason: string, isWalkin: boolean) => {
    setDeletingId(id);
    try {
      const res = await apiFetch(isWalkin ? `/api/sessions/${id}` : `/api/admin/timer-sessions/${id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || "Failed to delete invoice");
      }
      toast({ title: "Invoice deleted" });
      qc.invalidateQueries({ queryKey: ["admin-timer-sessions"] });
      qc.invalidateQueries({ queryKey: ["admin-timer-sessions", true] });
      qc.invalidateQueries({ queryKey: ["walkin-stopped"] });
      setDeleteTargetId(null);
      setDeleteTargetIsWalkin(false);
      setDeleteReason("");
    } catch (err: any) {
      toast({ title: "Failed to delete invoice", description: err?.message, variant: "destructive" });
    } finally {
      setDeletingId(null);
    }
  };

  const formatDuration = (seconds: number) => {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    if (total > 0 && total < 60) return "< 1m";
    const mins = Math.ceil(total / 60);
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const formatDateLong = (d: string | Date) =>
    new Date(d).toLocaleDateString("en-GB", {
      timeZone: "Asia/Singapore",
      day: "numeric",
      month: "short",
      year: "numeric",
    });

  return (
    <>
    <ActiveWalkinSessionsSection />
    <Card>

      <CardHeader>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" /> {showDeleted ? "Deleted Invoices" : "Timer Session Invoices"}
          </CardTitle>
          <Button
            size="sm"
            variant={showDeleted ? "default" : "outline"}
            onClick={() => setShowDeleted((v) => !v)}
            className="text-xs h-7"
          >
            {showDeleted ? "Back to Invoices" : "Show Deleted"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading && !sessions.length ? (
          <div className="space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !sessions.length ? (
          <p className="text-muted-foreground text-sm">{showDeleted ? "No deleted invoices." : "No timer sessions yet."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Table</th>
                  <th className="pb-2 pr-4">Start Time</th>
                  <th className="pb-2 pr-4">End Time</th>
                  <th className="pb-2 pr-4">Duration</th>
                  <th className="pb-2 pr-4">Rate</th>
                  <th className="pb-2 pr-4">Amount</th>
                  <th className="pb-2 pr-4">Payment</th>
                  <th className="pb-2 pr-4">Customer</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s: any) => {
                  const startedAt = s.startedAt || s.started_at;
                  const endedAt = s._walkin
                    ? (s.stoppedAt || s.endedAt || s.ended_at || s.endTime)
                    : (s.endedAt || s.ended_at);
                  const duration = s.durationSeconds ?? s.duration_seconds ?? 0;
                  const segments: any[] = Array.isArray(s.pricingSegments)
                    ? s.pricingSegments
                    : Array.isArray(s.pricing_segments)
                    ? s.pricing_segments
                    : [];
                  const segmentRate = segments.length
                    ? Number(segments[0].rate ?? segments[0].hourlyRate ?? segments[0].hourly_rate ?? 0)
                    : 0;
                  const rate = s._walkin
                    ? segmentRate
                    : Number(s.hourlyRate ?? s.hourly_rate ?? 0);
                  const amount = s._walkin
                    ? Number(s.amountCharged ?? 0)
                    : Number(s.amountCharged ?? s.amount_charged ?? s.total_cost ?? 0);
                  // Who the charge belongs to — not who processed it. Walk-in
                  // sessions are always a real logged-in customer; admin-opened
                  // tables are only tied to a customer if one was selected
                  // (wallet payment requires it, cash/paynow optionally has
                  // one) — otherwise it was an anonymous walk-in charged to
                  // the shared Guest Account.
                  const chargedTo = s._walkin
                    ? ((typeof s.userId === "object"
                        ? (s.userId?.name || s.userId?.username || s.userId?.email)
                        : null) || "—")
                    : (typeof s.customerId === "object" && s.customerId && s.customerId?.name !== "Guest Account"
                        ? (s.customerId?.name || s.customerId?.email)
                        : "Guest");
                  const showNoRate = rate <= 0 && amount <= 0;
                  const paymentMethod: string = s.paymentMethod || (s._walkin ? "wallet" : "cash");
                  const paymentLabel = paymentMethod === "wallet" ? "Wallet" : paymentMethod === "paynow" ? "PayNow" : paymentMethod === "cash" ? "Cash" : "Unpaid";
                  const paymentBadgeClass =
                    paymentMethod === "wallet" ? "bg-green-500/10 text-green-400 border-green-500/30"
                    : paymentMethod === "paynow" ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                    : paymentMethod === "cash" ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                    : "bg-destructive/10 text-destructive border-destructive/30";
                  const isDeleted = s.isDeleted === true;
                  const deletedBy = s.deletedBy?.name || s.deletedBy?.email || (typeof s.deletedBy === "string" ? s.deletedBy : "");
                  const tooltipText = isDeleted
                    ? `Reason: ${s.deletionReason || s.deletedReason || "—"}\nDeleted by: ${deletedBy || "—"}${s.deletedAt ? `\nDeleted at: ${fmtDateTimeSG(s.deletedAt)}` : ""}`
                    : undefined;
                  return (
                    <tr
                      key={s._id || s.id}
                      className={`border-b border-border last:border-0 cursor-pointer hover:bg-muted/30 ${isDeleted ? "opacity-60" : ""}`}
                      title={tooltipText}
                      onClick={() => setSelectedSession(s)}
                    >
                      <td className="py-3 pr-4">{startedAt ? formatDateLong(startedAt) : "—"}</td>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-2">
                          <span>{s.tableName || (s.tables?.table_number ? `Table ${s.tables.table_number}` : "—")}</span>
                          {s._walkin && (
                            <Badge variant="outline" className="bg-accent/10 text-accent border-accent/30 text-[10px] py-0 px-1.5">
                              Walk-in
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4">{startedAt ? fmtTimeSG(startedAt) : "—"}</td>
                      <td className="py-3 pr-4">{endedAt ? fmtTimeSG(endedAt) : "—"}</td>
                      <td className="py-3 pr-4 font-mono">{formatDuration(duration)}</td>
                      <td className="py-3 pr-4">
                        {showNoRate ? (
                          <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-[10px] py-0 px-1.5">
                            No Rate
                          </Badge>
                        ) : rate > 0 ? (
                          `$${rate.toFixed(2)}/hr`
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className={`py-3 pr-4 font-medium ${isDeleted ? "line-through text-muted-foreground" : ""}`}>${amount.toFixed(2)}</td>
                      <td className="py-3 pr-4">
                        <Badge variant="outline" className={paymentBadgeClass}>{paymentLabel}</Badge>
                        <PayNowVerifyIcon paymentMethod={paymentMethod} amount={amount} timestamp={endedAt} gmailPayments={gmailPayments} refType="TimerSession" refId={s._id || s.id} />
                      </td>
                      <td className="py-3 pr-4">
                        {chargedTo === "Guest" ? (
                          <Badge variant="outline" className="bg-muted text-muted-foreground border-border text-[10px] py-0 px-1.5">Guest</Badge>
                        ) : (
                          <span className="text-muted-foreground">{chargedTo}</span>
                        )}
                      </td>
                      <td className="py-3 text-right" onClick={(e) => e.stopPropagation()}>
                        {isDeleted ? (
                          <div className="flex items-center justify-end gap-1">
                            {/* Restoring an invoice is admin-only, like deleting it (D113). */}
                            {canVoid && <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs"
                              disabled={restore.isPending}
                              onClick={() => restore.mutate({ type: s._walkin ? "walkin-session" : "timer-session", id: s._id || s.id })}
                            >
                              <RotateCcw className="h-3 w-3 mr-1" /> Restore
                            </Button>}
                            {isMaster && (
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs border-destructive/50 text-destructive hover:bg-destructive/10"
                                onClick={() => setHardDeleteTarget({ type: s._walkin ? "walkin-session" : "timer-session", id: s._id || s.id })}
                              >
                                <Trash2 className="h-3 w-3" />
                              </Button>
                            )}
                          </div>
                        ) : canVoid && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            disabled={deletingId === (s._id || s.id)}
                            onClick={() => { setDeleteTargetId(s._id || s.id); setDeleteTargetIsWalkin(!!s._walkin); setDeleteReason(""); }}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>

    <InvoiceDetailDialog
      // The latest copy from the list, so a change made in the dialog (e.g. payment method) shows at once.
      session={selectedSession ? (sessions.find((x: any) => (x._id || x.id) === (selectedSession._id || selectedSession.id)) ?? selectedSession) : null}
      onClose={() => setSelectedSession(null)}
      onDelete={!canVoid ? undefined : () => {
        if (selectedSession) {
          setDeleteTargetId(selectedSession._id || selectedSession.id);
          setDeleteTargetIsWalkin(!!selectedSession._walkin);
          setDeleteReason("");
          setSelectedSession(null);
        }
      }}
    />

    <Dialog open={!!deleteTargetId} onOpenChange={(o) => { if (!o) { setDeleteTargetId(null); setDeleteTargetIsWalkin(false); setDeleteReason(""); } }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete Invoice</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">This removes the invoice from the list and reports, and a cash or PayNow payment on it stops counting toward the day's cash and revenue. It doesn't refund a wallet charge — to correct a payment, use Change payment method. An admin can restore it from Show Deleted.</p>
        <Textarea
          value={deleteReason}
          onChange={(e) => setDeleteReason(e.target.value)}
          placeholder="Reason for deletion (min 5 characters)"
          rows={4}
          maxLength={500}
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => { setDeleteTargetId(null); setDeleteTargetIsWalkin(false); setDeleteReason(""); }}>Go Back</Button>
          <Button
            variant="destructive"
            disabled={deleteReason.trim().length < 5 || deletingId === deleteTargetId}
            onClick={() => { if (deleteTargetId) handleDelete(deleteTargetId, deleteReason.trim(), deleteTargetIsWalkin); }}
          >
            Confirm Delete
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    {hardDeleteTarget && (
      <PinDialog
        open={!!hardDeleteTarget}
        onOpenChange={(o) => !o && setHardDeleteTarget(null)}
        loading={hardDelete.isPending}
        onConfirm={(pin) =>
          hardDelete.mutate(
            { type: hardDeleteTarget.type, id: hardDeleteTarget.id, pin },
            {
              onSuccess: () => {
                setHardDeleteTarget(null);
                qc.invalidateQueries({ queryKey: ["admin-timer-sessions"] });
                qc.invalidateQueries({ queryKey: ["admin-timer-sessions", true] });
              }
            }
          )
        }
      />
    )}
    </>
  );
}

type SortCol = "name" | "shortId" | "email" | "status" | "role" | "wallet" | "totalSpent" | "joined";
type SortDir = "asc" | "desc";
type StatusFilter = "all" | "verified" | "unverified";
type RoleFilter = "all" | "admin" | "staff" | "user";

function CustomersTab({
  pendingEmail,
  onPendingHandled,
}: {
  pendingEmail?: string | null;
  onPendingHandled?: () => void;
} = {}) {
  const { user: authUser } = useAuth();
  const isMaster = authUser?.isMaster ?? false;
  // Deleting/restoring accounts: admin and master only (the server enforces this too).
  const canManageAccount = authUser?.role === "admin";

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: customersRaw, isLoading } = useAdminCustomers(debouncedSearch, showDeleted);
  // "Show Deleted" lists only deleted customers; the normal view only active ones.
  const customers = useMemo(
    () => (customersRaw || []).filter((c: any) => (showDeleted ? isRecordDeleted(c) : !isRecordDeleted(c))),
    [customersRaw, showDeleted]
  );
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [sortCol, setSortCol] = useState<SortCol>("name");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("all");

  // Soft delete
  const deleteCustomer = useDeleteCustomer();
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

  // Restore + hard delete
  const restore = useRestoreRecord();
  const hardDelete = useHardDelete();
  const [hardDeleteTarget, setHardDeleteTarget] = useState<{ type: string; id: string } | null>(null);

  // Staff-assisted account creation
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 400);
    return () => clearTimeout(t);
  }, [search]);

  // Handle incoming pending customer email (e.g. from Rewards tab)
  useEffect(() => {
    if (pendingEmail) {
      setSearch(pendingEmail);
      setDebouncedSearch(pendingEmail);
      setSelectedCustomer(null);
    }
  }, [pendingEmail]);

  useEffect(() => {
    if (pendingEmail && customers && customers.length) {
      const match = customers.find((c: any) =>
        (c.email || "").toLowerCase() === pendingEmail.toLowerCase()
      );
      if (match) {
        setSelectedCustomer(match);
        onPendingHandled?.();
      }
    }
  }, [pendingEmail, customers, onPendingHandled]);

  const handleHeaderClick = (col: SortCol) => {
    if (col === "status") {
      setStatusFilter(prev => prev === "all" ? "verified" : prev === "verified" ? "unverified" : "all");
      return;
    }
    if (col === "role") {
      setRoleFilter(prev => prev === "all" ? "admin" : prev === "admin" ? "staff" : prev === "staff" ? "user" : "all");
      return;
    }
    if (sortCol === col) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortCol(col);
      setSortDir("asc");
    }
  };

  const displayCustomers = useMemo(() => {
    let arr = [...(customers || [])];
    if (statusFilter === "verified") arr = arr.filter(c => c.isVerified);
    if (statusFilter === "unverified") arr = arr.filter(c => !c.isVerified);
    if (roleFilter !== "all") arr = arr.filter(c => c.role === roleFilter);
    arr.sort((a, b) => {
      let va: any, vb: any;
      if (sortCol === "name") { va = (a.legal_name || a.name || "").toLowerCase(); vb = (b.legal_name || b.name || "").toLowerCase(); }
      else if (sortCol === "shortId") { va = a.shortId || ""; vb = b.shortId || ""; }
      else if (sortCol === "email") { va = (a.email || "").toLowerCase(); vb = (b.email || "").toLowerCase(); }
      else if (sortCol === "status") { va = a.isVerified ? 0 : 1; vb = b.isVerified ? 0 : 1; }
      else if (sortCol === "role") { va = a.role || ""; vb = b.role || ""; }
      else if (sortCol === "wallet") { va = a.wallet_balance ?? 0; vb = b.wallet_balance ?? 0; }
      else if (sortCol === "totalSpent") { va = a.total_spent ?? 0; vb = b.total_spent ?? 0; }
      else if (sortCol === "joined") { va = new Date(a.created_at || 0).getTime(); vb = new Date(b.created_at || 0).getTime(); }
      else { return 0; }
      const cmp = typeof va === "number" ? va - vb : String(va).localeCompare(String(vb));
      return sortDir === "asc" ? cmp : -cmp;
    });
    return arr;
  }, [customers, sortCol, sortDir, statusFilter, roleFilter]);

  if (selectedCustomer) {
    return <CustomerDetail customer={selectedCustomer} onBack={() => setSelectedCustomer(null)} />;
  }


  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" /> Customer Management
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 basis-full sm:basis-auto">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email or Short ID..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10"
              autoComplete="off"
            />
          </div>
          <Button
            variant={showDeleted ? "destructive" : "outline"}
            size="sm"
            className="whitespace-nowrap"
            onClick={() => setShowDeleted(v => !v)}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1.5" />
            {showDeleted ? "Back to Customers" : "Show Deleted"}
          </Button>
          <Button size="sm" className="whitespace-nowrap" onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Create Customer
          </Button>
        </div>

        <CreateCustomerDialog open={createOpen} onOpenChange={setCreateOpen} />



        {(statusFilter !== "all" || roleFilter !== "all") && (
          <div className="flex flex-wrap gap-2 text-xs">
            {statusFilter !== "all" && (
              <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-muted border border-border">
                Status: <strong>{statusFilter === "verified" ? "Verified" : "Unverified"}</strong>
                <button className="ml-1 hover:text-destructive" onClick={() => setStatusFilter("all")}>✕</button>
              </span>
            )}
            {roleFilter !== "all" && (
              <span className="flex items-center gap-1 px-2 py-1 rounded-full bg-muted border border-border capitalize">
                Role: <strong>{roleFilter}</strong>
                <button className="ml-1 hover:text-destructive" onClick={() => setRoleFilter("all")}>✕</button>
              </span>
            )}
            <span className="text-muted-foreground py-1">{displayCustomers.length} result{displayCustomers.length !== 1 ? "s" : ""}</span>
          </div>
        )}

        {displayCustomers.length === 0 && !isLoading && (
          <p className="text-muted-foreground text-sm">No customers found.</p>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left">
                {([
                  { key: "name",       label: "Name" },
                  { key: "shortId",    label: "Short ID" },
                  { key: "email",      label: "Email" },
                  { key: "status",     label: "Status" },
                  { key: "role",       label: "Role" },
                  { key: "wallet",     label: "Wallet" },
                  { key: "totalSpent", label: "Total Spent" },
                  { key: "joined",     label: "Joined" },
                ] as { key: SortCol; label: string }[]).map(({ key, label }) => {                  const isFilter = key === "status" || key === "role";
                  const isActive = isFilter
                    ? (key === "status" ? statusFilter !== "all" : roleFilter !== "all")
                    : sortCol === key;
                  const filterLabel = key === "status" && statusFilter !== "all"
                    ? (statusFilter === "verified" ? "✓ Verified" : "✗ Unverified")
                    : key === "role" && roleFilter !== "all"
                    ? roleFilter.charAt(0).toUpperCase() + roleFilter.slice(1)
                    : null;
                  return (
                    <th
                      key={key}
                      onClick={() => handleHeaderClick(key)}
                      className={`pb-2 pr-4 cursor-pointer select-none whitespace-nowrap group ${isActive ? "text-foreground" : "text-muted-foreground hover:text-foreground"}`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {filterLabel || label}
                        {isFilter ? (
                          <span className={`text-xs ${isActive ? "text-primary" : "opacity-40 group-hover:opacity-70"}`}>▼</span>
                        ) : (
                          <span className={`text-xs transition-opacity ${sortCol === key ? "opacity-100" : "opacity-0 group-hover:opacity-50"}`}>
                            {sortCol === key ? (sortDir === "asc" ? "↑" : "↓") : "↕"}
                          </span>
                        )}
                      </span>
                    </th>
                  );
                })}
                <th className="pb-2 text-muted-foreground whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (!customers || customers.length === 0) ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <tr key={`csk-${i}`} className="border-b border-border last:border-0">
                    {Array.from({ length: 9 }).map((__, j) => (
                      <td key={j} className="py-3 pr-4"><Skeleton className="h-4 w-20" /></td>
                    ))}
                  </tr>
                ))
              ) : displayCustomers.map((c: any) => (
                <tr
                  key={c.id}
                  className={`border-b border-border last:border-0 transition-colors ${c.isDeleted ? "opacity-50" : "cursor-pointer hover:bg-muted/50"}`}
                  onClick={() => !c.isDeleted && setSelectedCustomer(c)}
                >
                  <td className="py-3 pr-4 font-medium">
                    <div className="flex items-center gap-1.5">
                      {c.legal_name || c.name || "—"}
                      {c.isDeleted && <Badge variant="destructive" className="text-xs">Deleted</Badge>}
                    </div>
                  </td>
                  <td className="py-3 pr-4">
                    {c.shortId ? (
                      <code className="px-2 py-0.5 rounded bg-muted font-mono text-xs">{c.shortId}</code>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-muted-foreground">{c.email}</td>
                  <td className="py-3 pr-4">
                    <Badge variant={c.isVerified ? "default" : "destructive"} className="text-xs">
                      {c.isVerified ? "Verified" : "Unverified"}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4">
                    <Badge variant={c.role === "admin" ? "secondary" : "outline"} className="text-xs capitalize">
                      {c.role}
                    </Badge>
                  </td>
                  <td className="py-3 pr-4">{fmtSignedMoney(c.wallet_balance)}</td>
                  <td className="py-3 pr-4">${(c.total_spent ?? 0).toFixed(2)}</td>
                  <td className="py-3 pr-4 text-muted-foreground">{c.created_at ? fmtDateSG(c.created_at) : "—"}</td>
                  <td className="py-3" onClick={(e) => e.stopPropagation()}>
                    {/* Team accounts can only be changed by the Master account (server rule) — no buttons for anyone else. */}
                    {!canManageAccount || ((c.role === "admin" || c.role === "staff") && !isMaster) ? null : c.isDeleted ? (
                      <div className="flex gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs"
                          disabled={restore.isPending}
                          onClick={() => restore.mutate({ type: "user", id: c.id })}
                        >
                          <RotateCcw className="h-3 w-3 mr-1" /> Restore
                        </Button>
                        {isMaster && (
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-7 text-xs border-destructive/50 text-destructive hover:bg-destructive/10"
                            onClick={() => setHardDeleteTarget({ type: "user", id: c.id })}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => { setDeleteTarget(c); setDeleteReason(""); }}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>

      {/* Soft-delete reason dialog */}
      <Dialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete customer account?</DialogTitle>
            <DialogDescription>
              This soft-deletes {deleteTarget?.name || deleteTarget?.email}. Their data is kept but the account is disabled. An admin can restore it from Show Deleted; only the Master account can delete it permanently.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label>Reason (required)</Label>
            <Textarea
              placeholder="e.g. duplicate account, user request, abuse..."
              value={deleteReason}
              onChange={(e) => setDeleteReason(e.target.value)}
              rows={3}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              disabled={!deleteReason.trim() || deleteCustomer.isPending}
              onClick={async () => {
                if (!deleteTarget || !deleteReason.trim()) return;
                await deleteCustomer.mutateAsync({ userId: deleteTarget.id, reason: deleteReason.trim() });
                setDeleteTarget(null);
              }}
            >
              {deleteCustomer.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              Delete Account
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Hard-delete PIN dialog (master only) */}
      {hardDeleteTarget && (
        <PinDialog
          open={!!hardDeleteTarget}
          onOpenChange={(o) => !o && setHardDeleteTarget(null)}
          loading={hardDelete.isPending}
          onConfirm={(pin) =>
            hardDelete.mutate(
              { type: hardDeleteTarget.type, id: hardDeleteTarget.id, pin },
              { onSuccess: () => setHardDeleteTarget(null) }
            )
          }
        />
      )}
    </Card>
  );
}

function CreateCustomerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { toast } = useToast();
  const createCustomer = useAdminCreateCustomer();
  const [legalName, setLegalName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");

  const reset = () => {
    setLegalName(""); setEmail(""); setPassword(""); setPhone(""); setDateOfBirth("");
  };

  const maxDob = (() => {
    const d = new Date();
    d.setFullYear(d.getFullYear() - 16);
    return d.toISOString().split("T")[0];
  })();

  const canSubmit = legalName.trim() && email.trim() && password.length >= 6 && dateOfBirth;

  const handleSubmit = () => {
    if (!canSubmit) return;
    createCustomer.mutate(
      { legalName: legalName.trim(), email: email.trim(), password, phone: phone.trim() || undefined, dateOfBirth },
      {
        onSuccess: (data: any) => {
          toast({ title: "Customer account created", description: `${legalName.trim()} — Short ID ${data?.user?.shortId ?? "—"}` });
          reset();
          onOpenChange(false);
        },
        onError: (err: Error) => {
          toast({ title: "Failed to create account", description: err.message, variant: "destructive" });
        },
      }
    );
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-primary" /> Create Customer Account</DialogTitle>
          <DialogDescription>
            For walk-in guests who can't or don't want to use Singpass. Verify their ID in person first — the account is created pre-verified.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="cc-name">Full Legal Name</Label>
            <Input id="cc-name" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="As shown on their ID" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-dob">Date of Birth</Label>
            <Input id="cc-dob" type="date" value={dateOfBirth} max={maxDob} onChange={(e) => setDateOfBirth(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-email">Email</Label>
            <Input id="cc-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-password">Password</Label>
            <Input id="cc-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} placeholder="At least 6 characters" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cc-phone">Phone Number <span className="text-muted-foreground font-normal">(optional)</span></Label>
            <Input id="cc-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 91234567" />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={createCustomer.isPending}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || createCustomer.isPending}>
            {createCustomer.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
            Create Account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// Drill-down for a wallet transaction row — resolves what it actually was
// (booking, timer-session invoice, walk-in session, F&B order, or nothing
// more specific than the raw transaction) and renders the right detail view.
function WalletTransactionDetailDialog({ transaction, onClose }: { transaction: any | null; onClose: () => void }) {
  const txId = transaction?._id || transaction?.id || null;

  const { data: resolved, isLoading } = useQuery({
    queryKey: ["wallet-tx-resolve", txId],
    queryFn: async () => {
      const res = await apiFetch(`/api/admin/transactions/${txId}/resolve`);
      if (!res.ok) throw new Error("Failed to load transaction details");
      return res.json();
    },
    enabled: !!txId,
  });

  if (!transaction) return null;

  // Booking — reuse the existing admin booking detail dialog as-is.
  if (resolved?.kind === "booking") {
    return <AdminBookingDetailDialog booking={resolved.data} open onOpenChange={(o) => !o && onClose()} />;
  }

  // Timer-session invoice (admin pro-rate table) — reuse InvoiceDetailDialog directly.
  if (resolved?.kind === "timer_session") {
    // No Delete here — invoices are deleted (admin only) from Bookings → Invoices.
    return <InvoiceDetailDialog session={{ ...resolved.data, _walkin: false }} onClose={onClose} />;
  }

  // Walk-in session — shape it the same way InvoicesTab does before handing to InvoiceDetailDialog.
  if (resolved?.kind === "walkin_session") {
    const s = resolved.data;
    const shaped = {
      ...s,
      _walkin: true,
      startedAt: s.startedAt ?? s.startTime,
      endedAt: s.stoppedAt ?? s.endedAt ?? s.endTime,
      durationSeconds:
        s.durationSeconds ??
        (s.durationMinutes ? s.durationMinutes * 60 : undefined) ??
        (s.startedAt && (s.stoppedAt || s.endedAt)
          ? Math.max(0, Math.floor((new Date(s.stoppedAt || s.endedAt).getTime() - new Date(s.startedAt).getTime()) / 1000))
          : 0),
      amountCharged: s.amountCharged ?? s.totalCost ?? s.runningCost ?? 0,
      tableName: s.tableName || (s.tableId ? getTableLabel(s.tableId) : ""),
    };
    return <InvoiceDetailDialog session={shaped} onClose={onClose} />;
  }

  // F&B order or unresolved/plain transaction — simple inline view.
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {resolved?.kind === "fnb_order" ? "F&B Order Details" : "Transaction Details"}
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading...</p>
        ) : resolved?.kind === "fnb_order" ? (
          (() => {
            const o = resolved.data;
            return (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div><p className="text-muted-foreground text-xs">Product</p><p className="font-medium">{o.productName || o.productId?.name}</p></div>
                  <div><p className="text-muted-foreground text-xs">Category</p><p className="font-medium capitalize">{String(o.productCategory || o.productId?.category || "—").replace(/_/g, " ")}</p></div>
                  <div><p className="text-muted-foreground text-xs">Total Price</p><p className="font-medium">${Number(o.totalPrice ?? 0).toFixed(2)}</p></div>
                  <div><p className="text-muted-foreground text-xs">Payment Method</p><p className="font-medium capitalize">{o.paymentMethod}</p></div>
                  <div><p className="text-muted-foreground text-xs">Table</p><p className="font-medium">{o.tableName || "—"}</p></div>
                  <div><p className="text-muted-foreground text-xs">Status</p><p className="font-medium capitalize">{o.status}</p></div>
                  <div><p className="text-muted-foreground text-xs">Ordered</p><p className="font-medium">{fmtDateTimeSG(o.createdAt)}</p></div>
                  {o.servedAt && <div><p className="text-muted-foreground text-xs">Served At</p><p className="font-medium">{fmtDateTimeSG(o.servedAt)}</p></div>}
                  {o.servedBy?.name && <div><p className="text-muted-foreground text-xs">Served By</p><p className="font-medium">{o.servedBy.name}</p></div>}
                  {o.cancelReason && <div className="col-span-2"><p className="text-muted-foreground text-xs">Cancel Reason</p><p className="font-medium">{o.cancelReason}</p></div>}
                </div>
              </div>
            );
          })()
        ) : (
          (() => {
            const t = resolved?.data || transaction;
            return (
              <div className="space-y-3 text-sm">
                <div className="grid grid-cols-2 gap-3">
                  <div><p className="text-muted-foreground text-xs">Type</p><p className="font-medium">{({ topup: "Top Up", payment: "Payment", refund: "Refund", admin_charge: "Wallet Charge" } as Record<string, string>)[t.type] || String(t.type || "—").replace(/_/g, " ")}</p></div>
                  <div><p className="text-muted-foreground text-xs">Method</p><p className="font-medium capitalize">{t.method}</p></div>
                  <div><p className="text-muted-foreground text-xs">Amount</p><p className="font-medium">${Math.abs(Number(t.amount) || 0).toFixed(2)}</p></div>
                  <div><p className="text-muted-foreground text-xs">Status</p><p className="font-medium capitalize">{t.status}</p></div>
                  <div><p className="text-muted-foreground text-xs">Date</p><p className="font-medium">{fmtDateTimeSG(t.createdAt || t.created_at)}</p></div>
                </div>
                {t.description && (
                  <div><p className="text-muted-foreground text-xs">Description</p><p className="font-medium">{t.description}</p></div>
                )}
                {t.type === "payment" && (
                  <p className="text-xs text-muted-foreground pt-1">No linked order, booking, or session found for this transaction.</p>
                )}
              </div>
            );
          })()
        )}
      </DialogContent>
    </Dialog>
  );
}

// Money with the sign in front: −$43.98, not $-43.98.
const fmtSignedMoney = (n: any) => { const v = Number(n ?? 0) || 0; return `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(2)}`; };

function CustomerDetail({ customer, onBack }: { customer: any; onBack: () => void }) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { user: authUser } = useAuth();
  const isFullAdmin = authUser?.isAdmin ?? false;
  // Wallet/points, email, password: admin and master only (the server enforces this too).
  const canManageAccount = authUser?.role === "admin";
  // Staff may edit a customer's details, but not a team (staff/admin) account's.
  const isCustomerAccount = customer.role !== "admin" && customer.role !== "staff";
  const updateWallet = useUpdateCustomerWallet();
  const updateProfile = useUpdateCustomerProfile();
  const updateEmail = useUpdateCustomerEmail();
  const [changeEmailOpen, setChangeEmailOpen] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailReason, setEmailReason] = useState("");
  const { data: bookings, isLoading: bookingsLoading } = useCustomerBookings(customer.user_id);
  const { data: walletHistory } = useCustomerWalletHistory(customer.user_id);
  // Who verified this account — asked for directly (the shared activity-log list only holds recent entries).
  const { data: verifyLogs } = useQuery({
    queryKey: ["customer-verify-log", customer.user_id],
    enabled: !!customer.user_id,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await apiFetch(`/api/logs/admin?action=verify_user&targetUserId=${customer.user_id}&limit=1`);
      if (!res.ok) return [];
      return res.json();
    },
  });
  const { data: allCustomers } = useAdminCustomers("");
  const { data: tablesList } = useAdminTables();
  const [selectedWalletTx, setSelectedWalletTx] = useState<any | null>(null);

  const verifyInfo = (() => {
    if (customer.kyc_source === "singpass") {
      return { name: "Singpass", isSingpass: true, at: customer.verified_at };
    }
    const lookupName = (id: string) => {
      if (!id || !Array.isArray(allCustomers)) return null;
      const u = allCustomers.find((u: any) => u.user_id === id || u.id === id);
      return u?.legal_name || u?.name || u?.email || null;
    };
    if (customer.verified_by) {
      const raw = String(customer.verified_by);
      const looksLikeId = /^[a-f0-9]{16,}$/i.test(raw) || /^[0-9a-f-]{20,}$/i.test(raw);
      const resolved = looksLikeId ? lookupName(raw) : null;
      return { name: resolved || raw, at: customer.verified_at };
    }
    const logs = Array.isArray(verifyLogs) ? verifyLogs : [];
    const entry = logs.find((l: any) => l.action === "verify_user");
    if (!entry) return null;
    const adminId = typeof entry.adminId === "object" ? entry.adminId?._id : entry.adminId;
    const adminName = typeof entry.adminId === "object"
      ? (entry.adminId?.legalName || entry.adminId?.legal_name || entry.adminId?.name || entry.adminId?.email)
      : lookupName(adminId);
    return { name: adminName || adminId || "Admin", at: entry.createdAt };
  })();
  const [editing, setEditing] = useState(false);
  const [editDetailsOpen, setEditDetailsOpen] = useState(false);
  const [selectedBooking, setSelectedBooking] = useState<any | null>(null);
  const [chargeOpen, setChargeOpen] = useState(false);

  // Re-verify (set legal name) state
  const [reVerifyOpen, setReVerifyOpen] = useState(false);
  const [reVerifyName, setReVerifyName] = useState("");
  const [reVerifyDob, setReVerifyDob] = useState("");
  const [reVerifying, setReVerifying] = useState(false);
  const [reVerifyReason, setReVerifyReason] = useState("");
  // D114: an unverified customer can be verified by staff (after an ID check); changing a verified
  // legal name/DOB is admin-only with a reason. Team accounts follow the admin/master rules (server).
  const alreadyVerified = !!customer.isVerified;
  const canSetLegalName = canManageAccount || (!alreadyVerified && isCustomerAccount);

  const handleReVerify = async () => {
    if (!reVerifyName.trim() || !reVerifyDob) {
      toast({ title: "Missing fields", description: "Legal name and date of birth are required", variant: "destructive" });
      return;
    }
    if (alreadyVerified && reVerifyReason.trim().length < 5) {
      toast({ title: "Reason required", description: "Say why a verified legal name or date of birth is changing (at least 5 characters).", variant: "destructive" });
      return;
    }
    try {
      setReVerifying(true);
      const res = await apiFetch("/api/admin/verify-user", {
        method: "POST",
        body: JSON.stringify({ userId: customer.user_id, legalName: reVerifyName.trim(), dateOfBirth: reVerifyDob, ...(alreadyVerified ? { reason: reVerifyReason.trim() } : {}) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || data.message || "Failed");
      }
      toast({ title: alreadyVerified ? "Legal name updated" : "Customer verified" });
      setReVerifyOpen(false);
      queryClient.invalidateQueries({ queryKey: ["admin-customers"] });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setReVerifying(false);
    }
  };

  // Reset password state
  const [resetPasswordOpen, setResetPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resettingPassword, setResettingPassword] = useState(false);

  const fmtDob = (v: any) => {
    if (!v) return "—";
    const s = String(v).slice(0, 10);
    const [y, m, d] = s.split("-");
    if (!y || !m || !d) return s;
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const mi = parseInt(m, 10) - 1;
    if (mi < 0 || mi > 11) return s;
    return `${d.padStart(2, "0")} ${months[mi]} ${y}`;
  };
  const [editName, setEditName] = useState(customer.name ?? "");
  const [editPhone, setEditPhone] = useState(customer.phone ?? "");
  const [editDob, setEditDob] = useState(
    customer.date_of_birth ? String(customer.date_of_birth).slice(0, 10) : ""
  );

  const openEditDetails = () => {
    setEditName(customer.name ?? "");
    setEditPhone(customer.phone ?? "");
    setEditDob(customer.date_of_birth ? String(customer.date_of_birth).slice(0, 10) : "");
    setEditDetailsOpen(true);
  };

  const saveDetails = async () => {
    const origName = (customer.name ?? "").trim();
    const origPhone = (customer.phone ?? "").trim();
    const origDob = customer.date_of_birth ? String(customer.date_of_birth).slice(0, 10) : "";

    const newName = editName.trim();
    const newPhone = editPhone.trim();
    const newDob = editDob || "";

    const payload: Parameters<typeof updateProfile.mutateAsync>[0] = { userId: customer.user_id };
    if (newName !== origName) payload.name = newName;
    if (newPhone !== origPhone) payload.phone = newPhone;
    if (newDob !== origDob) payload.dateOfBirth = newDob;

    // Nothing changed — just close
    if (Object.keys(payload).length === 1) {
      setEditDetailsOpen(false);
      return;
    }

    try {
      await updateProfile.mutateAsync(payload);
      setEditDetailsOpen(false);
    } catch {/* toast handled in hook */}
  };

  // Wallet editing state
  const [walletMode, setWalletMode] = useState<"exact" | "delta">("delta");
  const [walletExact, setWalletExact] = useState(String(customer.wallet_balance));
  const [walletDelta, setWalletDelta] = useState("0");

  // Points editing state — mirrors wallet
  const [pointsMode, setPointsMode] = useState<"exact" | "delta">("delta");
  const [pointsExact, setPointsExact] = useState(String(customer.reward_points ?? 0));
  const [pointsDelta, setPointsDelta] = useState("0");
  const [walletReason, setWalletReason] = useState("");

  const openWalletEdit = () => {
    setWalletMode("delta"); setWalletExact(String(customer.wallet_balance ?? 0)); setWalletDelta("0");
    setPointsMode("delta"); setPointsExact(String(customer.reward_points ?? 0)); setPointsDelta("0");
    setWalletReason("");
    setEditing(true);
  };

  const saveEdit = () => {
    const bad = (msg: string) => toast({ title: "Check the amounts", description: msg, variant: "destructive" });
    const payload: Parameters<typeof updateWallet.mutate>[0] = { userId: customer.user_id, reason: walletReason.trim() };
    const curWallet = Number(customer.wallet_balance ?? 0);
    const curPoints = Number(customer.reward_points ?? 0);
    if (walletMode === "exact") {
      const v = Number(walletExact);
      if (walletExact.trim() === "" || !Number.isFinite(v) || v < 0) return bad("The exact wallet balance must be a number of 0 or more.");
      if (Math.round(v * 100) !== Math.round(curWallet * 100)) { payload.walletBalance = Math.round(v * 100) / 100; payload.expectedWalletBalance = curWallet; }
    } else {
      const d = Number(walletDelta);
      if (walletDelta.trim() === "" || !Number.isFinite(d)) return bad("The wallet adjustment must be a number.");
      if (d !== 0) payload.walletDelta = Math.round(d * 100) / 100;
    }
    if (pointsMode === "exact") {
      const p = Number(pointsExact);
      if (pointsExact.trim() === "" || !Number.isInteger(p) || p < 0) return bad("Exact points must be a whole number of 0 or more.");
      if (p !== curPoints) { payload.points = p; payload.expectedPoints = curPoints; }
    } else {
      const d = Number(pointsDelta);
      if (pointsDelta.trim() === "" || !Number.isInteger(d)) return bad("The points adjustment must be a whole number.");
      if (d !== 0) payload.pointsDelta = d;
    }
    if (payload.walletBalance === undefined && payload.walletDelta === undefined && payload.points === undefined && payload.pointsDelta === undefined) return bad("Nothing to change.");
    if (walletReason.trim().length < 5) return bad("Write a reason (at least 5 characters).");
    updateWallet.mutate(payload, { onSuccess: () => { setEditing(false); setWalletReason(""); } });
  };

  const handleResetPassword = async () => {
    if (newPassword !== confirmPassword) {
      toast({
        title: "Passwords don't match",
        description: "Please make sure both passwords are identical.",
        variant: "destructive",
      });
      return;
    }
    if (newPassword.length < 8) {
      toast({
        title: "Password too short",
        description: "Password must be at least 8 characters.",
        variant: "destructive",
      });
      return;
    }

    setResettingPassword(true);
    try {
      const res = await apiFetch(`/api/users/${customer.user_id}/reset-password`, {
        method: "PATCH",
        body: JSON.stringify({ newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || data.message || "Failed to reset password");
      }
      toast({ title: "Password reset successfully" });
      setResetPasswordOpen(false);
      setNewPassword("");
      setConfirmPassword("");
    } catch (err: any) {
      toast({
        title: "Reset failed",
        description: err.message,
        variant: "destructive",
      });
    } finally {
      setResettingPassword(false);
    }
  };

  return (
    <div className="space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack}><ArrowLeft className="mr-2 h-4 w-4" /> Back to Customers</Button>

      {/* Profile Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 flex-wrap">
              <CardTitle>{customer.legal_name || customer.name || "No Name"}</CardTitle>
              {customer.shortId ? (
                <div className="flex items-center gap-1">
                  <span className="px-3 py-1 rounded-full bg-muted text-foreground border border-border font-mono text-sm font-semibold">
                    {customer.shortId}
                  </span>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 w-8 p-0"
                    title="Copy Short ID"
                    onClick={() => {
                      navigator.clipboard.writeText(String(customer.shortId));
                      toast({ title: "Short ID copied" });
                    }}
                  >
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              ) : null}
            </div>
            <div className="flex gap-2">
              {!editing && (
                <>
                  {(canManageAccount || isCustomerAccount) && (
                    <Button size="sm" variant="outline" onClick={openEditDetails}><Pencil className="mr-1 h-3 w-3" /> Edit Details</Button>
                  )}
                  {canManageAccount && (
                    <>
                      <Button size="sm" variant="outline" onClick={() => { setNewEmailInput(customer.email ?? ""); setEmailReason(""); setChangeEmailOpen(true); }}><Pencil className="mr-1 h-3 w-3" /> Change Email</Button>
                      <Button size="sm" variant="outline" onClick={openWalletEdit}><Pencil className="mr-1 h-3 w-3" /> Edit Wallet & Points</Button>
                      <Button size="sm" variant="outline" onClick={() => { setNewPassword(""); setConfirmPassword(""); setResetPasswordOpen(true); }}><Key className="mr-1 h-3 w-3" /> Reset Password</Button>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-sm">
            <div><p className="text-muted-foreground">Email</p><p className="font-medium">{customer.email}</p></div>
            <div><p className="text-muted-foreground">Phone</p><p className="font-medium">{customer.phone || "—"}</p></div>
            <div><p className="text-muted-foreground">Date of Birth</p><p className="font-medium">{fmtDob(customer.date_of_birth)}</p></div>
            <div><p className="text-muted-foreground">Joined</p><p className="font-medium">{fmtDateSG(customer.created_at)}</p></div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 text-sm">
            <div><p className="text-muted-foreground">Verified</p><p className="font-medium">{customer.isVerified ? <Badge>Yes</Badge> : <Badge variant="destructive">No</Badge>}</p></div>
            <div><p className="text-muted-foreground">Role</p><p className="font-medium capitalize">{customer.role}</p></div>
            <div>
              <p className="text-muted-foreground">Verified By</p>
              <p className="font-medium">
                {verifyInfo ? (
                  verifyInfo.isSingpass ? (
                    <span className="inline-flex items-center gap-1">
                      <Badge className="bg-blue-600 text-white text-xs px-2 py-0">Singpass</Badge>
                    </span>
                  ) : verifyInfo.name
                ) : (customer.isVerified ? "—" : "Not verified")}
                {verifyInfo?.at && (
                  <span className="block text-xs text-muted-foreground">{fmtDateTimeSG(verifyInfo.at)}</span>
                )}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Legal Name</p>
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-medium">{customer.legal_name || <span className="text-muted-foreground">—</span>}</p>
                {canSetLegalName && (
                  <Button size="sm" variant="outline" className="h-6 text-xs px-2" onClick={() => { setReVerifyName(customer.legal_name || ""); setReVerifyDob(customer.date_of_birth ? String(customer.date_of_birth).slice(0, 10) : ""); setReVerifyReason(""); setReVerifyOpen(true); }}>
                    {alreadyVerified ? "Edit" : "Verify"}
                  </Button>
                )}
              </div>
            </div>
            {isFullAdmin && (
              <div>
                <p className="text-muted-foreground">Allow Negative Balance</p>
                <div className="flex items-center gap-2 pt-1">
                  <Switch
                    checked={!!customer.allow_negative_balance}
                    disabled={updateProfile.isPending || !canManageAccount}
                    onCheckedChange={(checked) => {
                      updateProfile.mutate({ userId: customer.user_id, allowNegativeBalance: checked });
                    }}
                  />
                  <span className="text-xs text-muted-foreground">
                    For shared accounts (e.g. Guest Account Table N){!canManageAccount && " — only an admin can change this"}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Re-verify / Set Legal Name dialog */}
          <Dialog open={reVerifyOpen} onOpenChange={setReVerifyOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{alreadyVerified ? "Change Legal Name" : "Verify Customer"}</DialogTitle>
                <DialogDescription>
                  {alreadyVerified
                    ? "This account is already verified. Only change it to correct a mistake — your reason and the old details are kept in the log."
                    : "Check the customer's ID in person, then enter the name and date of birth exactly as shown."}
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-3 pt-2">
                <div className="space-y-1">
                  <Label>Full Legal Name</Label>
                  <Input value={reVerifyName} onChange={e => setReVerifyName(e.target.value)} placeholder="e.g. TAN AH KOW" />
                </div>
                <div className="space-y-1">
                  <Label>Date of Birth</Label>
                  <Input type="date" value={reVerifyDob} onChange={e => setReVerifyDob(e.target.value)} />
                </div>
                {alreadyVerified && (
                  <div className="space-y-1">
                    <Label>Reason for the change</Label>
                    <Textarea value={reVerifyReason} onChange={e => setReVerifyReason(e.target.value)} placeholder="e.g. Name misspelt — checked against NRIC (min 5 characters)" rows={2} maxLength={300} />
                  </div>
                )}
                <div className="flex gap-2 pt-1">
                  <Button onClick={handleReVerify} disabled={reVerifying || !reVerifyName.trim() || !reVerifyDob || (alreadyVerified && reVerifyReason.trim().length < 5)}>
                    {reVerifying ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : null} Save
                  </Button>
                  <Button variant="ghost" onClick={() => setReVerifyOpen(false)}>Cancel</Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {editing ? (
            <div className="pt-3 border-t border-border space-y-4">
              {/* Wallet Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold">Wallet Balance (Current: {fmtSignedMoney(customer.wallet_balance)})</Label>
                  <div className="flex gap-1">
                    <Button size="sm" variant={walletMode === "delta" ? "default" : "outline"} onClick={() => setWalletMode("delta")} className="text-xs h-7">+/− Adjust</Button>
                    <Button size="sm" variant={walletMode === "exact" ? "default" : "outline"} onClick={() => setWalletMode("exact")} className="text-xs h-7">Set Exact</Button>
                  </div>
                </div>
                {walletMode === "exact" ? (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Set wallet balance to:</Label>
                    <Input type="number" step="0.01" min="0" value={walletExact} onChange={(e) => setWalletExact(e.target.value)} placeholder="e.g. 50.00" />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Add or subtract from wallet (use negative to deduct):</Label>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setWalletDelta(String(parseFloat(walletDelta || "0") - 10))}>−$10</Button>
                      <Button size="sm" variant="outline" onClick={() => setWalletDelta(String(parseFloat(walletDelta || "0") - 5))}>−$5</Button>
                      <Input type="number" step="0.01" value={walletDelta} onChange={(e) => setWalletDelta(e.target.value)} className="w-28" placeholder="0.00" />
                      <Button size="sm" variant="outline" onClick={() => setWalletDelta(String(parseFloat(walletDelta || "0") + 5))}>+$5</Button>
                      <Button size="sm" variant="outline" onClick={() => setWalletDelta(String(parseFloat(walletDelta || "0") + 10))}>+$10</Button>
                    </div>
                    {parseFloat(walletDelta) !== 0 && (
                      <p className="text-xs text-muted-foreground">
                        New balance: <strong>${((customer.wallet_balance ?? 0) + parseFloat(walletDelta || "0")).toFixed(2)}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Points Section */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="font-semibold">Reward Points (Current: {customer.reward_points ?? 0})</Label>
                  <div className="flex gap-1">
                    <Button size="sm" variant={pointsMode === "delta" ? "default" : "outline"} onClick={() => setPointsMode("delta")} className="text-xs h-7">+/− Adjust</Button>
                    <Button size="sm" variant={pointsMode === "exact" ? "default" : "outline"} onClick={() => setPointsMode("exact")} className="text-xs h-7">Set Exact</Button>
                  </div>
                </div>
                {pointsMode === "exact" ? (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Set points to:</Label>
                    <Input type="number" step="1" min="0" value={pointsExact} onChange={(e) => setPointsExact(e.target.value)} placeholder="e.g. 5000" />
                  </div>
                ) : (
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Add or subtract points (use negative to deduct):</Label>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setPointsDelta(String(parseInt(pointsDelta || "0", 10) - 1000))}>−1000</Button>
                      <Button size="sm" variant="outline" onClick={() => setPointsDelta(String(parseInt(pointsDelta || "0", 10) - 100))}>−100</Button>
                      <Input type="number" step="1" value={pointsDelta} onChange={(e) => setPointsDelta(e.target.value)} className="w-28" placeholder="0" />
                      <Button size="sm" variant="outline" onClick={() => setPointsDelta(String(parseInt(pointsDelta || "0", 10) + 100))}>+100</Button>
                      <Button size="sm" variant="outline" onClick={() => setPointsDelta(String(parseInt(pointsDelta || "0", 10) + 1000))}>+1000</Button>
                    </div>
                    {parseInt(pointsDelta || "0", 10) !== 0 && (
                      <p className="text-xs text-muted-foreground">
                        New balance: <strong>{(customer.reward_points ?? 0) + parseInt(pointsDelta || "0", 10)}</strong>
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="space-y-1">
                <Label className="font-semibold">Reason</Label>
                <Textarea value={walletReason} onChange={(e) => setWalletReason(e.target.value)} placeholder="Why is the wallet or points changing? (min 5 characters — saved in the log and shown on the transaction)" rows={2} maxLength={300} />
              </div>

              <div className="flex gap-2">
                <Button size="sm" onClick={saveEdit} disabled={updateWallet.isPending || walletReason.trim().length < 5}>
                  {updateWallet.isPending ? <Loader2 className="mr-1 h-3 w-3 animate-spin" /> : <Check className="mr-1 h-3 w-3" />} Save Changes
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(false)}><X className="mr-1 h-3 w-3" /> Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="flex items-center justify-between gap-4 flex-wrap pt-2 border-t border-border text-sm">
              <div className="flex gap-6">
                <span>Wallet: <strong>{fmtSignedMoney(customer.wallet_balance)}</strong></span>
                <span>Total Spent: <strong>${(customer.total_spent ?? 0).toFixed(2)}</strong></span>
                <span>Points: <strong>{customer.reward_points ?? 0}</strong></span>
              </div>
              <Button size="sm" variant="outline" onClick={() => setChargeOpen(true)}>
                <DollarSign className="h-3.5 w-3.5 mr-1" /> Charge Wallet
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Booking History */}
      <Card>
        <CardHeader><CardTitle className="text-base">Booking History</CardTitle></CardHeader>
        <CardContent>
          {!bookings?.length ? (
            <p className="text-muted-foreground text-sm">No bookings.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-left">
                  <th className="pb-2 pr-4">Table</th>
                  <th className="pb-2 pr-4">Date</th>
                  <th className="pb-2 pr-4">Time</th>
                  <th className="pb-2 pr-4">Duration</th>
                  <th className="pb-2 pr-4">Price</th>
                  <th className="pb-2">Status</th>
                </tr></thead>
                <tbody>
                  {bookings.map((b: any) => (
                    <tr
                      key={b.id || b._id}
                      className="border-b border-border last:border-0 cursor-pointer hover:bg-muted/40 transition-colors"
                      onClick={() => setSelectedBooking(b)}
                    >
                      <td className="py-2 pr-4">{getTableLabel(b.tableId, tablesList as any, b)}</td>
                      <td className="py-2 pr-4">{fmtDateSG(b.startTime || b.start_time)}</td>
                      <td className="py-2 pr-4">{fmtTimeSG(b.startTime || b.start_time)}</td>
                      <td className="py-2 pr-4">{(() => { const s = b.startTime || b.start_time; const e = b.endTime || b.end_time; const mins = s && e ? Math.round((new Date(e).getTime() - new Date(s).getTime()) / 60000) : 0; const h = Math.floor(mins / 60); const m = mins % 60; return m > 0 ? `${h}h ${m}m` : `${h}h`; })()}</td>
                      <td className="py-2 pr-4">${(b.amount ?? b.finalPrice ?? b.final_price ?? b.price ?? 0).toFixed(2)}</td>
                      <td className="py-2"><Badge variant="outline" className="capitalize">{b.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Wallet History */}
      <Card>
        <CardHeader><CardTitle className="text-base">Wallet Transactions{customer.shortId ? <span className="text-muted-foreground font-normal"> — Reference: <span className="font-mono">{customer.shortId}</span></span> : null}</CardTitle></CardHeader>
        <CardContent>
          {(() => {
            const txs = Array.isArray(walletHistory) ? walletHistory : (walletHistory?.transactions ?? []);
            if (!txs.length) return <p className="text-muted-foreground text-sm">No wallet activity yet</p>;
            return (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {txs.map((t: any) => {
                  const amt = typeof t.amount === "number" ? t.amount : Number(t.amount) || 0;
                  const txType = t.type || "unknown";
                  const dateStr = t.createdAt || t.created_at || "";
                  const direction = t.direction || (txType === "payment" ? "debit" : "credit");
                  const isCredit = direction === "credit";
                  const method = t.method || "—";
                  const typeLabel = txType === "topup" ? "Top Up" : txType === "payment" ? "Payment" : txType === "refund" ? "Refund" : txType === "admin_charge" ? "Wallet Charge" : String(txType).replace(/_/g, " ");
                  const badgeClass = txType === "topup"
                    ? "bg-green-500/15 text-green-600 border-green-500/30"
                    : txType === "payment" || txType === "admin_charge"
                    ? "bg-destructive/15 text-destructive border-destructive/30"
                    : "bg-amber-500/15 text-amber-600 border-amber-500/30";
                  return (
                    <button
                      type="button"
                      key={t._id || t.id}
                      onClick={() => setSelectedWalletTx(t)}
                      className="w-full flex justify-between items-center text-sm border-b border-border pb-2 last:border-0 text-left hover:bg-muted/40 rounded-md px-1 -mx-1 transition-colors"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className={badgeClass}>{typeLabel}</Badge>
                          <span className="text-xs text-muted-foreground capitalize">{method}</span>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">{fmtDateTimeSG(dateStr)}</p>
                      </div>
                      <div className="text-right">
                        <p className={isCredit ? "text-green-600 font-medium" : "text-destructive font-medium"}>
                          {isCredit ? "+" : "-"}${Math.abs(amt).toFixed(2)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <WalletTransactionDetailDialog transaction={selectedWalletTx} onClose={() => setSelectedWalletTx(null)} />

      {/* Rewards */}
      <CustomerRewardsSection userId={customer.user_id} />

      <Dialog open={editDetailsOpen} onOpenChange={(o) => { if (!o) setEditDetailsOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Customer Details</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cust-name">Name</Label>
              <Input id="cust-name" value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cust-phone">Phone</Label>
              <Input id="cust-phone" type="tel" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="e.g. 91234567" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cust-dob">Date of Birth</Label>
              <Input id="cust-dob" type="date" value={editDob} onChange={(e) => setEditDob(e.target.value)} />
            </div>
            <p className="text-xs text-muted-foreground">Changes will be recorded in the activity log.</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDetailsOpen(false)} disabled={updateProfile.isPending}>Cancel</Button>
            <Button onClick={saveDetails} disabled={updateProfile.isPending}>
              {updateProfile.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Change Email Dialog */}
      <Dialog open={changeEmailOpen} onOpenChange={(o) => { if (!o) setChangeEmailOpen(false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Email</DialogTitle>
            <DialogDescription>
              Current email: <span className="font-medium">{customer.email}</span>
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-email">New Email</Label>
              <Input
                id="new-email"
                type="email"
                value={newEmailInput}
                onChange={(e) => setNewEmailInput(e.target.value)}
                placeholder="new@email.com"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email-reason">Reason (required)</Label>
              <Textarea
                id="email-reason"
                value={emailReason}
                onChange={(e) => setEmailReason(e.target.value)}
                placeholder="e.g. user requested email change, typo correction..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setChangeEmailOpen(false)} disabled={updateEmail.isPending}>Cancel</Button>
            <Button
              disabled={!newEmailInput.trim() || !emailReason.trim() || updateEmail.isPending}
              onClick={async () => {
                try {
                  await updateEmail.mutateAsync({ userId: customer.user_id, email: newEmailInput.trim(), reason: emailReason.trim() });
                  setChangeEmailOpen(false);
                } catch {/* toast handled in hook */}
              }}
            >
              {updateEmail.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Update Email
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={resetPasswordOpen} onOpenChange={(o) => { if (!o) { setResetPasswordOpen(false); setNewPassword(""); setConfirmPassword(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Customer Password</DialogTitle>
            <DialogDescription>
              Set a new password for {customer.legal_name || customer.name || "this customer"}.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
                minLength={8}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">Confirm Password</Label>
              <Input
                id="confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                minLength={8}
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => { setResetPasswordOpen(false); setNewPassword(""); setConfirmPassword(""); }}
              disabled={resettingPassword}
            >
              Cancel
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={resettingPassword || !newPassword || !confirmPassword}
            >
              {resettingPassword ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Key className="mr-2 h-4 w-4" />}
              Reset Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AdminBookingDetailDialog
        // Bookings listed on a profile belong to this customer — give the dialog their name/email.
        booking={selectedBooking ? { customerName: customer.legal_name || customer.name, customerEmail: customer.email, shortId: customer.shortId, ...selectedBooking } : null}
        open={!!selectedBooking}
        onOpenChange={(open) => { if (!open) setSelectedBooking(null); }}
      />

      <ChargeWalletDialog
        open={chargeOpen}
        onOpenChange={setChargeOpen}
        userId={customer.user_id}
        customerName={customer.name || customer.email}
        currentBalance={Number(customer.wallet_balance ?? 0)}
        defaultCategory="fnb"
        accountAllowsNegative={!!customer.allow_negative_balance}
      />
    </div>
  );
}

function CampaignImagePicker({ preview, onChange }: { preview: string | null; onChange: (file: File | null, preview: string | null) => void }) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    if (file) {
      const reader = new FileReader();
      reader.onload = (ev) => onChange(file, ev.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      onChange(null, null);
    }
  };
  return (
    <div className="space-y-1.5">
      <Label>Image (optional)</Label>
      <input type="file" accept="image/*" onChange={handleChange} className="block w-full text-sm text-muted-foreground file:mr-3 file:py-1.5 file:px-3 file:rounded-md file:border-0 file:text-xs file:bg-accent/10 file:text-accent hover:file:bg-accent/20 cursor-pointer" />
      {preview && <img src={preview} alt="preview" className="mt-2 max-h-36 rounded-lg object-contain border border-border/40" />}
    </div>
  );
}

function CampaignFormFields({ form, setForm, imagePreview, onImageChange }: {
  form: { title: string; body: string; buttonLabel: string; buttonUrl: string };
  setForm: (f: any) => void;
  imagePreview: string | null;
  onImageChange: (file: File | null, preview: string | null) => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label>Title</Label>
        <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Grand Opening Sale" />
      </div>
      <div className="space-y-1.5">
        <Label>Message</Label>
        <Textarea rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="Tell your members what's happening…" />
      </div>
      <CampaignImagePicker preview={imagePreview} onChange={onImageChange} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Button Label (optional)</Label>
          <Input value={form.buttonLabel} onChange={(e) => setForm({ ...form, buttonLabel: e.target.value })} placeholder="e.g. Learn More" />
        </div>
        <div className="space-y-1.5">
          <Label>Button URL (optional)</Label>
          <Input value={form.buttonUrl} onChange={(e) => setForm({ ...form, buttonUrl: e.target.value })} placeholder="https://…" />
        </div>
      </div>
    </>
  );
}

function CampaignsTab() {
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: allCampaigns = [], create, update, toggle, restore, remove } = useAdminCampaigns(showDeleted);
  // "Show deleted" lists only deleted campaigns; the normal view only active ones.
  const campaigns = allCampaigns.filter((c: any) => (showDeleted ? isRecordDeleted(c) : !isRecordDeleted(c)));

  const [form, setForm] = useState({ title: "", body: "", buttonLabel: "", buttonUrl: "" });
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ title: "", body: "", buttonLabel: "", buttonUrl: "" });
  const [editImageFile, setEditImageFile] = useState<File | null>(null);
  const [editImagePreview, setEditImagePreview] = useState<string | null>(null);

  const startEdit = (c: any) => {
    setEditingId(c._id);
    setEditForm({ title: c.title ?? "", body: c.body ?? "", buttonLabel: c.buttonLabel ?? "", buttonUrl: c.buttonUrl ?? "" });
    setEditImageFile(null);
    setEditImagePreview(c.imageData || c.imageUrl || null);
  };

  const handleCreate = () => {
    if (!form.title.trim() && !form.body.trim() && !imageFile) return;
    create.mutate({ title: form.title, body: form.body, imageFile, buttonLabel: form.buttonLabel || null, buttonUrl: form.buttonUrl || null }, {
      onSuccess: () => { setForm({ title: "", body: "", buttonLabel: "", buttonUrl: "" }); setImageFile(null); setImagePreview(null); },
    });
  };

  const handleUpdate = (id: string) => {
    update.mutate({ id, data: { title: editForm.title, body: editForm.body, imageFile: editImageFile, buttonLabel: editForm.buttonLabel || null, buttonUrl: editForm.buttonUrl || null } }, {
      onSuccess: () => setEditingId(null),
    });
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader><CardTitle>New Campaign</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <CampaignFormFields form={form} setForm={setForm} imagePreview={imagePreview}
            onImageChange={(f, p) => { setImageFile(f); setImagePreview(p); }} />
          <div className="flex justify-end pt-1">
            <Button onClick={handleCreate} disabled={(!form.title.trim() && !form.body.trim() && !imageFile) || create.isPending} className="bg-accent text-accent-foreground hover:bg-accent/90">
              Create Campaign
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle>All Campaigns</CardTitle>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <span>Show deleted</span>
              <Switch checked={showDeleted} onCheckedChange={setShowDeleted} />
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {campaigns.length === 0 && <p className="text-sm text-muted-foreground">{showDeleted ? "No deleted campaigns." : "No campaigns yet."}</p>}
          {campaigns.map((c: any) => (
            <div key={c._id} className={`rounded-lg border p-3 space-y-2 ${c.isDeleted ? "border-border/30 opacity-50" : c.isActive ? "border-accent/30 bg-accent/5" : "border-border/40"}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  {c.title && <p className={`font-medium text-sm ${c.isDeleted ? "line-through" : ""}`}>{c.title}</p>}
                  {c.body && <p className="text-xs text-muted-foreground whitespace-pre-wrap mt-0.5 line-clamp-2">{c.body}</p>}
                  {(c.imageData || c.imageUrl) && !c.title && !c.body && (
                    <p className="text-xs text-muted-foreground italic">Image only</p>
                  )}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {c.isDeleted ? (
                    <Button size="sm" variant="outline" className="h-7 text-xs px-2" loading={restore.isPending && restore.variables === c._id} onClick={() => restore.mutate(c._id)}>Restore</Button>
                  ) : (
                    <>
                      <Switch checked={c.isActive} onCheckedChange={() => toggle.mutate(c._id)} />
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-accent" onClick={() => editingId === c._id ? setEditingId(null) : startEdit(c)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive" loading={remove.isPending && remove.variables === c._id} onClick={() => remove.mutate(c._id)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
              {!c.isDeleted && <p className="text-xs text-muted-foreground">{c.isActive ? "Active — shows on next login" : "Inactive"}</p>}

              {editingId === c._id && (
                <div className="border-t border-border/40 pt-3 mt-2 space-y-3">
                  <CampaignFormFields form={editForm} setForm={setEditForm} imagePreview={editImagePreview}
                    onImageChange={(f, p) => { setEditImageFile(f); setEditImagePreview(p); }} />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>Cancel</Button>
                    <Button size="sm" onClick={() => handleUpdate(c._id)} disabled={update.isPending} className="bg-accent text-accent-foreground hover:bg-accent/90">Save</Button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function PricingTab() {
  const { user: authUser } = useAuth();
  // Pricing rules, public holidays and opening hours are admin-only to change (D125 — the server enforces it).
  const canEditPricing = (authUser as any)?.role === "admin";
  // Normal view: active rules only. "Show Deleted": deleted rules only.
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: allRules, create, remove, toggle, update } = useAdminPricingRules(showDeleted ? "all" : "default");
  const rules = (allRules || []).filter((r: any) => (showDeleted ? isRecordDeleted(r) : !isRecordDeleted(r)));
  const [showDeletedPH, setShowDeletedPH] = useState(false);
  const {
    data: holidays = [],
    create: createHoliday,
    remove: removeHoliday,
  } = useAdminPublicHolidays(showDeletedPH);

  const [form, setForm] = useState({
    name: "", start_time: "09:00", end_time: "23:00", hourly_rate: "16.25",
    priority: "0", weekdays: [...WEEKDAYS] as string[], specific_date: "", table_id: "",
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [detailRecord, setDetailRecord] = useState<any | null>(null);
  const [editForm, setEditForm] = useState({
    name: "", start_time: "", end_time: "", hourly_rate: "",
    priority: "", weekdays: [] as string[], specific_date: "",
  });
  const [phForm, setPhForm] = useState({ date: "", name: "" });

  const startEdit = (r: any) => {
    setEditingId(r.id);
    setEditForm({
      name: r.name,
      start_time: r.start_time,
      end_time: r.end_time,
      hourly_rate: String(r.hourly_rate),
      priority: String(r.priority),
      weekdays: [...(r.applies_to_weekdays as string[])],
      specific_date: r.specific_date || "",
    });
  };

  const saveEdit = () => {
    if (!editingId) return;
    update.mutate({
      id: editingId,
      name: editForm.name,
      start_time: editForm.start_time,
      end_time: editForm.end_time,
      hourly_rate: parseFloat(editForm.hourly_rate),
      applies_to_weekdays: editForm.weekdays,
      specific_date: editForm.specific_date || null,
      priority: parseInt(editForm.priority),
    });
    setEditingId(null);
  };

  const handleCreate = () => {
    create.mutate({
      name: form.name,
      start_time: form.start_time,
      end_time: form.end_time,
      hourly_rate: parseFloat(form.hourly_rate),
      applies_to_weekdays: form.weekdays,
      specific_date: form.specific_date || null,
      applies_to_table_id: form.table_id || null,
      priority: parseInt(form.priority),
      is_active: true,
    });
    setForm({ name: "", start_time: "09:00", end_time: "23:00", hourly_rate: "16.25", priority: "0", weekdays: [...WEEKDAYS], specific_date: "", table_id: "" });
  };

  const handleAddHoliday = () => {
    if (!phForm.date || !phForm.name.trim()) return;
    createHoliday.mutate({ date: phForm.date, name: phForm.name.trim() }, {
      onSuccess: () => setPhForm({ date: "", name: "" }),
    });
  };

  // Group holidays: upcoming vs past
  const today = new Date().toISOString().slice(0, 10);
  const upcomingHolidays = holidays.filter((h: any) => h.date >= today);
  const pastHolidays = holidays.filter((h: any) => h.date < today);

  return (
    <div className="space-y-6">

      {/* ── Public Holidays ── */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-amber-400" />
              Public Holidays
            </CardTitle>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={showDeletedPH} onCheckedChange={setShowDeletedPH} />
              <span>Show deleted</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Dates listed here (and their eves) will automatically use Fri–Sun pricing regardless of the calendar day.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add form */}
          {canEditPricing && <div className="flex gap-2 flex-wrap">
            <Input
              type="date"
              value={phForm.date}
              onChange={(e) => setPhForm({ ...phForm, date: e.target.value })}
              className="w-40"
            />
            <Input
              placeholder="Holiday name (e.g. National Day)"
              value={phForm.name}
              onChange={(e) => setPhForm({ ...phForm, name: e.target.value })}
              className="flex-1 min-w-40"
            />
            <Button
              onClick={handleAddHoliday}
              disabled={!phForm.date || !phForm.name.trim() || createHoliday.isPending}
              className="bg-accent text-accent-foreground hover:bg-accent/90"
            >
              Add
            </Button>
          </div>}

          {/* Upcoming holidays */}
          {upcomingHolidays.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Upcoming</p>
              {upcomingHolidays.map((h: any) => {
                // Compute eve date using UTC arithmetic (avoid local-timezone off-by-one)
                const [hy, hmo, hdy] = h.date.split("-").map(Number);
                const eveStr = new Date(Date.UTC(hy, hmo - 1, hdy - 1)).toISOString().slice(0, 10);
                const isDeleted = h.isDeleted === true;
                return (
                  <div key={h._id || h.date} className={`flex items-center justify-between rounded-lg border px-3 py-2 ${isDeleted ? "border-destructive/20 bg-destructive/5 opacity-60" : "border-amber-500/20 bg-amber-500/5"}`}>
                    <div className="flex items-center gap-3">
                      <div>
                        <p className={`text-sm font-medium ${isDeleted ? "line-through text-muted-foreground" : "text-foreground"}`}>{h.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {h.date} <span className="text-amber-400/70">· Eve: {eveStr}</span>
                          {!isDeleted && <span className="ml-2 text-amber-400">↑ Fri–Sun pricing</span>}
                          {isDeleted && <span className="ml-2 text-destructive/70">deleted</span>}
                        </p>
                      </div>
                    </div>
                    {!isDeleted && canEditPricing && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() => removeHoliday.mutate(h._id || h.id)}
                        disabled={removeHoliday.isPending}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Past holidays (compact) */}
          {pastHolidays.length > 0 && (
            <details className="group">
              <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground transition-colors list-none flex items-center gap-1">
                <span>{pastHolidays.length} past holiday{pastHolidays.length !== 1 ? "s" : ""}</span>
              </summary>
              <div className="mt-2 space-y-1">
                {pastHolidays.map((h: any) => {
                  const isDeleted = h.isDeleted === true;
                  return (
                    <div key={h._id || h.date} className={`flex items-center justify-between rounded-lg border px-3 py-1.5 ${isDeleted ? "border-destructive/20 opacity-40" : "border-border/30 opacity-50"}`}>
                      <p className={`text-xs text-muted-foreground ${isDeleted ? "line-through" : ""}`}>{h.date} — {h.name}{isDeleted ? " (deleted)" : ""}</p>
                      {!isDeleted && canEditPricing && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-6 w-6 p-0 text-muted-foreground hover:text-destructive"
                          onClick={() => removeHoliday.mutate(h._id || h.id)}
                          disabled={removeHoliday.isPending}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </details>
          )}

          {holidays.length === 0 && (
            <p className="text-sm text-muted-foreground">No public holidays configured.</p>
          )}
        </CardContent>
      </Card>

      {/* ── Add Pricing Rule ── */}
      {canEditPricing && <Card>
        <CardHeader><CardTitle>Add Pricing Rule</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Peak Hours" />
            </div>
            <div className="space-y-2">
              <Label>Start Time</Label>
              <Input type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>End Time</Label>
              <Input type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Hourly Rate ($)</Label>
              <Input type="number" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Input type="number" value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Specific Date (optional)</Label>
              <Input type="date" value={form.specific_date} onChange={(e) => setForm({ ...form, specific_date: e.target.value })} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Applies To</Label>
            <div className="flex flex-wrap gap-2">
              {WEEKDAYS.map((d) => (
                <button
                  key={d}
                  onClick={() => setForm({ ...form, weekdays: form.weekdays.includes(d) ? form.weekdays.filter((w) => w !== d) : [...form.weekdays, d] })}
                  className={`px-3 py-1 rounded-full text-xs border transition-all ${form.weekdays.includes(d) ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
                >
                  {d}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              To apply this rule on public holidays & eves, make sure <span className="text-amber-400">Fri, Sat, Sun</span> are selected — PH dates automatically match those days.
            </p>
          </div>
          <Button onClick={handleCreate} disabled={!form.name || create.isPending}>Create Rule</Button>
        </CardContent>
      </Card>}

      {/* ── Existing Rules ── */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Existing Rules</CardTitle>
          <Button
            size="sm"
            variant={showDeleted ? "secondary" : "outline"}
            onClick={() => setShowDeleted((v) => !v)}
          >
            {showDeleted ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
            {showDeleted ? "Back" : "Show Deleted"}
          </Button>
        </CardHeader>
        <CardContent>
          {!rules?.length ? <p className="text-muted-foreground text-sm">{showDeleted ? "No deleted pricing rules." : "No pricing rules."}</p> : (
            <div className="space-y-3">
              {rules.map((r: any) => {
                const deleted = isRecordDeleted(r);
                if (editingId === r.id && !deleted) {
                  return (
                    <div key={r.id} className="rounded-lg border border-border p-4">
                      <div className="space-y-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <div className="space-y-1">
                            <Label className="text-xs">Name</Label>
                            <Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Start Time</Label>
                            <Input type="time" value={editForm.start_time} onChange={(e) => setEditForm({ ...editForm, start_time: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">End Time</Label>
                            <Input type="time" value={editForm.end_time} onChange={(e) => setEditForm({ ...editForm, end_time: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Rate ($)</Label>
                            <Input type="number" value={editForm.hourly_rate} onChange={(e) => setEditForm({ ...editForm, hourly_rate: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Priority</Label>
                            <Input type="number" value={editForm.priority} onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })} />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Specific Date</Label>
                            <Input type="date" value={editForm.specific_date} onChange={(e) => setEditForm({ ...editForm, specific_date: e.target.value })} />
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-xs">Applies To</Label>
                          <div className="flex flex-wrap gap-2">
                            {WEEKDAYS.map((d) => (
                              <button
                                key={d}
                                onClick={() => setEditForm({ ...editForm, weekdays: editForm.weekdays.includes(d) ? editForm.weekdays.filter((w) => w !== d) : [...editForm.weekdays, d] })}
                                className={`px-3 py-1 rounded-full text-xs border transition-all ${editForm.weekdays.includes(d) ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground"}`}
                              >
                                {d}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" onClick={saveEdit} disabled={update.isPending}><Check className="mr-1 h-3 w-3" /> Save</Button>
                          <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}><X className="mr-1 h-3 w-3" /> Cancel</Button>
                        </div>
                      </div>
                    </div>
                  );
                }

                const rowCls = deleted
                  ? "rounded-lg border border-border p-4 text-muted-foreground cursor-pointer hover:bg-muted/30"
                  : "rounded-lg border border-border p-4";
                return (
                  <div
                    key={r.id}
                    className={rowCls}
                    onClick={deleted ? () => setDetailRecord(r) : undefined}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className={`font-medium ${deleted ? "line-through" : ""}`}>{r.name}</p>
                        <p className={`text-sm text-muted-foreground ${deleted ? "line-through" : ""}`}>
                          {r.start_time} – {r.end_time} · ${r.hourly_rate}/hr · Priority {r.priority}
                          {r.specific_date && ` · ${r.specific_date}`}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">{((r.applies_to_weekdays as string[]) || []).join(", ")}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {deleted ? (
                          <Badge variant="outline" className="bg-muted whitespace-nowrap">Deleted</Badge>
                        ) : !canEditPricing ? null : (
                          <>
                            <Button variant="ghost" size="sm" onClick={() => startEdit(r)}><Pencil className="h-4 w-4" /></Button>
                            <Switch checked={r.is_active} onCheckedChange={(v) => toggle.mutate({ id: r.id, is_active: v })} />
                            <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <OperatingHoursSection />

      <ReasonDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="Delete pricing rule?"
        description="This rule will be marked as deleted but retained for audit history."
        label="Reason for deletion"
        placeholder="e.g. superseded by new schedule"
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async (reason) => {
          if (!deleteTarget) return;
          try {
            await remove.mutateAsync({ id: deleteTarget.id, reason });
            setDeleteTarget(null);
          } catch {}
        }}
      />

      <Dialog open={!!detailRecord} onOpenChange={(o) => !o && setDetailRecord(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pricing Rule — {detailRecord?.name}</DialogTitle>
          </DialogHeader>
          {detailRecord && (
            <div className="space-y-3">
              <DeletedBanner info={getDeletedInfo(detailRecord)} />
              <div className="opacity-70 text-sm space-y-1.5">
                <DetailRow label="Name" value={detailRecord.name} />
                <DetailRow label="Time" value={`${detailRecord.start_time} – ${detailRecord.end_time}`} />
                <DetailRow label="Rate" value={`$${detailRecord.hourly_rate}/hr`} />
                <DetailRow label="Priority" value={String(detailRecord.priority)} />
                <DetailRow label="Weekdays" value={(detailRecord.applies_to_weekdays || []).join(", ") || "—"} />
                {detailRecord.specific_date && <DetailRow label="Specific Date" value={detailRecord.specific_date} />}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}


function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}


function PromosTab() {
  const { user: authUser } = useAuth();
  const isMaster = authUser?.isMaster ?? false;
  // Promo codes set prices: only an admin creates, changes or deletes them (D124 — the server enforces it).
  const canEditPromos = (authUser as any)?.role === "admin";
  const qc = useQueryClient();
  // Normal view: active codes only. "Show Deleted": deleted codes only.
  const [showDeleted, setShowDeleted] = useState(false);
  const { data: allPromos, create, toggle, remove, update } = useAdminPromoCodes(showDeleted ? "all" : "default");
  const promos = (allPromos || []).filter((p: any) => (showDeleted ? isRecordDeleted(p) : !isRecordDeleted(p)));
  const [form, setForm] = useState({
    code: "", discount_type: "percentage" as string, discount_value: "", minimum_spend: "",
    minimum_hours: "", max_discount_amount: "", usage_limit: "", per_user_limit: "", expiry_date: "",
    valid_days: [] as number[], valid_time_start: "", valid_time_end: "",
    exact_hours: "", staff_only: false,
  });
  const [deleteTarget, setDeleteTarget] = useState<any | null>(null);
  const [detailPromo, setDetailPromo] = useState<any | null>(null);
  const [editTarget, setEditTarget] = useState<any | null>(null);
  const restore = useRestoreRecord();
  const hardDelete = useHardDelete();
  const [hardDeleteTarget, setHardDeleteTarget] = useState<{ type: string; id: string } | null>(null);
  const [editForm, setEditForm] = useState({
    discount_type: "percentage", discount_value: "", minimum_spend: "",
    minimum_hours: "", max_discount_amount: "", usage_limit: "", per_user_limit: "", expiry_date: "",
    valid_days: [] as number[], valid_time_start: "", valid_time_end: "",
    exact_hours: "", staff_only: false, extra_rate: "", extra_time_start: "", extra_time_end: "",
  });

  const openEdit = (p: any) => {
    setEditTarget(p);
    setEditForm({
      discount_type: p.discount_type ?? "percentage",
      discount_value: String(p.discount_value ?? ""),
      minimum_spend: p.minimum_spend != null ? String(p.minimum_spend) : "",
      minimum_hours: p.minimum_hours != null ? String(p.minimum_hours) : "",
      max_discount_amount: p.max_discount_amount != null ? String(p.max_discount_amount) : "",
      usage_limit: p.usage_limit != null ? String(p.usage_limit) : "",
      per_user_limit: p.per_user_limit != null ? String(p.per_user_limit) : "",
      expiry_date: p.expiry_date ? new Date(p.expiry_date).toISOString().slice(0, 16) : "",
      valid_days: Array.isArray(p.valid_days) ? p.valid_days : [],
      valid_time_start: p.valid_time_start ?? "",
      valid_time_end: p.valid_time_end ?? "",
      exact_hours: p.exact_hours != null ? String(p.exact_hours) : "",
      staff_only: !!p.staff_only,
      extra_rate: p.extra_rate != null ? String(p.extra_rate) : "",
      extra_time_start: p.extra_time_start ?? "",
      extra_time_end: p.extra_time_end ?? "",
    });
  };

  const handleEdit = async () => {
    if (!editTarget) return;
    try { await update.mutateAsync({
      id: editTarget.id,
      data: {
        discount_type: editForm.discount_type,
        discount_value: parseFloat(editForm.discount_value),
        minimum_spend: editForm.minimum_spend ? parseFloat(editForm.minimum_spend) : null,
        minimum_hours: editForm.minimum_hours ? parseFloat(editForm.minimum_hours) : null,
        max_discount_amount: editForm.max_discount_amount ? parseFloat(editForm.max_discount_amount) : null,
        usage_limit: editForm.usage_limit ? parseInt(editForm.usage_limit) : null,
        per_user_limit: editForm.per_user_limit ? parseInt(editForm.per_user_limit) : null,
        expiry_date: editForm.expiry_date || null,
        valid_days: editForm.valid_days,
        valid_time_start: editForm.valid_time_start || null,
        valid_time_end: editForm.valid_time_end || null,
        exact_hours: editForm.exact_hours ? parseFloat(editForm.exact_hours) : null,
        staff_only: editForm.staff_only,
        extra_rate: editForm.extra_rate !== "" ? parseFloat(editForm.extra_rate) : null,
        extra_time_start: editForm.extra_time_start || null,
        extra_time_end: editForm.extra_time_end || null,
      },
    }); } catch { return; } // the error toast says why; the dialog stays open
    setEditTarget(null);
  };

  const handleCreate = async () => {
    // Keep what was typed if the server refuses it (the toast says why).
    try { await create.mutateAsync({
      code: form.code,
      discount_type: form.discount_type,
      discount_value: parseFloat(form.discount_value),
      minimum_spend: form.minimum_spend ? parseFloat(form.minimum_spend) : null,
      minimum_hours: form.minimum_hours ? parseFloat(form.minimum_hours) : null,
      max_discount_amount: form.max_discount_amount ? parseFloat(form.max_discount_amount) : null,
      usage_limit: form.usage_limit ? parseInt(form.usage_limit) : null,
      per_user_limit: form.per_user_limit ? parseInt(form.per_user_limit) : null,
      expiry_date: form.expiry_date || null,
      is_active: true,
      valid_days: form.valid_days,
      valid_time_start: form.valid_time_start || null,
      valid_time_end: form.valid_time_end || null,
      exact_hours: form.exact_hours ? parseFloat(form.exact_hours) : null,
      staff_only: form.staff_only,
    }); } catch { return; }
    setForm({ code: "", discount_type: "percentage", discount_value: "", minimum_spend: "", minimum_hours: "", max_discount_amount: "", usage_limit: "", per_user_limit: "", expiry_date: "", valid_days: [], valid_time_start: "", valid_time_end: "", exact_hours: "", staff_only: false });
  };

  return (
    <div className="space-y-6">
      {canEditPromos && (
      <Card>
        <CardHeader><CardTitle>Create Promo Code</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label>Code</Label>
              <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="SUMMER20" />
            </div>
            <div className="space-y-2">
              <Label>Discount Type</Label>
              <Select value={form.discount_type} onValueChange={(v) => setForm({ ...form, discount_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage</SelectItem>
                  <SelectItem value="fixed">Fixed Amount</SelectItem>
                  <SelectItem value="package_price">Package Price (whole booking)</SelectItem>
                  <SelectItem value="hourly_rate">Hourly Rate ($/hr)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>{promoValueFieldLabel(form.discount_type)}</Label>
              <Input type="number" value={form.discount_value} onChange={(e) => setForm({ ...form, discount_value: e.target.value })} placeholder={form.discount_type === "percentage" ? "20" : form.discount_type === "package_price" ? "23.00" : form.discount_type === "hourly_rate" ? "7.00" : "5.00"} />
            </div>
            <div className="space-y-2">
              <Label>Exact Hours (opt)</Label>
              <Input type="number" value={form.exact_hours} onChange={(e) => setForm({ ...form, exact_hours: e.target.value })} placeholder="e.g. 2" />
            </div>
            <div className="space-y-2">
              <Label>Min Spend (opt)</Label>
              <Input type="number" value={form.minimum_spend} onChange={(e) => setForm({ ...form, minimum_spend: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Min Hours (opt)</Label>
              <Input type="number" value={form.minimum_hours} onChange={(e) => setForm({ ...form, minimum_hours: e.target.value })} placeholder="e.g. 4" />
            </div>
            <div className="space-y-2">
              <Label>Max Discount (opt)</Label>
              <Input type="number" value={form.max_discount_amount} onChange={(e) => setForm({ ...form, max_discount_amount: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Usage Limit (opt)</Label>
              <Input type="number" value={form.usage_limit} onChange={(e) => setForm({ ...form, usage_limit: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Per User Limit (opt)</Label>
              <Input type="number" value={form.per_user_limit} onChange={(e) => setForm({ ...form, per_user_limit: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Expiry Date (opt)</Label>
              <Input type="datetime-local" value={form.expiry_date} onChange={(e) => setForm({ ...form, expiry_date: e.target.value })} />
            </div>
          </div>

          <div className="space-y-3 border-t border-border/50 pt-4">
            <div className="space-y-2">
              <Label>Valid Days <span className="text-muted-foreground font-normal">(leave empty = all days)</span></Label>
              <div className="flex flex-wrap gap-2">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const next = form.valid_days.includes(i)
                        ? form.valid_days.filter(d => d !== i)
                        : [...form.valid_days, i];
                      setForm({ ...form, valid_days: next });
                    }}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium border transition-colors ${
                      form.valid_days.includes(i)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border hover:border-primary/50 hover:bg-muted/50"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Time From <span className="text-muted-foreground font-normal">(SGT, opt)</span></Label>
                <Input type="time" value={form.valid_time_start} onChange={(e) => setForm({ ...form, valid_time_start: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Time Until <span className="text-muted-foreground font-normal">(SGT, opt)</span></Label>
                <Input type="time" value={form.valid_time_end} onChange={(e) => setForm({ ...form, valid_time_end: e.target.value })} />
              </div>
            </div>
            <PromoTypeHint type={form.discount_type} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.staff_only} onCheckedChange={(v) => setForm({ ...form, staff_only: v })} />
              Staff only — can only be applied from the admin dashboard, not online
            </label>
          </div>

          <Button onClick={handleCreate} disabled={!form.code || !form.discount_value || create.isPending}>Create Promo</Button>
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle>Existing Promo Codes</CardTitle>
          <Button
            size="sm"
            variant={showDeleted ? "secondary" : "outline"}
            onClick={() => setShowDeleted((v) => !v)}
          >
            {showDeleted ? <EyeOff className="h-4 w-4 mr-1" /> : <Eye className="h-4 w-4 mr-1" />}
            {showDeleted ? "Back" : "Show Deleted"}
          </Button>
        </CardHeader>
        <CardContent>
          {!promos?.length ? <p className="text-muted-foreground text-sm">{showDeleted ? "No deleted promo codes." : "No promo codes."}</p> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-3 font-medium">Code</th>
                    <th className="py-2 pr-3 font-medium">Type</th>
                    <th className="py-2 pr-3 font-medium">Value</th>
                    <th className="py-2 pr-3 font-medium">Min Spend</th>
                    <th className="py-2 pr-3 font-medium">Usage</th>
                    <th className="py-2 pr-3 font-medium">Expiry</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {promos.map((p: any) => {
                    const valueLabel = promoValueLabel(p);
                    const minSpend = p.minimum_spend ? `$${Number(p.minimum_spend).toFixed(2)}` : "—";
                    const usageLabel = `${p.usage_count ?? 0} / ${p.usage_limit ?? "unlimited"}`;
                    const expiryLabel = p.expiry_date ? fmtDateSG(p.expiry_date) : "No expiry";
                    const deleted = isRecordDeleted(p);
                    const rowCls = deleted
                      ? "border-b border-border/50 cursor-pointer hover:bg-muted/40 text-muted-foreground"
                      : "border-b border-border/50 cursor-pointer hover:bg-muted/40";
                    return (
                      <tr
                        key={p.id}
                        className={rowCls}
                        onClick={() => setDetailPromo(p)}
                      >
                        <td className={`py-3 pr-3 font-mono font-medium ${deleted ? "line-through" : ""}`}>{p.code}</td>
                        <td className="py-3 pr-3">{promoTypeLabel(p)}</td>
                        <td className={`py-3 pr-3 ${deleted ? "line-through" : ""}`}>{valueLabel}</td>
                        <td className="py-3 pr-3">{minSpend}</td>
                        <td className="py-3 pr-3">{usageLabel}</td>
                        <td className="py-3 pr-3">{expiryLabel}</td>
                        <td className="py-3 pr-3">
                          {deleted ? (
                            <Badge variant="outline" className="bg-muted whitespace-nowrap">Deleted</Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className={p.is_active
                                ? "border-transparent bg-green-500/15 text-green-500"
                                : "border-transparent bg-muted text-muted-foreground"}
                            >
                              {p.is_active ? "Active" : "Inactive"}
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-3" onClick={(e) => e.stopPropagation()}>
                          {!canEditPromos ? null : deleted ? (
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 text-xs"
                                disabled={restore.isPending}
                                onClick={() => restore.mutate({ type: "promo", id: p.id })}
                              >
                                <RotateCcw className="h-3 w-3 mr-1" /> Restore
                              </Button>
                              {isMaster && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="h-7 text-xs border-destructive/50 text-destructive hover:bg-destructive/10"
                                  onClick={() => setHardDeleteTarget({ type: "promo", id: p.id })}
                                >
                                  <Trash2 className="h-3 w-3" />
                                </Button>
                              )}
                            </div>
                          ) : (
                            <div className="flex items-center justify-end gap-2">
                              <Switch
                                checked={p.is_active}
                                onCheckedChange={() => toggle.mutate({ id: p.id, is_active: !p.is_active })}
                              />
                              <Button variant="ghost" size="sm" onClick={() => openEdit(p)}>
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setDeleteTarget(p)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!editTarget} onOpenChange={(o) => !o && setEditTarget(null)}>
        <DialogContent className="max-h-[90vh] flex flex-col">
          <DialogHeader className="flex-shrink-0">
            <DialogTitle>Edit Promo Code — {editTarget?.code}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2 py-2 overflow-y-auto flex-1 min-h-0 pr-1">
            <div className="space-y-1.5">
              <Label>Discount Type</Label>
              <Select value={editForm.discount_type} onValueChange={(v) => setEditForm({ ...editForm, discount_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="percentage">Percentage</SelectItem>
                  <SelectItem value="fixed">Fixed Amount</SelectItem>
                  <SelectItem value="package_price">Package Price (whole booking)</SelectItem>
                  <SelectItem value="hourly_rate">Hourly Rate ($/hr)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{promoValueFieldLabel(editForm.discount_type)}</Label>
              <Input type="number" value={editForm.discount_value} onChange={(e) => setEditForm({ ...editForm, discount_value: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Exact Hours (opt)</Label>
              <Input type="number" value={editForm.exact_hours} onChange={(e) => setEditForm({ ...editForm, exact_hours: e.target.value })} placeholder="e.g. 2" />
            </div>
            <div className="space-y-1.5">
              <Label>Min Spend (opt)</Label>
              <Input type="number" value={editForm.minimum_spend} onChange={(e) => setEditForm({ ...editForm, minimum_spend: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Min Hours (opt)</Label>
              <Input type="number" value={editForm.minimum_hours} onChange={(e) => setEditForm({ ...editForm, minimum_hours: e.target.value })} placeholder="e.g. 4" />
            </div>
            <div className="space-y-1.5">
              <Label>Max Discount (opt)</Label>
              <Input type="number" value={editForm.max_discount_amount} onChange={(e) => setEditForm({ ...editForm, max_discount_amount: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Usage Limit (opt)</Label>
              <Input type="number" value={editForm.usage_limit} onChange={(e) => setEditForm({ ...editForm, usage_limit: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <Label>Per User Limit (opt)</Label>
              <Input type="number" value={editForm.per_user_limit} onChange={(e) => setEditForm({ ...editForm, per_user_limit: e.target.value })} />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label>Expiry Date (opt)</Label>
              <Input type="datetime-local" value={editForm.expiry_date} onChange={(e) => setEditForm({ ...editForm, expiry_date: e.target.value })} />
            </div>
          </div>

          <div className="space-y-3 border-t border-border/50 pt-3">
            <div className="space-y-2">
              <Label>Valid Days <span className="text-muted-foreground font-normal">(empty = all days)</span></Label>
              <div className="flex flex-wrap gap-2">
                {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((day, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const next = editForm.valid_days.includes(i)
                        ? editForm.valid_days.filter(d => d !== i)
                        : [...editForm.valid_days, i];
                      setEditForm({ ...editForm, valid_days: next });
                    }}
                    className={`px-3 py-1.5 rounded-md text-sm font-medium border transition-colors ${
                      editForm.valid_days.includes(i)
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-border hover:border-primary/50 hover:bg-muted/50"
                    }`}
                  >
                    {day}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Time From <span className="text-muted-foreground font-normal">(SGT)</span></Label>
                <Input type="time" value={editForm.valid_time_start} onChange={(e) => setEditForm({ ...editForm, valid_time_start: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <Label>Time Until <span className="text-muted-foreground font-normal">(SGT)</span></Label>
                <Input type="time" value={editForm.valid_time_end} onChange={(e) => setEditForm({ ...editForm, valid_time_end: e.target.value })} />
              </div>
            </div>
            <PromoTypeHint type={editForm.discount_type} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={editForm.staff_only} onCheckedChange={(v) => setEditForm({ ...editForm, staff_only: v })} />
              Staff only — can only be applied from the admin dashboard, not online
            </label>
            {editForm.staff_only && (
              <div className="space-y-2 rounded-md border border-border p-3">
                <div>
                  <Label>Second rate <span className="text-muted-foreground font-normal">(optional)</span></Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    A per-hour price for other hours, e.g. STUDENT 20% off 10:00–17:00 and $14.20/hr 17:00–02:00. A booking across both gets each price for its own hours. Leave blank for none.
                  </p>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label>Rate ($/hr)</Label>
                    <Input type="number" step="0.01" min="0" value={editForm.extra_rate} onChange={(e) => setEditForm({ ...editForm, extra_rate: e.target.value })} placeholder="e.g. 14.20" />
                  </div>
                  <div className="space-y-1.5">
                    <Label>From</Label>
                    <Input type="time" value={editForm.extra_time_start} onChange={(e) => setEditForm({ ...editForm, extra_time_start: e.target.value })} />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Until</Label>
                    <Input type="time" value={editForm.extra_time_end} onChange={(e) => setEditForm({ ...editForm, extra_time_end: e.target.value })} />
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="flex-shrink-0">
            <Button variant="outline" onClick={() => setEditTarget(null)}>Cancel</Button>
            <Button onClick={handleEdit} disabled={!editForm.discount_value || update.isPending}>
              {update.isPending && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ReasonDialog
        open={!!deleteTarget}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title={`Delete promo code ${deleteTarget?.code ?? ""}?`}
        description="This promo code will be marked as deleted but retained for audit history."
        label="Reason for deletion"
        placeholder="e.g. campaign ended"
        confirmLabel="Delete"
        destructive
        loading={remove.isPending}
        onConfirm={async (reason) => {
          if (!deleteTarget) return;
          try {
            await remove.mutateAsync({ id: deleteTarget.id, reason });
            setDeleteTarget(null);
          } catch {}
        }}
      />

      {hardDeleteTarget && (
        <PinDialog
          open={!!hardDeleteTarget}
          onOpenChange={(o) => !o && setHardDeleteTarget(null)}
          loading={hardDelete.isPending}
          onConfirm={(pin) =>
            hardDelete.mutate(
              { type: hardDeleteTarget.type, id: hardDeleteTarget.id, pin },
              {
                onSuccess: () => {
                  setHardDeleteTarget(null);
                  qc.invalidateQueries({ queryKey: ["admin-promo-codes"] });
                }
              }
            )
          }
        />
      )}

      <PromoDetailDialog promo={detailPromo} onClose={() => setDetailPromo(null)} />
    </div>
  );
}


function promoTypeLabel(p: any) {
  const base = ({ percentage: "Percentage", fixed: "Fixed", package_price: "Package", hourly_rate: "Hourly Rate" } as Record<string, string>)[p.discount_type] || p.discount_type;
  return p.staff_only ? `${base} · Staff only` : base;
}

// The code's value, plus its second rate when it has one (e.g. "20% · $14.20/hr 17:00–02:00").
function promoValueLabel(p: any) {
  const main = promoMainValueLabel(p);
  return p.extra_rate != null && p.extra_time_start && p.extra_time_end
    ? `${main} · $${Number(p.extra_rate).toFixed(2)}/hr ${p.extra_time_start}–${p.extra_time_end}`
    : main;
}

function promoMainValueLabel(p: any) {
  const v = Number(p.discount_value);
  if (p.discount_type === "percentage") return `${v}%`;
  if (p.discount_type === "package_price") return `$${v.toFixed(2)}${p.exact_hours ? ` for ${p.exact_hours}h` : ""}`;
  if (p.discount_type === "hourly_rate") return `$${v.toFixed(2)}/hr`;
  return `$${v.toFixed(2)}`;
}

function promoValueFieldLabel(type: string) {
  return type === "package_price" ? "Package Price ($)" : type === "hourly_rate" ? "Rate ($/hr)" : "Discount Value";
}

function PromoTypeHint({ type }: { type: string }) {
  if (type === "package_price") return <p className="text-xs text-muted-foreground">The whole booking costs the package price. Set Exact Hours; the booking must sit fully inside the time window (a window past midnight like 17:00–01:00 is fine).</p>;
  if (type === "hourly_rate") return <p className="text-xs text-muted-foreground">Hours inside the time window are charged at this rate; any time outside it is charged normally.</p>;
  return null;
}

function PromoDetailDialog({ promo, onClose }: { promo: any | null; onClose: () => void }) {
  const { user: authUser } = useAuth();
  // Who used a code is admin-only on the server, so staff don't fetch it.
  const canSeeUsage = (authUser as any)?.role === "admin";
  const { data, isLoading, error } = useQuery({
    queryKey: ["promo-usage", promo?.code],
    enabled: !!promo?.code && canSeeUsage,
    queryFn: async () => {
      const res = await apiFetch(`/api/promo/${encodeURIComponent(promo.code)}/usage`);
      if (res.status === 404) return { __missing: true };
      if (!res.ok) throw new Error("Failed to fetch usage");
      const raw = await res.json();
      const list = Array.isArray(raw) ? raw : (raw?.usage || raw?.usages || raw?.history || []);
      return { usage: list };
    },
  });

  if (!promo) return null;

  const valueLabel = promoValueLabel(promo);
  const minSpend = promo.minimum_spend ? `$${Number(promo.minimum_spend).toFixed(2)}` : "—";
  const maxDisc = promo.max_discount_amount ? `$${Number(promo.max_discount_amount).toFixed(2)}` : "—";
  const perUser = promo.per_user_limit ?? "Unlimited";
  const usageCount = promo.usage_count ?? 0;
  const usageLimit = promo.usage_limit ?? "unlimited";
  const expiryLabel = promo.expiry_date ? fmtDateSG(promo.expiry_date) : "No expiry";

  const usage = (data as any)?.usage as any[] | undefined;
  const missing = (data as any)?.__missing;

  const money = (n: any) => {
    const v = Number(n);
    if (!isFinite(v)) return "—";
    return `$${v.toFixed(2)}`;
  };

  return (
    <Dialog open={!!promo} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} className="-ml-2">
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
          </div>
          <DialogTitle className="font-mono">{promo.code}</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {isRecordDeleted(promo) && <DeletedBanner info={getDeletedInfo(promo)} />}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-sm">
            <div><div className="text-muted-foreground">Type</div><div>{promoTypeLabel(promo)}</div></div>
            <div><div className="text-muted-foreground">Value</div><div>{valueLabel}</div></div>
            <div><div className="text-muted-foreground">Min Spend</div><div>{minSpend}</div></div>
            <div><div className="text-muted-foreground">Min Hours</div><div>{promo.minimum_hours ?? "—"}</div></div>
            <div><div className="text-muted-foreground">Exact Hours</div><div>{promo.exact_hours ?? "—"}</div></div>
            <div><div className="text-muted-foreground">Time Window</div><div>{promo.valid_time_start && promo.valid_time_end ? `${promo.valid_time_start}–${promo.valid_time_end}` : "Any time"}</div></div>
            <div><div className="text-muted-foreground">Max Discount</div><div>{maxDisc}</div></div>
            <div><div className="text-muted-foreground">Per User Limit</div><div>{perUser}</div></div>
            <div><div className="text-muted-foreground">Expiry</div><div>{expiryLabel}</div></div>
            <div>
              <div className="text-muted-foreground">Status</div>
              <Badge variant="outline" className={promo.is_active
                ? "border-transparent bg-green-500/15 text-green-500"
                : "border-transparent bg-muted text-muted-foreground"}>
                {promo.is_active ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div>
              <div className="text-muted-foreground">Total Uses</div>
              <Badge variant="outline">{usageCount} / {usageLimit}</Badge>
            </div>
          </div>

          <div>
            <h4 className="text-sm font-semibold mb-2">Usage History</h4>
            {!canSeeUsage && <p className="text-sm text-muted-foreground">Who used this code is visible to admins.</p>}
            {canSeeUsage && isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}
            {error && <p className="text-sm text-destructive">Failed to load usage history.</p>}
            {!isLoading && missing && (
              <p className="text-sm text-muted-foreground">
                Usage history endpoint not available yet. Please add <code className="font-mono">GET /api/promos/:code/usage</code> to the backend.
              </p>
            )}
            {!isLoading && !missing && usage && usage.length === 0 && (
              <p className="text-sm text-muted-foreground">No usage yet.</p>
            )}
            {!isLoading && !missing && usage && Number(promo.usage_count || 0) > usage.length && (
              <p className="text-sm text-amber-500 mb-2">
                {Number(promo.usage_count) - usage.length} use{Number(promo.usage_count) - usage.length > 1 ? "s" : ""} not linked to any booking here — the booking may have been permanently deleted.
              </p>
            )}
            {!isLoading && !missing && usage && usage.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left text-muted-foreground">
                      <th className="py-2 pr-3 font-medium">Customer</th>
                      <th className="py-2 pr-3 font-medium">Short ID</th>
                      <th className="py-2 pr-3 font-medium">Discount</th>
                      <th className="py-2 pr-3 font-medium">Original → Final</th>
                      <th className="py-2 pr-3 font-medium">Booking Date</th>
                      <th className="py-2 pr-3 font-medium">Used At</th>
                      <th className="py-2 pr-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.map((u: any, i: number) => {
                      const name = u.customer?.name || u.customerName || u.customer_name || u.user?.name || u.userName || "—";
                      const email = u.customer?.email || u.customerEmail || u.customer_email || u.user?.email || u.userEmail || "";
                      const shortId = u.customer?.shortId || u.shortId || u.short_id || u.bookingShortId || u.booking?.shortId || u.bookingId || u.booking_id || "—";
                      const discount = u.discountApplied ?? u.discount_applied ?? u.discount ?? u.discountAmount;
                      const original = u.originalAmount ?? u.original_amount ?? u.originalPrice ?? u.original_price;
                      const final = u.finalAmount ?? u.final_amount ?? u.finalPrice ?? u.final_price;
                      const bookingDate = u.bookingDate || u.booking_date || u.bookingStartTime || u.booking?.startTime || u.booking?.start_time;
                      const usedAt = u.usedAt || u.used_at || u.createdAt || u.created_at;
                      return (
                        <tr key={u.id || u._id || i} className="border-b border-border/50">
                          <td className="py-2 pr-3">
                            <div className="font-medium">{name}</div>
                            {email && <div className="text-xs text-muted-foreground">{email}</div>}
                          </td>
                          <td className="py-2 pr-3 font-mono text-xs">{shortId}</td>
                          <td className="py-2 pr-3 text-destructive">-{money(discount)}</td>
                          <td className="py-2 pr-3">{money(original)} → {money(final)}</td>
                          <td className="py-2 pr-3">{bookingDate ? fmtDateTimeSG(bookingDate) : "—"}</td>
                          <td className="py-2 pr-3">{usedAt ? fmtDateTimeSG(usedAt) : "—"}</td>
                          <td className="py-2 pr-3">
                            <span className={u.status === "cancelled" || u.status === "refunded" || u.deleted ? "text-destructive" : ""}>
                              {u.deleted ? "Deleted" : u.status ? u.status.charAt(0).toUpperCase() + u.status.slice(1) : "—"}
                            </span>
                            {u.cancellationReason && <div className="text-xs text-muted-foreground">{u.cancellationReason}</div>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}


function VerificationTab() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"pending" | "rejected">("pending");
  // Not cached in localStorage: these are full customer records (phone,
  // DOB, email…) and must not sit on the device after the tab is closed.
  const [users, setUsers] = useState<any[]>([]);
  const [rejectedUsers, setRejectedUsers] = useState<any[]>([]);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [verifyTarget, setVerifyTarget] = useState<any | null>(null);
  const [legalName, setLegalName] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [search, setSearch] = useState("");
  const [rejectTarget, setRejectTarget] = useState<any | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectedDetail, setRejectedDetail] = useState<any | null>(null);
  const [unrejecting, setUnrejecting] = useState<string | null>(null);
  const { toast } = useToast();

  const fetchUnverified = async () => {
    try {
      const res = await apiFetch("/api/admin/unverified-users?status=pending");
      if (!res.ok) throw new Error("Failed to fetch unverified users");
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.users || [];
      setUsers(list);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const fetchRejected = async () => {
    try {
      const res = await apiFetch("/api/admin/unverified-users?status=rejected");
      if (!res.ok) throw new Error("Failed to fetch rejected users");
      const data = await res.json();
      const list = Array.isArray(data) ? data : data.users || [];
      setRejectedUsers(list);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const refresh = () => { fetchUnverified(); fetchRejected(); };

  useEffect(() => {
    refresh();
    // Auto-refresh every 15 seconds so new registrations appear without page reload
    const interval = setInterval(refresh, 15000);
    return () => clearInterval(interval);
  }, []);

  const openVerifyDialog = (u: any) => {
    setVerifyTarget(u);
    setLegalName("");
    setDateOfBirth("");
  };

  const handleVerify = async () => {
    if (!verifyTarget) return;
    const userId = verifyTarget._id || verifyTarget.userId || verifyTarget.id;
    if (!legalName.trim() || !dateOfBirth) {
      toast({ title: "Missing fields", description: "Legal name and date of birth are required", variant: "destructive" });
      return;
    }
    const dobDate = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - dobDate.getFullYear();
    const m = today.getMonth() - dobDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dobDate.getDate())) age--;
    if (isNaN(dobDate.getTime()) || age < 16) {
      toast({ title: "Age requirement not met", description: "Customer must be at least 16 years old to be verified", variant: "destructive" });
      return;
    }
    try {
      setVerifying(userId);
      const res = await apiFetch("/api/admin/verify-user", {
        method: "POST",
        body: JSON.stringify({ userId, legalName: legalName.trim(), dateOfBirth }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to verify user");
      }
      toast({ title: "User verified successfully" });
      setVerifyTarget(null);
      queryClient.invalidateQueries({ queryKey: ["admin-customers"] });
      await fetchUnverified();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setVerifying(null);
    }
  };

  const handleReject = async () => {
    if (!rejectTarget) return;
    const userId = rejectTarget._id || rejectTarget.userId || rejectTarget.id;
    if (!rejectReason.trim()) {
      toast({ title: "Reason required", description: "Please provide a reason for rejection", variant: "destructive" });
      return;
    }
    try {
      setRejecting(userId);
      const res = await apiFetch("/api/admin/reject-user", {
        method: "POST",
        body: JSON.stringify({ userId, reason: rejectReason.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to reject user");
      }
      toast({ title: "User rejected" });
      setRejectTarget(null);
      setRejectReason("");
      await refresh();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setRejecting(null);
    }
  };

  const handleUnreject = async () => {
    if (!rejectedDetail) return;
    const userId = rejectedDetail._id || rejectedDetail.userId || rejectedDetail.id;
    try {
      setUnrejecting(userId);
      const res = await apiFetch("/api/admin/unreject-user", {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "Failed to unreject user");
      }
      toast({ title: "User re-opened", description: "Moved back to pending" });
      setRejectedDetail(null);
      await refresh();
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setUnrejecting(null);
    }
  };




  const matchesSearch = (u: any) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.dateOfBirth || u.date_of_birth || "").toLowerCase().includes(q)
    );
  };

  const filteredUsers = users.filter(matchesSearch);
  const filteredRejected = rejectedUsers.filter(matchesSearch);

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>User Verification</CardTitle>
          <Button variant="outline" size="sm" onClick={refresh}>
            <RotateCcw className="mr-2 h-4 w-4" /> Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
          <TabsList>
            <TabsTrigger value="pending">Pending {users.length > 0 && `(${users.length})`}</TabsTrigger>
            <TabsTrigger value="rejected">Rejected {rejectedUsers.length > 0 && `(${rejectedUsers.length})`}</TabsTrigger>
          </TabsList>

          <div className="relative mt-4">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email or date of birth..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          <TabsContent value="pending" className="mt-4">
            {users.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No pending users</p>
            ) : filteredUsers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No matches for "{search}"</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="pb-2 pr-4">Name</th>
                      <th className="pb-2 pr-4">Date of Birth</th>
                      <th className="pb-2 pr-4">Email</th>
                      <th className="pb-2 pr-4">Created</th>
                      <th className="pb-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredUsers.map((u: any) => {
                      const uid = u._id || u.userId || u.id;
                      const busy = verifying === uid || rejecting === uid;
                      return (
                      <tr key={uid} className="border-b border-border last:border-0">
                        <td className="py-3 pr-4">{u.name || "—"}</td>
                        <td className="py-3 pr-4 text-accent font-medium">{u.dateOfBirth || u.date_of_birth || "—"}</td>
                        <td className="py-3 pr-4">{u.email || "—"}</td>
                        <td className="py-3 pr-4">{u.createdAt ? fmtDateTimeSG(u.createdAt) : "—"}</td>
                        <td className="py-3">
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => openVerifyDialog(u)} disabled={busy}>
                              {verifying === uid ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
                              Verify
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-destructive text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={() => { setRejectTarget(u); setRejectReason(""); }}
                              disabled={busy}
                            >
                              {rejecting === uid ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
                              Reject
                            </Button>
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>

          <TabsContent value="rejected" className="mt-4">
            {rejectedUsers.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No rejected users</p>
            ) : filteredRejected.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">No matches for "{search}"</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-border text-left">
                      <th className="pb-2 pr-4">Name</th>
                      <th className="pb-2 pr-4">Email</th>
                      <th className="pb-2 pr-4">Joined</th>
                      <th className="pb-2 pr-4">Rejection Reason</th>
                      <th className="pb-2 pr-4">Rejected At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRejected.map((u: any) => {
                      const uid = u._id || u.userId || u.id;
                      const reason = u.rejectionReason || u.rejection_reason || u.rejectReason || "—";
                      const rejectedAt = u.rejectedAt || u.rejected_at;
                      return (
                        <tr
                          key={uid}
                          className="border-b border-border last:border-0 text-muted-foreground cursor-pointer hover:bg-muted/30"
                          onClick={() => setRejectedDetail(u)}
                        >
                          <td className="py-3 pr-4 line-through">{u.name || "—"}</td>
                          <td className="py-3 pr-4">{u.email || "—"}</td>
                          <td className="py-3 pr-4">{u.createdAt ? fmtDateTimeSG(u.createdAt) : "—"}</td>
                          <td className="py-3 pr-4 whitespace-pre-wrap text-destructive">{reason}</td>
                          <td className="py-3 pr-4">{rejectedAt ? fmtDateTimeSG(rejectedAt) : "—"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={!!verifyTarget} onOpenChange={(o) => { if (!o) setVerifyTarget(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Verify User</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Verifying account for <span className="font-medium text-foreground">{verifyTarget?.email}</span>. The display name on this account ({verifyTarget?.name || "—"}) is a nickname — enter the customer's legal details below.
            </p>
            <div className="space-y-2">
              <Label htmlFor="legal-name">Legal Name</Label>
              <Input id="legal-name" value={legalName} onChange={(e) => setLegalName(e.target.value)} placeholder="Full legal name" />
              <p className="text-xs text-muted-foreground">Customer's full legal name as per IC/passport</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="legal-dob">Date of Birth</Label>
              <Input id="legal-dob" type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} />
              <p className="text-xs text-muted-foreground">Customer's date of birth as per IC/passport</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setVerifyTarget(null)} disabled={!!verifying}>Cancel</Button>
            <Button onClick={handleVerify} disabled={!legalName.trim() || !dateOfBirth || !!verifying}>
              {verifying ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
              Confirm Verification
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectTarget} onOpenChange={(o) => { if (!o) { setRejectTarget(null); setRejectReason(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject User</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Rejecting account for <span className="font-medium text-foreground">{rejectTarget?.email}</span>. Please provide a reason — this will be recorded.
            </p>
            <div className="space-y-2">
              <Label htmlFor="reject-reason">Reason for rejection</Label>
              <Textarea
                id="reject-reason"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Explain why this verification request is being rejected..."
                rows={4}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setRejectTarget(null); setRejectReason(""); }} disabled={!!rejecting}>Cancel</Button>
            <Button variant="destructive" onClick={handleReject} disabled={!rejectReason.trim() || !!rejecting}>
              {rejecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <X className="mr-2 h-4 w-4" />}
              Confirm Rejection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!rejectedDetail} onOpenChange={(o) => { if (!o) setRejectedDetail(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rejected User</DialogTitle>
          </DialogHeader>
          {rejectedDetail && (() => {
            const u = rejectedDetail;
            const uid = u._id || u.userId || u.id;
            const reason = u.rejectionReason || u.rejection_reason || u.rejectReason || "—";
            const rejectedAt = u.rejectedAt || u.rejected_at;
            const rb = u.rejectedBy || u.rejected_by;
            const rejectedByName = rb && typeof rb === "object"
              ? (rb.name || rb.legalName || rb.email || "—")
              : (typeof rb === "string" && !/^[a-f0-9]{24}$/i.test(rb) ? rb : "—");
            return (
              <div className="space-y-4">
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm space-y-1">
                  <div className="flex items-center gap-2 font-medium text-destructive">
                    <AlertTriangle className="h-4 w-4" /> This account has been rejected
                  </div>
                  <div className="text-xs text-foreground/80 space-y-0.5 pl-6">
                    <div><span className="text-muted-foreground">Reason:</span> {reason}</div>
                    <div><span className="text-muted-foreground">Rejected by:</span> {rejectedByName}</div>
                    <div><span className="text-muted-foreground">Rejected at:</span> {rejectedAt ? fmtDateTimeSG(rejectedAt) : "—"}</div>
                  </div>
                </div>
                <div className="text-sm space-y-1.5">
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Name</span><span>{u.name || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Email</span><span>{u.email || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Phone</span><span>{u.phone || u.phoneNumber || "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">Joined</span><span>{u.createdAt ? fmtDateTimeSG(u.createdAt) : "—"}</span></div>
                  <div className="flex justify-between gap-3"><span className="text-muted-foreground">User ID</span><span className="font-mono text-xs">{uid ? String(uid).slice(-8) : "—"}</span></div>
                </div>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectedDetail(null)} disabled={!!unrejecting}>Close</Button>
            <Button onClick={handleUnreject} disabled={!!unrejecting}>
              {unrejecting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RotateCcw className="mr-2 h-4 w-4" />}
              Unreject / Re-open
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </Card>
  );
}

function useAdminTopUps(status: string, enabled = true) {
  return useQuery({
    queryKey: ["admin-topups", status],
    queryFn: async () => {
      const qs = status && status !== "all" ? `?status=${status}` : "";
      const res = await apiFetch(`/api/transactions/topup/admin/requests${qs}`);
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : data?.requests ?? [];
    },
    enabled,
    refetchInterval: 15000,
  });
}

function VerificationTabTrigger() {
  const { data } = useQuery({
    queryKey: ["admin-unverified-users"],
    queryFn: async () => {
      const res = await apiFetch("/api/admin/unverified-users?status=pending");
      if (!res.ok) return [];
      const data = await res.json();
      return Array.isArray(data) ? data : data?.users ?? [];
    },
    refetchInterval: 15000,
  });
  const count = Array.isArray(data) ? data.length : 0;
  return (
    <TabsTrigger value="verification" className="relative">
      Verification
      {count > 0 && (
        <span className="absolute -top-2 -right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-bold flex items-center justify-center shadow-md">
          {count}
        </span>
      )}
    </TabsTrigger>
  );
}

const LINK_KIND_ICON: Record<string, typeof Wallet> = {
  topup: Wallet, table_invoice: FileText, walkin: Timer, booking: CalendarDays, fnb: Coffee,
  membership: Crown, locker: Key, other: DollarSign, split: DollarSign,
};

// "Linked to" for one bank alert: what it paid for (each opens its detail when
// there's a recorded payment behind it), or "Not linked" plus possible matches.
function PaynowLinkedTo({ payment, onOpen }: { payment: { linkedTo?: PaynowLink[] | null; suggestions?: PaynowLink[] | null; autoMatched?: PaynowLink[] }; onOpen?: (transactionId: string) => void }) {
  if (!Array.isArray(payment.linkedTo)) return <span className="text-xs text-muted-foreground">…</span>;
  // Nothing linked by hand, but the PayNow check matched it to a charge on its own (green icon) — B35.
  const links: PaynowLink[] = payment.linkedTo.length ? payment.linkedTo : (payment.autoMatched ?? []);
  const suggestions: PaynowLink[] = Array.isArray(payment.suggestions) ? payment.suggestions : [];
  if (links.length) {
    return (
      <div className="flex flex-col items-end md:items-start gap-1 min-w-0 md:max-w-xs">
        {links.map((l) => {
          const Icon = LINK_KIND_ICON[l.kind] || DollarSign;
          const body = (
            <>
              <Icon className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-label={LINK_KIND_LABEL[l.kind]} />
              <span className="text-left">{linkText(l)}</span>
            </>
          );
          const cls = "inline-flex items-start gap-1.5 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-xs text-emerald-400";
          return onOpen && canOpen(l) ? (
            <button key={`${l.kind}:${l.id}`} type="button" onClick={() => onOpen(l.transactionId as string)} className={`${cls} hover:bg-emerald-500/20 hover:underline underline-offset-2`}>
              {body}
            </button>
          ) : (
            <span key={`${l.kind}:${l.id}`} className={cls}>{body}</span>
          );
        })}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-end md:items-start gap-0.5 min-w-0 md:max-w-xs">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-400">
        <AlertTriangle className="h-3.5 w-3.5" /> Not linked
      </span>
      {suggestions.length > 0 && (
        <div className="text-xs text-muted-foreground text-right md:text-left">
          <span>Possible:</span>
          <ul className="space-y-0.5">
            {suggestions.map((s) => (
              <li key={`${s.kind}:${s.id}`}>
                {onOpen && canOpen(s) ? (
                  <button type="button" onClick={() => onOpen(s.transactionId as string)} className="text-right md:text-left hover:underline underline-offset-2">
                    {suggestionText(s)}
                  </button>
                ) : suggestionText(s)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function GmailTransactionsTable({ payments, loading, canResolve = false }: { payments: any[] | undefined; loading?: boolean; canResolve?: boolean }) {
  const [openTx, setOpenTx] = useState<{ _id: string } | null>(null);
  const matchBadge = (status: string) => {
    if (status === "auto_matched") return "bg-emerald-500/10 text-emerald-400 border-emerald-500/30";
    if (status === "suggested_match") return "bg-amber-500/10 text-amber-400 border-amber-500/30";
    if (status === "ambiguous") return "bg-orange-500/10 text-orange-400 border-orange-500/30";
    return "bg-muted/40 text-muted-foreground border-border";
  };
  const matchLabel = (status: string) => {
    if (status === "auto_matched") return "Auto-matched to Top-Up";
    if (status === "suggested_match") return "Suggested Top-Up";
    if (status === "ambiguous") return "Ambiguous";
    return "No Top-Up Match";
  };

  if (!payments?.length) {
    return <p className="text-muted-foreground text-sm">{loading ? "Loading bank transactions…" : "No PayNow transactions found."}</p>;
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-muted-foreground">
            <th className="py-2 pr-4">Date & Time</th>
            <th className="py-2 pr-4">Sender (Bank)</th>
            <th className="py-2 pr-4">Amount</th>
            <th className="py-2 pr-4">Reference</th>
            <th className="py-2 pr-4">Matched Customer</th>
            <th className="py-2 pr-4">Top-Up Match Status</th>
            <th className="py-2 pr-4">Linked to</th>
          </tr>
        </thead>
        <tbody>
          {payments.map((p: any) => {
            const customer = p.matchedUserId;
            const legalName = customer?.kyc?.verified ? customer?.kyc?.name : null;
            return (
              <tr key={p._id} className="border-b border-border/50">
                <td className="py-2 pr-4">{fmtDateTimeSG(p.transactionTimestamp)}</td>
                <td className="py-2 pr-4">
                  <div>{p.senderName || "—"}</div>
                  <div className="text-xs text-muted-foreground">{p.bank || "—"}</div>
                </td>
                <td className="py-2 pr-4 font-medium">${Number(p.amount || 0).toFixed(2)}</td>
                <td className="py-2 pr-4 font-mono text-xs">{p.bankReference || "—"}</td>
                <td className="py-2 pr-4">
                  {customer ? (legalName || customer.name) : "—"}
                </td>
                <td className="py-2 pr-4">
                  <Badge variant="outline" className={matchBadge(p.matchStatus)}>
                    {matchLabel(p.matchStatus)}
                    {p.matchStatus === "ambiguous" && p.candidateCount > 0 ? ` (${p.candidateCount})` : ""}
                  </Badge>
                  {p.note && (
                    <div className="text-xs text-muted-foreground mt-0.5 max-w-xs">{p.note}</div>
                  )}
                </td>
                <td className="py-2 pr-4">
                  <PaynowLinkedTo payment={p} onOpen={canResolve ? (txId) => setOpenTx({ _id: txId }) : undefined} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {openTx && <WalletTransactionDetailDialog transaction={openTx} onClose={() => setOpenTx(null)} />}
    </div>
  );
}

function TopUpsTab() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState<"pending" | "approved" | "rejected" | "expired" | "all" | "transactions">("pending");
  const { data: requests, isLoading: requestsLoading } = useAdminTopUps(status, status !== "transactions");
  const [bankLimit, setBankLimit] = useState(200);
  const [notLinkedOnly, setNotLinkedOnly] = useState(false);
  const { data: bankData, isLoading: gmailLoading, isFetching: gmailFetching } = useAdminGmailPaymentLinks(status === "transactions", bankLimit);
  const { data: paynowOverrides } = useAdminPaynowOverrides(status === "transactions");
  // Each transfer with the charges the PayNow check matched to it automatically (B35).
  const gmailPayments = useMemo(() => {
    const rows = bankData?.payments;
    if (!rows) return rows;
    const resolved = new Set<string>((paynowOverrides ?? []).map((o: any) => `${o.refType}:${o.refId}`));
    return rows.map((p: any) => ({ ...p, autoMatched: automaticMatches(p, rows, resolved, findMatchingGmailPayment, findMixedBillMatch) }));
  }, [bankData, paynowOverrides]);
  const explained = (p: any) => isLinked(p) || (p.autoMatched?.length ?? 0) > 0;
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const [inlineRejectMode, setInlineRejectMode] = useState(false);
  const [inlineRejectReason, setInlineRejectReason] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  // PayNow without a bank match: admin or staff may approve it (a friend
  // often pays on the customer's behalf, so the sender name won't match)
  // but must give a reason (the server enforces this).
  const { user: authUser } = useAuth();
  const canManualPaynow = authUser?.role === "admin" || authUser?.role === "staff";
  const [manualApprove, setManualApprove] = useState<{ id: string; amount: number } | null>(null);
  const [manualReason, setManualReason] = useState("");
  const isPaynowRequest = (r: any) => String(r?.method || "paynow").toLowerCase() !== "cash";

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["admin-topups"] });
  };

  const approve = async (id: string, adminNotes?: string) => {
    setBusyId(id);
    try {
      const res = await apiFetch(`/api/transactions/topup/admin/requests/${id}/approve`, {
        method: "POST",
        body: JSON.stringify(adminNotes ? { adminNotes } : {}),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error);
      }
      toast({ title: "Wallet credited successfully" });
      refresh();
      return true;
    } catch (err: any) {
      toast({ title: "Failed to approve request", description: err?.message, variant: "destructive" });
      return false;
    } finally {
      setBusyId(null);
    }
  };

  // Cash approves straight away; PayNow without a bank match asks an admin for a reason.
  const requestApprove = async (r: any) => {
    const id = r._id || r.id;
    if (isPaynowRequest(r)) {
      setManualApprove({ id, amount: Number(r.amount || 0) });
      setManualReason("");
      return false;
    }
    return approve(id);
  };

  const reject = async () => {
    if (!rejectId) return;
    setBusyId(rejectId);
    try {
      const res = await apiFetch(`/api/transactions/topup/admin/requests/${rejectId}/reject`, {
        method: "POST",
        body: JSON.stringify({ rejectionReason: rejectReason }),
      });
      if (!res.ok) throw new Error();
      toast({ title: "Request rejected" });
      setRejectId(null);
      setRejectReason("");
      refresh();
    } catch {
      toast({ title: "Failed to reject request", variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const [checkingGmail, setCheckingGmail] = useState(false);

  const checkGmailNow = async () => {
    setCheckingGmail(true);
    try {
      const res = await apiFetch("/api/transactions/topup/admin/check-gmail", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Gmail check failed");
      toast({ title: "Gmail checked", description: data.message });
      refresh();
    } catch (err: any) {
      toast({ title: "Gmail check failed", description: err?.message, variant: "destructive" });
    } finally {
      setCheckingGmail(false);
    }
  };

  const confirmMatch = async (id: string) => {
    setBusyId(id);
    try {
      const res = await apiFetch(`/api/transactions/topup/admin/requests/${id}/confirm-match`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error);
      }
      toast({ title: "Match confirmed — wallet credited" });
      refresh();
    } catch (err: any) {
      toast({ title: "Failed to confirm match", description: err?.message, variant: "destructive" });
    } finally {
      setBusyId(null);
    }
  };

  const statusBadge = (s: string) => {
    const v = String(s || "").toLowerCase();
    if (v === "approved") return "bg-green-500/10 text-green-400 border-green-500/30";
    if (v === "rejected") return "bg-destructive/10 text-destructive border-destructive/30";
    if (v === "expired") return TOPUP_EXPIRED_BADGE_CLASS;
    return "bg-yellow-500/20 text-yellow-400 border-yellow-500/30";
  };

  const getCustomer = (r: any) => {
    const u = r.user || r.userId || {};
    if (typeof u === "string") return { name: "—", shortId: r.shortId || "—" };
    // Prefer the Singpass-verified legal name over the self-chosen display
    // name/nickname — top-up requests are matched against bank transfers,
    // which are made under the account holder's legal name, so that's
    // what's actually useful for an admin to see here.
    const legalName = u.kyc?.verified ? u.kyc?.name : null;
    return {
      name: legalName || u.name || r.customerName || "—",
      displayName: u.name || r.customerName || "—",
      isLegalName: !!legalName,
      shortId: u.shortId || r.shortId || "—",
    };
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-3 flex-wrap">
        <CardTitle>Top Up Requests</CardTitle>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setCreateOpen(true)} className="gap-1.5">
            <Plus className="h-3.5 w-3.5" />
            Create Request
          </Button>
          <Button size="sm" variant="outline" onClick={checkGmailNow} disabled={checkingGmail} className="gap-1.5">
            <RefreshCw className={`h-3.5 w-3.5 ${checkingGmail ? "animate-spin" : ""}`} />
            {checkingGmail ? "Checking..." : "Check Payment Now"}
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={status} onValueChange={(v) => setStatus(v as any)}>
          <TabsList className="flex-wrap h-auto">
            <TabsTrigger value="pending">Pending</TabsTrigger>
            <TabsTrigger value="approved">Approved</TabsTrigger>
            <TabsTrigger value="rejected">Rejected</TabsTrigger>
            <TabsTrigger value="expired">Expired</TabsTrigger>
            <TabsTrigger value="all">All</TabsTrigger>
            <TabsTrigger value="transactions">Transactions</TabsTrigger>
          </TabsList>
        </Tabs>

        {status === "transactions" ? (
          <>
            <p className="text-xs text-muted-foreground mb-2">
              "Top-Up Match Status" only checks whether a transfer was linked to a top-up request. "Linked to" shows everything a transfer is tied to — a top-up, a booking, invoice or F&B order linked with the PayNow icon, or a charge the PayNow check matched automatically (its icon is green). For a "Not linked" transfer, possible matches are listed (same amount within 30 min, or a few payments that add up to it) to help you look into it.
            </p>
            <label className="flex items-center gap-2 text-sm mb-2 w-fit cursor-pointer">
              <Checkbox checked={notLinkedOnly} onCheckedChange={(v) => setNotLinkedOnly(v === true)} />
              Not linked only
              {notLinkedOnly && gmailPayments && (
                <span className="text-xs text-muted-foreground">({gmailPayments.filter((p) => !explained(p)).length} of {gmailPayments.length})</span>
              )}
            </label>
            <GmailTransactionsTable
              payments={notLinkedOnly ? gmailPayments?.filter((p) => !explained(p)) : gmailPayments}
              loading={gmailLoading}
              canResolve={authUser?.role === "admin" || (authUser?.staffPermissions ?? []).includes("customers")}
            />
            {bankData?.hasMore && (
              <Button size="sm" variant="outline" className="mt-2" disabled={gmailFetching} onClick={() => setBankLimit((n) => n + 200)}>
                {gmailFetching ? <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> : null}
                Show older transactions
              </Button>
            )}
          </>
        ) : !requests?.length ? (
          <p className="text-muted-foreground text-sm">{requestsLoading ? "Loading requests…" : "No requests."}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="py-2 pr-4">Date & Time</th>
                  <th className="py-2 pr-4">Customer Name</th>
                  <th className="py-2 pr-4">Short ID</th>
                  <th className="py-2 pr-4">Amount</th>
                  <th className="py-2 pr-4">Method</th>
                  <th className="py-2 pr-4">Status</th>
                  <th className="py-2 pr-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r: any) => {
                  const c = getCustomer(r);
                  const id = r._id || r.id;
                  const isPending = String(r.status || "pending").toLowerCase() === "pending";
                  // Pending, or expired within the last 48h — Approve / Confirm Match still credit it
                  const canCredit = topUpCanBeCredited(r);
                  const methodRaw = String(r.method || "paynow").toLowerCase();
                  const methodIsCash = methodRaw === "cash";
                  const methodClass = methodIsCash
                    ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                    : "bg-purple-500/10 text-purple-400 border-purple-500/30";
                  const methodLabel = methodIsCash ? "Cash" : "PayNow";
                  const hasSuggestedMatch = canCredit && !!r.bankSenderName && r.matchedVia !== "gmail_auto";
                  return (
                    <tr
                      key={id}
                      className="border-b border-border/50 cursor-pointer hover:bg-muted/40"
                      onClick={() => setDetailId(id)}
                    >
                      <td className="py-2 pr-4">{fmtDateTimeSG(r.createdAt || r.created_at)}</td>
                      <td className="py-2 pr-4">
                        <div>{c.name}</div>
                        {hasSuggestedMatch && (
                          <div className="flex items-center gap-1 text-xs text-amber-400 mt-0.5">
                            <Mail className="h-3 w-3" />
                            Gmail match: "{r.bankSenderName}"
                          </div>
                        )}
                      </td>
                      <td className="py-2 pr-4 font-mono">{c.shortId}</td>
                      <td className="py-2 pr-4 font-medium">${Number(r.amount || 0).toFixed(2)}</td>
                      <td className="py-2 pr-4">
                        <Badge variant="outline" className={methodClass}>{methodLabel}</Badge>
                      </td>
                      <td className="py-2 pr-4">
                        <Badge variant="outline" className={statusBadge(r.status)}>
                          {String(r.status || "pending").charAt(0).toUpperCase() + String(r.status || "pending").slice(1)}
                        </Badge>
                        {r.matchedVia === "gmail_auto" && (
                          <Badge variant="outline" className="ml-1.5 bg-emerald-500/10 text-emerald-400 border-emerald-500/30">
                            <Mail className="h-3 w-3 mr-1" /> Auto
                          </Badge>
                        )}
                      </td>
                      <td className="py-2 pr-4" onClick={(e) => e.stopPropagation()}>
                        {canCredit ? (
                          <div className="flex gap-2 flex-wrap">
                            {hasSuggestedMatch && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
                                disabled={busyId === id}
                                onClick={() => confirmMatch(id)}
                              >
                                <Mail className="h-4 w-4 mr-1" /> Confirm Match
                              </Button>
                            )}
                            {!methodIsCash && !canManualPaynow ? (
                              !hasSuggestedMatch && (
                                <span className="self-center text-xs text-muted-foreground" title="PayNow top-ups are credited when the bank transfer is matched (automatically or with Confirm Match), or by an admin">
                                  Needs bank match
                                </span>
                              )
                            ) : (
                              <Button
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 text-white"
                                disabled={busyId === id}
                                onClick={() => requestApprove(r)}
                              >
                                <Check className="h-4 w-4 mr-1" /> Approve
                              </Button>
                            )}
                            {isPending && (
                              <Button
                                size="sm"
                                variant="destructive"
                                disabled={busyId === id}
                                onClick={() => { setRejectId(id); setRejectReason(""); }}
                              >
                                <X className="h-4 w-4 mr-1" /> Reject
                              </Button>
                            )}
                          </div>
                        ) : (
                          <Badge variant="outline" className={statusBadge(r.status)}>
                            {String(r.status).charAt(0).toUpperCase() + String(r.status).slice(1)}
                          </Badge>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <Dialog open={!!rejectId} onOpenChange={(o) => !o && setRejectId(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Reject Top Up Request</DialogTitle>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Rejection Reason</Label>
              <Textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Reason for rejecting this request..."
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setRejectId(null)}>Cancel</Button>
              <Button variant="destructive" onClick={reject} disabled={!rejectReason.trim() || busyId === rejectId}>
                Reject
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Dialog open={!!manualApprove} onOpenChange={(o) => !o && setManualApprove(null)}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Approve PayNow without a bank match</DialogTitle>
              <DialogDescription>
                No matching bank transfer has been confirmed for this ${manualApprove?.amount.toFixed(2)} top-up. Only approve after checking the bank app (e.g. a friend paid on the customer's behalf). The reason is saved in the logs.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Textarea
                value={manualReason}
                onChange={(e) => setManualReason(e.target.value)}
                placeholder="e.g. Checked DBS app — $20 from TAN AH KOW at 14:05"
              />
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setManualApprove(null)}>Cancel</Button>
              <Button
                className="bg-green-600 hover:bg-green-700 text-white"
                disabled={manualReason.trim().length < 5 || busyId === manualApprove?.id}
                onClick={async () => {
                  if (!manualApprove) return;
                  if (await approve(manualApprove.id, manualReason.trim())) setManualApprove(null);
                }}
              >
                Approve — Credit ${manualApprove?.amount.toFixed(2)}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <CreateTopUpDialog open={createOpen} onOpenChange={setCreateOpen} onCreated={refresh} />

        <TopUpDetailDialog
          request={(requests || []).find((r: any) => (r._id || r.id) === detailId) || null}
          onClose={() => { setDetailId(null); setInlineRejectMode(false); setInlineRejectReason(""); }}
          statusBadge={statusBadge}
          getCustomer={getCustomer}
          busy={busyId === detailId}
          inlineRejectMode={inlineRejectMode}
          setInlineRejectMode={setInlineRejectMode}
          inlineRejectReason={inlineRejectReason}
          setInlineRejectReason={setInlineRejectReason}
          approveBlocked={(() => {
            const r = (requests || []).find((x: any) => (x._id || x.id) === detailId);
            return !!r && isPaynowRequest(r) && !canManualPaynow;
          })()}
          onApprove={async () => {
            const r = (requests || []).find((x: any) => (x._id || x.id) === detailId);
            if (!r) return;
            // PayNow opens the reason dialog instead, so close this one either way.
            await requestApprove(r);
            setDetailId(null);
          }}
          onReject={async () => {
            if (!detailId || !inlineRejectReason.trim()) return;
            setBusyId(detailId);
            try {
              const res = await apiFetch(`/api/transactions/topup/admin/requests/${detailId}/reject`, {
                method: "POST",
                body: JSON.stringify({ rejectionReason: inlineRejectReason }),
              });
              if (!res.ok) throw new Error();
              toast({ title: "Request rejected" });
              setDetailId(null);
              setInlineRejectMode(false);
              setInlineRejectReason("");
              refresh();
            } catch {
              toast({ title: "Failed to reject request", variant: "destructive" });
            } finally {
              setBusyId(null);
            }
          }}
        />
      </CardContent>
    </Card>
  );
}

function CreateTopUpDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const { toast } = useToast();
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "paynow">("cash");
  const [customerId, setCustomerId] = useState("");
  const [customerSearch, setCustomerSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Customers appear only once 2+ letters are typed (D26) — opening the dialog must not list customers,
  // their emails and balances on screen.
  const searchReady = customerSearch.trim().length >= 2;
  const { data: customers = [], isFetching: customersLoading } = useAdminCustomers(searchReady ? customerSearch : "");
  const [pickedCustomer, setPickedCustomer] = useState<any | null>(null);

  const reset = () => {
    setAmount(""); setMethod("cash"); setCustomerId(""); setCustomerSearch(""); setPickedCustomer(null);
  };

  const selectedCustomer = pickedCustomer && pickedCustomer.id === customerId ? pickedCustomer : customers.find((c: any) => c.id === customerId);
  const amountNum = parseFloat(amount) || 0;
  const canSubmit = !!customerId && amountNum > 0;

  const handleSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/transactions/topup/admin/create", {
        method: "POST",
        body: JSON.stringify({ userId: customerId, amount: amountNum, method }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || data.message || "Failed to create request");
      toast({ title: "Top up request created", description: `$${amountNum.toFixed(2)} for ${selectedCustomer?.name || "customer"} — approve it below to credit their wallet.` });
      reset();
      onOpenChange(false);
      onCreated();
    } catch (err: any) {
      toast({ title: "Failed to create request", description: err?.message, variant: "destructive" });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { onOpenChange(o); if (!o) reset(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create Top Up Request</DialogTitle>
          <DialogDescription>
            For a customer paying at the counter. Creates a pending request. Cash top-ups can be approved after receiving payment. PayNow top-ups must be matched to the corresponding bank transfer before they can be credited.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label>Customer</Label>
            {selectedCustomer ? (
              <div className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{selectedCustomer.name || selectedCustomer.legal_name || selectedCustomer.email}</p>
                  <p className="text-xs text-muted-foreground">Balance: ${Number(selectedCustomer.wallet_balance ?? 0).toFixed(2)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => setCustomerId("")}>Change</Button>
              </div>
            ) : (
              <>
                <Input placeholder="Search name or email" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} />
                {!searchReady ? (
                  <p className="px-1 text-xs text-muted-foreground">Type the customer's name or email to find them.</p>
                ) : customersLoading && customers.length === 0 ? (
                  <p className="px-1 text-xs text-muted-foreground">Searching…</p>
                ) : (
                  <div className="max-h-36 overflow-y-auto rounded-md border border-border">
                    {customers.slice(0, 20).map((c: any) => (
                      <button key={c.id} type="button" onClick={() => { setCustomerId(c.id); setPickedCustomer(c); }} className="w-full text-left px-3 py-2 text-sm hover:bg-muted">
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
            <Label>Amount</Label>
            <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Amount" />
          </div>

          <div className="space-y-1.5">
            <Label>Method</Label>
            <div className="grid grid-cols-2 gap-2">
              {(["cash", "paynow"] as const).map((m) => (
                <Button key={m} type="button" size="sm" variant={method === m ? "default" : "outline"} onClick={() => setMethod(m)}>
                  {m === "cash" ? "Cash" : "PayNow"}
                </Button>
              ))}
            </div>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>Cancel</Button>
          <Button onClick={handleSubmit} disabled={!canSubmit || submitting}>
            {submitting ? "Creating..." : "Create Request"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TopUpDetailDialog({
  request,
  onClose,
  statusBadge,
  getCustomer,
  busy,
  inlineRejectMode,
  setInlineRejectMode,
  inlineRejectReason,
  setInlineRejectReason,
  approveBlocked,
  onApprove,
  onReject,
}: {
  approveBlocked?: boolean;
  request: any;
  onClose: () => void;
  statusBadge: (s: string) => string;
  getCustomer: (r: any) => { name: string; displayName?: string; isLegalName?: boolean; shortId: string };
  busy: boolean;
  inlineRejectMode: boolean;
  setInlineRejectMode: (v: boolean) => void;
  inlineRejectReason: string;
  setInlineRejectReason: (v: string) => void;
  onApprove: () => void;
  onReject: () => void;
}) {
  const r = request;
  if (!r) return null;
  const c = getCustomer(r);
  const u = r.user || r.userId || {};
  const isObj = typeof u !== "string";
  const email = isObj ? (u.email || r.customerEmail || "—") : "—";
  const walletBalance = isObj ? (u.walletBalance ?? u.wallet_balance) : undefined;
  const id = r._id || r.id || "";
  const shortReqId = String(id).slice(-8);
  const amount = Number(r.amount || 0);
  const statusStr = String(r.status || "pending");
  const isPending = statusStr.toLowerCase() === "pending";
  // Pending, or expired within the last 48h — can still be approved
  const canCredit = topUpCanBeCredited(r);
  const lateCreditDeadline = topUpLateCreditDeadline(r);
  const reviewedAt = r.reviewedAt || r.reviewed_at;
  const reviewedBy = r.reviewedBy || r.reviewed_by;
  const reviewerName = reviewedBy && typeof reviewedBy === "object" ? reviewedBy.name : (typeof reviewedBy === "string" ? reviewedBy : null);
  const adminNotes = r.adminNotes || r.notes;
  const rejectionReason = r.rejectionReason || r.rejection_reason;

  return (
    <Dialog open={!!r} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Top Up Request Details</DialogTitle>
        </DialogHeader>

        <div className="space-y-6">
          {/* Customer details */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Customer Details</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-muted-foreground">Full Name</div>
                <div className="font-medium">{c.name}</div>
                {c.isLegalName && c.displayName && c.displayName !== c.name && (
                  <div className="text-xs text-muted-foreground mt-0.5">Display name: {c.displayName}</div>
                )}
                {!c.isLegalName && (
                  <div className="text-xs text-amber-400/80 mt-0.5">Not Singpass-verified — this is the customer's chosen nickname, not their legal name</div>
                )}
              </div>
              <div><div className="text-muted-foreground">Email</div><div className="font-medium break-all">{email}</div></div>
              <div><div className="text-muted-foreground">Short ID</div><div className="font-mono font-medium">{c.shortId}</div></div>
              <div>
                <div className="text-muted-foreground">Wallet Balance</div>
                <div className="font-medium">{walletBalance !== undefined && walletBalance !== null ? `$${Number(walletBalance).toFixed(2)}` : "—"}</div>
              </div>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(String(c.shortId));
              }}
            >
              Copy Short ID to find in Customers
            </Button>
          </section>

          {/* Request details */}
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Request Details</h3>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div><div className="text-muted-foreground">Request ID</div><div className="font-mono font-medium">…{shortReqId}</div></div>
              <div><div className="text-muted-foreground">Amount</div><div className="font-medium text-base">${amount.toFixed(2)}</div></div>
              <div>
                <div className="text-muted-foreground">Status</div>
                <Badge variant="outline" className={statusBadge(statusStr)}>
                  {statusStr.charAt(0).toUpperCase() + statusStr.slice(1)}
                </Badge>
              </div>
              <div><div className="text-muted-foreground">Submitted</div><div className="font-medium">{fmtDateTimeSG(r.createdAt || r.created_at)}</div></div>
              {(r.expiredAt || r.expired_at) && (
                <div><div className="text-muted-foreground">Expired</div><div className="font-medium">{fmtDateTimeSG(r.expiredAt || r.expired_at)}</div></div>
              )}
              <div>
                <div className="text-muted-foreground">Method</div>
                {(() => {
                  const m = String(r.method || "paynow").toLowerCase();
                  const isCash = m === "cash";
                  const cls = isCash
                    ? "bg-blue-500/10 text-blue-400 border-blue-500/30"
                    : "bg-purple-500/10 text-purple-400 border-purple-500/30";
                  return (
                    <Badge variant="outline" className={cls}>{isCash ? "Cash" : "PayNow"}</Badge>
                  );
                })()}
              </div>
            </div>
          </section>

          {/* Processing details */}
          {!canCredit && (
            <section className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Processing Details</h3>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div><div className="text-muted-foreground">Processed</div><div className="font-medium">{reviewedAt ? fmtDateTimeSG(reviewedAt) : "—"}</div></div>
                <div><div className="text-muted-foreground">Processed By</div><div className="font-medium">{reviewerName || "—"}</div></div>
              </div>
              {adminNotes && (
                <div className="text-sm"><div className="text-muted-foreground">Admin Notes</div><div className="font-medium whitespace-pre-wrap">{adminNotes}</div></div>
              )}
              {rejectionReason && (
                <div className="text-sm"><div className="text-muted-foreground">Rejection Reason</div><div className="font-medium whitespace-pre-wrap text-destructive">{rejectionReason}</div></div>
              )}
            </section>
          )}

          {/* Staff instructions */}
          {canCredit && (
            <section className="space-y-1 rounded-md border border-yellow-500/30 bg-yellow-500/5 p-4">
              <h3 className="text-sm font-semibold text-yellow-500 uppercase tracking-wide">Instructions for Staff</h3>
              {!isPending && lateCreditDeadline && (
                <p className="text-sm">
                  This request expired, but a late payment can still be credited until {fmtDateTimeSG(lateCreditDeadline)}.
                </p>
              )}
              {String(r.method || "paynow").toLowerCase() === "cash" ? (
                <ul className="text-sm space-y-1 list-disc pl-5">
                  <li>Collect <span className="font-semibold">${amount.toFixed(2)}</span> in cash before approving</li>
                  <li>The cash goes in the drawer — it's checked at the next cash count</li>
                </ul>
              ) : (
                <ul className="text-sm space-y-1 list-disc pl-5">
                  <li>PayNow requests must be matched to a bank transfer of <span className="font-semibold">${amount.toFixed(2)}</span> before they can be approved</li>
                  <li>The customer's reference code is <span className="font-mono font-semibold">{c.shortId}</span></li>
                  <li>
                    {approveBlocked
                      ? "Matches happen automatically, or use Confirm Match in the list. If there's no match, ask an admin."
                      : "As an admin you can approve without a match — check the bank app first and give a reason."}
                  </li>
                </ul>
              )}
            </section>
          )}

          {/* Actions */}
          {canCredit && (
            <section className="space-y-3">
              {!inlineRejectMode ? (
                <div className="flex flex-col gap-2">
                  {approveBlocked ? (
                    <p className="rounded-md border border-border px-3 py-2 text-sm text-muted-foreground">
                      PayNow top-ups are credited once the bank transfer is matched — automatically, or with Confirm Match in the list. Otherwise approve it with a reason after checking the bank app.
                    </p>
                  ) : (
                    <Button
                      size="lg"
                      className="bg-green-600 hover:bg-green-700 text-white w-full"
                      disabled={busy}
                      onClick={onApprove}
                    >
                      <Check className="h-4 w-4 mr-2" /> Approve — Credit ${amount.toFixed(2)} to wallet
                    </Button>
                  )}
                  {isPending && (
                    <Button
                      variant="destructive"
                      disabled={busy}
                      onClick={() => setInlineRejectMode(true)}
                    >
                      <X className="h-4 w-4 mr-2" /> Reject
                    </Button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Rejection Reason</Label>
                  <Textarea
                    value={inlineRejectReason}
                    onChange={(e) => setInlineRejectReason(e.target.value)}
                    placeholder="Reason for rejecting this request..."
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" onClick={() => { setInlineRejectMode(false); setInlineRejectReason(""); }}>Cancel</Button>
                    <Button variant="destructive" disabled={!inlineRejectReason.trim() || busy} onClick={onReject}>
                      Confirm Reject
                    </Button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ActiveWalkinSessionsSection() {
  const { toast } = useToast();
  const { data: sessions, refetch } = useActiveWalkinSessions();
  const { data: tablesList } = useAdminTables();
  const forceStop = useForceStopWalkin();
  const [now, setNow] = useState(Date.now());
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reasonValue, setReasonValue] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [chargeTarget, setChargeTarget] = useState<{ userId: string; name: string; balance: number } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const list = Array.isArray(sessions) ? sessions : [];
  if (list.length === 0) return null;

  const openForceStop = (id: string) => {
    setTargetId(id);
    setReasonValue("");
    setReasonOpen(true);
  };

  const submitForceStop = async () => {
    if (!targetId || !reasonValue.trim()) {
      toast({ title: "Reason required", variant: "destructive" });
      return;
    }
    try {
      await forceStop.mutateAsync({ id: targetId, reason: reasonValue.trim() });
      toast({ title: "Session force-stopped" });
      setReasonOpen(false);
      setTargetId(null);
      refetch();
    } catch (err: any) {
      toast({ title: "Failed to force stop", description: err?.message, variant: "destructive" });
    }
  };

  return (
    <Card className="mb-4 border-accent/40">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Timer className="h-5 w-5 text-accent" /> Active Walk-in Sessions ({list.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-muted-foreground border-b border-border">
                <th className="py-2 pr-4">Customer</th>
                <th className="py-2 pr-4">Table</th>
                <th className="py-2 pr-4">Started</th>
                <th className="py-2 pr-4">Elapsed</th>
                <th className="py-2 pr-4">Running Cost</th>
                <th className="py-2 pr-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {list.map((s: any) => {
                const id = s._id || s.id;
                const userObj = typeof s.userId === "object" ? s.userId : null;
                const userId = userObj?._id || userObj?.id || (typeof s.userId === "string" ? s.userId : "");
                const customer =
                  (userObj ? userObj.name || userObj.username || userObj.email : null)
                  || s.userName || s.customerName || "—";
                const balance = Number(userObj?.walletBalance ?? userObj?.wallet_balance ?? s.walletBalance ?? 0);
                const startMs = new Date(s.startedAt ?? s.startTime).getTime();
                const elapsedMs = Math.max(0, now - startMs);
                const h = Math.floor(elapsedMs / 3600000);
                const m = Math.floor((elapsedMs % 3600000) / 60000);
                const sec = Math.floor((elapsedMs % 60000) / 1000);
                const elapsed = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
                return (
                  <tr key={id} className="border-b border-border/50">
                    <td className="py-2 pr-4">{customer}</td>
                    <td className="py-2 pr-4 font-medium">{getTableLabel(s.tableId, tablesList as any)}</td>
                    <td className="py-2 pr-4">{new Date(s.startedAt ?? s.startTime).toLocaleString("en-SG", { timeZone: "Asia/Singapore" })}</td>
                    <td className="py-2 pr-4 font-mono">{elapsed}</td>
                    <td className="py-2 pr-4 font-mono">${Number(s.runningCost ?? 0).toFixed(2)}</td>
                    <td className="py-2 pr-4 text-right space-x-2 whitespace-nowrap">
                      {userId && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setChargeTarget({ userId, name: String(customer), balance })}
                        >
                          <DollarSign className="h-3.5 w-3.5 mr-1" /> Charge
                        </Button>
                      )}
                      <Button size="sm" variant="destructive" onClick={() => openForceStop(id)}>
                        Force Stop
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>

      <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Force Stop Walk-in Session</DialogTitle>
            <DialogDescription>
              The customer's wallet will be charged for the elapsed time. Please provide a reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason for force stopping..."
            value={reasonValue}
            onChange={(e) => setReasonValue(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonOpen(false)}>Cancel</Button>
            <Button variant="destructive" onClick={submitForceStop} disabled={forceStop.isPending}>
              {forceStop.isPending ? "Stopping..." : "Force Stop"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ChargeWalletDialog
        open={!!chargeTarget}
        onOpenChange={(v) => { if (!v) setChargeTarget(null); }}
        userId={chargeTarget?.userId ?? ""}
        customerName={chargeTarget?.name}
        currentBalance={chargeTarget?.balance ?? 0}
        defaultCategory="fnb"
      />
    </Card>
  );
}

function WalkinSessionsTab() {
  const { toast } = useToast();
  const { data: sessions, refetch } = useActiveWalkinSessions();
  const { data: tablesList } = useAdminTables();
  const forceStop = useForceStopWalkin();
  const { data: pendingFnbOrders = [] } = useAdminFnbOrders("pending");

  const [now, setNow] = useState(Date.now());
  const [conflictAlert, setConflictAlert] = useState<string | null>(null);
  const [reasonOpen, setReasonOpen] = useState(false);
  const [reasonValue, setReasonValue] = useState("");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [chargeTarget, setChargeTarget] = useState<{ userId: string; name: string; balance: number } | null>(null);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onConflict = (e: Event) => {
      const detail = (e as CustomEvent).detail || {};
      const msg = detail.message || "A walk-in session conflicts with an upcoming booking.";
      setConflictAlert(msg);
    };
    window.addEventListener("walkin_booking_conflict_admin", onConflict);
    return () => window.removeEventListener("walkin_booking_conflict_admin", onConflict);
  }, []);

  const list = Array.isArray(sessions) ? sessions : [];

  const openForceStop = (id: string) => {
    setTargetId(id);
    setReasonValue("");
    setReasonOpen(true);
  };

  const submitForceStop = async () => {
    if (!targetId) return;
    if (!reasonValue.trim()) {
      toast({ title: "Reason required", variant: "destructive" });
      return;
    }
    try {
      await forceStop.mutateAsync({ id: targetId, reason: reasonValue.trim() });
      toast({ title: "Session force-stopped" });
      setReasonOpen(false);
      setTargetId(null);
      refetch();
    } catch (err: any) {
      toast({ title: "Failed to force stop", description: err?.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      {conflictAlert && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Walk-in booking conflict</AlertTitle>
          <AlertDescription>
            {conflictAlert}
            <Button
              variant="ghost"
              size="sm"
              className="ml-2 h-7"
              onClick={() => setConflictAlert(null)}
            >
              Dismiss
            </Button>
          </AlertDescription>
        </Alert>
      )}
      {pendingFnbOrders.length > 0 && (
        <Alert className="border-amber-500/50 bg-amber-500/10">
          <AlertTriangle className="h-4 w-4 text-amber-400" />
          <AlertTitle className="text-amber-400">F&B Orders Pending</AlertTitle>
          <AlertDescription className="text-amber-300">
            {pendingFnbOrders.length} order{pendingFnbOrders.length > 1 ? "s" : ""} waiting to be served.{" "}
            <Button variant="ghost" size="sm" className="ml-1 h-6 text-amber-300 hover:text-amber-100 px-1" onClick={() => window.location.href = "/admin?tab=fnb"}>
              View Orders →
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Timer className="h-5 w-5" /> Active Walk-in Sessions ({list.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {list.length === 0 ? (
            <p className="text-sm text-muted-foreground">No active walk-in sessions.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-muted-foreground border-b border-border">
                    <th className="py-2 pr-4">Table</th>
                    <th className="py-2 pr-4">Customer</th>
                    <th className="py-2 pr-4">Start Time</th>
                    <th className="py-2 pr-4">Elapsed</th>
                    <th className="py-2 pr-4">Running Cost</th>
                    <th className="py-2 pr-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {list.map((s: any) => {
                    const id = s._id || s.id;
                    const userObj = typeof s.userId === "object" ? s.userId : null;
                    const userId = userObj?._id || userObj?.id || (typeof s.userId === "string" ? s.userId : "");
                    const customer =
                      (userObj ? userObj.name || userObj.username || userObj.email : null)
                      || s.userName || s.customerName || "—";
                    const balance = Number(userObj?.walletBalance ?? userObj?.wallet_balance ?? s.walletBalance ?? 0);
                    const startMs = new Date(s.startedAt ?? s.startTime).getTime();
                    const elapsedMs = now - startMs;
                    const h = Math.floor(elapsedMs / 3600000);
                    const m = Math.floor((elapsedMs % 3600000) / 60000);
                    const sec = Math.floor((elapsedMs % 60000) / 1000);
                    const elapsed = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
                    return (
                      <tr key={id} className="border-b border-border/50">
                        <td className="py-2 pr-4 font-medium">
                          {getTableLabel(s.tableId, tablesList as any)}
                        </td>
                        <td className="py-2 pr-4">{customer}</td>
                        <td className="py-2 pr-4">{new Date(s.startedAt ?? s.startTime).toLocaleString("en-SG", { timeZone: "Asia/Singapore" })}</td>
                        <td className="py-2 pr-4 font-mono">{elapsed}</td>
                        <td className="py-2 pr-4 font-mono">
                          ${Number(s.runningCost ?? 0).toFixed(2)}
                        </td>
                        <td className="py-2 pr-4 text-right space-x-2 whitespace-nowrap">
                          {userId && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setChargeTarget({ userId, name: String(customer), balance })}
                            >
                              <DollarSign className="h-3.5 w-3.5 mr-1" /> Charge
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => openForceStop(id)}
                          >
                            Force Stop
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={reasonOpen} onOpenChange={setReasonOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Force Stop Walk-in Session</DialogTitle>
            <DialogDescription>
              The customer's wallet will be charged for the elapsed time. Please provide a reason.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            placeholder="Reason for force stopping..."
            value={reasonValue}
            onChange={(e) => setReasonValue(e.target.value)}
            rows={3}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setReasonOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={submitForceStop}
              disabled={forceStop.isPending}
            >
              {forceStop.isPending ? "Stopping..." : "Force Stop"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ChargeWalletDialog
        open={!!chargeTarget}
        onOpenChange={(v) => { if (!v) setChargeTarget(null); }}
        userId={chargeTarget?.userId ?? ""}
        customerName={chargeTarget?.name}
        currentBalance={chargeTarget?.balance ?? 0}
        defaultCategory="fnb"
      />
    </div>
  );
}

export default Admin;

