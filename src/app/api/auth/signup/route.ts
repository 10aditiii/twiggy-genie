import { Signup } from "@/lib/schemas";
import { createSession } from "@/lib/auth";
import { createUser, UserInputError } from "@/lib/users";
import { error, json, parseBody } from "@/lib/http";


export async function POST(req: Request) {
  const p = await parseBody(req, Signup);
  if ("response" in p) return p.response;
  try {
    const user = await createUser(p.data);
    await createSession(user.id);
    return json({ id: user.id, email: user.email }, 201);
  } catch (e) {
    if (e instanceof UserInputError) return error("INVALID_INPUT", e.message);
    if (String((e as { cause?: { code?: string } })?.cause?.code ?? (e as { code?: string }).code) === "23505") return error("EMAIL_TAKEN", "An account with this email already exists.", 409);
    throw e;
  }
}
