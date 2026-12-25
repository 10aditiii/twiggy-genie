// PATCH /api/cart/items {dish_id, quantity}  (quantity 0 removes)
import { requireUser } from "@/lib/auth";
import { updateCartItem } from "@/lib/commerce";
import { UpdateCartItemInput } from "@/lib/schemas";
import { fromResult, parseBody, unauthorized } from "@/lib/http";

export async function PATCH(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const p = await parseBody(req, UpdateCartItemInput);
  if ("response" in p) return p.response;
  return fromResult(await updateCartItem(u, p.data));
}
