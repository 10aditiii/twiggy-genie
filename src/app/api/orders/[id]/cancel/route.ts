// POST /api/orders/ord_xxx/cancel
import { requireUser } from "@/lib/auth";
import { cancelOrder } from "@/lib/commerce";
import { fromResult, unauthorized } from "@/lib/http";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const { id } = await ctx.params;
  return fromResult(await cancelOrder(u, { order_id: id }));
}
