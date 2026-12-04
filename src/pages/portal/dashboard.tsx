import { GetServerSidePropsContext } from "next";
import { getSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { prisma } from "@/lib/prisma";
import { homeFor } from "@/lib/rbac";
import Shell from "@/components/Shell";
import Link from "next/link";
import { Users, MapPin, ListChecks, Wallet, ReceiptText } from "lucide-react";
import { StatCard, Progress, Badge, fmtDate, moneyShort } from "@/components/ui";
import { ChartCard, TasksByStatusChart, WorkloadChart, AttendanceTrendChart } from "@/components/charts";
import { getWorkforceBoard, TASK_STATUS_LABEL } from "@/lib/workforce";
import { computeTotals } from "@/lib/invoicing";
import type { MapWorker, MapSite } from "@/components/WorkforceMap";
import { TaskStatus, Prisma } from "@prisma/client";

// Leaflet touches `window` — client-side only (no SSR)
const WorkforceMap = dynamic(() => import("@/components/WorkforceMap"), {
  ssr: false,
  loading: () => <div className="card flex h-[420px] items-center justify-center text-sm text-slate-400">Loading map…</div>,
});

export default function Dashboard({
  stats,
  statusData,
  workload,
  attendanceTrend,
  sites,
  upcoming,
  activity,
  receivables,
  mapWorkers,
  mapSites,
}: {
  stats: { workers: number; busy: number; free: number; activeSites: number; openTasks: number; overdueTasks: number; completedThisMonth: number };
  statusData: { name: string; value: number }[];
  workload: { name: string; tasks: number }[];
  attendanceTrend: { day: string; present: number }[];
  sites: { id: string; name: string; code: string; status: string; progress: number; members: number; tasks: number; done: number }[];
  upcoming: { id: string; title: string; site: string; dueDate: string; priority: string; assignees: number }[];
  activity: { id: string; action: string; detail: string | null; user: string | null; createdAt: string }[];
  receivables: { total: number; outstanding: number; overdue: number };
  mapWorkers: MapWorker[];
  mapSites: MapSite[];
}) {
  const overdueTone = stats.overdueTasks > 0;
  return (
    <Shell
      title="Dashboard"
      subtitle="Everything happening across your sites today"
      actions={
        <>
          <Link href="/portal/tasks" className="btn-outline"><ListChecks className="h-4 w-4" /> Assign task</Link>
          <Link href="/portal/invoices" className="btn-primary"><ReceiptText className="h-4 w-4" /> New bill</Link>
        </>
      }
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Workforce" icon={Users} value={stats.workers} sub={<><b className="text-blue-600">{stats.busy} on site</b> · {stats.free} available</>} accent="blue" />
        <StatCard label="Active sites" icon={MapPin} value={stats.activeSites} sub={`${sites.length} sites in total`} accent="brand" />
        <StatCard
          label="Open tasks"
          icon={ListChecks}
          value={stats.openTasks}
          sub={overdueTone ? <span className="font-semibold text-red-600">{stats.overdueTasks} overdue</span> : `${stats.completedThisMonth} completed this month`}
          accent={overdueTone ? "red" : "emerald"}
        />
        <StatCard
          label="To collect (incl. VAT)"
          icon={Wallet}
          value={moneyShort(receivables.outstanding)}
          sub={receivables.overdue > 0 ? <span className="font-semibold text-red-600">{moneyShort(receivables.overdue)} overdue</span> : `of ${moneyShort(receivables.total)} billed`}
          accent="violet"
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
        <ChartCard title="Tasks by status" subtitle="All tasks across every site">
          <TasksByStatusChart data={statusData} />
        </ChartCard>
        <ChartCard title="Workload" subtitle="Open tasks per worker">
          <WorkloadChart data={workload} />
        </ChartCard>
        <ChartCard title="Attendance" subtitle="Workers checked in, last 14 days">
          <AttendanceTrendChart data={attendanceTrend} />
        </ChartCard>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <WorkforceMap workers={mapWorkers} sites={mapSites} />
        </div>

        <div className="card flex flex-col p-5">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="section-title">Upcoming deadlines</h3>
            <Link href="/portal/tasks" className="text-xs font-semibold text-brand-700 hover:underline">View all</Link>
          </div>
          <ul className="-mx-2 flex-1 space-y-1">
            {upcoming.map((t) => {
              const due = new Date(t.dueDate);
              const late = due.getTime() < Date.now();
              return (
                <li key={t.id} className="flex items-center gap-3 rounded-xl px-2 py-2 hover:bg-slate-50">
                  <div className={`flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl ${late ? "bg-red-50 text-red-700" : "bg-slate-100 text-slate-700"}`}>
                    <span className="text-[10px] font-semibold uppercase leading-none">{due.toLocaleDateString("en-US", { month: "short" })}</span>
                    <span className="text-base font-bold leading-tight">{due.getDate()}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800">{t.title}</p>
                    <p className="truncate text-xs text-slate-500">{t.site} · {t.assignees} assigned</p>
                  </div>
                  <Badge className={PRIORITY[t.priority] ?? PRIORITY.LOW}>{t.priority.toLowerCase()}</Badge>
                </li>
              );
            })}
            {upcoming.length === 0 && <p className="py-6 text-center text-sm text-slate-400">Nothing due soon 🎉</p>}
          </ul>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="section-title">Site progress</h3>
            <Link href="/portal/sites" className="text-xs font-semibold text-brand-700 hover:underline">All sites</Link>
          </div>
          <div className="space-y-4">
            {sites.map((s) => (
              <div key={s.id}>
                <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-slate-800">
                    {s.name} <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">{s.code}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500"><b className="text-slate-800">{s.progress}%</b> · {s.done}/{s.tasks} tasks · {s.members} workers</span>
                </div>
                <Progress value={s.progress} />
              </div>
            ))}
            {sites.length === 0 && <p className="text-sm text-slate-400">No sites yet.</p>}
          </div>
        </div>

        <div className="card p-5">
          <h3 className="section-title mb-4">Recent activity</h3>
          <ol className="relative space-y-4 border-l border-slate-200 pl-5">
            {activity.map((a) => (
              <li key={a.id} className="relative">
                <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-500 ring-1 ring-brand-200" />
                <p className="text-sm text-slate-800">
                  <span className="font-medium">{a.action.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase())}</span>
                  {a.detail ? <span className="text-slate-500"> · {a.detail}</span> : null}
                </p>
                <p className="text-xs text-slate-400">{a.user ?? "System"} · {fmtDate(a.createdAt)}</p>
              </li>
            ))}
            {activity.length === 0 && <p className="text-sm text-slate-400">No activity yet.</p>}
          </ol>
        </div>
      </div>
    </Shell>
  );
}

