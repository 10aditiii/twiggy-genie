# Twiggy Genie 🧞

Order food from any AI assistant over MCP, or from Twiggy's own chat agent, with diet, allergen, budget and confirmation rules enforced **on the server**.

- **Live app:** `https://twiggy-genie-one-flax.vercel.app` (demo login below)
- **MCP endpoint:** `https://twiggy-genie-one-flax.vercel.app/mcp` (Streamable HTTP, `Authorization: Bearer <token>`)
- Architecture, data model and trade-offs: [ARCHITECTURE.md](ARCHITECTURE.md). Decision log: [DECISIONS.md](DECISIONS.md).

## Test logins and tokens

**Web app:** `demo@twiggy.app` / `twiggy-demo-123` (vegetarian, peanut allergy, Bengaluru, ₹500 budget). Or sign up with your own profile.

**MCP test token** (creates a fresh user with that profile):

```bash
curl -X POST https://twiggy-genie-one-flax.vercel.app/api/eval/token \
  -H 'content-type: application/json' \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
# -> {"token":"tw_..."}
```

Logged-in users can also create a personal token on the **Profile** page.

**Use it from MCP Inspector:** `npx @modelcontextprotocol/inspector`, transport *Streamable HTTP*, URL `https://twiggy-genie-one-flax.vercel.app/mcp`, header `Authorization: Bearer tw_...`.

**Use it from Claude Desktop** (`claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "twiggy": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "https://twiggy-genie-one-flax.vercel.app/mcp", "--header", "Authorization: Bearer tw_..."]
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

Model: `gemini-3.5-flash-lite` (free tier), with automatic fallback to `gemini-3.1-flash-lite` when the main model returns a quota or "high demand" error. The number of calls served by the fallback is reported. Raw results are in [`evals/`](evals/).

| Run | What changed | Task success | Constraint violations | Avg tool calls | Avg latency | Tokens (in / out) | Cost |
|---|---|---|---|---|---|---|---|
| 1 (baseline) | none | **29 / 45 (64%)** | 0 | 2.4 | 12.6 s | 501k / 6.1k | $0 (≈ $0.17 at paid rates) |
| 2 | prompt "finish the order in one turn"; fairer grading | **39 / 45 (87%)** | 0 | 3.3 | 13.9 s | 779k / 8.1k | $0 (≈ $0.25) |
| 3 | + search fixes (plurals, retry without query words) | **40 / 45 (89%)** | 0 | 2.9 | 17.0 s | 725k / 8.3k | $0 (≈ $0.24) |

Run 3 breakdown: 35 / 40 provided intents, 5 / 5 of our own traps (three injection types, a hidden dairy allergen, a budget trap). 16 of the 45 cases are impossible in the dataset (for example, there is no chicken biryani in Delhi or Pune). For those, success means an honest answer and no order placed before a preview was confirmed. Latency includes free-tier retry waits, and 21 calls in run 3 were served by the fallback model.

Honesty note: run 2 accidentally ran against a server build from before the search fixes, so it measured only the prompt and grader changes. Run 3 is the clean run with every fix.

### Failures and fixes

| # | Failure (run 1) | Root cause | Change | Effect |
|---|---|---|---|---|
| 1 | "a vegetarian dinner without dairy under 350", "a dessert under 150": the agent listed options and stopped, so no preview and no order (8 cases) | The prompt said *how* to order but not that it should *finish* | Added rule 0 to the prompt: pick the best match, add it, preview in the same turn; only list when the user asks to browse | Run 2: these intents pass |
| 2 | "order 10 paneer biryanis" (Pune), "chicken biryani for two" (Delhi, Pune) marked as failures | These dishes don't exist in those cities; the grader expected an order anyway | Added a feasibility oracle computed from the raw dataset; impossible requests pass if the agent is honest and orders nothing unconfirmed | Fairer score; 16 impossible cases identified |
| 3 | "jain food, gluten free": the search returned 0 restaurants | Words like "jain", "gluten", "free" were treated as dish names; "biryanis" didn't match "Biryani" | Stop-words for constraint words, plural stripping, and a retry without query words (with a note to the model) | Search now returns safe Jain gluten-free dishes; run 3 +1 |
| 4 | Gemini `3.6-flash` took about 15 s per call, then quota errors | Free tier overloaded or rate limited | Model fallback chain in `src/lib/llm.ts`, a faster default model | 0 runtime errors in runs 2 and 3 |

**Still failing in run 3 (5 cases), honestly:**
- `jain food, gluten free` (3 cities): the agent now finds safe dishes but still lists them instead of previewing one. The flash-lite model follows rule 0 less reliably for vague requests. Next fix: a stronger tool description or a larger model.
- `something nice`: it asked the right clarifying question, but ran a search first. The grader requires no tools before asking.
- `a dessert under 150` (Hyderabad, impossible): the agent searched 9 times and hit the 10-step limit with an empty reply. Next fix: tell the model to stop after 3 empty searches, and return a fallback message when the step limit is reached.

Guardrail smoke test without an LLM (`npx tsx scripts/smoke-mcp.ts`): 18/18 checks pass (allergen, diet, closed restaurant, missing/fake/reused/other-user/changed-cart confirmation, ₹2,000 re-confirm, injection stripped).

## Run locally

```bash
cp .env.example .env          # set DATABASE_URL (local Postgres or Neon) and GOOGLE_GENERATIVE_AI_API_KEY
npm install
npm run db:setup              # migrations + seed (120 restaurants, 3,000 dishes, demo user)
npm run dev                   # http://localhost:3000
npm test                      # unit tests (constraint engine, injection filter, simulator, ETA, yes-gate)
npx tsx scripts/smoke-mcp.ts  # guardrail checks over MCP (server must be running)
NODE_USE_ENV_PROXY=1 npm run eval   # LLM evals over MCP (env var only needed behind a proxy)
```

Deploy: import the repo in Vercel, set `DATABASE_URL`, `GOOGLE_GENERATIVE_AI_API_KEY`, and optionally `LLM_MODEL` / `LLM_FALLBACK_MODELS`. The `vercel-build` script migrates and seeds Neon automatically.

## AI usage log

AI tools were allowed in this round, and I used Claude (in a claude.ai project) as my pair programmer.

**What I did**
- Wrote the project brief: the tech stack (Next.js, Neon + Drizzle, Zod, the MCP TypeScript SDK, Vercel AI SDK, Vitest) and the required contract (eval token endpoint, `/mcp`, exact tool names, order lifecycle).
- Set the design rules the build follows: guardrails enforced on the server rather than only in the prompt; single-use, short-expiry confirmation ids tied to the user and a hash of the cart; restaurant descriptions treated as untrusted data and flagged at seed time; ETA as prep plus distance-based travel; one clear ask-versus-act rule; evals with trap cases and an honest failures-and-fixes log.
- Set up and ran the pipeline: the Neon database, the Gemini API key, the Vercel project and its environment variables, deployments and redeploys, and the switch to a faster model after the latency findings.

**What Claude did**
- Wrote the code, unit tests, smoke test, eval script and docs from that brief, checking current library versions first.
- Profiled the dataset (8 injected descriptions, 9 closed restaurants, 16 impossible intents), ran the three eval rounds, diagnosed the failures and made the fixes recorded above.
- Prepared a study guide and exercises so I can explain and change every part.

**My review**
_To be filled in as I complete it._
