// Small helpers so every REST route answers in the same shape.
import { z } from "zod";
import type { Result } from "./commerce";

export const json = (data: unknown, status = 200) => Response.json(data, { status });
export const error = (code: string, message: string, status = 400) => json({ error: { code, message } }, status);
export const fromResult = (r: Result<unknown>) => (r.ok ? json(r.data) : error(r.error.code, r.error.message, statusFor(r.error.code)));

function statusFor(code: string) {
  if (code.endsWith("NOT_FOUND")) return 404;
  if (code === "CONFIRMATION_INVALID" || code === "CONFIRMATION_USED" || code === "CONFIRMATION_EXPIRED" || code === "CART_CHANGED" || code === "RECONFIRMATION_REQUIRED") return 409;
  if (code === "INTERNAL_ERROR") return 500;
  return 422;
}

/** Parse a JSON body with a Zod schema; returns either data or a ready 400 response. */
export async function parseBody<T extends z.ZodType>(req: Request, schema: T): Promise<{ data: z.infer<T> } | { response: Response }> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return { response: error("INVALID_JSON", "Body must be valid JSON.") };
  }
  const p = schema.safeParse(body);
  if (!p.success) return { response: error("INVALID_INPUT", z.prettifyError(p.error)) };
  return { data: p.data };
}

export const unauthorized = () => error("UNAUTHORIZED", "Log in, or send Authorization: Bearer <token>.", 401);
