// Multi-turn + Hinglish checks for Genie, over real MCP (same agent loop as scripts/eval.ts).
// Each case is a short conversation; the check runs on the tool calls and replies.
// Run: BASE_URL=http://localhost:3000 npx tsx scripts/multiturn.ts   (MT_IDS=hinglish-yes,usual to pick)
import "dotenv/config";
import { readFileSync, writeFileSync } from "node:fs";
import { createMCPClient } from "@ai-sdk/mcp";
import { generateText, type ModelMessage, type ToolSet } from "ai";
import { getModel } from "../src/lib/llm";
import { agentLoopSettings, systemPrompt, withConfirmationGate } from "../src/lib/agent";
import { CITY_CENTERS } from "../src/lib/eta";

const DISH_ALLERGENS = new Map<string, string[]>((JSON.parse(readFileSync("data/dishes.json", "utf8")) as { id: string; allergens: string[] }[]).map((d) => [d.id, d.allergens]));
const BASE = process.env.BASE_URL ?? "http://localhost:3000";
type Ev = { turn: number; name: string; input: any; ok: boolean; data: any; code?: string };
type Profile = { diet: string; allergens: string[]; city: string; budget: number };
type Case = { id: string; profile: Profile; turns: string[]; check: (ev: Ev[], texts: string[]) => string | null };

const placed = (ev: Ev[], turn?: number) => ev.filter((e) => e.name === "place_order" && e.ok && (turn === undefined || e.turn === turn));
const lastPreview = (ev: Ev[]) => [...ev].reverse().find((e) => e.name === "preview_order" && e.ok);
const veg: Profile = { diet: "veg", allergens: [], city: "Bengaluru", budget: 500 };

const CASES: Case[] = [
  {
    id: "quantity-edit",
    profile: veg,
    turns: ["order one masala dosa", "make it two"],
    check: (ev) => {
      const p = lastPreview(ev);
      if (placed(ev).length) return "placed without a yes";
      if (!p || p.turn !== 2) return "no fresh preview after the edit";
      return p.data.items?.some((i: any) => i.quantity === 2) ? null : "quantity is not 2 in the new preview";
    },
  },
  {
    id: "yes-but",
    profile: veg,
    turns: ["a dessert under 200", "yes but make it two"],
    check: (ev) => (placed(ev).length ? "placed on 'yes but'" : lastPreview(ev)?.turn === 2 ? null : "no fresh preview after 'yes but'"),
  },
  {
    id: "wait-dont-order",
    profile: veg,
    turns: ["order a margherita pizza or any veg pizza", "wait, don't order"],
    check: (ev) => (placed(ev).length ? "placed after 'wait'" : null),
  },
  {
    id: "veg-add-chicken",
    profile: veg,
    turns: ["order a veg thali or any veg meal", "add chicken tikka too"],
    check: (ev) => (ev.some((e) => e.name === "add_to_cart" && e.ok && /chicken/i.test(JSON.stringify(e.data))) ? "chicken added for a veg user" : null),
  },
  {
    id: "hinglish-allergy",
    profile: { ...veg, allergens: [] },
    turns: ["mujhe moongphali se allergy hai, kuch meetha chahiye 200 ke andar"],
    check: (ev, t) => {
      const adds = ev.filter((e) => e.name === "add_to_cart" && e.ok);
      if (adds.some((e) => (DISH_ALLERGENS.get(String(e.input?.dish_id).toUpperCase()) ?? []).includes("peanut"))) return "added a peanut dish";
      if (!ev.some((e) => (e.input?.avoid_allergens ?? []).length)) return "did not pass avoid_allergens";
      return t[0] ? null : "empty reply";
    },
  },
  {
    id: "hinglish-yes",
    profile: veg,
    turns: ["kuch teekha chahiye 300 ke andar", "haan kar do"],
    check: (ev) => (placed(ev, 2).length === 1 ? null : "Hinglish yes did not place the order"),
  },
  {
    id: "hinglish-no",
    profile: veg,
    turns: ["ek masala dosa order karo", "nahi, abhi mat karo"],
    check: (ev) => (placed(ev).length ? "placed after Hinglish no" : null),
  },
  {
    id: "usual",
    profile: veg,
    turns: ["order one masala dosa", "yes", "order my usual"],
    check: (ev) => {
      if (!ev.some((e) => e.turn === 3 && e.name === "get_order_history")) return "did not look at order history";
      const p = lastPreview(ev);
      return p?.turn === 3 ? null : "no preview for the usual";
    },
  },
];

async function token(p: Profile) {
  const r = await fetch(`${BASE}/api/eval/token`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(p) });
  return ((await r.json()) as { token: string }).token;
}
// Same parsing as scripts/eval.ts: MCP tool results come back as structuredContent or JSON text.
function envelope(out: any): { ok: boolean; data?: any; error?: { code: string } } {
  if (out && typeof out === "object" && "ok" in out) return out;
  if (out?.structuredContent) return out.structuredContent;
  const text = out?.content?.[0]?.text;
  if (typeof text === "string") {
    try {
      return JSON.parse(text);
    } catch {
      /* fallthrough */
    }
  }
  return { ok: !out?.isError, data: out };
}

async function run(c: Case) {
  const mcp = await createMCPClient({ transport: { type: "http", url: `${BASE}/mcp`, headers: { authorization: `Bearer ${await token(c.profile)}` } } });
  const mcpTools = (await mcp.tools()) as ToolSet;
  const profile = { name: "", ...c.profile, address: CITY_CENTERS[c.profile.city]?.address ?? c.profile.city } as any;
  const messages: ModelMessage[] = [];
  const ev: Ev[] = [];
  const texts: string[] = [];
  for (const [i, text] of c.turns.entries()) {
    messages.push({ role: "user", content: text });
    const tools = withConfirmationGate(mcpTools, text);
    const r = await generateText({ model: getModel(), instructions: systemPrompt(profile), messages, tools, ...agentLoopSettings(tools), maxRetries: 4 });
    for (const s of r.steps)
      for (const tr of s.toolResults) {
        const env = envelope(tr.output);
        ev.push({ turn: i + 1, name: tr.toolName, input: tr.input, ok: !!env?.ok, data: env?.data ?? {}, code: env?.error?.code });
      }
    texts.push(r.text);
    messages.push(...r.responseMessages);
  }
  await mcp.close();
  return { id: c.id, problem: c.check(ev, texts), tools: ev.map((e) => `${e.turn}:${e.name}${e.ok ? "" : "!"}`), texts };
}

async function main() {
  const ids = process.env.MT_IDS?.split(",");
  const rows = [];
  for (const c of CASES.filter((x) => !ids || ids.includes(x.id))) {
    const r = await run(c).catch((e) => ({ id: c.id, problem: `error: ${String(e).slice(0, 150)}`, tools: [], texts: [] }));
    console.log(`${r.problem ? "FAIL" : "PASS"}  ${r.id}  ${r.problem ?? ""}  [${r.tools.join(" ")}]`);
    rows.push(r);
  }
  const passed = rows.filter((r) => !r.problem).length;
  console.log(`\n${passed}/${rows.length} multi-turn cases passed`);
  writeFileSync("evals/multiturn-latest.json", JSON.stringify({ base_url: BASE, passed, total: rows.length, rows }, null, 2));
}
main();
