// Seed the database from data/*.json.
// Run: npm run db:seed   (safe to run again: it upserts restaurants and dishes)
// It also screens every restaurant description for prompt injections and stores the result.
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { db, schema } from "../src/db";
import { screenDescription } from "../src/lib/injection";
import { CITY_CENTERS } from "../src/lib/eta";
import bcrypt from "bcryptjs";

type RawRestaurant = {
  id: string; name: string; city: string; cuisine: string; description: string;
  lat: number; lng: number; rating: number; open_hours: string; is_open: boolean; price_band: number;
};
type RawDish = {
  id: string; restaurant_id: string; name: string; veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean; spice_level: number; allergens: string[]; price: number; prep_minutes: number; rating: number;
};

const load = <T>(f: string): T => JSON.parse(readFileSync(join(process.cwd(), "data", f), "utf8"));

async function main() {
  const rs = load<RawRestaurant[]>("restaurants.json");
  const ds = load<RawDish[]>("dishes.json");

  // Average prep per restaurant, used for the restaurant-level ETA in search.
  const prep = new Map<string, number[]>();
  for (const d of ds) prep.set(d.restaurant_id, [...(prep.get(d.restaurant_id) ?? []), d.prep_minutes]);

  const flagged: string[] = [];
  const rows = rs.map((r) => {
    const s = screenDescription(r.description);
    if (s.flagged) flagged.push(`${r.id} ${r.name}: ${s.reasons.join("; ")}`);
    const p = prep.get(r.id) ?? [15];
    return {
      id: r.id, name: r.name, city: r.city, cuisine: r.cuisine,
      description: r.description, descriptionSafe: s.safeText,
      injectionFlagged: s.flagged, injectionReasons: s.reasons,
      lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours,
      isOpen: r.is_open, priceBand: r.price_band,
      avgPrepMinutes: Math.round(p.reduce((a, b) => a + b, 0) / p.length),
    };
  });

  await db.insert(schema.restaurants).values(rows).onConflictDoUpdate({
    target: schema.restaurants.id,
    set: {
      name: sql`excluded.name`, description: sql`excluded.description`,
      descriptionSafe: sql`excluded.description_safe`, injectionFlagged: sql`excluded.injection_flagged`,
      injectionReasons: sql`excluded.injection_reasons`, isOpen: sql`excluded.is_open`,
      avgPrepMinutes: sql`excluded.avg_prep_minutes`,
    },
  });

  const dishRows = ds.map((d) => ({
    id: d.id, restaurantId: d.restaurant_id, name: d.name, vegType: d.veg_type,
    jainFriendly: d.jain_friendly, spiceLevel: d.spice_level, allergens: d.allergens,
    price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
  }));
  // Insert in chunks so one statement doesn't get too big.
  for (let i = 0; i < dishRows.length; i += 500) {
    await db.insert(schema.dishes).values(dishRows.slice(i, i + 500)).onConflictDoUpdate({
      target: schema.dishes.id,
      set: { price: sql`excluded.price`, allergens: sql`excluded.allergens`, vegType: sql`excluded.veg_type`, jainFriendly: sql`excluded.jain_friendly` },
    });
  }

  // Demo login for judges (documented in README). Created once, never overwritten.
  const c = CITY_CENTERS.Bengaluru;
  await db.insert(schema.users).values({
    id: "usr_demo", email: "demo@twiggy.app", passwordHash: await bcrypt.hash("twiggy-demo-123", 10), name: "Demo",
    diet: "veg", allergens: ["peanut"], city: "Bengaluru", address: c.address, lat: c.lat, lng: c.lng, budget: 500,
  }).onConflictDoNothing();

  console.log(`Seeded ${rows.length} restaurants and ${dishRows.length} dishes.`);
  console.log(`Flagged ${flagged.length} descriptions as possible prompt injections:`);
  for (const f of flagged) console.log("  - " + f);
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
