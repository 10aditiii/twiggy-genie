// GET /api/cart            view cart
// POST /api/cart           {dish_id, quantity, replace_cart?}  add
// DELETE /api/cart         clear
import { requireUser } from "@/lib/auth";
import { addToCart, clearCart, viewCart } from "@/lib/commerce";
import { AddToCartInput } from "@/lib/schemas";
import { fromResult, parseBody, unauthorized } from "@/lib/http";


export async function GET(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  return fromResult(await viewCart(u));
}

export async function POST(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const p = await parseBody(req, AddToCartInput);
  if ("response" in p) return p.response;
  return fromResult(await addToCart(u, p.data));
}

export async function DELETE(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  return fromResult(await clearCart(u));
}
