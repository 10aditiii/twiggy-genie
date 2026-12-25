// Creating users (shared by signup and the eval token endpoint).
import { randomBytes } from "node:crypto";
import { db, schema } from "@/db";
import { CITY_CENTERS, normalizeCity, CITIES } from "./eta";
import { hashPassword, randomId } from "./auth";
import { normalizeAllergen } from "./constraints";

export type NewUser = {
  email: string;
  password?: string;
  name?: string;
  diet: "veg" | "jain" | "eggetarian" | "nonveg";
  allergens: string[];
  city: string;
  address?: string;
  budget: number;
  isEval?: boolean;
};

export async function createUser(u: NewUser) {
  const city = normalizeCity(u.city);
  if (!city) throw new UserInputError(`Unknown city "${u.city}". Twiggy delivers in: ${CITIES.join(", ")}.`);
  const center = CITY_CENTERS[city];
  const [row] = await db
    .insert(schema.users)
    .values({
      id: randomId("usr", 9),
      email: u.email.toLowerCase(),
      passwordHash: await hashPassword(u.password ?? randomBytes(24).toString("base64url")),
      name: u.name ?? "",
      diet: u.diet,
      allergens: [...new Set(u.allergens.map(normalizeAllergen))],
      city,
      address: u.address?.trim() || center.address,
      lat: center.lat,
      lng: center.lng,
      budget: u.budget,
      isEval: u.isEval ?? false,
    })
    .returning();
  return row;
}

export class UserInputError extends Error {}
