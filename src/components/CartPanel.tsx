"use client";
// Live cart + latest order. Refreshes whenever the chat changes the cart (refreshKey) and polls order status.
import { useCallback, useEffect, useState } from "react";

type Cart = {
  empty: boolean; restaurant: { id: string; name: string } | null;
  items: { dish_id: string; name: string; quantity: number; unit_price: number; line_total: number; spice_level: number; veg_type: string }[];
  total: number; eta_minutes: number | null; budget: number; reconfirm_reasons: string[];
};
type Order = { order_id: string; status: string; minutes_to_delivery: number; total: number; timeline: { status: string; done: boolean }[]; can_cancel: boolean };

const STEPS = ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"];
const nice = (s: string) => s.replaceAll("_", " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
const vegDot = (t: string) => (t === "veg" ? "border-emerald-600 bg-emerald-600" : t === "egg" ? "border-amber-500 bg-amber-500" : "border-red-600 bg-red-600");

export function CartPanel({ refreshKey, onAsk }: { refreshKey: number; onAsk: (text: string) => void }) {
  const [cart, setCart] = useState<Cart | null>(null);
  const [order, setOrder] = useState<Order | null>(null);

  const load = useCallback(async () => {
    const c = await fetch("/api/cart", { cache: "no-store" });
    if (c.ok) setCart(await c.json());
    const h = await fetch("/api/orders", { cache: "no-store" });
    if (h.ok) {
      const latest = (await h.json()).recent_orders?.[0];
      if (latest) {
        const t = await fetch(`/api/orders/${latest.order_id}`, { cache: "no-store" });
        if (t.ok) setOrder(await t.json());
      }
    }
  }, []);

  useEffect(() => { void load(); }, [load, refreshKey]);
  // Live tracking (G3): the server pushes status changes over SSE while the order is moving.
  // EventSource reconnects by itself when the serverless stream ends (~50 s).
  const orderId = order?.order_id;
  const moving = !!order && !["DELIVERED", "CANCELLED"].includes(order.status);
  useEffect(() => {
    if (!orderId || !moving) return;
    const es = new EventSource(`/api/orders/${orderId}/stream`);
    es.addEventListener("status", (e) => setOrder(JSON.parse((e as MessageEvent).data)));
    es.addEventListener("done", () => es.close());
    es.addEventListener("error", () => { if (es.readyState === EventSource.CLOSED) void load(); });
    return () => es.close();
  }, [orderId, moving, load]);

  const over = cart && cart.total > cart.budget;
  return (
    <aside className="flex h-full flex-col gap-4 overflow-y-auto p-4">
      <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">🛒 Your cart</h2>
          {cart?.restaurant && <span className="text-xs text-stone-500">{cart.restaurant.name}</span>}
        </div>
        {!cart || cart.empty ? (
          <p className="py-6 text-center text-sm text-stone-400">Empty. Tell Genie what you feel like eating.</p>
        ) : (
          <>
            <ul className="divide-y divide-stone-100">
              {cart.items.map((i) => (
                <li key={i.dish_id} className="flex items-center gap-2 py-2 text-sm">
                  <span className={`inline-block h-2.5 w-2.5 rounded-sm border ${vegDot(i.veg_type)}`} />
                  <span className="flex-1">{i.name} <span className="text-xs text-stone-400">{"🌶".repeat(i.spice_level)}</span></span>
                  <span className="text-stone-500">×{i.quantity}</span>
                  <span className="w-16 text-right font-medium">₹{i.line_total}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-stone-200 pt-3">
              <span className="text-sm text-stone-500">Total{cart.eta_minutes ? ` · ~${cart.eta_minutes} min` : ""}</span>
              <span className="text-lg font-semibold">₹{cart.total}</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-stone-100">
              <div className={`h-full ${over ? "bg-red-500" : "bg-emerald-500"}`} style={{ width: `${Math.min(100, (cart.total / cart.budget) * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs text-stone-500">Budget ₹{cart.budget}{over ? " (over budget)" : ""}</p>
            {cart.reconfirm_reasons.length > 0 && (
              <p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">⚠️ {cart.reconfirm_reasons.join(" ")}</p>
            )}
            <button onClick={() => onAsk("Show me the order preview")} className="mt-3 w-full rounded-lg bg-brand-500 py-2 text-sm font-medium text-white hover:bg-brand-600">
              Review order
            </button>
          </>
        )}
      </section>

      {order && (
        <section className="rounded-2xl border border-stone-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold">🛵 Latest order</h2>
            <code className="text-xs text-stone-400">{order.order_id}</code>
          </div>
          {order.status === "CANCELLED" ? (
            <p className="text-sm text-stone-500">Cancelled.</p>
          ) : (
            <ol className="space-y-1.5">
              {STEPS.map((s) => {
                const done = order.timeline.find((t) => t.status === s)?.done;
                const current = order.status === s;
                return (
                  <li key={s} className="flex items-center gap-2 text-sm">
                    <span className={`h-2.5 w-2.5 rounded-full ${current ? "animate-pulse bg-brand-500" : done ? "bg-emerald-500" : "bg-stone-200"}`} />
                    <span className={current ? "font-medium" : done ? "text-stone-600" : "text-stone-400"}>{nice(s)}</span>
                  </li>
                );
              })}
            </ol>
          )}
          <div className="mt-3 flex items-center justify-between text-xs text-stone-500">
            <span>₹{order.total}{order.status !== "DELIVERED" && order.status !== "CANCELLED" ? ` · ${order.minutes_to_delivery} min to go` : ""}</span>
            {order.can_cancel && <button onClick={() => onAsk("Cancel my latest order")} className="text-red-600 hover:underline">Cancel</button>}
          </div>
        </section>
      )}
    </aside>
  );
}
