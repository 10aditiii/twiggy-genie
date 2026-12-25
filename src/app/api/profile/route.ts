import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { ProfileUpdate } from "@/lib/schemas";
import { CITY_CENTERS, normalizeCity } from "@/lib/eta";
import { normalizeAllergen } from "@/lib/constraints";
import { error, json, parseBody, unauthorized } from "@/lib/http";

export async function PATCH(req: Request) {
  const u = await requireUser(req);
  if (!u) return unauthorized();
  const p = await parseBody(req, ProfileUpdate);
  if ("response" in p) return p.response;
  const patch: Partial<typeof schema.users.$inferInsert> = { ...p.data };
  if (p.data.city) {
    const city = normalizeCity(p.data.city);
    if (!city) return error("INVALID_INPUT", "Unknown city.");
    Object.assign(patch, { city, lat: CITY_CENTERS[city].lat, lng: CITY_CENTERS[city].lng });
    if (!p.data.address) patch.address = CITY_CENTERS[city].address;
  }
  if (p.data.allergens) patch.allergens = [...new Set(p.data.allergens.map(normalizeAllergen))];
  const [row] = await db.update(schema.users).set(patch).where(eq(schema.users.id, u.id)).returning();
  // Profile changed, so any cart line may now be unsafe: preview/place re-check every line.
  const { passwordHash, ...safe } = row;
  void passwordHash;
  return json(safe);
}
