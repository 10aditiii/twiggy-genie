// GET /api/orders            history + favourites
// POST /api/orders {confirmation_id, user_reconfirmed?}  place
import { requireUser } from "@/lib/auth";
import { orderHistory, placeOrder } from "@/lib/commerce";
import { PlaceOrderInput } from "@/lib/schemas";
import { fromResult, parseBody, unauthorized } from "@/lib/http";


export async function GET(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  return fromResult(await orderHistory(u));
}

export async function POST(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const p = await parseBody(req, PlaceOrderInput);
  if ("response" in p) return p.response;
  return fromResult(await placeOrder(u, p.data));
}
