"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isModerator, signIn } from "@/lib/admin";
import { moderate, parseId } from "@/lib/reviews";

export async function login(form: FormData) {
  redirect((await signIn(String(form.get("password") ?? ""))) ? "/moderation" : "/moderation?error=1");
}

export async function decide(form: FormData) {
  if (!(await isModerator())) redirect("/moderation");
  const id = parseId(form.get("id"));
  const status = form.get("status");
  if (id && (status === "published" || status === "flagged" || status === "removed")) await moderate(id, status);
  revalidatePath("/moderation");
}
