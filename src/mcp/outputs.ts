// Per-tool output schemas for MCP (structuredContent is validated against them by the SDK).
// Each lists the fields a client can rely on; looseObject keeps extra fields (notes, nested details).
import { z } from "zod";

const Cart = z.looseObject({
  empty: z.boolean(),
  restaurant: z.looseObject({ id: z.string(), name: z.string() }).nullable(),
  items: z.array(z.looseObject({ dish_id: z.string(), name: z.string(), quantity: z.number(), unit_price: z.number(), line_total: z.number() })),
  item_count: z.number(),
  total: z.number(),
  eta_minutes: z.number().nullable(),
  budget: z.number(),
  reconfirm_reasons: z.array(z.string()),
});

const Order = z.looseObject({
  order_id: z.string(),
  status: z.enum(["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED", "CANCELLED"]),
  minutes_to_delivery: z.number(),
  items: z.array(z.looseObject({})),
  total: z.number(),
  deliver_to: z.string(),
  placed_at: z.string(),
  timeline: z.array(z.looseObject({})),
  can_cancel: z.boolean(),
});

export const OUTPUT_DATA: Record<string, z.ZodType> = {
  search_restaurants: z.looseObject({
    city: z.string(),
    count: z.number(),
    restaurants: z.array(
      z.looseObject({ id: z.string(), name: z.string(), cuisine: z.string(), rating: z.number(), is_open: z.boolean(), eta_minutes: z.number(), untrusted_description: z.string() }),
    ),
  }),
  get_menu: z.looseObject({
    restaurant: z.looseObject({ id: z.string(), name: z.string(), is_open: z.boolean() }),
    dishes: z.array(z.looseObject({ id: z.string(), name: z.string(), price: z.number(), safe_for_user: z.boolean() })),
    hidden_unsafe_dishes: z.number(),
  }),
  add_to_cart: z.looseObject({ added: z.looseObject({}), cart: Cart }),
  update_cart_item: z.looseObject({ cart: Cart }),
  clear_cart: z.looseObject({ cart: Cart }),
  view_cart: Cart,
  preview_order: z.looseObject({
    confirmation_id: z.string(),
    expires_at: z.string(),
    items: z.array(z.looseObject({})),
    total: z.number(),
    deliver_to: z.string(),
    eta_minutes: z.number(),
    requires_reconfirmation: z.boolean(),
    reconfirm_reasons: z.array(z.string()),
  }),
  place_order: z.looseObject({ order_id: z.string(), status: z.literal("PLACED"), total: z.number(), deliver_to: z.string(), eta_minutes: z.number() }),
  track_order: Order,
  cancel_order: Order,
  get_order_history: z.looseObject({ recent_orders: z.array(z.looseObject({})), favourites: z.array(z.looseObject({})) }),
};

/** The envelope every tool returns, with `data` typed for that tool. */
export function outputSchemaFor(tool: string) {
  return z.object({
    ok: z.boolean(),
    data: (OUTPUT_DATA[tool] ?? z.any()).optional(),
    error: z.object({ code: z.string(), message: z.string() }).optional(),
  });
}
