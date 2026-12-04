import { prisma } from "@/lib/prisma";
import { getCompany } from "@/lib/settings";
import { formatMoney, amountInWords } from "@/lib/currency";
import { formatDual } from "@/lib/nepal";

export function computeTotals(
  items: { qty: number; unitPrice: number }[],
  taxPercent: number
) {
  const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const tax = Math.round(subtotal * (taxPercent / 100) * 100) / 100;
  return { subtotal, tax, total: subtotal + tax };
}

export async function nextInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const count = await prisma.invoice.count();
  return `INV-${year}-${String(count + 1).padStart(3, "0")}`;
}

/** Recompute paid amount and derive invoice status from payments. */
export async function recalcInvoiceStatus(invoiceId: string) {
  const inv = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, payments: true },
  });
  if (!inv) return;
  if (inv.status === "DRAFT" || inv.status === "CANCELLED") return;
  const { total } = computeTotals(inv.items, inv.taxPercent);
  const paid = inv.payments.reduce((s, p) => s + p.amount, 0);
  let status = inv.status;
  if (paid <= 0) status = "SENT";
  else if (paid < total) status = "PARTIALLY_PAID";
  else if (paid >= total) status = "PAID";
  if (status !== inv.status) {
    await prisma.invoice.update({ where: { id: invoiceId }, data: { status } });
  }
}

const METHOD_LABEL: Record<string, string> = {
  CASH: "Cash", BANK_TRANSFER: "Bank transfer", CHEQUE: "Cheque", ESEWA: "eSewa", KHALTI: "Khalti",
  FONEPAY: "Fonepay QR", CARD: "Card", UPI: "UPI", OTHER: "Other",
};

/**
 * Printable Nepal-style TAX INVOICE (browser print / Save as PDF).
 * Seller + buyer PAN, BS/AD dates, taxable amount, 13% VAT, grand total in words.
 */
