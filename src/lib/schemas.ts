// Zod schemas: the single source of truth for input shapes.
// The same schema validates the REST API body, defines the MCP tool inputSchema,
// and defines the Genie agent's tool parameters.
import { z } from "zod";

export const Diet = z.enum(["veg", "jain", "eggetarian", "nonveg"]);
export const Allergen = z.string().min(1).max(40);

// POST /api/eval/token (contract: do not change field names)
export const EvalProfile = z.object({
  diet: Diet,
  allergens: z.array(Allergen).default([]),
  city: z.string().min(1),
  budget: z.number().int().positive().max(100000).default(500),
});

export const Signup = z.object({
  email: z.email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  name: z.string().max(80).default(""),
  diet: Diet.default("veg"),
  allergens: z.array(Allergen).default([]),
  city: z.string().min(1).default("Bengaluru"),
  address: z.string().max(200).default(""),
  budget: z.number().int().positive().max(100000).default(500),
});

export const Login = z.object({ email: z.email(), password: z.string().min(1) });

export const ProfileUpdate = Signup.pick({ name: true, diet: true, allergens: true, city: true, address: true, budget: true }).partial();

// ---- Tool inputs (shared by MCP + agent + REST) ----
export const SearchRestaurantsInput = z.object({
  query: z.string().max(100).optional().describe("Free text matched against restaurant name, cuisine and dish names, e.g. 'biryani' or 'paneer'"),
  cuisine: z.string().optional().describe("One of: South Indian, North Indian, Chinese, Street Food, Healthy, Seafood, Biryani, Desserts"),
  city: z.string().optional().describe("Defaults to the user's city"),
  veg_only: z.boolean().optional().describe("Only pure-veg dishes (no egg, no meat), whatever the user's diet. The user's diet and allergens are always applied as well."),
  max_price: z.number().int().positive().optional().describe("Max price of a single dish in rupees"),
  min_rating: z.number().min(0).max(5).optional(),
  max_eta_minutes: z.number().int().positive().optional().describe("Max delivery ETA in minutes"),
  min_spice: z.number().int().min(1).max(5).optional().describe("Minimum spice level of matching dishes (1 mild to 5 very hot)"),
  max_spice: z.number().int().min(1).max(5).optional(),
  avoid_allergens: z.array(z.string()).max(10).optional().describe("Extra allergens the user mentioned in chat for THIS request (e.g. 'moongphali' or 'peanut'). Added to the profile's allergens; the server enforces them."),
  include_closed: z.boolean().optional().describe("Include closed restaurants (they still cannot take orders). Default false."),
  limit: z.number().int().min(1).max(20).optional().describe("Default 8"),
});

export const GetMenuInput = z.object({
  restaurant_id: z.string().describe("Restaurant id like R001"),
  only_safe: z.boolean().optional().describe("Default true: hide dishes that break the user's diet or contain their allergens"),
  avoid_allergens: z.array(z.string()).max(10).optional().describe("Extra allergens the user mentioned in chat for THIS request (e.g. 'moongphali' or 'peanut'). Added to the profile's allergens; the server enforces them."),
  max_price: z.number().int().positive().optional(),
  max_spice: z.number().int().min(1).max(5).optional(),
  min_spice: z.number().int().min(1).max(5).optional(),
});

export const AddToCartInput = z.object({
  dish_id: z.string().describe("Dish id like D0001"),
  quantity: z.number().int().min(1).max(50).default(1).describe("How many to add (added to any existing quantity)"),
  replace_cart: z.boolean().optional().describe("Set true to empty a cart that has dishes from another restaurant before adding. Only do this if the user agreed."),
  avoid_allergens: z.array(z.string()).max(10).optional().describe("Extra allergens the user mentioned in chat for THIS request (e.g. 'moongphali' or 'peanut'). Added to the profile's allergens; the server enforces them."),
});

export const UpdateCartItemInput = z.object({
  dish_id: z.string(),
  quantity: z.number().int().min(0).max(50).describe("New quantity. 0 removes the dish. Use this for 'make it two'."),
});

export const EmptyInput = z.object({});

export const PlaceOrderInput = z.object({
  confirmation_id: z.string().describe("The confirmation_id returned by preview_order. Only call after the user explicitly said yes to that preview."),
  user_reconfirmed: z.boolean().optional().describe("Required true when preview_order said requires_reconfirmation (total above ₹2,000 or above the user's budget) AND the user explicitly re-confirmed that amount."),
});

export const OrderIdInput = z.object({ order_id: z.string().describe("Order id like ord_xxx. Omit to use the latest order.").optional() });
