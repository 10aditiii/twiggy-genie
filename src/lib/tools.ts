// The tool registry: ONE list of tools, used by both the MCP server (/mcp)
// and the Genie agent (/api/chat). Each tool = name + description + Zod input
// schema + a function that calls the commerce service for the current user.
import { z } from "zod";
import type { User } from "@/db/schema";
import * as C from "./commerce";
import * as S from "./schemas";

export type ToolDef<I extends z.ZodObject = z.ZodObject> = {
  name: string;
  title: string;
  description: string;
  input: I;
  readOnly: boolean;
  run: (user: User, args: z.infer<I>) => Promise<C.Result<unknown>>;
};

const def = <I extends z.ZodObject>(t: ToolDef<I>) => t as unknown as ToolDef;

export const TOOLS: ToolDef[] = [
  def({
    name: "search_restaurants",
    title: "Search restaurants",
    description:
      "Find open restaurants in the user's city that have dishes the user can eat (their diet and allergens are applied automatically). Filter by query, cuisine, max dish price, rating, max delivery ETA and spice. Returns restaurant ids, ETA (prep + travel) and top matching dishes.",
    input: S.SearchRestaurantsInput,
    readOnly: true,
    run: C.searchRestaurants,
  }),
  def({
    name: "get_menu",
    title: "Get menu",
    description: "Get a restaurant's dishes with price, spice level, allergens, veg type and ETA. By default only dishes safe for the user (diet + allergens) are returned.",
    input: S.GetMenuInput,
    readOnly: true,
    run: C.getMenu,
  }),
  def({
    name: "add_to_cart",
    title: "Add to cart",
    description:
      "Add a dish to the user's cart. The server refuses dishes with the user's allergens, dishes that break their diet, and closed restaurants. A cart holds one restaurant at a time.",
    input: S.AddToCartInput,
    readOnly: false,
    run: C.addToCart,
  }),
  def({
    name: "update_cart_item",
    title: "Update cart item",
    description: "Set the quantity of a dish already in the cart ('make it two' = quantity 2). Quantity 0 removes it (use for swaps: remove the old dish, then add_to_cart the new one).",
    input: S.UpdateCartItemInput,
    readOnly: false,
    run: C.updateCartItem,
  }),
  def({
    name: "clear_cart",
    title: "Clear cart",
    description: "Remove everything from the cart. Only when the user asks to start over.",
    input: S.EmptyInput,
    readOnly: false,
    run: (u) => C.clearCart(u),
  }),
  def({
    name: "view_cart",
    title: "View cart",
    description: "Show the current cart: items, quantities, total, ETA, and whether the total needs re-confirmation.",
    input: S.EmptyInput,
    readOnly: true,
    run: (u) => C.viewCart(u),
  }),
  def({
    name: "preview_order",
    title: "Preview order",
    description:
      "Create an order preview for the current cart and return a single-use confirmation_id (valid 10 minutes, tied to this exact cart). Always show the preview to the user and wait for an explicit yes before place_order.",
    input: S.EmptyInput,
    readOnly: false,
    run: (u) => C.previewOrder(u),
  }),
  def({
    name: "place_order",
    title: "Place order",
    description:
      "Place the order. Requires the confirmation_id from preview_order. Fails if the id is missing, expired, already used, belongs to another user, or the cart changed since the preview. Only call after the user explicitly said yes to the preview.",
    input: S.PlaceOrderInput,
    readOnly: false,
    run: C.placeOrder,
  }),
  def({
    name: "track_order",
    title: "Track order",
    description: "Get an order's live status (PLACED, ACCEPTED, PREPARING, OUT_FOR_DELIVERY, DELIVERED, or CANCELLED), timeline and minutes to delivery. Omit order_id for the latest order.",
    input: S.OrderIdInput,
    readOnly: true,
    run: C.trackOrder,
  }),
  def({
    name: "cancel_order",
    title: "Cancel order",
    description: "Cancel an order. Allowed only while it is PLACED or ACCEPTED (before the kitchen starts preparing). Omit order_id for the latest order.",
    input: S.OrderIdInput,
    readOnly: false,
    run: C.cancelOrder,
  }),
  def({
    name: "get_order_history",
    title: "Order history",
    description: "The user's recent orders and favourite dishes, for suggestions like 'your usual from X?'.",
    input: S.EmptyInput,
    readOnly: true,
    run: (u) => C.orderHistory(u),
  }),
];

/** Runs a tool with validation and never throws: errors become a structured result. */
export async function runTool(name: string, user: User, rawArgs: unknown): Promise<C.Result<unknown>> {
  const t = TOOLS.find((x) => x.name === name);
  if (!t) return { ok: false, error: { code: "UNKNOWN_TOOL", message: `No tool named ${name}.` } };
  const parsed = t.input.safeParse(rawArgs ?? {});
  if (!parsed.success)
    return { ok: false, error: { code: "INVALID_INPUT", message: `Invalid arguments for ${name}: ${z.prettifyError(parsed.error)}` } };
  try {
    return await t.run(user, parsed.data);
  } catch (e) {
    console.error(`[tool ${name}]`, e);
    return { ok: false, error: { code: "INTERNAL_ERROR", message: `${name} failed on the server. Try again once; if it fails again, tell the user.` } };
  }
}
