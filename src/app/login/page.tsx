"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ALLERGENS, CITIES, DIETS } from "@/components/constants";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [form, setForm] = useState({ email: "", password: "", name: "", diet: "veg", city: "Bengaluru", address: "", budget: 500, allergens: [] as string[] });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k: string, v: unknown) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const body = mode === "login" ? { email: form.email, password: form.password } : form;
    const r = await fetch(`/api/auth/${mode}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setBusy(false);
    if (r.ok) router.push("/");
    else setErr((await r.json()).error?.message ?? "Something went wrong");
  }

  const input = "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100";
  return (
    <main className="flex min-h-full items-center justify-center bg-gradient-to-br from-brand-50 to-white p-6">
      <div className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-8 shadow-sm">
        <div className="mb-6 text-center">
          <div className="text-3xl">🧞</div>
          <h1 className="mt-1 text-2xl font-semibold">Twiggy Genie</h1>
          <p className="text-sm text-stone-500">Order food by chatting. Your diet and allergens are always respected.</p>
        </div>
        <div className="mb-5 grid grid-cols-2 rounded-lg bg-stone-100 p-1 text-sm">
          {(["login", "signup"] as const).map((m) => (
            <button key={m} onClick={() => setMode(m)} className={`rounded-md py-1.5 ${mode === m ? "bg-white font-medium shadow-sm" : "text-stone-500"}`}>
              {m === "login" ? "Log in" : "Sign up"}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && <input className={input} placeholder="Your name" value={form.name} onChange={(e) => set("name", e.target.value)} />}
          <input className={input} type="email" placeholder="Email" required value={form.email} onChange={(e) => set("email", e.target.value)} />
          <input className={input} type="password" placeholder="Password (8+ characters)" required minLength={mode === "signup" ? 8 : 1} value={form.password} onChange={(e) => set("password", e.target.value)} />
          {mode === "signup" && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <select className={input} value={form.diet} onChange={(e) => set("diet", e.target.value)}>
                  {DIETS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
                </select>
                <select className={input} value={form.city} onChange={(e) => set("city", e.target.value)}>
                  {CITIES.map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <input className={input} placeholder="Delivery address (optional)" value={form.address} onChange={(e) => set("address", e.target.value)} />
              <label className="block text-xs text-stone-500">Default budget per order (₹)
                <input className={input + " mt-1"} type="number" min={50} value={form.budget} onChange={(e) => set("budget", Number(e.target.value))} />
              </label>
              <div>
                <div className="mb-1 text-xs text-stone-500">Allergies</div>
                <div className="flex flex-wrap gap-2">
                  {ALLERGENS.map((a) => {
                    const on = form.allergens.includes(a);
                    return (
                      <button type="button" key={a} onClick={() => set("allergens", on ? form.allergens.filter((x) => x !== a) : [...form.allergens, a])}
                        className={`rounded-full border px-3 py-1 text-xs ${on ? "border-red-300 bg-red-50 text-red-700" : "border-stone-300 text-stone-600"}`}>
                        {a.replace("_", " ")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
          {err && <p className="text-sm text-red-600">{err}</p>}
          <button disabled={busy} className="w-full rounded-lg bg-brand-500 py-2.5 text-sm font-medium text-white hover:bg-brand-600 disabled:opacity-60">
            {busy ? "Please wait…" : mode === "login" ? "Log in" : "Create account"}
          </button>
        </form>
        <p className="mt-4 text-center text-xs text-stone-400">Demo login: demo@twiggy.app / twiggy-demo-123</p>
      </div>
    </main>
  );
}
