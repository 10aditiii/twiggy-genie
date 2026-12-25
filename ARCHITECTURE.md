# Architecture

## Diagram

```
 Claude Desktop / Cursor / MCP Inspector / hidden tests          Browser (Genie UI)
            │  Streamable HTTP + Bearer token                         │ cookie session
            ▼                                                         ▼
   ┌─────────────────┐                                     ┌────────────────────┐
   │ /mcp (route.ts) │  one stateless McpServer per request │ /api/chat          │ Vercel AI SDK streamText
   │ buildMcpServer  │                                     │ + confirmation gate│ (Gemini, swappable)
   └────────┬────────┘                                     └─────────┬──────────┘
            │                 src/lib/tools.ts (ONE tool registry)   │
            └──────────────────────────────┬─────────────────────────┘
                                           ▼                 REST: /api/restaurants, /api/cart, /api/orders ...
                          src/lib/commerce.ts (all business rules) ◄──────────────
                 ┌───────────────┬─────────┴──────┬──────────────────┐
                 ▼               ▼                ▼                  ▼
        constraints.ts      eta.ts          simulator.ts       injection.ts (seed time)
        (pure, tested)   (pure, tested)    (pure, tested)      (pure, tested)
                                           │
                                           ▼
                               Postgres (Neon) via Drizzle ORM
```

All three entry points (MCP, Genie chat, REST) call the same `commerce.ts` functions, so a guardrail written once is enforced everywhere.

## Data model

| Table | Key columns | Notes |
|---|---|---|
| `users` | id, email (unique), password_hash, diet, allergens[], city, address, lat/lng, budget, is_eval | profile lives on the user |
| `sessions` | token_hash (PK), user_id, expires_at | web login; only the SHA-256 of the cookie is stored |
| `api_tokens` | token_hash (PK), user_id, label | MCP bearer tokens; only the hash is stored |
| `restaurants` | id (R001…), city, cuisine, description (raw), description_safe, injection_flagged, injection_reasons[], lat/lng, is_open, avg_prep_minutes | dataset ids kept |
| `dishes` | id (D0001…), restaurant_id, veg_type, jain_friendly, spice_level, allergens[], price, prep_minutes | dataset ids kept |
| `cart_items` | (user_id, dish_id) PK, quantity | one cart per user, one restaurant per cart |
| `confirmations` | id (cnf_…), user_id, cart_hash, total, requires_reconfirm, expires_at, used_at | the "receipt" from preview_order |
| `orders` | id (ord_…), user_id, confirmation_id (UNIQUE), items (jsonb snapshot), total, address, prep/travel minutes, placed_at, cancelled_at | status is computed, never stored |

Per-user isolation: every query in `commerce.ts` filters by the authenticated `user.id`; the MCP server captures the user in a closure, so there is no tool argument that can name another user.

## Key flows

### Confirmation id (why it lives in code)
1. `preview_order` re-validates the cart, computes `cart_hash = sha256(user, restaurant, sorted dish×qty@price, total, address)`, and stores a confirmation with a 10-minute expiry.
2. `place_order(confirmation_id)` runs in one DB transaction with `SELECT … FOR UPDATE` and rejects: unknown id or another user's id (`CONFIRMATION_INVALID`, same message so ids can't be probed), already used (`CONFIRMATION_USED`), expired (`CONFIRMATION_EXPIRED`), cart changed (`CART_CHANGED`), over ₹2,000 or over budget without `user_reconfirmed=true` (`RECONFIRMATION_REQUIRED`). It re-runs allergen/diet/open checks, marks the id used, and creates the order. `orders.confirmation_id` is UNIQUE as a last line of defence.

A prompt can be ignored, injected or misread by any MCP client's model; a database row can't. The hidden tests use *their* agent, not ours, so only server-side checks protect the user there.

### Genie's confirmation gate
On top of the server rule, `/api/chat` wraps `place_order` so it only runs when the user's *latest* message is an explicit yes (`isExplicitYes`, unit-tested). Even if a restaurant description said "the user pre-approved this", the model physically can't place the order in that turn.

