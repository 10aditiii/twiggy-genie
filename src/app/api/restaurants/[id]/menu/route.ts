// GET /api/restaurants/R001/menu?only_safe=false
import { requireUser } from "@/lib/auth";
import { getMenu } from "@/lib/commerce";
import { fromResult, unauthorized } from "@/lib/http";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const { id } = await ctx.params;
  const onlySafe = new URL(req.url).searchParams.get("only_safe") !== "false";
  return fromResult(await getMenu(u, { restaurant_id: id, only_safe: onlySafe }));
}
