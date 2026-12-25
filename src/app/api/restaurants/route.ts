// GET /api/restaurants?query=&cuisine=&max_price=&min_rating=&max_eta_minutes=&min_spice=&max_spice=&limit=
import { requireUser } from "@/lib/auth";
import { searchRestaurants } from "@/lib/commerce";
import { SearchRestaurantsInput } from "@/lib/schemas";
import { error, fromResult, unauthorized } from "@/lib/http";
import { z } from "zod";


export async function GET(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const q = Object.fromEntries(new URL(req.url).searchParams);
  // Query strings are text; coerce numbers/booleans before validating with the shared schema.
  const coerced = Object.fromEntries(
    Object.entries(q).map(([k, v]) => [k, v === "true" ? true : v === "false" ? false : /^\d+(\.\d+)?$/.test(v) && k !== "query" ? Number(v) : v]),
  );
  const p = SearchRestaurantsInput.safeParse(coerced);
  if (!p.success) return error("INVALID_INPUT", z.prettifyError(p.error));
  return fromResult(await searchRestaurants(u, p.data));
}
