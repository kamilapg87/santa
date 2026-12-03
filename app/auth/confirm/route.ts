import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/**
 * Принимает token_hash, сгенерированный admin.generateLink() в
 * app/login/actions.ts, и обменивает его на сессию. В отличие от PKCE
 * (code + code_verifier из cookie), verifyOtp по token_hash не требует,
 * чтобы ссылку открывали в том же браузере, где её запрашивали — поэтому
 * этот путь, а не /auth/callback, используется для нашей собственной
 * отправки писем.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = searchParams.get("next") ?? "/profile";

  if (tokenHash && type) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      return NextResponse.redirect(`${origin}${next}`);
    }
    console.error("[auth] verifyOtp failed:", error);
  }

  return NextResponse.redirect(`${origin}/login?error=link`);
}
