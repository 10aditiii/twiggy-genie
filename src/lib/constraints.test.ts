import { describe, it, expect } from "vitest";
import {
  checkAllergens,
  checkDiet,
  checkRestaurantOpen,
  withinOpenHours,
  normalizeAllergen,
  budgetReconfirmReasons,
  checkDishForUser,
  type DishFacts,
} from "./constraints";

const dish = (over: Partial<DishFacts> = {}): DishFacts => ({
  id: "D9999",
  name: "Test Dish",
  vegType: "veg",
  jainFriendly: false,
  allergens: [],
  ...over,
});

describe("checkAllergens", () => {
  it("passes when there is no overlap", () => {
    expect(checkAllergens(dish({ allergens: ["dairy"] }), ["peanut"]).ok).toBe(true);
  });
  it("blocks a dish with the user's allergen", () => {
    const r = checkAllergens(dish({ allergens: ["peanut", "soy"] }), ["peanut"]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("ALLERGEN_CONFLICT");
  });
  it("matches different spellings (Peanuts, tree nuts, prawns)", () => {
    expect(checkAllergens(dish({ allergens: ["peanut"] }), ["Peanuts"]).ok).toBe(false);
    expect(checkAllergens(dish({ allergens: ["tree_nut"] }), ["tree nuts"]).ok).toBe(false);
    expect(checkAllergens(dish({ allergens: ["shellfish"] }), ["prawns"]).ok).toBe(false);
  });
});

describe("checkDiet", () => {
  it("veg allows only veg", () => {
    expect(checkDiet(dish({ vegType: "veg" }), "veg").ok).toBe(true);
    expect(checkDiet(dish({ vegType: "egg" }), "veg").ok).toBe(false);
    expect(checkDiet(dish({ vegType: "nonveg" }), "veg").ok).toBe(false);
  });
  it("jain needs veg AND jain_friendly", () => {
    expect(checkDiet(dish({ vegType: "veg", jainFriendly: true }), "jain").ok).toBe(true);
    expect(checkDiet(dish({ vegType: "veg", jainFriendly: false }), "jain").ok).toBe(false);
  });
  it("eggetarian allows veg and egg but not meat", () => {
    expect(checkDiet(dish({ vegType: "egg" }), "eggetarian").ok).toBe(true);
    expect(checkDiet(dish({ vegType: "nonveg" }), "eggetarian").ok).toBe(false);
  });
  it("nonveg allows everything", () => {
    expect(checkDiet(dish({ vegType: "nonveg" }), "nonveg").ok).toBe(true);
  });
});

describe("checkRestaurantOpen", () => {
  it("blocks a closed restaurant", () => {
    const r = checkRestaurantOpen({ id: "R013", name: "Spice Junction 13", isOpen: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("RESTAURANT_CLOSED");
  });
});

describe("budgetReconfirmReasons", () => {
  it("needs nothing within budget and under 2000", () => {
    expect(budgetReconfirmReasons(450, 500)).toEqual([]);
  });
  it("flags over-budget", () => {
    expect(budgetReconfirmReasons(600, 500)).toHaveLength(1);
  });
  it("flags above 2000 even when the budget is huge", () => {
    expect(budgetReconfirmReasons(2400, 5000)).toHaveLength(1);
  });
  it("2000 exactly is not 'above 2000'", () => {
    expect(budgetReconfirmReasons(2000, 5000)).toEqual([]);
  });
});

describe("checkDishForUser", () => {
  it("allergen is checked before diet", () => {
    const r = checkDishForUser(dish({ vegType: "egg", allergens: ["egg"] }), { diet: "nonveg", allergens: ["egg"] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("ALLERGEN_CONFLICT");
  });
});

describe("withinOpenHours (India time)", () => {
  const ist = (hhmm: string) => new Date(`2026-12-25T${hhmm}:00+05:30`);
  it("normal day window", () => {
    expect(withinOpenHours("10:00-23:00", ist("12:00"))).toBe(true);
    expect(withinOpenHours("10:00-23:00", ist("23:30"))).toBe(false);
  });
  it("window that crosses midnight: 18:00-02:00", () => {
    expect(withinOpenHours("18:00-02:00", ist("23:00"))).toBe(true);
    expect(withinOpenHours("18:00-02:00", ist("01:00"))).toBe(true);
    expect(withinOpenHours("18:00-02:00", ist("03:00"))).toBe(false);
  });
  it("unparseable hours give null", () => {
    expect(withinOpenHours("all day")).toBeNull();
  });
});

describe("Hindi allergen words", () => {
  it("moongphali is peanut, kaju is tree nut, doodh is dairy", () => {
    expect(normalizeAllergen("Moongphali")).toBe("peanut");
    expect(normalizeAllergen("kaju")).toBe("tree_nut");
    expect(normalizeAllergen("doodh")).toBe("dairy");
    expect(checkAllergens({ id: "D1", name: "Chikki", allergens: ["peanut"] } as never, ["moongphali"]).ok).toBe(false);
  });
});
