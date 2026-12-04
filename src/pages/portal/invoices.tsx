import { GetServerSidePropsContext } from "next";
import { getSession } from "next-auth/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { clsx } from "clsx";
import {
  ReceiptText, Wallet, CircleCheck, CircleAlert, Plus, Download, Printer, Banknote, Send, Ban, Trash2,
  Search, Percent, X,
} from "lucide-react";
import Shell from "@/components/Shell";
import DualDatePicker from "@/components/DualDatePicker";
import { Modal, Badge, StatCard, EmptyState, FilterChips, moneyIn, moneyShort, fmtDate } from "@/components/ui";
import { VAT_PERCENT, vatBreakdown, amountInWords } from "@/lib/currency";
import { formatBs } from "@/lib/nepal";
import { homeFor, isManagement } from "@/lib/rbac";

type Item = { id: string; desc: string; qty: number; unit: string; unitPrice: number };
type Invoice = {
  id: string; number: string; clientName: string; clientEmail: string | null; clientPan: string | null;
  status: string; issueDate: string; dueDate: string; taxPercent: number; notes: string | null;
  site: { id: string; name: string; code: string } | null;
  items: Item[]; payments: { id: string; amount: number; method: string; paidAt: string; reference: string | null }[];
  subtotal: number; tax: number; total: number; paid: number; balance: number;
  createdBy: { name: string };
};

