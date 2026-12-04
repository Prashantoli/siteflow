import { ReactNode } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, AreaChart, Area,
} from "recharts";

/**
 * Chart palette (validated for colour-blind separation and 3:1 contrast on white):
 * task states use fixed hues so a state is always the same colour.
 */
const STATUS_HEX: Record<string, string> = {
  "Not Started": "#d97706",
  "In Progress": "#257de0",
  Blocked: "#ec4647",
  Completed: "#008a17",
};
const SERIES = "#257de0";
const BAR = "#d97706";
const GRID = "#eef1f5";
const AXIS = { fontSize: 11, fill: "#64748b" };

export function ChartCard({ title, subtitle, children, height = 256 }: { title: string; subtitle?: string; children: ReactNode; height?: number }) {
  return (
    <div className="card p-5">
      <h3 className="section-title">{title}</h3>
      {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
      <div className="mt-4" style={{ height }}>{children}</div>
    </div>
  );
}

function TipBox({ title, rows }: { title?: string; rows: { label: string; value: ReactNode; color?: string }[] }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs shadow-lift">
      {title && <p className="mb-1 font-semibold text-slate-800">{title}</p>}
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2 text-slate-600">
          {r.color && <span className="h-2 w-2 rounded-full" style={{ background: r.color }} />}
          {r.label}: <span className="font-semibold text-slate-900">{r.value}</span>
        </p>
      ))}
    </div>
  );
}

export function TasksByStatusChart({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="flex h-full items-center gap-4">
      <div className="relative h-full min-w-0 flex-1">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="90%" paddingAngle={1} stroke="#fff" strokeWidth={2} startAngle={90} endAngle={-270}>
              {data.map((d) => <Cell key={d.name} fill={STATUS_HEX[d.name] ?? "#94a3b8"} />)}
            </Pie>
            <Tooltip
              content={({ active, payload }) =>
                active && payload?.[0] ? (
                  <TipBox rows={[{ label: String(payload[0].name), value: payload[0].value as number, color: STATUS_HEX[String(payload[0].name)] }]} />
                ) : null
              }
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-slate-900">{total}</span>
          <span className="text-[11px] text-slate-500">tasks</span>
        </div>
      </div>
      <ul className="w-36 shrink-0 space-y-2.5">
        {data.map((d) => (
          <li key={d.name} className="flex items-center gap-2 text-xs">
            <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: STATUS_HEX[d.name] }} />
            <span className="flex-1 text-slate-600">{d.name}</span>
            <span className="font-semibold tabular-nums text-slate-900">{d.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars: worker names stay readable instead of slanting under the axis. */
export function WorkloadChart({ data }: { data: { name: string; tasks: number }[] }) {
  if (data.length === 0) return <p className="pt-20 text-center text-sm text-slate-400">No active workers</p>;
  return (
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }} barCategoryGap={6}>
        <CartesianGrid horizontal={false} stroke={GRID} />
        <XAxis type="number" allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" width={96} tick={{ ...AXIS, fill: "#334155" }} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ fill: "#f8fafc" }}
          content={({ active, payload, label }) =>
            active && payload?.[0] ? <TipBox title={String(label)} rows={[{ label: "Open tasks", value: payload[0].value as number, color: BAR }]} /> : null
          }
        />
        <Bar dataKey="tasks" fill={BAR} radius={[0, 4, 4, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function AttendanceTrendChart({ data }: { data: { day: string; present: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height="100%">
      <AreaChart data={data} margin={{ top: 6, right: 8, left: -24, bottom: 0 }}>
        <defs>
          <linearGradient id="attFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={SERIES} stopOpacity={0.18} />
            <stop offset="100%" stopColor={SERIES} stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} stroke={GRID} />
        <XAxis dataKey="day" tick={AXIS} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
        <YAxis allowDecimals={false} tick={AXIS} axisLine={false} tickLine={false} />
        <Tooltip
          cursor={{ stroke: "#cbd5e1", strokeDasharray: "3 3" }}
          content={({ active, payload, label }) =>
            active && payload?.[0] ? <TipBox title={String(label)} rows={[{ label: "Present", value: payload[0].value as number, color: SERIES }]} /> : null
          }
        />
        <Area type="monotone" dataKey="present" stroke={SERIES} strokeWidth={2} fill="url(#attFill)" activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2 }} />
      </AreaChart>
    </ResponsiveContainer>
  );
}
