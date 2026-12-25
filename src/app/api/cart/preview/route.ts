// POST /api/cart/preview -> {confirmation_id, ...}
import { requireUser } from "@/lib/auth";
import { previewOrder } from "@/lib/commerce";
import { fromResult, unauthorized } from "@/lib/http";

export async function POST(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  return fromResult(await previewOrder(u));
}