const STATUS: Record<string, { label: string; cls: string }> = {
  DRAFT: { label: "Draft", cls: "bg-slate-100 text-slate-600" },
  SENT: { label: "Awaiting payment", cls: "bg-blue-50 text-blue-700 ring-1 ring-blue-200" },
  PARTIALLY_PAID: { label: "Partly paid", cls: "bg-orange-50 text-orange-700 ring-1 ring-orange-200" },
  PAID: { label: "Paid", cls: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" },
  CANCELLED: { label: "Cancelled", cls: "bg-red-50 text-red-600 ring-1 ring-red-200" },
};

const METHODS = [
  { value: "BANK_TRANSFER", label: "Bank transfer" },
  { value: "ESEWA", label: "eSewa" },
  { value: "KHALTI", label: "Khalti" },
  { value: "FONEPAY", label: "Fonepay QR" },
  { value: "CASH", label: "Cash" },
  { value: "CHEQUE", label: "Cheque" },
  { value: "CARD", label: "Card" },
  { value: "OTHER", label: "Other" },
];

type Line = { desc: string; qty: string; unit: string; unitPrice: string };
const emptyLine: Line = { desc: "", qty: "1", unit: "nos", unitPrice: "" };
const UNITS = ["nos", "sq.ft", "sq.m", "cu.m", "r.ft", "kg", "bag", "trip", "day", "hour", "LS"];

function isoIn(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const emptyForm = {
  clientName: "", clientPan: "", clientEmail: "", clientPhone: "", clientAddress: "", siteId: "",
  dueDate: isoIn(30), notes: "", sendNow: true, items: [{ ...emptyLine }] as Line[],
};

const isOverdue = (i: Invoice) => i.balance > 0.001 && i.status !== "CANCELLED" && i.status !== "DRAFT" && new Date(i.dueDate) < new Date();

export default function InvoicesPage() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [sites, setSites] = useState<{ id: string; name: string }[]>([]);
  const [filter, setFilter] = useState("ALL");
  const [q, setQ] = useState("");
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [payFor, setPayFor] = useState<Invoice | null>(null);
  const [payForm, setPayForm] = useState({ amount: "", method: "BANK_TRANSFER", reference: "" });
  const [payError, setPayError] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/invoices");
    if (res.ok) setInvoices((await res.json()).invoices);
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    fetch("/api/sites").then((r) => (r.ok ? r.json() : null)).then((d) => d && setSites(d.sites.map((s: { id: string; name: string }) => ({ id: s.id, name: s.name }))));
  }, [load]);

  const setLine = (idx: number, patch: Partial<Line>) => setForm((f) => ({ ...f, items: f.items.map((it, i) => (i === idx ? { ...it, ...patch } : it)) }));
  const addLine = () => setForm((f) => ({ ...f, items: [...f.items, { ...emptyLine }] }));
  const removeLine = (idx: number) => setForm((f) => ({ ...f, items: f.items.length > 1 ? f.items.filter((_, i) => i !== idx) : f.items }));

  const lineAmount = (l: Line) => (parseFloat(l.qty) || 0) * (parseFloat(l.unitPrice) || 0);
  const draftTotals = vatBreakdown(form.items.reduce((s, l) => s + lineAmount(l), 0));

  function openNew() {
    setForm({ ...emptyForm, dueDate: isoIn(30), items: [{ ...emptyLine }] });
    setError("");
    setModal(true);
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (draftTotals.taxable <= 0) {
      setError("Add at least one line with a quantity and rate.");
      return;
    }
    setBusy(true);
    setError("");
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientName: form.clientName.trim(),
        clientPan: form.clientPan.trim() || null,
        clientEmail: form.clientEmail.trim() || null,
        clientPhone: form.clientPhone.trim() || null,
        clientAddress: form.clientAddress.trim() || null,
        siteId: form.siteId || null,
        dueDate: form.dueDate,
        notes: form.notes.trim() || null,
        status: form.sendNow ? "SENT" : "DRAFT",
        items: form.items
          .filter((l) => l.desc.trim())
          .map((l) => ({ desc: l.desc.trim(), qty: parseFloat(l.qty) || 0, unit: l.unit || "nos", unitPrice: parseFloat(l.unitPrice) || 0 })),
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setError((await res.json().catch(() => ({}))).error || "Couldn't create the bill");
      return;
    }
    setModal(false);
    load();
  }

  async function setStatus(inv: Invoice, status: string) {
    if (status === "CANCELLED" && !confirm(`Cancel ${inv.number}? The bill stays on record but can't be paid.`)) return;
    setBusy(true);
    await fetch(`/api/invoices/${inv.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) });
    setBusy(false);
    load();
  }

  async function remove(inv: Invoice) {
    if (!confirm(`Delete ${inv.number}? This can't be undone.`)) return;
    const res = await fetch(`/api/invoices/${inv.id}`, { method: "DELETE" });
    if (!res.ok) alert((await res.json()).error);
    load();
  }

  function openPay(inv: Invoice) {
    setPayFor(inv);
    setPayError("");
    setPayForm({ amount: inv.balance.toFixed(2), method: "BANK_TRANSFER", reference: "" });
  }

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!payFor) return;
    setBusy(true);
    setPayError("");
    const res = await fetch("/api/payments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ invoiceId: payFor.id, amount: parseFloat(payForm.amount), method: payForm.method, reference: payForm.reference || null }),
    });
    setBusy(false);
    if (!res.ok) {
      setPayError((await res.json().catch(() => ({}))).error || "Couldn't record the payment");
      return;
    }
    setPayFor(null);
    load();
  }

  const counts = useMemo(() => {
    const c: Record<string, number> = { ALL: invoices.length, OVERDUE: invoices.filter(isOverdue).length };
    for (const i of invoices) c[i.status] = (c[i.status] ?? 0) + 1;
    return c;
  }, [invoices]);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return invoices.filter(
      (i) =>
        (filter === "ALL" || (filter === "OVERDUE" ? isOverdue(i) : i.status === filter)) &&
        (!term || [i.number, i.clientName, i.site?.name ?? "", i.clientPan ?? ""].some((v) => v.toLowerCase().includes(term))),
    );
  }, [invoices, filter, q]);

  const totals = useMemo(() => {
    const live = invoices.filter((i) => i.status !== "CANCELLED" && i.status !== "DRAFT");
    return {
      billed: live.reduce((s, i) => s + i.total, 0),
      vat: live.reduce((s, i) => s + i.tax, 0),
      received: live.reduce((s, i) => s + i.paid, 0),
      outstanding: live.reduce((s, i) => s + i.balance, 0),
      overdue: live.filter(isOverdue).reduce((s, i) => s + i.balance, 0),
    };
  }, [invoices]);

  return (
    <Shell
      title="Invoices & Bills"
      subtitle="Every bill is in Nepalese Rupees with 13% VAT added on top"
      actions={
        <>
          <a className="btn-outline" href="/api/reports/export?type=invoices" target="_blank" rel="noreferrer"><Download className="h-4 w-4" /> Export</a>
          <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> New bill</button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard label="Total billed" icon={ReceiptText} value={moneyShort(totals.billed)} sub={`incl. ${moneyShort(totals.vat)} VAT`} accent="blue" />
        <StatCard label="Collected" icon={CircleCheck} value={moneyShort(totals.received)} sub={totals.billed ? `${Math.round((totals.received / totals.billed) * 100)}% of billed` : "—"} accent="emerald" />
        <StatCard label="To collect" icon={Wallet} value={moneyShort(totals.outstanding)} sub={`${(counts.SENT ?? 0) + (counts.PARTIALLY_PAID ?? 0)} open bills`} accent="brand" />
        <StatCard label="Overdue" icon={CircleAlert} value={moneyShort(totals.overdue)} sub={counts.OVERDUE ? `${counts.OVERDUE} bill${counts.OVERDUE > 1 ? "s" : ""} past due` : "Nothing overdue"} accent={totals.overdue > 0 ? "red" : "slate"} />
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <FilterChips
            value={filter}
            onChange={setFilter}
            options={[
              { value: "ALL", label: "All", count: counts.ALL },
              { value: "SENT", label: "Awaiting", count: counts.SENT ?? 0 },
              { value: "PARTIALLY_PAID", label: "Partly paid", count: counts.PARTIALLY_PAID ?? 0 },
              { value: "OVERDUE", label: "Overdue", count: counts.OVERDUE, dot: "bg-red-500" },
              { value: "PAID", label: "Paid", count: counts.PAID ?? 0 },
              { value: "DRAFT", label: "Drafts", count: counts.DRAFT ?? 0 },
              { value: "CANCELLED", label: "Cancelled", count: counts.CANCELLED ?? 0 },
            ]}
          />
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input className="input !py-2 !pl-9" placeholder="Search bill no., client, PAN…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>

        {loading ? (
          <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-slate-50" />)}</div>
        ) : filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ReceiptText}
              title={invoices.length ? "No bills match" : "No bills yet"}
              hint={invoices.length ? "Try a different filter or search." : "Create your first bill. VAT at 13% is added automatically."}
              action={!invoices.length ? <button className="btn-primary" onClick={openNew}><Plus className="h-4 w-4" /> New bill</button> : undefined}
            />
          </div>
        ) : (
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[880px]">
              <thead>
                <tr>
                  <th className="th">Bill</th>
                  <th className="th">Client</th>
                  <th className="th">Due</th>
                  <th className="th text-right">Amount (incl. VAT)</th>
                  <th className="th w-44">Payment</th>
                  <th className="th">Status</th>
                  <th className="th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((inv) => {
                  const pct = inv.total ? Math.min(100, (inv.paid / inv.total) * 100) : 0;
                  const overdue = isOverdue(inv);
                  const st = STATUS[inv.status] ?? STATUS.DRAFT;
                  return (
                    <tr key={inv.id} className="group transition hover:bg-slate-50/70">
                      <td className="td whitespace-nowrap">
                        <p className="font-semibold text-slate-900">{inv.number}</p>
                        <p className="text-xs text-slate-400">{formatBs(inv.issueDate)} BS</p>
                      </td>
                      <td className="td max-w-[240px]">
                        <p className="truncate font-medium text-slate-800">{inv.clientName}</p>
                        <p className="truncate text-xs text-slate-400">{inv.site?.name ?? "No site"}{inv.clientPan ? ` · PAN ${inv.clientPan}` : ""}</p>
                      </td>
                      <td className="td whitespace-nowrap">
                        <p className={clsx("font-medium", overdue ? "text-red-600" : "text-slate-700")}>{fmtDate(inv.dueDate)}</p>
                        <p className="text-xs text-slate-400">{formatBs(inv.dueDate)}</p>
                      </td>
                      <td className="td money whitespace-nowrap text-right">
                        <p className="font-semibold text-slate-900">{moneyIn(inv.total)}</p>
                        <p className="text-xs text-slate-400">VAT {moneyIn(inv.tax)}</p>
                      </td>
                      <td className="td">
                        <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                          <div className={clsx("h-full rounded-full", pct >= 100 ? "bg-emerald-500" : "bg-blue-500")} style={{ width: `${pct}%` }} />
                        </div>
                        <p className="money mt-1 text-xs text-slate-500">
                          {inv.balance > 0.001 ? <>Due <b className="text-slate-800">{moneyIn(inv.balance)}</b></> : <span className="font-semibold text-emerald-600">Fully paid</span>}
                        </p>
                      </td>
                      <td className="td">
                        <div className="flex flex-col items-start gap-1">
                          <Badge className={st.cls}>{st.label}</Badge>
                          {overdue && <Badge className="bg-red-600 text-white">Overdue</Badge>}
                        </div>
                      </td>
                      <td className="td">
                        <div className="flex items-center justify-end gap-1">
                          {inv.status === "DRAFT" && (
                            <button className="btn-primary btn-sm" disabled={busy} onClick={() => setStatus(inv, "SENT")}><Send className="h-3.5 w-3.5" /> Issue</button>
                          )}
                          {(inv.status === "SENT" || inv.status === "PARTIALLY_PAID") && inv.balance > 0.001 && (
                            <button className="btn-primary btn-sm" onClick={() => openPay(inv)}><Banknote className="h-3.5 w-3.5" /> Payment</button>
                          )}
                          <a className="icon-btn" href={`/api/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer" title="Print / PDF"><Printer className="h-4 w-4" /></a>
                          {inv.status !== "PAID" && inv.status !== "CANCELLED" && inv.status !== "DRAFT" && (
                            <button className="icon-btn hover:!text-red-600" disabled={busy} onClick={() => setStatus(inv, "CANCELLED")} title="Cancel bill"><Ban className="h-4 w-4" /></button>
                          )}
                          {inv.payments.length === 0 && (
                            <button className="icon-btn hover:!text-red-600" onClick={() => remove(inv)} title="Delete"><Trash2 className="h-4 w-4" /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ---------- New bill ---------- */}
      <Modal open={modal} onClose={() => setModal(false)} title="New bill" subtitle="Amounts in Nepalese Rupees. 13% VAT is added automatically." xl>
        <form onSubmit={create} className="grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="min-w-0 space-y-6">
            <section>
              <h4 className="mb-3 text-sm font-semibold text-slate-900">Bill to</h4>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2"><label className="label">Client / company name *</label><input className="input" required autoFocus placeholder="e.g. Meridian Developers Pvt. Ltd." value={form.clientName} onChange={(e) => setForm({ ...form, clientName: e.target.value })} /></div>
                <div><label className="label">Buyer PAN / VAT no.</label><input className="input" inputMode="numeric" maxLength={20} placeholder="9 digits, if registered" value={form.clientPan} onChange={(e) => setForm({ ...form, clientPan: e.target.value })} /></div>
                <div><label className="label">Phone</label><input className="input" placeholder="98XXXXXXXX" value={form.clientPhone} onChange={(e) => setForm({ ...form, clientPhone: e.target.value })} /></div>
                <div><label className="label">Email</label><input className="input" type="email" value={form.clientEmail} onChange={(e) => setForm({ ...form, clientEmail: e.target.value })} /></div>
                <div><label className="label">Address</label><input className="input" placeholder="e.g. Baneshwor, Kathmandu" value={form.clientAddress} onChange={(e) => setForm({ ...form, clientAddress: e.target.value })} /></div>
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h4 className="text-sm font-semibold text-slate-900">Particulars</h4>
                <button type="button" className="btn-ghost btn-sm" onClick={addLine}><Plus className="h-3.5 w-3.5" /> Add line</button>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200">
                <div className="hidden grid-cols-[1fr_72px_88px_120px_110px_32px] gap-2 bg-slate-50 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid">
                  <span>Description</span><span>Qty</span><span>Unit</span><span>Rate (Rs.)</span><span className="text-right">Amount</span><span />
                </div>
                <div className="divide-y divide-slate-100">
                  {form.items.map((l, idx) => (
                    <div key={idx} className="grid grid-cols-2 gap-2 p-2 sm:grid-cols-[1fr_72px_88px_120px_110px_32px] sm:items-center">
                      <input className="input col-span-2 !py-2 sm:col-span-1" required placeholder="e.g. RCC slab casting – 3rd floor" value={l.desc} onChange={(e) => setLine(idx, { desc: e.target.value })} />
                      <input className="input !py-2" required type="number" min={0} step="any" placeholder="Qty" value={l.qty} onChange={(e) => setLine(idx, { qty: e.target.value })} />
                      <input className="input !py-2" list="units" placeholder="Unit" value={l.unit} onChange={(e) => setLine(idx, { unit: e.target.value })} />
                      <input className="input !py-2" required type="number" min={0} step="any" placeholder="0.00" value={l.unitPrice} onChange={(e) => setLine(idx, { unitPrice: e.target.value })} />
                      <p className="money text-right text-sm font-semibold text-slate-800">{moneyIn(lineAmount(l))}</p>
                      <button type="button" className="icon-btn h-8 w-8 justify-self-end hover:!text-red-600 disabled:opacity-30" onClick={() => removeLine(idx)} disabled={form.items.length === 1} aria-label="Remove line">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
              <datalist id="units">{UNITS.map((u) => <option key={u} value={u} />)}</datalist>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="label">Project / site</label>
                <select className="input" value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })}>
                  <option value="">No site</option>
                  {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div>
                <DualDatePicker label="Payment due" value={form.dueDate} onChange={(v) => setForm({ ...form, dueDate: v })} />
                <div className="mt-1.5 flex gap-1.5">
                  {[7, 15, 30, 45].map((d) => (
                    <button type="button" key={d} className={clsx("chip !py-1", form.dueDate === isoIn(d) && "chip-active")} onClick={() => setForm({ ...form, dueDate: isoIn(d) })}>
                      {d} days
                    </button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2"><label className="label">Notes on the bill</label><textarea className="input" rows={2} placeholder="Bank details, payment terms, retention…" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
            </section>
          </div>

          {/* Summary */}
          <aside className="lg:sticky lg:top-4 lg:self-start">
            <div className="rounded-2xl bg-ink p-5 text-white">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">Bill summary</p>
              <dl className="money mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between"><dt className="text-slate-400">Taxable amount</dt><dd>{moneyIn(draftTotals.taxable)}</dd></div>
                <div className="flex justify-between"><dt className="flex items-center gap-1 text-slate-400"><Percent className="h-3.5 w-3.5" /> VAT {VAT_PERCENT}%</dt><dd>{moneyIn(draftTotals.vat)}</dd></div>
                <div className="flex items-end justify-between border-t border-white/10 pt-3">
                  <dt className="text-slate-300">Grand total</dt>
                  <dd className="text-xl font-bold text-brand-300">{moneyIn(draftTotals.total)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] leading-relaxed text-slate-400">{amountInWords(draftTotals.total)}</p>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 hover:bg-slate-50">
              <input type="checkbox" className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-brand-600" checked={form.sendNow} onChange={(e) => setForm({ ...form, sendNow: e.target.checked })} />
              <span className="text-sm">
                <span className="font-medium text-slate-800">Issue now</span>
                <span className="block text-xs text-slate-500">Untick to save as a draft you can edit later.</span>
              </span>
            </label>

            {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            <div className="mt-4 flex flex-col gap-2">
              <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : form.sendNow ? "Create & issue bill" : "Save draft"}</button>
              <button type="button" className="btn-ghost w-full" onClick={() => setModal(false)}>Cancel</button>
            </div>
          </aside>
        </form>
      </Modal>

      {/* ---------- Payment ---------- */}
      <Modal open={!!payFor} onClose={() => setPayFor(null)} title="Record payment" subtitle={payFor ? `${payFor.number} · ${payFor.clientName}` : ""}>
        {payFor && (
          <form onSubmit={recordPayment} className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
              <div><p className="text-[11px] text-slate-500">Bill total</p><p className="money text-sm font-semibold text-slate-800">{moneyIn(payFor.total)}</p></div>
              <div><p className="text-[11px] text-slate-500">Paid</p><p className="money text-sm font-semibold text-emerald-600">{moneyIn(payFor.paid)}</p></div>
              <div><p className="text-[11px] text-slate-500">Balance</p><p className="money text-sm font-bold text-slate-900">{moneyIn(payFor.balance)}</p></div>
            </div>
            <div>
              <label className="label">Amount received (Rs.)</label>
              <input className="input money text-lg font-semibold" required type="number" min={0.01} max={payFor.balance + 0.001} step="any" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              <div className="mt-1.5 flex gap-1.5">
                <button type="button" className="chip !py-1" onClick={() => setPayForm({ ...payForm, amount: payFor.balance.toFixed(2) })}>Full balance</button>
                <button type="button" className="chip !py-1" onClick={() => setPayForm({ ...payForm, amount: (payFor.balance / 2).toFixed(2) })}>Half</button>
              </div>
            </div>
            <div>
              <label className="label">Received via</label>
              <div className="grid grid-cols-4 gap-1.5">
                {METHODS.map((m) => (
                  <button
                    type="button"
                    key={m.value}
                    onClick={() => setPayForm({ ...payForm, method: m.value })}
                    className={clsx(
                      "rounded-xl border px-2 py-2 text-xs font-semibold transition",
                      payForm.method === m.value ? "border-brand-500 bg-brand-50 text-brand-800 ring-2 ring-brand-500/20" : "border-slate-200 text-slate-600 hover:border-slate-300",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div><label className="label">Reference / transaction ID</label><input className="input" placeholder="Cheque no., eSewa ref…" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} /></div>
            {payError && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{payError}</p>}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" className="btn-ghost" onClick={() => setPayFor(null)}>Cancel</button>
              <button className="btn-primary" disabled={busy}>{busy ? "Saving…" : "Record payment"}</button>
            </div>
          </form>
        )}
      </Modal>
    </Shell>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getSession(ctx);
  if (!session) return { redirect: { destination: "/login", permanent: false } };
  if (!isManagement(session.user as never)) return { redirect: { destination: homeFor(session.user.role), permanent: false } };
  return { props: {} };
}
