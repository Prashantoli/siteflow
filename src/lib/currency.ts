/**
 * Money in SiteFlow is always Nepalese Rupees (NPR), and every bill carries
 * Nepal's 13% VAT on top of the taxable amount.
 *
 * The `code` parameters below are kept so older call sites keep compiling,
 * but they are ignored: there is exactly one currency.
 */

export const CURRENCY = "NPR";
export const CURRENCY_SYMBOL = "Rs.";
/** Nepal VAT (Value Added Tax Act 2052): flat 13% on taxable supplies. */
export const VAT_PERCENT = 13;

export type CurrencyMeta = { code: string; symbol: string; name: string; grouping: "lakh"; decimals: number };

export const CURRENCIES: CurrencyMeta[] = [
  { code: CURRENCY, symbol: CURRENCY_SYMBOL, name: "Nepalese Rupee (रू)", grouping: "lakh", decimals: 2 },
];

export function currencyMeta(_code?: string): CurrencyMeta {
  return CURRENCIES[0];
}

export function currencySymbol(_code?: string): string {
  return CURRENCY_SYMBOL;
}

/** Rs. 1,23,456.00 (lakh-style grouping). */
export function formatMoney(n: number, _code?: string, decimals = 2): string {
  const v = Number.isFinite(n) ? n : 0;
  const str = Math.abs(v).toLocaleString("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  return `${v < 0 ? "-" : ""}${CURRENCY_SYMBOL} ${str}`;
}

/** Short form in the Nepali system: Rs. 45.9 K · Rs. 1.6 lakh · Rs. 3.3 crore. */
export function formatMoneyCompact(n: number, _code?: string): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  const fmt = (x: number) => x.toLocaleString("en-IN", { maximumFractionDigits: x >= 100 ? 0 : 1 });
  if (abs >= 1e7) return `${sign}${CURRENCY_SYMBOL} ${fmt(abs / 1e7)} crore`;
  if (abs >= 1e5) return `${sign}${CURRENCY_SYMBOL} ${fmt(abs / 1e5)} lakh`;
  if (abs >= 1e3) return `${sign}${CURRENCY_SYMBOL} ${fmt(abs / 1e3)}K`;
  return formatMoney(n, undefined, 0);
}

/** Taxable amount → VAT and grand total, rounded to paisa. */
export function vatBreakdown(taxable: number, vatPercent = VAT_PERCENT) {
  const vat = Math.round(taxable * vatPercent) / 100;
  return { taxable, vat, total: Math.round((taxable + vat) * 100) / 100 };
}

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];

function below100(n: number) {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? " " + ONES[n % 10] : ""}`;
}
function below1000(n: number) {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return [h ? `${ONES[h]} Hundred` : "", r ? below100(r) : ""].filter(Boolean).join(" ");
}

/** Whole number in words using the Nepali/Indian scale (thousand, lakh, crore). */
function intToWords(n: number): string {
  if (n === 0) return "Zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 1e7);
  n %= 1e7;
  const lakh = Math.floor(n / 1e5);
  n %= 1e5;
  const thousand = Math.floor(n / 1e3);
  n %= 1e3;
  if (crore) parts.push(`${intToWords(crore)} Crore`);
  if (lakh) parts.push(`${below100(lakh)} Lakh`);
  if (thousand) parts.push(`${below100(thousand)} Thousand`);
  if (n) parts.push(below1000(n));
  return parts.join(" ");
}

/** "Rupees One Lakh Thirteen Thousand and Fifty Paisa Only" — as printed on Nepali tax invoices. */
export function amountInWords(amount: number): string {
  const v = Math.max(0, Math.round((Number.isFinite(amount) ? amount : 0) * 100));
  const rupees = Math.floor(v / 100);
  const paisa = v % 100;
  return `Rupees ${intToWords(rupees)}${paisa ? ` and ${below100(paisa)} Paisa` : ""} Only`;
}
