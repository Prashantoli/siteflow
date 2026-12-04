import { ReactNode, useCallback, useEffect } from "react";
import { clsx } from "clsx";
import { X, Inbox, type LucideIcon } from "lucide-react";
import { formatMoney, formatMoneyCompact, CURRENCY } from "@/lib/currency";

/** All money is NPR. Kept as a hook so existing screens keep working. */
export function useBaseCurrency(): string {
  return CURRENCY;
}

/** Money formatter (always NPR). */
export function useMoney(decimals = 2) {
  return useCallback((n: number) => formatMoney(n, CURRENCY, decimals), [decimals]);
}

const TONES = {
  brand: { icon: "bg-brand-50 text-brand-600 ring-brand-100", bar: "from-brand-400 to-brand-500" },
  blue: { icon: "bg-blue-50 text-blue-600 ring-blue-100", bar: "from-blue-400 to-blue-500" },
  emerald: { icon: "bg-emerald-50 text-emerald-600 ring-emerald-100", bar: "from-emerald-400 to-emerald-500" },
  red: { icon: "bg-red-50 text-red-600 ring-red-100", bar: "from-red-400 to-red-500" },
  violet: { icon: "bg-violet-50 text-violet-600 ring-violet-100", bar: "from-violet-400 to-violet-500" },
  slate: { icon: "bg-slate-100 text-slate-600 ring-slate-200", bar: "from-slate-300 to-slate-400" },
} as const;
export type Tone = keyof typeof TONES;

export function StatCard({
  label,
  value,
  sub,
  accent = "brand",
  icon: Icon,
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  accent?: Tone;
  icon?: LucideIcon;
}) {
  const t = TONES[accent] ?? TONES.brand;
  return (
    <div className="card relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-slate-500">{label}</p>
        {Icon && (
          <span className={clsx("flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1", t.icon)}>
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}
      </div>
      <p className="money mt-1 text-[26px] font-bold leading-tight tracking-tight text-slate-900">{value}</p>
      {sub ? <p className="mt-1.5 text-xs text-slate-500">{sub}</p> : null}
    </div>
  );
}

export function Badge({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx("badge", className)}>{children}</span>;
}

export function Progress({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  const color = v >= 100 ? "bg-emerald-500" : v >= 50 ? "bg-blue-500" : "bg-brand-500";
  return (
    <div className={clsx("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)}>
      <div className={clsx("h-full rounded-full transition-all duration-500", color)} style={{ width: `${v}%` }} />
    </div>
  );
}

export function EmptyState({ title, hint, icon: Icon = Inbox, action }: { title: string; hint?: string; icon?: LucideIcon; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-3 font-semibold text-slate-800">{title}</p>
      {hint ? <p className="mt-1 max-w-sm text-sm text-slate-500">{hint}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  xl,
  subtitle,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  /** Extra-wide (for forms with a map or side-by-side panels). */
  xl?: boolean;
  subtitle?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    // No close-on-backdrop-click: a stray click shouldn't wipe a half-filled form.
    <div className="fade-in fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-[2px] sm:p-8">
      <div className={clsx("animate-in w-full rounded-2xl bg-white shadow-pop", xl ? "max-w-5xl" : wide ? "max-w-3xl" : "max-w-lg")}>
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">{title}</h3>
            {subtitle ? <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p> : null}
          </div>
          <button onClick={onClose} className="icon-btn -mr-2 h-8 w-8" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

/** Filter chips row: [{ value, label, count? }] */
export function FilterChips({
  options,
  value,
  onChange,
}: {
  options: { value: string; label: string; count?: number; dot?: string }[];
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} className={clsx("chip", value === o.value && "chip-active")}>
          {o.dot && <span className={clsx("h-1.5 w-1.5 rounded-full", o.dot)} />}
          {o.label}
          {o.count !== undefined && (
            <span className={clsx("rounded-full px-1.5 text-[10px]", value === o.value ? "bg-white/20" : "bg-slate-100 text-slate-500")}>{o.count}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Read-only replacement for the old currency dropdown: everything is NPR. */
export function CurrencySelect(_props: { value?: string; onChange?: (code: string) => void; className?: string }) {
  return (
    <div className="input flex items-center justify-between bg-slate-50 text-slate-600">
      <span>NPR · Nepalese Rupee (रू)</span>
      <span className="text-xs text-slate-400">fixed</span>
    </div>
  );
}

/** Rs. 1,23,456 (no paisa) */
export const money = (n: number, _code?: string) => formatMoney(n, CURRENCY, 0);
/** Rs. 1,23,456.00 */
export const moneyIn = (n: number, _code?: string) => formatMoney(n, CURRENCY, 2);
/** Rs. 1.6 lakh */
export const moneyShort = (n: number) => formatMoneyCompact(n);
export const moneySym = (n: number, _code?: string) => formatMoney(n, CURRENCY, 0);

export const fmtDate = (d: string | Date) =>
  new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

export const fmtDateTime = (d: string | Date) =>
  new Date(d).toLocaleString("en-US", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

export const fmtTime = (d: string | Date) =>
  new Date(d).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

export const minutesToHm = (m: number) => {
  const h = Math.floor(m / 60);
  const mm = m % 60;
  return h > 0 ? `${h}h ${mm}m` : `${mm}m`;
};