const PRIORITY: Record<string, string> = {
  URGENT: "bg-red-50 text-red-700 ring-1 ring-red-200",
  HIGH: "bg-orange-50 text-orange-700 ring-1 ring-orange-200",
  MEDIUM: "bg-blue-50 text-blue-700 ring-1 ring-blue-200",
  LOW: "bg-slate-100 text-slate-600 ring-1 ring-slate-200",
};

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getSession(ctx);
  if (!session) return { redirect: { destination: "/login", permanent: false } };
  if (session.user.role === "EMPLOYEE") return { redirect: { destination: homeFor("EMPLOYEE"), permanent: false } };

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);

  const [workers, board, taskGroups, sitesRaw, tasksSoon, activity, invoices] = await Promise.all([
    prisma.user.count({ where: { role: "EMPLOYEE", status: "ACTIVE" } }),
    getWorkforceBoard(),
    prisma.task.groupBy({ by: ["status"], _count: true }),
    prisma.site.findMany({
      include: { members: true, tasks: { select: { status: true, progress: true } } },
      orderBy: { name: "asc" },
    }),
    prisma.task.findMany({
      where: { status: { not: TaskStatus.COMPLETED } },
      include: { site: { select: { name: true } }, assignments: { select: { userId: true } } },
      orderBy: { dueDate: "asc" },
      take: 6,
    }),
    prisma.activityLog.findMany({
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 8,
    }),
    prisma.invoice.findMany({ include: { items: true, payments: true }, where: { status: { not: "CANCELLED" } } }),
  ]);

  const now = new Date();
  const statusMap = Object.fromEntries(taskGroups.map((g) => [g.status, g._count]));
  const statusData = [
    { name: "Not Started", value: statusMap["NOT_STARTED"] ?? 0 },
    { name: "In Progress", value: statusMap["IN_PROGRESS"] ?? 0 },
    { name: "Blocked", value: statusMap["BLOCKED"] ?? 0 },
    { name: "Completed", value: statusMap["COMPLETED"] ?? 0 },
  ];

  const workloadMap = new Map<string, number>();
  for (const card of board.cards) {
    if (card.status === "ACTIVE") workloadMap.set(card.name, card.openTasks);
  }
  const workload = [...workloadMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, tasks]) => ({ name, tasks }));

  const since = new Date();
  since.setDate(since.getDate() - 13);
  since.setHours(0, 0, 0, 0);
  const att = await prisma.attendance.groupBy({
    by: ["checkInAt"],
    where: { checkInAt: { gte: since } },
    _count: true,
  });
  // group by day in JS
  const perDay = new Map<string, number>();
  const attRows = await prisma.attendance.findMany({ where: { checkInAt: { gte: since } }, select: { checkInAt: true } });
  for (const r of attRows) {
    const key = r.checkInAt.toISOString().slice(0, 10);
    perDay.set(key, (perDay.get(key) ?? 0) + 1);
  }
  void att;
  const attendanceTrend: { day: string; present: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    attendanceTrend.push({ day: d.toLocaleDateString("en-US", { month: "numeric", day: "numeric" }), present: perDay.get(key) ?? 0 });
  }

  const sites = sitesRaw.map((s) => {
    const done = s.tasks.filter((t) => t.status === "COMPLETED").length;
    const progress = s.tasks.length ? Math.round(s.tasks.reduce((a, t) => a + t.progress, 0) / s.tasks.length) : 0;
    return { id: s.id, name: s.name, code: s.code, status: s.status, progress, members: s.members.length, tasks: s.tasks.length, done };
  });

  const upcoming = tasksSoon.map((t) => ({
    id: t.id,
    title: t.title,
    site: t.site?.name ?? "No site",
    dueDate: t.dueDate.toISOString(),
    priority: t.priority,
    assignees: t.assignments.length,
  }));

  const activityOut = activity.map((a) => ({
    id: a.id, action: a.action, detail: a.detail, user: a.user?.name ?? null, createdAt: a.createdAt.toISOString(),
  }));

  let total = 0, outstanding = 0, overdue = 0;
  for (const inv of invoices) {
    const { total: t } = computeTotals(inv.items, inv.taxPercent);
    const paid = inv.payments.reduce((s, p) => s + p.amount, 0);
    total += t;
    outstanding += t - paid;
    if (t - paid > 0.001 && inv.dueDate < now) overdue += t - paid;
  }

  const completedThisMonth = await prisma.task.count({ where: { status: TaskStatus.COMPLETED, completedAt: { gte: monthStart } } });

  const mapSites = await prisma.site.findMany({
    select: { id: true, name: true, code: true, lat: true, lng: true, radiusM: true },
    orderBy: { name: "asc" },
  });

  return {
    props: {
      stats: {
        workers,
        busy: board.busyCount,
        free: board.freeCount,
        activeSites: sites.filter((s) => s.status === "ACTIVE").length,
        openTasks: (statusMap["NOT_STARTED"] ?? 0) + (statusMap["IN_PROGRESS"] ?? 0),
        overdueTasks: await prisma.task.count({ where: { status: { not: "COMPLETED" }, dueDate: { lt: now } } }),
        completedThisMonth,
      },
      statusData,
      workload,
      attendanceTrend,
      sites,
      upcoming,
      activity: activityOut,
      receivables: { total, outstanding, overdue },
      mapWorkers: board.cards.map((c) => ({
        id: c.id,
        name: c.name,
        jobTitle: c.jobTitle,
        lat: c.lat,
        lng: c.lng,
        lastSeenAt: c.lastSeenAt,
        busy: !!c.current.siteId,
        siteName: c.current.siteName,
        siteLat: c.current.siteLat,
        siteLng: c.current.siteLng,
      })),
      mapSites,
    },
  };
}
