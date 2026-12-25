import { eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { Login } from "@/lib/schemas";
import { createSession, verifyPassword } from "@/lib/auth";
import { error, json, parseBody } from "@/lib/http";


export async function POST(req: Request) {
  const p = await parseBody(req, Login);
  if ("response" in p) return p.response;
  const [user] = await db.select().from(schema.users).where(eq(schema.users.email, p.data.email.toLowerCase())).limit(1);
  // Same message for "no such email" and "wrong password", so attackers can't probe which emails exist.
  if (!user || !(await verifyPassword(p.data.password, user.passwordHash))) return error("BAD_CREDENTIALS", "Wrong email or password.", 401);
  await createSession(user.id);
  return json({ id: user.id, email: user.email });
}
