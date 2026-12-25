"use client";
import { useEffect, useState } from "react";
import { useMe } from "@/components/useMe";
import { ALLERGENS, CITIES, DIETS } from "@/components/constants";

export default function ProfilePage() {
  const { me, setMe } = useMe();
  const [form, setForm] = useState<Record<string, unknown> | null>(null);
  const [saved, setSaved] = useState("");
  const [token, setToken] = useState("");
  useEffect(() => { if (me) setForm({ name: me.name, diet: me.diet, city: me.city, address: me.address, budget: me.budget, allergens: me.allergens }); }, [me]);
  if (me === null) return <p className="p-8">Please <a className="text-brand-600 underline" href="/login">log in</a>.</p>;
  if (!me || !form) return <p className="p-8 text-stone-400">Loading…</p>;
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });
  const allergens = form.allergens as string[];
  const input = "w-full rounded-lg border border-stone-300 px-3 py-2 text-sm";
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  return (
    <main className="mx-auto max-w-xl space-y-6 p-6">
      <a href="/" className="text-sm text-brand-600">← Back to Genie</a>
      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-6">
        <h1 className="text-xl font-semibold">Your profile</h1>
        <input className={input} placeholder="Name" value={String(form.name)} onChange={(e) => set("name", e.target.value)} />
        <div className="grid grid-cols-2 gap-3">
          <select className={input} value={String(form.diet)} onChange={(e) => set("diet", e.target.value)}>{DIETS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}</select>
          <select className={input} value={String(form.city)} onChange={(e) => set("city", e.target.value)}>{CITIES.map((c) => <option key={c}>{c}</option>)}</select>
        </div>
        <input className={input} placeholder="Address" value={String(form.address)} onChange={(e) => set("address", e.target.value)} />
        <label className="block text-xs text-stone-500">Default budget (₹)<input className={input + " mt-1"} type="number" value={Number(form.budget)} onChange={(e) => set("budget", Number(e.target.value))} /></label>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => {
            const on = allergens.includes(a);
            return <button key={a} onClick={() => set("allergens", on ? allergens.filter((x) => x !== a) : [...allergens, a])} className={`rounded-full border px-3 py-1 text-xs ${on ? "border-red-300 bg-red-50 text-red-700" : "border-stone-300"}`}>{a.replace("_", " ")}</button>;
          })}
        </div>
        <button
          onClick={async () => {
            const r = await fetch("/api/profile", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(form) });
            if (r.ok) { setMe(await r.json()); setSaved("Saved"); } else setSaved((await r.json()).error?.message);
          }}
          className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-medium text-white">Save</button>
        {saved && <span className="ml-3 text-sm text-stone-500">{saved}</span>}
      </section>
      <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="font-semibold">Use Twiggy from Claude, Cursor or any MCP client</h2>
        <p className="text-sm text-stone-600">MCP server URL: <code className="rounded bg-stone-100 px-1">{origin}/mcp</code>. Create a personal token and send it as <code className="rounded bg-stone-100 px-1">Authorization: Bearer &lt;token&gt;</code>.</p>
        <button onClick={async () => setToken((await (await fetch("/api/profile/token", { method: "POST" })).json()).token)} className="rounded-lg border border-stone-300 px-4 py-2 text-sm">Create MCP token</button>
        {token && <p className="break-all rounded-lg bg-stone-100 p-3 font-mono text-xs">{token}<br /><span className="font-sans text-stone-500">Shown once. Store it somewhere safe.</span></p>}
      </section>
    </main>
  );
}
