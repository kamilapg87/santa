"use server";

import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Вызывается только по реальному клику пользователя (submit формы), а не при
 * открытии письма сканером почты — поэтому именно здесь, а не на GET-странице,
 * происходит одноразовый обмен токена на сессию.
 */
export async function confirmMagicLink(formData: FormData): Promise<void> {
  const tokenHash = formData.get("token_hash");
  const type = formData.get("type");
  const next = formData.get("next");

  if (typeof tokenHash !== "string" || typeof type !== "string") {
    redirect("/login?error=link");
  }

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.verifyOtp({
    type: type as EmailOtpType,
    token_hash: tokenHash,
  });

  if (error) {
    console.error("[auth] verifyOtp failed:", error);
    redirect("/login?error=link");
  }

  redirect(typeof next === "string" && next ? next : "/profile");
}
