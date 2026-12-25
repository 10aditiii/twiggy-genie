// GET /api/orders/ord_xxx  track
import { requireUser } from "@/lib/auth";
import { trackOrder } from "@/lib/commerce";
import { fromResult, unauthorized } from "@/lib/http";


export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const { id } = await ctx.params;
  return fromResult(await trackOrder(u, { order_id: id }));
}
