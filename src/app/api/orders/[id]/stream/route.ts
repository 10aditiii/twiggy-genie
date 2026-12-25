// GET /api/orders/ord_xxx/stream  live tracking over Server-Sent Events (G3).
// Pushes the order's status whenever it changes, checking every 3 s. Ends when the order is
// DELIVERED or CANCELLED, or after ~50 s (serverless time limit); the browser's EventSource
// reconnects by itself, so the stream continues.
import { requireUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { unauthorized } from "@/lib/http";

export const maxDuration = 60;
const TERMINAL = ["DELIVERED", "CANCELLED"];

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const { id } = await ctx.params;
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      const started = Date.now();
      let last = "";
      try {
        while (!req.signal.aborted && Date.now() - started < 50_000) {
          const r = await trackOrder(u, { order_id: id });
          if (!r.ok) {
            send("error", r.error);
            break;
          }
          const key = `${r.data.status}:${r.data.minutes_to_delivery}`;
          if (key !== last) send("status", r.data);
          last = key;
          if (TERMINAL.includes(r.data.status)) {
            send("done", { status: r.data.status });
            break;
          }
          await new Promise((res) => setTimeout(res, 3000));
        }
      } finally {
        controller.close();
      }
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream", "cache-control": "no-cache, no-transform", connection: "keep-alive" } });
}
