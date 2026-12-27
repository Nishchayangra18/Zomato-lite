import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

const HOURS = 8;

function password(): string | null {
  const value = process.env.ADMIN_PASSWORD;
  return value && value.length >= 12 ? value : null;
}
const sign = (key: string, value: string) => createHmac("sha256", key).update(value).digest("hex");
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const moderationEnabled = () => password() !== null;

export async function signIn(attempt: string): Promise<boolean> {
  const secret = password();
  // Comparing digests keeps the timing the same for any attempt.
  if (!secret || !same(sign("compare", attempt), sign("compare", secret))) {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return false;
  }
  const expires = String(Date.now() + HOURS * 3_600_000);
  (await cookies()).set("moderator", `${expires}.${sign(secret, expires)}`, {
    httpOnly: true,
    sameSite: "strict",
    secure: Boolean(process.env.VERCEL),
    path: "/moderation",
    maxAge: HOURS * 3600,
  });
  return true;
}

export async function isModerator(): Promise<boolean> {
  const secret = password();
  const [expires = "", signature = ""] = ((await cookies()).get("moderator")?.value ?? "").split(".");
  return Boolean(secret) && same(signature, sign(secret!, expires)) && Number(expires) > Date.now();
}
