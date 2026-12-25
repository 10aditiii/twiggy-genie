// Auth: passwords, web sessions, and MCP bearer tokens.
// Rule: a raw secret (session cookie, API token) is only ever shown once.
// The database stores a SHA-256 hash, so a leaked DB can't be used to log in.
import bcrypt from "bcryptjs";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db, schema } from "@/db";
import type { User } from "@/db/schema";

export const SESSION_COOKIE = "twiggy_session";
const SESSION_DAYS = 7;

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const randomId = (prefix: string, bytes = 12) => `${prefix}_${randomBytes(bytes).toString("base64url")}`;

export const hashPassword = (pw: string) => bcrypt.hash(pw, 10); // cost 10 ≈ 50-100 ms
export const verifyPassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);

// ---- Web sessions (cookie) ----
export async function createSession(userId: string): Promise<string> {
  const raw = randomBytes(32).toString("base64url");
  await db.insert(schema.sessions).values({
    tokenHash: sha256(raw),
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
  });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, raw, {
    httpOnly: true, // JavaScript in the page can't read it (protects against XSS stealing it)
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax", // not sent on cross-site POSTs (basic CSRF protection)
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
  return raw;
}

export async function destroySession() {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (raw) await db.delete(schema.sessions).where(eq(schema.sessions.tokenHash, sha256(raw)));
  jar.delete(SESSION_COOKIE);
}

export async function userFromSession(): Promise<User | null> {
  const jar = await cookies();
  const raw = jar.get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.tokenHash, sha256(raw)), gt(schema.sessions.expiresAt, new Date())))
    .limit(1);
  return rows[0]?.user ?? null;
}

// ---- MCP bearer tokens ----
export async function createApiToken(userId: string, label = "mcp"): Promise<string> {
  const raw = `tw_${randomBytes(24).toString("base64url")}`;
  await db.insert(schema.apiTokens).values({ tokenHash: sha256(raw), userId, label });
  return raw;
}

export async function userFromBearer(header: string | null): Promise<User | null> {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  if (!m) return null;
  const rows = await db
    .select({ user: schema.users })
    .from(schema.apiTokens)
    .innerJoin(schema.users, eq(schema.users.id, schema.apiTokens.userId))
    .where(eq(schema.apiTokens.tokenHash, sha256(m[1])))
    .limit(1);
  return rows[0]?.user ?? null;
}

/** For REST routes: accept either a bearer token or the web session cookie. */
export async function requireUser(req: Request): Promise<User | null> {
  return (await userFromBearer(req.headers.get("authorization"))) ?? (await userFromSession());
}
