"use client";
// One readable line per tool call, click to expand the exact input and output.
import { useState } from "react";

const LABELS: Record<string, string> = {
  search_restaurants: "Searching restaurants",
  get_menu: "Reading menu",
  add_to_cart: "Adding to cart",
  update_cart_item: "Updating cart",
  clear_cart: "Clearing cart",
  view_cart: "Checking cart",
  preview_order: "Preparing preview",
  place_order: "Placing order",
  track_order: "Tracking order",
  cancel_order: "Cancelling order",
  get_order_history: "Checking past orders",
};

type Envelope = { ok: boolean; data?: Record<string, unknown>; error?: { code: string; message: string } };

function summary(name: string, out: Envelope | undefined): string {
  if (!out) return "";
  if (!out.ok) return out.error?.code ?? "error";
  const d = out.data ?? {};
  if (name === "search_restaurants") return `${d.count} found`;
  if (name === "get_menu") return `${(d.dishes as unknown[])?.length ?? 0} safe dishes${d.hidden_unsafe_dishes ? `, ${d.hidden_unsafe_dishes} hidden` : ""}`;
  if (name === "preview_order") return `₹${d.total} · ${d.confirmation_id}`;
  if (name === "place_order") return `${d.order_id}`;
  if (name === "track_order" || name === "cancel_order") return String(d.status);
  if ("cart" in d) return `cart ₹${(d.cart as { total: number }).total}`;
  if ("total" in d) return `₹${d.total}`;
  return "done";
}

export function ToolTrace({ name, state, input, output, errorText }: { name: string; state: string; input: unknown; output: unknown; errorText?: string }) {
  const [open, setOpen] = useState(false);
  const out = output as Envelope | undefined;
  const running = state === "input-streaming" || state === "input-available";
  const failed = state === "output-error" || (out && !out.ok);
  const blocked = out?.error?.code;
  return (
    <div className={`my-1 rounded-lg border text-xs ${failed ? "border-amber-200 bg-amber-50" : "border-stone-200 bg-stone-50"}`}>
      <button onClick={() => setOpen(!open)} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left">
        <span className={`inline-block h-2 w-2 rounded-full ${running ? "animate-pulse bg-brand-500" : failed ? "bg-amber-500" : "bg-emerald-500"}`} />
        <span className="font-medium text-stone-700">{LABELS[name] ?? name}</span>
        <code className="text-stone-400">{name}</code>
        <span className="ml-auto truncate text-stone-500">{running ? "running…" : summary(name, out)}</span>
        <span className="text-stone-400">{open ? "▾" : "▸"}</span>
      </button>
      {blocked && !open && <div className="px-2.5 pb-1.5 text-amber-800">🛡️ {out?.error?.message}</div>}
      {open && (
        <div className="space-y-1 border-t border-stone-200 px-2.5 py-2 font-mono text-[11px]">
          <div><span className="text-stone-400">input </span>{JSON.stringify(input)}</div>
          <pre className="max-h-64 overflow-auto whitespace-pre-wrap text-stone-600">{errorText ?? JSON.stringify(output, null, 2)}</pre>
        </div>
      )}
    </div>
  );
}
