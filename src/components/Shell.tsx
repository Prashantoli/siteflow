import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { signOut, useSession } from "next-auth/react";
import { clsx } from "clsx";
import {
  HardHat, LayoutDashboard, Sun, MapPin, ListChecks, TriangleAlert, Users, UsersRound, Clock,
  Ruler, Package, ShoppingCart, Tag, ReceiptText, ChartColumn, UserCog, Settings, LogOut, Menu, X,
  CalendarDays, type LucideIcon,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { todayNepal } from "@/lib/nepal";

type NavItem = { href: string; label: string; icon: LucideIcon; roles: string[] };

const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Overview",
    items: [
      { href: "/portal/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/my-day", label: "My Day", icon: Sun, roles: ["EMPLOYEE", "ADMIN", "MANAGER"] },
    ],
  },
  {
    section: "Operations",
    items: [
      { href: "/portal/sites", label: "Sites", icon: MapPin, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/tasks", label: "Tasks", icon: ListChecks, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/issues", label: "Issues", icon: TriangleAlert, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/workforce", label: "Workforce", icon: Users, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/crews", label: "Crews", icon: UsersRound, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/attendance", label: "Attendance", icon: Clock, roles: ["ADMIN", "MANAGER"] },
    ],
  },
  {
    section: "Materials",
    items: [
      { href: "/portal/boq", label: "BOQ / Estimates", icon: Ruler, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/inventory", label: "Inventory", icon: Package, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/purchase-orders", label: "Purchase Orders", icon: ShoppingCart, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/sales-orders", label: "Sales Orders", icon: Tag, roles: ["ADMIN", "MANAGER"] },
    ],
  },
  {
    section: "Finance",
    items: [
      { href: "/portal/invoices", label: "Invoices & Bills", icon: ReceiptText, roles: ["ADMIN", "MANAGER"] },
      { href: "/portal/reports", label: "Reports", icon: ChartColumn, roles: ["ADMIN", "MANAGER"] },
    ],
  },
  {
    section: "Admin",
    items: [
      { href: "/portal/users", label: "Users", icon: UserCog, roles: ["ADMIN"] },
      { href: "/portal/settings", label: "Settings", icon: Settings, roles: ["ADMIN"] },
    ],
  },
];

const ROLE_LABEL: Record<string, string> = { ADMIN: "Administrator", MANAGER: "Site Manager", EMPLOYEE: "Field Worker" };

const initials = (n?: string | null) => (n ?? "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export default function Shell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  /** Primary page actions, shown at the right of the page heading. */
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { data: session } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState<{ bs: string; ad: string } | null>(null);
  const role = session?.user?.role ?? "EMPLOYEE";
  const user = session?.user;

  // Computed on the client only, so server and browser HTML always match.
  useEffect(() => {
    const t = todayNepal();
    setToday({ bs: t.bs, ad: new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) });
  }, []);

  useEffect(() => {
    const close = () => setOpen(false);
    router.events.on("routeChangeStart", close);
    return () => router.events.off("routeChangeStart", close);
  }, [router.events]);

  const sidebar = (
    <div className="flex h-full flex-col bg-ink">
      <div className="flex h-16 shrink-0 items-center gap-3 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-400 to-brand-600 text-white shadow-lg shadow-brand-600/30">
          <HardHat className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <p className="text-[15px] font-bold tracking-tight text-white">SiteFlow</p>
          <p className="text-[11px] text-slate-400">Construction ERP</p>
        </div>
        <button className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-white/10 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="scroll-dark flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
        {NAV.map((group) => {
          const items = group.items.filter((i) => i.roles.includes(role));
          if (items.length === 0) return null;
          return (
            <div key={group.section}>
              <p className="mb-1 px-3 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">{group.section}</p>
              <ul className="space-y-0.5">
                {items.map((item) => {
                  const active = router.pathname === item.href;
                  const Icon = item.icon;
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        className={clsx(
                          "group relative flex items-center gap-3 rounded-xl px-3 py-2 text-[13.5px] font-medium transition",
                          active ? "bg-white/[0.08] text-white" : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100",
                        )}
                      >
                        {active && <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-r-full bg-brand-400" />}
                        <Icon className={clsx("h-[18px] w-[18px] shrink-0", active ? "text-brand-400" : "text-slate-500 group-hover:text-slate-300")} />
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </nav>

      <div className="shrink-0 border-t border-white/5 p-3">
        <div className="flex items-center gap-3 rounded-xl p-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-600 to-slate-700 text-xs font-bold text-white ring-2 ring-white/10">
            {initials(user?.name)}
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
            <p className="truncate text-[11px] text-slate-400">{ROLE_LABEL[role] ?? role}</p>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
            title={`Sign out (${user?.email ?? ""})`}
            aria-label="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-canvas">
      {/* Sidebar: fixed on desktop, drawer on mobile */}
      <aside className={clsx("fixed inset-y-0 left-0 z-40 w-64 transition-transform duration-200 lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        {sidebar}
      </aside>
      {open && <div className="fade-in fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-sm lg:hidden" onClick={() => setOpen(false)} />}

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-slate-200/70 bg-canvas/80 backdrop-blur-md">
          <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6 lg:px-8">
            <button className="icon-btn -ml-2 lg:hidden" onClick={() => setOpen(true)} aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <span className="truncate text-sm font-medium text-slate-500 lg:hidden">{title}</span>
            <div className="ml-auto flex items-center gap-1.5">
              {today && (
                <span className="hidden items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-600 shadow-sm sm:inline-flex" title="Today (Bikram Sambat · Gregorian)">
                  <CalendarDays className="h-3.5 w-3.5 text-brand-600" />
                  <span className="font-semibold text-slate-800">{today.bs} BS</span>
                  <span className="text-slate-300">|</span>
                  <span>{today.ad}</span>
                </span>
              )}
              <NotificationBell />
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 pb-16 pt-6 sm:px-6 lg:px-8 lg:pt-8">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px]">{title}</h1>
              {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
            </div>
            {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
