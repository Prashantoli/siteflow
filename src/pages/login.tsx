import { useState } from "react";
import { GetServerSidePropsContext } from "next";
import { getServerSession } from "next-auth";
import { signIn } from "next-auth/react";
import { authOptions } from "@/lib/auth";
import { homeFor } from "@/lib/rbac";
import { HardHat, ShieldCheck, ClipboardList, ListChecks, MapPin, ReceiptText, ChartColumn, ArrowRight } from "lucide-react";

export default function LoginPage() {
  const [email, setEmail] = useState("admin@siteflow.com");
  const [password, setPassword] = useState("password123");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const res = await signIn("credentials", { email, password, redirect: false });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password");
      return;
    }
    // fetch role by hitting a cheap authenticated endpoint via session
    const sessionRes = await fetch("/api/auth/session");
    const session = await sessionRes.json();
    window.location.href = homeFor(session?.user?.role ?? "EMPLOYEE");
  }

  const quick = [
    { label: "Admin", email: "admin@siteflow.com", desc: "Full control", icon: ShieldCheck },
    { label: "Manager", email: "manager@siteflow.com", desc: "Runs sites", icon: ClipboardList },
    { label: "Worker", email: "worker@siteflow.com", desc: "Field app", icon: HardHat },
  ];

  const features = [
    { icon: ListChecks, title: "Tasks & crews", text: "Assign work and watch progress live" },
    { icon: MapPin, title: "Geofenced attendance", text: "Check-in only works on site" },
    { icon: ReceiptText, title: "VAT-ready billing", text: "NPR bills with 13% VAT, BS dates" },
    { icon: ChartColumn, title: "Reports", text: "Labour, sites and money at a glance" },
  ];

  return (
    <div className="flex min-h-screen bg-white">
      {/* Brand panel */}
      <div className="relative hidden w-[46%] flex-col justify-between overflow-hidden bg-ink p-12 text-white lg:flex">
        <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-40 -left-20 h-96 w-96 rounded-full bg-blue-500/10 blur-3xl" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{ backgroundImage: "linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)", backgroundSize: "40px 40px" }}
        />

        <div className="relative flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-400 to-brand-600 shadow-lg shadow-brand-600/30">
            <HardHat className="h-6 w-6" />
          </span>
          <div>
            <p className="text-lg font-bold">SiteFlow</p>
            <p className="text-xs text-slate-400">Construction ERP for Nepal</p>
          </div>
        </div>

        <div className="relative">
          <h2 className="max-w-md text-4xl font-bold leading-[1.15] tracking-tight text-white">
            Every site, every crew, <span className="text-brand-400">every rupee</span> in one place.
          </h2>
          <div className="mt-10 grid max-w-lg grid-cols-2 gap-4">
            {features.map((f) => (
              <div key={f.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <f.icon className="h-5 w-5 text-brand-400" />
                <p className="mt-3 text-sm font-semibold">{f.title}</p>
                <p className="mt-0.5 text-xs text-slate-400">{f.text}</p>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-xs text-slate-500">Replaces spreadsheets, WhatsApp groups and paper attendance registers.</p>
      </div>

      {/* Form */}
      <div className="flex flex-1 items-center justify-center bg-canvas p-6">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white"><HardHat className="h-5 w-5" /></span>
            <span className="text-lg font-bold text-slate-900">SiteFlow</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Welcome back</h1>
          <p className="mt-1 text-sm text-slate-500">Sign in to your work account.</p>

          <form onSubmit={submit} className="mt-8 space-y-4">
            <div>
              <label className="label">Email</label>
              <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error && <p className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
            <button type="submit" className="btn-primary w-full !py-2.5" disabled={loading}>
              {loading ? "Signing in…" : <>Sign in <ArrowRight className="h-4 w-4" /></>}
            </button>
          </form>

          <div className="mt-8">
            <div className="flex items-center gap-3 text-xs text-slate-400">
              <span className="h-px flex-1 bg-slate-200" /> Demo accounts <span className="h-px flex-1 bg-slate-200" />
            </div>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {quick.map((q) => (
                <button
                  key={q.email}
                  type="button"
                  onClick={() => {
                    setEmail(q.email);
                    setPassword("password123");
                  }}
                  className={`rounded-xl border bg-white p-3 text-left transition hover:border-brand-400 hover:shadow-sm ${email === q.email ? "border-brand-500 ring-2 ring-brand-500/15" : "border-slate-200"}`}
                >
                  <q.icon className="h-4 w-4 text-brand-600" />
                  <p className="mt-2 text-xs font-semibold text-slate-800">{q.label}</p>
                  <p className="text-[11px] text-slate-500">{q.desc}</p>
                </button>
              ))}
            </div>
            <p className="mt-3 text-center text-xs text-slate-400">Password for all demo accounts: <span className="font-mono">password123</span></p>
          </div>
        </div>
      </div>
    </div>
  );
}

export async function getServerSideProps(ctx: GetServerSidePropsContext) {
  const session = await getServerSession(ctx.req, ctx.res, authOptions);
  if (session) {
    return { redirect: { destination: homeFor(session.user.role), permanent: false } };
  }
  return { props: {} };
}
