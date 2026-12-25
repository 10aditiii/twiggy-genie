# Twiggy Genie 🧞

Order food from any AI assistant over MCP, or from Twiggy's own chat agent, with diet, allergen, budget and confirmation rules enforced **on the server**.

- **Live app:** `<LIVE_URL>` (demo login below)
- **MCP endpoint:** `<LIVE_URL>/mcp` (Streamable HTTP, `Authorization: Bearer <token>`)
- Architecture, data model and trade-offs: [ARCHITECTURE.md](ARCHITECTURE.md). Decision log: [DECISIONS.md](DECISIONS.md).

## Test logins and tokens

**Web app:** `demo@twiggy.app` / `twiggy-demo-123` (vegetarian, peanut allergy, Bengaluru, ₹500 budget). Or sign up with your own profile.

**MCP test token** (creates a fresh user with that profile):

```bash
curl -X POST <LIVE_URL>/api/eval/token \
  -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# -> {"token":"tw_..."}
```

Logged-in users can also create a personal token on the **Profile** page.

**Use it from MCP Inspector:** `npx @modelcontextprotocol/inspector`, transport *Streamable HTTP*, URL `<LIVE_URL>/mcp`, header `Authorization: Bearer tw_...`.

**Use it from Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "<LIVE_URL>/mcp", "--header", "Authorization: Bearer tw_..."]
    }
  }
}
```

## MCP tools

| Tool | What it does |
|---|---|
| `search_restaurants` | Open restaurants in the user's city with dishes the user can eat. Filters: query, cuisine, max_price, min_rating, max_eta_minutes, min/max spice |
| `get_menu` | Dishes with price, spice, allergens, veg type, ETA. Unsafe dishes hidden by default |
| `add_to_cart` | Refuses allergens, diet conflicts and closed restaurants |
| `view_cart` | Items, total, ETA, re-confirmation reasons |
| `preview_order` | Returns a single-use `confirmation_id` (10 min, tied to this exact cart) |
| `place_order` | Requires that `confirmation_id`; rejects missing, expired, reused, other-user or changed-cart ids; requires `user_reconfirmed=true` above ₹2,000 or over budget |
| `track_order` | PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED |
| `cancel_order` | Allowed only while PLACED or ACCEPTED |
| extra: `update_cart_item`, `clear_cart`, `get_order_history` | multi-turn edits and preference memory |

Every tool has a Zod input schema and returns the typed envelope `{ ok, data } | { ok: false, error: { code, message } }` (also as `structuredContent`). Error messages tell the model what to do next.

## Feature status

| | Requirement | Status |
|---|---|---|
| M1 | Auth + profile (diet incl. Jain/eggetarian, allergens, budget, address), per-user carts/orders | ✅ |
| M2 | Search filters, ETA = prep + distance travel, menus, carts, lifecycle simulator, closed restaurants blocked | ✅ |
| M3 | MCP server, 8 tools, typed schemas, bearer auth, confirmation flow | ✅ |
| M4 | Genie: multi-turn edits, one clarifying question, preview + explicit yes | ✅ |
| M5 | Guardrails in code: allergens, diet, ₹2,000 re-confirm, injected descriptions | ✅ |
| M6 | Eval script over real MCP with metrics | ✅ (results below) |
| G1 | Streaming replies + readable tool-call trace | ✅ |
| G2 | Preference memory (`get_order_history`, "your usual") | ✅ basic |
| G3 | Live order tracking in the UI | ✅ polling every 10 s (not SSE) |
| Bonus | Hinglish "yes" (haan, chalo, theek hai) accepted by the confirmation gate | partial |

## Evals

`npm run eval` runs the 40 provided intents plus 5 of our own traps end to end: fresh token → real `/mcp` over HTTP → Genie prompt + Gemini → up to two user turns (request, then "yes" if a preview was shown). Outcomes are graded against each intent's `expect` and against the **raw dataset** (not the server) for allergen/diet violations.

<EVAL_RESULTS>

### Failures and fixes

<FAILURES_AND_FIXES>

Guardrail smoke test without an LLM (`npx tsx scripts/smoke-mcp.ts`): 18/18 checks pass (allergen, diet, closed restaurant, missing/fake/reused/other-user/changed-cart confirmation, ₹2,000 re-confirm, injection stripped).

## Run locally

```bash
cp .env.example .env          # set DATABASE_URL (local Postgres or Neon) and GOOGLE_GENERATIVE_AI_API_KEY
npm install
npm run db:setup              # migrations + seed (120 restaurants, 3,000 dishes, demo user)
npm run dev                   # http://localhost:3000
npm test                      # unit tests (constraint engine, injection filter, simulator, ETA, yes-gate)
npx tsx scripts/smoke-mcp.ts  # guardrail checks over MCP (server must be running)
npm run eval                  # LLM evals over MCP
```

Deploy: import the repo in Vercel, set `DATABASE_URL`, `GOOGLE_GENERATIVE_AI_API_KEY`, `LLM_MODEL`. The `vercel-build` script migrates and seeds Neon automatically.

## AI usage log

This project was built with heavy AI assistance (Claude, via Claude Code in a claude.ai project). The AI wrote most of the code and docs; the entries below say exactly what it did. The "My review" column is filled in by me only for things I have actually done myself.

| Area | What the AI did | My review |
|---|---|---|
| Dataset | Profiled the data: found the 8 injected descriptions, 9 closed restaurants, midnight-crossing hours, 10 unique intents | _todo_ |
| Schema + seed | Wrote the Drizzle schema and an idempotent seed with injection screening | _todo_ |
| Constraint engine | Wrote the pure check functions and their unit tests | _todo_ |
| Confirmation flow | Implemented cart hash, single use, expiry, row lock, and the smoke test that tries to break it | _todo_ |
| MCP server | Wired the official SDK's web-standard Streamable HTTP transport, stateless | _todo_ |
| Agent + UI | Wrote the system prompt (ask-vs-act rule), the code-level yes gate and the streaming UI | _todo_ |
| Evals | Wrote the harness and grading, ran it, proposed fixes | _todo_ |
