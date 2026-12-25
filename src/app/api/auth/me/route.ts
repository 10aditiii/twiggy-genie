import { userFromSession } from "@/lib/auth";
import { json, unauthorized } from "@/lib/http";


export async function GET() {
  const u = await userFromSession();
  if (!u) return unauthorized();
  const { passwordHash, ...safe } = u;
  void passwordHash;
  return json(safe);
}