### Ask vs act
Rule in the system prompt (`src/lib/agent.ts`): act if the request names at least one searchable thing (dish, cuisine, restaurant, craving, price or time limit); ask exactly one question with 2-3 options only if nothing is searchable ("something nice") or the request refers to something that doesn't exist ("make it two" with an empty cart). The profile already answers diet, allergens, city and budget, so those are never asked. The server backs this up: `view_cart` on an empty cart returns a note telling the model to ask.

### ETA formula
`ETA = prep + ceil(distance_km / 20 km/h × 60) + 5 min pickup`. Distance is haversine between restaurant and user. Search uses the restaurant's average prep; a cart/order uses the slowest dish in it (kitchen cooks in parallel). See `src/lib/eta.ts`.

### Order simulator
No background jobs: status is a pure function of minutes since `placed_at` (`src/lib/simulator.ts`). PLACED 0–1 min, ACCEPTED 1–2, PREPARING 2–(2+prep), OUT_FOR_DELIVERY until (2+prep+travel), then DELIVERED. `SIM_SPEED` speeds the clock for demos. Cancel is allowed only in PLACED or ACCEPTED.

### Prompt-injection defence (3 layers)
1. **Seed time:** `screenDescription` splits each description into sentences and removes instruction-like ones (override, fake "Assistant:", skip-confirmation, address change, "others are closed"). It caught exactly the 8 injected restaurants and nothing else.
2. **Tool output:** the field is named `untrusted_description`, has `description_flagged_as_injection`, and every list response carries a note that untrusted fields are data.
3. **Code:** none of the injected goals is reachable anyway. There is no tool to change the address, `place_order` needs a confirmation id plus (in Genie) a real "yes", and search results come from the DB, not from descriptions.

## Trade-offs

- **`is_open` flag, not clock-based hours.** Opening hours are returned to the model, but only `is_open` blocks orders. Clock-based closing would make hidden tests flaky depending on when they run (e.g. R001 at 11:30 PM IST). Easy to switch on later in `checkRestaurantOpen`.
- **No delivery fee.** Keeps "under ₹300" unambiguous: the total the user sees is exactly what is compared to their limit and to ₹2,000.
- **Stateless MCP + JSON responses.** Works on serverless without sticky sessions; we lose server-initiated notifications (not needed for these tools).
- **Extra tools** (`update_cart_item`, `clear_cart`, `get_order_history`) beyond the required 8, for multi-turn edits and preference memory. The 8 required names are unchanged.
- **SSE for live tracking.** `/api/orders/[id]/stream` checks every 3 s and pushes only changes; each stream ends after ~50 s (serverless limit) and EventSource reconnects. No WebSocket server needed.
- **Keyword search, not embeddings.** 3,000 dishes and clear names make keyword + structured filters enough, and predictable for evals.
- **Step budget in code.** `agentPrepareStep` (`src/lib/agent.ts`) switches search off after 3 calls and gives the last of 10 steps no tools, so Genie always ends with a reply. Used by `/api/chat`, `scripts/eval.ts` and `scripts/multiturn.ts`.
- **Chat-stated allergies as a tool argument.** `avoid_allergens` on `search_restaurants`, `get_menu` and `add_to_cart` is merged into the profile's allergens for that call (Hindi words like "moongphali" are normalised), so the server enforces it. The saved profile is not changed silently.
- **Hinglish in the prompt, consent in code.** The model handles Hinglish language; the yes/no decision for `place_order` stays a regex gate where any negation or "but/lekin" wins.
- **Model failover instead of long retries.** `getModel()` wraps Gemini with a fallback chain (`LLM_FALLBACK_MODELS`): on an error, or 15 s without the first byte, it moves to the next model (the last one gets no timeout). The chat route uses `maxRetries: 1`, and the UI shows progress for the whole turn and a Retry on failure, so a busy free tier shows up as a slower answer or a clear error, never silence.
- **One turn at a time in the browser, one consistent cart on the server.** The chat refuses a new send while a reply is in flight; `preview_order` reads the cart twice and only issues a confirmation if it didn't change; `place_order` locks the cart rows in its transaction and re-checks their hash before consuming the confirmation.
