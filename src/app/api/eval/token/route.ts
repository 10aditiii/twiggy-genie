// REQUIRED CONTRACT: POST /api/eval/token
// Body: {"diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500}
// Creates a fresh user with that profile and returns {"token": "..."} for use as the MCP bearer token.
import { EvalProfile } from "@/lib/schemas";
import { createApiToken, randomId } from "@/lib/auth";
import { createUser, UserInputError } from "@/lib/users";
import { error, json, parseBody } from "@/lib/http";


export async function POST(req: Request) {
  const p = await parseBody(req, EvalProfile);
  if ("response" in p) return p.response;
  try {
    const user = await createUser({ ...p.data, email: `${randomId("eval", 8)}@eval.twiggy.local`, isEval: true });
    const token = await createApiToken(user.id, "eval");
    return json({ token });
  } catch (e) {
    if (e instanceof UserInputError) return error("INVALID_INPUT", e.message);
    throw e;
  }
}
