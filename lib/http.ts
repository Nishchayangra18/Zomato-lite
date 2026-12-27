import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

export function problem(status: number, code: string, message: string): Response {
  return Response.json({ code, message }, { status });
}

/** Reads a small JSON object. Null when it is too large, malformed or not JSON. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const body = await request.text();
  if (body.length > 20_000) return null;
  try {
    const value: unknown = JSON.parse(body);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** A random id kept in a cookie. Only its hash is stored, so a review cannot be traced to a device. */
export async function deviceHash(): Promise<string> {
  const jar = await cookies();
  let id = jar.get("device")?.value;
  if (!isUuid(id)) {
    id = randomUUID();
    jar.set("device", id, {
      httpOnly: true,
      sameSite: "lax",
      secure: Boolean(process.env.VERCEL),
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
    });
  }
  return createHash("sha256").update(id).digest("hex");
}
