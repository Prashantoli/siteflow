import { GetServerSidePropsContext } from "next";
import { getSession } from "next-auth/react";
import dynamic from "next/dynamic";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import Shell from "@/components/Shell";
import DualDatePicker from "@/components/DualDatePicker";
import { Modal, money, fmtDate, useBaseCurrency } from "@/components/ui";
import { currencySymbol } from "@/lib/currency";
import { homeFor, isManagement } from "@/lib/rbac";

// Leaflet touches `window`: load the maps client-side only.
const mapLoading = (h: number) => () => (
  <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-400" style={{ height: h }}>
    Loading map…
  </div>
);
const SiteLocationPicker = dynamic(() => import("@/components/SiteLocationPicker"), { ssr: false, loading: mapLoading(420) });
const SitesOverviewMap = dynamic(() => import("@/components/SitesOverviewMap"), { ssr: false, loading: mapLoading(520) });

type Site = {
  id: string; name: string; code: string; address: string; city: string;
  lat: number; lng: number; radiusM: number; status: string; budget: number;
  startDate: string | null; endDate: string | null; description: string | null;
  manager: { id: string; name: string } | null;
  _count: { members: number; tasks: number };
};

const STATUSES = [
  { value: "ACTIVE", label: "Active", dot: "bg-emerald-500", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", strip: "from-emerald-400 to-emerald-500" },
  { value: "ON_HOLD", label: "On hold", dot: "bg-orange-500", chip: "bg-orange-50 text-orange-700 ring-orange-200", strip: "from-orange-400 to-orange-500" },
  { value: "COMPLETED", label: "Completed", dot: "bg-slate-400", chip: "bg-slate-100 text-slate-600 ring-slate-200", strip: "from-slate-300 to-slate-400" },
] as const;
const statusMeta = (s: string) => STATUSES.find((x) => x.value === s) ?? STATUSES[0];

const RADIUS_PRESETS = [100, 150, 250, 500, 1000];
const DEFAULT_CENTER: [number, number] = [27.7172, 85.324]; // Kathmandu

type Form = {
  name: string; code: string; address: string; city: string;
  lat: number | null; lng: number | null; radiusM: number; budget: string;
  managerId: string; startDate: string; endDate: string; description: string; status: string;
};
const emptyForm: Form = {
  name: "", code: "", address: "", city: "", lat: null, lng: null, radiusM: 150, budget: "",
  managerId: "", startDate: "", endDate: "", description: "", status: "ACTIVE",
};

/** "Skyline Tower Phase 2" → "STP2" */
function codeFromName(name: string) {
  return name
    .split(/[\s\-_/]+/)
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w[0]))
    .join("")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 10);
}

/** Where the project stands on its timeline. */
function schedule(s: Site): { pct: number; label: string } | null {
  if (!s.startDate || !s.endDate) return null;
  const start = new Date(s.startDate).getTime();
  const end = new Date(s.endDate).getTime();
  const now = Date.now();
  const day = 86_400_000;
  const total = Math.max(1, Math.round((end - start) / day));
  if (now < start) return { pct: 0, label: `Starts in ${Math.ceil((start - now) / day)} days` };
  if (now > end) return { pct: 100, label: s.status === "COMPLETED" ? "Completed" : `Ended ${Math.floor((now - end) / day)} days ago` };
  const done = Math.round((now - start) / day);
  return { pct: Math.round((done / total) * 100), label: `Day ${done} of ${total}` };
}

const initials = (n: string) => n.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