export async function buildInvoiceHtml(invoiceId: string): Promise<string | null> {
  const inv = await prisma.invoice.findUnique({
    where: { id: invoiceId },
    include: { items: true, payments: { orderBy: { paidAt: "asc" } }, site: true },
  });
  if (!inv) return null;
  const company = await getCompany();
  const { subtotal, tax, total } = computeTotals(inv.items, inv.taxPercent);
  const paid = inv.payments.reduce((s, p) => s + p.amount, 0);
  const balance = Math.max(0, total - paid);
  const m = (n: number) => formatMoney(n);
  const isDraft = inv.status === "DRAFT";
  const isCancelled = inv.status === "CANCELLED";

  const rows = inv.items
    .map(
      (i, idx) => `<tr>
        <td class="c muted">${idx + 1}</td>
        <td>${escapeHtml(i.desc)}</td>
        <td class="r">${i.qty.toLocaleString("en-IN")}</td>
        <td class="c">${escapeHtml(i.unit)}</td>
        <td class="r">${m(i.unitPrice)}</td>
        <td class="r strong">${m(i.qty * i.unitPrice)}</td>
      </tr>`
    )
    .join("");

  const payments = inv.payments
    .map((p) => `<tr><td>${formatDual(p.paidAt)}</td><td>${METHOD_LABEL[p.method] ?? p.method}</td><td>${escapeHtml(p.reference ?? "")}</td><td class="r">${m(p.amount)}</td></tr>`)
    .join("");

  return `<!doctype html><html><head><meta charset="utf-8"/>
  <title>${inv.number} · Tax Invoice</title>
  <style>
    *{box-sizing:border-box}
    body{font-family:"Inter","Segoe UI",system-ui,Arial,sans-serif;margin:0;color:#0f172a;background:#e2e8f0;font-size:13px}
    .page{position:relative;max-width:820px;margin:28px auto;background:#fff;border-radius:6px;box-shadow:0 10px 30px rgba(15,23,42,.12);overflow:hidden}
    .band{height:8px;background:linear-gradient(90deg,#b45309,#f59e0b)}
    .inner{padding:36px 44px 30px}
    .head{display:flex;justify-content:space-between;gap:24px;align-items:flex-start}
    .brand{display:flex;gap:14px;align-items:center}
    .logo{width:54px;height:54px;border-radius:12px;background:#fef3c7;display:flex;align-items:center;justify-content:center;font-size:28px}
    .brand h1{margin:0;font-size:20px}
    .muted{color:#64748b}
    .small{font-size:11.5px;line-height:1.55}
    .title{text-align:right}
    .title h2{margin:0;font-size:26px;letter-spacing:3px;color:#b45309}
    .title .no{font-size:15px;font-weight:700;margin-top:4px}
    .pill{display:inline-block;margin-top:8px;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.5px;background:#f1f5f9;color:#334155}
    .pill.PAID{background:#d1fae5;color:#065f46}.pill.PARTIALLY_PAID{background:#ffedd5;color:#9a3412}.pill.SENT{background:#dbeafe;color:#1e40af}.pill.CANCELLED{background:#fee2e2;color:#991b1b}
    .parties{display:grid;grid-template-columns:1fr 1fr 1fr;gap:14px;margin-top:26px}
    .box{border:1px solid #e2e8f0;border-radius:10px;padding:12px 14px}
    .lbl{font-size:10px;font-weight:800;color:#94a3b8;text-transform:uppercase;letter-spacing:1.2px;margin-bottom:4px}
    .strong{font-weight:700}
    table{width:100%;border-collapse:collapse}
    .items{margin-top:22px}
    .items th{background:#0f172a;color:#fff;font-size:10.5px;text-transform:uppercase;letter-spacing:.8px;padding:9px 10px;text-align:left}
    .items th:first-child{border-top-left-radius:8px}.items th:last-child{border-top-right-radius:8px}
    .items td{padding:9px 10px;border-bottom:1px solid #eef2f7;vertical-align:top}
    .items td.r{white-space:nowrap}
    .items tbody tr:nth-child(even) td{background:#fafbfc}
    .r{text-align:right}.c{text-align:center}
    .summary{display:flex;justify-content:space-between;gap:28px;margin-top:18px}
    .words{flex:1;align-self:flex-end;background:#fffbeb;border:1px solid #fde68a;border-radius:10px;padding:12px 14px}
    .totals{width:320px}
    .totals .ln{display:flex;justify-content:space-between;padding:6px 2px;border-bottom:1px dashed #e2e8f0}
    .totals .grand{margin-top:6px;border:none;background:#0f172a;color:#fff;border-radius:8px;padding:10px 12px;font-size:15px;font-weight:800}
    .totals .bal{border:none;font-weight:800;color:#b91c1c}
    .pay{margin-top:22px}
    .pay th{font-size:10px;text-transform:uppercase;letter-spacing:1px;color:#64748b;text-align:left;padding:6px 8px;border-bottom:1px solid #e2e8f0}
    .pay td{padding:6px 8px;border-bottom:1px solid #f1f5f9;font-size:12px}
    .notes{margin-top:18px;font-size:12px;color:#475569}
    .sign{display:flex;justify-content:space-between;margin-top:54px;font-size:12px}
    .sign div{width:200px;text-align:center;border-top:1px solid #0f172a;padding-top:6px;font-weight:600}
    .foot{margin-top:26px;padding-top:12px;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10.5px;color:#94a3b8}
    .wm{position:absolute;top:42%;left:0;right:0;text-align:center;font-size:110px;font-weight:900;color:rgba(148,163,184,.16);transform:rotate(-24deg);pointer-events:none;letter-spacing:12px}
    .toolbar{max-width:820px;margin:18px auto 0;display:flex;justify-content:flex-end;gap:8px}
    .toolbar button{font:inherit;font-weight:600;padding:8px 16px;border-radius:8px;border:1px solid #cbd5e1;background:#fff;cursor:pointer}
    .toolbar button.primary{background:#b45309;border-color:#b45309;color:#fff}
    @media print{body{background:#fff}.page{margin:0;box-shadow:none;border-radius:0}.toolbar{display:none}}
  </style></head><body>
  <div class="toolbar"><button onclick="window.close()">Close</button><button class="primary" onclick="window.print()">🖨 Print / Save as PDF</button></div>
  <div class="page">
    ${isDraft ? '<div class="wm">DRAFT</div>' : isCancelled ? '<div class="wm">CANCELLED</div>' : ""}
    <div class="band"></div>
    <div class="inner">
      <div class="head">
        <div class="brand">
          <div class="logo">🏗</div>
          <div>
            <h1>${escapeHtml(company.name)}</h1>
            <div class="small muted">${escapeHtml(company.address)}</div>
            <div class="small muted">${[company.phone, company.email].filter(Boolean).map(escapeHtml).join(" · ")}</div>
            ${company.pan ? `<div class="small strong">PAN/VAT No.: ${escapeHtml(company.pan)}</div>` : ""}
          </div>
        </div>
        <div class="title">
          <h2>TAX INVOICE</h2>
          <div class="no">${inv.number}</div>
          <div class="pill ${inv.status}">${inv.status.replace("_", " ")}</div>
        </div>
      </div>

      <div class="parties">
        <div class="box">
          <div class="lbl">Bill to</div>
          <div class="strong">${escapeHtml(inv.clientName)}</div>
          ${inv.clientAddress ? `<div class="small muted">${escapeHtml(inv.clientAddress)}</div>` : ""}
          ${inv.clientPhone ? `<div class="small muted">${escapeHtml(inv.clientPhone)}</div>` : ""}
          ${inv.clientEmail ? `<div class="small muted">${escapeHtml(inv.clientEmail)}</div>` : ""}
          <div class="small" style="margin-top:4px">Buyer PAN: <span class="strong">${inv.clientPan ? escapeHtml(inv.clientPan) : "—"}</span></div>
        </div>
        <div class="box">
          <div class="lbl">Invoice dates</div>
          <div class="small"><span class="muted">Issued</span><br/><span class="strong">${formatDual(inv.issueDate)}</span></div>
          <div class="small" style="margin-top:4px"><span class="muted">Due</span><br/><span class="strong">${formatDual(inv.dueDate)}</span></div>
        </div>
        <div class="box">
          <div class="lbl">Project / site</div>
          <div class="strong">${inv.site ? escapeHtml(inv.site.name) : "—"}</div>
          ${inv.site ? `<div class="small muted">${escapeHtml(inv.site.address)}, ${escapeHtml(inv.site.city)}</div>` : ""}
          <div class="small" style="margin-top:4px">Currency: <span class="strong">NPR (रू)</span></div>
        </div>
      </div>

      <table class="items">
        <thead><tr><th class="c" style="width:44px">S.N.</th><th>Particulars</th><th class="r" style="width:70px">Qty</th><th class="c" style="width:64px">Unit</th><th class="r" style="width:120px">Rate</th><th class="r" style="width:130px">Amount</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>

      <div class="summary">
        <div class="words">
          <div class="lbl">Amount in words</div>
          <div class="strong">${amountInWords(total)}</div>
        </div>
        <div class="totals">
          <div class="ln"><span>Taxable amount</span><span>${m(subtotal)}</span></div>
          <div class="ln"><span>VAT @ ${inv.taxPercent}%</span><span>${m(tax)}</span></div>
          <div class="ln grand"><span>Grand total</span><span>${m(total)}</span></div>
          ${paid > 0 ? `<div class="ln"><span>Paid</span><span>− ${m(paid)}</span></div><div class="ln bal"><span>Balance due</span><span>${m(balance)}</span></div>` : ""}
        </div>
      </div>

      ${payments ? `<table class="pay"><thead><tr><th>Payment date</th><th>Method</th><th>Reference</th><th class="r">Amount</th></tr></thead><tbody>${payments}</tbody></table>` : ""}

      ${inv.notes ? `<div class="notes"><strong>Notes:</strong> ${escapeHtml(inv.notes.replace(/\s*\[BOQ:[^\]]+\]/, ""))}</div>` : ""}

      <div class="sign"><div>Received by</div><div>For ${escapeHtml(company.name)}</div></div>

      <div class="foot"><span>All amounts in Nepalese Rupees. VAT charged at ${inv.taxPercent}% as per the VAT Act 2052.</span><span>Generated by SiteFlow</span></div>
    </div>
  </div>
  </body></html>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
