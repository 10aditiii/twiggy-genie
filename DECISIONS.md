# Decision log

Format: **Decision**, alternatives, why.

1. **One Next.js app for API + MCP + UI.** Alt: separate Express API, MCP server and React app. Why: one deploy, one URL, one codebase to explain.
2. **Keep dataset ids (R001, D0001) as primary keys.** Alt: serial ids or UUIDs. Why: hidden tests call `get_menu("R001")` and `add_to_cart("D0001")`.
3. **One service layer (`commerce.ts`) behind MCP, REST and Genie.** Alt: logic inside each route. Why: a guardrail written once is enforced on every path.
4. **One tool registry (`tools.ts`) with Zod schemas** used by both MCP and the AI SDK agent. Alt: define tools twice. Why: the agent and external clients can never drift apart.
5. **Constraint engine as pure functions.** Alt: checks inside SQL or inside routes. Why: unit-testable without a DB, easy to explain, reused by the eval script to grade outcomes against the raw dataset.
6. **Confirmation id = DB row tied to user + cart hash, single use, 10 min expiry, row-locked transaction.** Alt: "ask the model to confirm" in the prompt; a signed JWT. Why: prompts can be injected; a JWT can't be marked "used" without a DB anyway.
7. **Same error for "not your id" and "no such id".** Why: don't leak that someone else's confirmation exists.
8. **₹2,000 and over-budget never block, they require `user_reconfirmed=true`.** Alt: hard refuse. Why: the intent ("10 biryanis for the office") expects asking again, not refusing.
9. **Genie confirmation gate in code (`isExplicitYes`).** Alt: rely on the system prompt. Why: an injected description claiming "pre-approved" can't place an order in the same turn.
10. **Injection screening at seed time, stored as `description_safe` + flag.** Alt: filter at request time; send raw text with a warning. Why: done once, auditable (raw kept), and the model never even sees the injected sentence.
11. **`postgres` driver instead of `@neondatabase/serverless`.** Why: same code on Neon and a local Postgres for tests; Neon's pooled URL with `prepare: false` works on Vercel's Node runtime.
12. **bcryptjs (pure JS) instead of bcrypt (native).** Why: no native build step on Vercel.
13. **Sessions and API tokens stored as SHA-256 hashes.** Why: a DB leak doesn't hand out working logins.
14. **Status computed from elapsed time.** Alt: cron job or queue. Why: free tier, serverless, deterministic, unit-testable.
15. **`is_open` decides orders; hours are informational.** Why: avoids time-of-day flakiness in hidden tests (see ARCHITECTURE trade-offs).
16. **No delivery fee.** Why: "under ₹X" means exactly the cart total.
17. **Gemini `gemini-3.5-flash-lite` with a fallback chain, via `LLM_MODEL` / `LLM_FALLBACK_MODELS`.** Alt: `gemini-3.6-flash` (first choice, but about 15 s per call and overloaded on the free tier); Groq. Why: fast, free, decent tool calling; a fallback keeps the live demo up when one model hits quota. Groq is one env change away (`src/lib/llm.ts`).
18. **Migrate + seed during the Vercel build (`vercel-build`).** Why: no manual DB steps; the seed is idempotent.
19. **Library versions (checked 21 Dec 2026):** next 16.5.3, react 19.3.1, drizzle-orm 0.45.4, drizzle-kit 0.31.11, @modelcontextprotocol/sdk 1.32.3, ai 7.x, @ai-sdk/google 4.x, zod 4.6.7, bcryptjs 3.0.3, vitest 5.1.2.
20. **Feasibility oracle in the eval grader.** Alt: grade every intent as "must order". Why: 16 of 45 cases ask for food that doesn't exist in that city; rewarding an invented order would reward the wrong behaviour.
21. **Grade against the raw dataset, not the server's answers.** Why: if the server had a bug that let an allergen through, a grader trusting the server would miss it.
22. **Step budget enforced in code (`agentPrepareStep`).** Alt: only a prompt rule. Why: in run 3 the model searched 9 times and returned an empty reply. After 3 searches, search is switched off; the last step gets no tools, so Genie always answers.
23. **Chat-stated allergies via an `avoid_allergens` tool argument.** Alt: let chat edit the profile; trust the prompt. Why: the server still enforces it on search, menu and add, without silently changing the saved profile. Genie suggests adding it to the profile.
24. **Hindi allergen words mapped in `normalizeAllergen`.** Why: "moongphali" must block peanut dishes in code, not only in the model's understanding.
25. **Hinglish yes/no in the confirmation gate, with negation winning.** Why: "haan kar do" is a yes, but "haan lekin do kar do" (yes but make it two) is an edit, not consent.
26. **Opening hours still informational (`within_listed_hours_now`), checked again on 25 Dec.** Why: the dataset README only says `is_open: false` must not take orders, and its tests use R001/D0001, which would fail at night if hours were enforced.
27. **Per-tool MCP output schemas, as loose objects.** Alt: one generic envelope (before); strict schemas for every nested field. Why: clients get typed key fields (confirmation_id, status enum, safe_for_user), while extra fields like notes don't break validation.
28. **SSE, not WebSocket, for live tracking.** Why: one-way server-to-browser updates only; works on Vercel functions with no extra server. Streams end after ~50 s and EventSource reconnects.