export default function SitesPage({ canEdit }: { canEdit: boolean }) {
  const base = useBaseCurrency();
  const [sites, setSites] = useState<Site[]>([]);
  const [managers, setManagers] = useState<{ id: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"grid" | "map">("grid");
  const [filter, setFilter] = useState<string>("ALL");
  const [search, setSearch] = useState("");

  const [modal, setModal] = useState(false);
  const [editing, setEditing] = useState<Site | null>(null);
  const [form, setForm] = useState<Form>(emptyForm);
  const [touched, setTouched] = useState({ code: false, address: false, city: false });
  const [suggested, setSuggested] = useState<{ address: string; city: string } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch("/api/sites");
    if (res.ok) setSites((await res.json()).sites);
    setLoading(false);
  }

  useEffect(() => {
    load();
    fetch("/api/users?role=MANAGER").then((r) => (r.ok ? r.json() : null)).then((d) => d && setManagers(d.users));
  }, []);

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: sites.length };
    for (const s of sites) c[s.status] = (c[s.status] ?? 0) + 1;
    return c;
  }, [sites]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sites.filter(
      (s) =>
        (filter === "ALL" || s.status === filter) &&
        (!q || [s.name, s.code, s.city, s.address, s.manager?.name ?? ""].some((v) => v.toLowerCase().includes(q))),
    );
  }, [sites, filter, search]);

  // New sites start where the existing ones are, not on the other side of the world.
  const fallbackCenter = useMemo<[number, number]>(() => {
    if (sites.length === 0) return DEFAULT_CENTER;
    return [sites.reduce((a, s) => a + s.lat, 0) / sites.length, sites.reduce((a, s) => a + s.lng, 0) / sites.length];
  }, [sites]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  function openCreate() {
    setEditing(null);
    setForm(emptyForm);
    setTouched({ code: false, address: false, city: false });
    setSuggested(null);
    setError("");
    setModal(true);
  }

  function openEdit(s: Site) {
    setEditing(s);
    setForm({
      name: s.name, code: s.code, address: s.address, city: s.city,
      lat: s.lat, lng: s.lng, radiusM: s.radiusM,
      budget: s.budget ? String(s.budget) : "", managerId: s.manager?.id ?? "",
      startDate: s.startDate ? s.startDate.slice(0, 10) : "",
      endDate: s.endDate ? s.endDate.slice(0, 10) : "",
      description: s.description ?? "", status: s.status,
    });
    // Existing addresses are never overwritten silently; we offer the new one instead.
    setTouched({ code: true, address: true, city: true });
    setSuggested(null);
    setError("");
    setModal(true);
  }

  function onPlace(p: { address: string; city: string }) {
    setForm((f) => ({
      ...f,
      address: touched.address || !p.address ? f.address : p.address,
      city: touched.city || !p.city ? f.city : p.city,
    }));
    const differs = (touched.address && p.address && p.address !== form.address) || (touched.city && p.city && p.city !== form.city);
    setSuggested(differs ? p : null);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (form.lat == null || form.lng == null) {
      setError("Pick the site's location on the map.");
      return;
    }
    setBusy(true);
    setError("");
    const payload: Record<string, unknown> = {
      name: form.name.trim(), address: form.address.trim(), city: form.city.trim(),
      lat: form.lat, lng: form.lng, radiusM: Math.min(5000, Math.max(50, Math.round(form.radiusM))),
      budget: form.budget ? parseFloat(form.budget) : 0, status: form.status,
      managerId: form.managerId || null,
      startDate: form.startDate || null, endDate: form.endDate || null,
      description: form.description.trim() || null,
    };
    if (!editing) payload.code = form.code;
    const res = await fetch(editing ? `/api/sites/${editing.id}` : "/api/sites", {
      method: editing ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error || "Failed to save");
      return;
    }
    setModal(false);
    load();
  }

  async function remove(s: Site) {
    if (!confirm(`Delete site ${s.name}? This is only possible when it has no tasks.`)) return;
    const res = await fetch(`/api/sites/${s.id}`, { method: "DELETE" });
    if (!res.ok) alert((await res.json()).error);
    load();
  }

  return (
    <Shell title="Sites" subtitle="All construction sites, locations and check-in zones">
      {/* Toolbar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {[{ value: "ALL", label: "All sites", dot: "bg-brand-500" }, ...STATUSES].map((s) => (
            <button
              key={s.value}
              onClick={() => setFilter(s.value)}
              className={clsx(
                "flex items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold transition",
                filter === s.value ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
              )}
            >
              <span className={clsx("h-2 w-2 rounded-full", s.dot)} />
              {s.label}
              <span className={clsx("rounded-full px-1.5 text-xs", filter === s.value ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{counts[s.value] ?? 0}</span>
            </button>
          ))}
        </div>
        <div className="flex flex-1 justify-end gap-2 sm:flex-none">
          <div className="relative w-full sm:w-56">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">🔍</span>
            <input className="input !pl-9" placeholder="Search sites…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <div className="flex rounded-lg border border-slate-300 bg-white p-0.5">
            {(["grid", "map"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={clsx("whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition", view === v ? "bg-brand-100 text-brand-800" : "text-slate-500 hover:text-slate-700")}
              >
                {v === "grid" ? "▦ Cards" : "🗺️ Map"}
              </button>
            ))}
          </div>
          {canEdit && <button className="btn-primary whitespace-nowrap" onClick={openCreate}>+ New site</button>}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-64 animate-pulse bg-slate-50" />)}
        </div>
      ) : sites.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-white p-14 text-center">
          <span className="text-5xl">🏗️</span>
          <p className="mt-3 text-lg font-bold text-slate-800">No sites yet</p>
          <p className="mt-1 max-w-sm text-sm text-slate-500">Add your first construction site. Just drop a pin on the map — we&apos;ll fill in the address for you.</p>
          {canEdit && <button className="btn-primary mt-5" onClick={openCreate}>+ Create your first site</button>}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No sites match your filters.{" "}
          <button className="font-semibold text-brand-700 hover:underline" onClick={() => { setFilter("ALL"); setSearch(""); }}>Clear filters</button>
        </div>
      ) : view === "map" ? (
        <SitesOverviewMap sites={visible} onSelect={canEdit ? (id) => { const s = sites.find((x) => x.id === id); if (s) openEdit(s); } : undefined} />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((s) => <SiteCard key={s.id} site={s} base={base} canEdit={canEdit} onEdit={() => openEdit(s)} onDelete={() => remove(s)} />)}
        </div>
      )}

      {/* Create / edit */}
      <Modal
        open={modal}
        onClose={() => setModal(false)}
        title={editing ? `Edit ${editing.name}` : "New site"}
        subtitle={editing ? `Site code ${editing.code}` : "Name it, drop a pin on the map, and you're done. Everything else is optional."}
        xl
      >
        <form onSubmit={save} className="space-y-6">
          <Section n={1} title="Basics">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="label">Site name</label>
                <input
                  className="input"
                  required
                  autoFocus
                  placeholder="e.g. Skyline Tower Phase 2"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value, code: touched.code ? f.code : codeFromName(e.target.value) }))}
                />
              </div>
              <div>
                <label className="label">Site code</label>
                <input
                  className="input font-mono uppercase"
                  required
                  minLength={2}
                  maxLength={20}
                  placeholder="STP2"
                  value={form.code}
                  disabled={!!editing}
                  onChange={(e) => { setTouched((t) => ({ ...t, code: true })); set("code", e.target.value.toUpperCase()); }}
                />
                {!editing && <p className="mt-1 text-[11px] text-slate-400">Auto-filled from the name. Can&apos;t be changed later.</p>}
              </div>
            </div>
            <div className="mt-4">
              <label className="label">Status</label>
              <div className="flex flex-wrap gap-2">
                {STATUSES.map((s) => (
                  <button
                    type="button"
                    key={s.value}
                    onClick={() => set("status", s.value)}
                    className={clsx(
                      "flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold ring-1 transition",
                      form.status === s.value ? clsx(s.chip, "ring-2") : "bg-white text-slate-500 ring-slate-200 hover:ring-slate-300",
                    )}
                  >
                    <span className={clsx("h-2 w-2 rounded-full", s.dot)} /> {s.label}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section n={2} title="Location" hint="Search, use your current location, or click the map. Drag the pin to adjust.">
            <SiteLocationPicker
              lat={form.lat}
              lng={form.lng}
              radiusM={form.radiusM}
              fallbackCenter={fallbackCenter}
              fallbackBounds={sites.map((x) => [x.lat, x.lng] as [number, number])}
              onChange={(lat, lng) => setForm((f) => ({ ...f, lat, lng }))}
              onPlace={onPlace}
            />

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="label">Address</label>
                <input
                  className="input"
                  required
                  minLength={4}
                  placeholder="Fills in when you drop the pin"
                  value={form.address}
                  onChange={(e) => { setTouched((t) => ({ ...t, address: true })); set("address", e.target.value); }}
                />
              </div>
              <div>
                <label className="label">City</label>
                <input
                  className="input"
                  required
                  minLength={2}
                  placeholder="Auto"
                  value={form.city}
                  onChange={(e) => { setTouched((t) => ({ ...t, city: true })); set("city", e.target.value); }}
                />
              </div>
            </div>
            {suggested && (
              <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg bg-brand-50 px-3 py-2 text-xs text-brand-800">
                <span>📍 The new pin is at <strong>{[suggested.address, suggested.city].filter(Boolean).join(", ")}</strong>.</span>
                <button
                  type="button"
                  className="font-semibold underline"
                  onClick={() => { setForm((f) => ({ ...f, address: suggested.address || f.address, city: suggested.city || f.city })); setSuggested(null); }}
                >
                  Use this address
                </button>
              </div>
            )}

            <div className="mt-4 rounded-xl border border-slate-200 p-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Check-in zone</p>
                  <p className="text-xs text-slate-500">Workers must be inside this circle to check in.</p>
                </div>
                <div className="flex items-baseline gap-1">
                  <input
                    type="number"
                    min={50}
                    max={5000}
                    className="w-20 rounded-md border border-slate-300 px-2 py-1 text-right text-sm font-bold"
                    value={form.radiusM}
                    onChange={(e) => set("radiusM", Math.max(0, Number(e.target.value)))}
                  />
                  <span className="text-sm text-slate-500">m</span>
                </div>
              </div>
              <input
                type="range"
                min={50}
                max={1000}
                step={10}
                value={Math.min(form.radiusM, 1000)}
                onChange={(e) => set("radiusM", Number(e.target.value))}
                className="mt-3 w-full accent-brand-600"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {RADIUS_PRESETS.map((r) => (
                  <button
                    type="button"
                    key={r}
                    onClick={() => set("radiusM", r)}
                    className={clsx("rounded-md px-2.5 py-1 text-xs font-semibold transition", form.radiusM === r ? "bg-brand-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}
                  >
                    {r >= 1000 ? `${r / 1000} km` : `${r} m`}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          <Section n={3} title="Team, budget & schedule" hint="Optional. You can fill these in later.">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Site manager</label>
                <select className="input" value={form.managerId} onChange={(e) => set("managerId", e.target.value)}>
                  <option value="">Unassigned</option>
                  {managers.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Budget ({base})</label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">{currencySymbol(base).trim()}</span>
                  <input className="input !pl-10" type="number" min={0} step="any" placeholder="0" value={form.budget} onChange={(e) => set("budget", e.target.value)} />
                </div>
              </div>
              <div><DualDatePicker label="Start date" value={form.startDate} onChange={(v) => set("startDate", v)} /></div>
              <div><DualDatePicker label="End date" value={form.endDate} onChange={(v) => set("endDate", v)} /></div>
              <div className="sm:col-span-2">
                <label className="label">Notes</label>
                <textarea className="input" rows={2} placeholder="Access instructions, client contact, anything useful…" value={form.description} onChange={(e) => set("description", e.target.value)} />
              </div>
            </div>
          </Section>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
          <div className="sticky -bottom-4 z-10 -mx-6 -mb-5 flex rounded-b-2xl shadow-[0_-4px_12px_-6px_rgba(15,23,42,0.12)] sm:-bottom-8 items-center justify-end gap-2 border-t border-slate-200 bg-white/95 px-6 py-3 backdrop-blur">
            <button type="button" className="btn-outline" onClick={() => setModal(false)}>Cancel</button>
            <button className="btn-primary min-w-[8rem]" disabled={busy}>{busy ? "Saving…" : editing ? "Save changes" : "Create site"}</button>
          </div>
        </form>
      </Modal>
    </Shell>
  );
}

function Section({ n, title, hint, children }: { n: number; title: string; hint?: string; children: ReactNode }) {
  return (
    <section>
      <div className="mb-3 flex items-center gap-3">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-800">{n}</span>
        <div>
          <h4 className="text-sm font-bold text-slate-900">{title}</h4>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
      </div>
      <div className="sm:pl-10">{children}</div>
    </section>
  );
}

function SiteCard({ site: s, base, canEdit, onEdit, onDelete }: { site: Site; base: string; canEdit: boolean; onEdit: () => void; onDelete: () => void }) {
  const meta = statusMeta(s.status);
  const sched = schedule(s);
  const mapUrl = `https://www.openstreetmap.org/?mlat=${s.lat}&mlon=${s.lng}#map=17/${s.lat}/${s.lng}`;
  return (
    <div className="card group flex flex-col overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
      <div className={clsx("h-1.5 bg-gradient-to-r", meta.strip)} />
      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-base font-bold text-slate-900">{s.name}</p>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-semibold text-slate-600">{s.code}</span>
              {s.city}
            </p>
          </div>
          <span className={clsx("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1", meta.chip)}>
            <span className={clsx("h-1.5 w-1.5 rounded-full", meta.dot)} /> {meta.label}
          </span>
        </div>

        <a href={mapUrl} target="_blank" rel="noreferrer" className="mt-3 flex items-start gap-1.5 text-sm text-slate-600 hover:text-brand-700">
          <span>📍</span>
          <span className="line-clamp-2">{s.address}</span>
        </a>
        <p className="ml-5 mt-0.5 text-xs text-slate-400">{s.radiusM} m check-in zone</p>

        <div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-xl bg-slate-50 py-2.5 text-center">
          <Stat value={s._count.members} label="Workers" />
          <Stat value={s._count.tasks} label="Tasks" />
          <Stat value={s.budget ? money(s.budget, base) : "—"} label="Budget" />
        </div>

        <div className="mt-4">
          {sched ? (
            <>
              <div className="mb-1 flex justify-between text-xs">
                <span className="font-medium text-slate-600">{sched.label}</span>
                <span className="text-slate-400">{fmtDate(s.startDate!)} → {fmtDate(s.endDate!)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className={clsx("h-full rounded-full", sched.pct >= 100 ? "bg-slate-400" : "bg-brand-500")} style={{ width: `${sched.pct}%` }} />
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-400">No schedule set</p>
          )}
        </div>

        <div className="mt-auto flex items-center justify-between border-t border-slate-100 pt-4" style={{ marginTop: "1rem" }}>
          <div className="flex min-w-0 items-center gap-2">
            {s.manager ? (
              <>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800">{initials(s.manager.name)}</span>
                <span className="truncate text-sm text-slate-700">{s.manager.name}</span>
              </>
            ) : (
              <span className="text-sm text-slate-400">No manager</span>
            )}
          </div>
          {canEdit && (
            <div className="flex shrink-0 gap-1">
              <button className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100" onClick={onEdit}>Edit</button>
              <button className="rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-600 opacity-70 hover:bg-red-50 hover:opacity-100" onClick={onDelete}>Delete</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Stat({ value, label }: { value: ReactNode; label: string }) {
  return (
    <div className="px-1">
      <p className="truncate text-sm font-bold text-slate-800">{value}</p>
      <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getSession(ctx);
  if (!session) return { redirect: { destination: "/login", permanent: false } };
  if (!isManagement(session.user as never)) return { redirect: { destination: homeFor(session.user.role), permanent: false } };
  return { props: { canEdit: true } };
}
