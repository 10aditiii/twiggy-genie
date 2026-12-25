// Creates a personal MCP bearer token for the logged-in user (shown once).
import { createApiToken, userFromSession } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";

export async function POST() {
  const u = await userFromSession();
  if (!u) return unauthorized();
  return json({ token: await createApiToken(u.id, "personal") });
}
