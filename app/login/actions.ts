"use server";

import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { sendMail } from "@/lib/mailer";

async function getBaseUrl() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const proto =
    requestHeaders.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function sendMagicLink(email: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const admin = createSupabaseAdminClient();
  const baseUrl = await getBaseUrl();

  // generateLink НИЧЕГО не отправляет сам — только создаёт токен. Письмо
  // уходит нашим собственным SMTP-кодом (lib/mailer.ts), без участия
  // встроенной почты Supabase/GoTrue.
  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email,
    options: { redirectTo: `${baseUrl}/auth/confirm` },
  });

  if (error || !data?.properties?.hashed_token) {
    console.error("[auth] generateLink failed:", error);
    return { ok: false, message: error?.message ?? "Не удалось создать ссылку для входа" };
  }

  const confirmUrl = `${baseUrl}/auth/confirm?token_hash=${data.properties.hashed_token}&type=magiclink&next=/profile`;

  try {
    await sendMail({
      to: email,
      subject: "Вход в Тайный офис Санты 🎄",
      html: `
        <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto;">
          <h1 style="color:#9c1238;">Тайный офис Санты</h1>
          <p>Нажмите на кнопку ниже, чтобы войти — ссылка одноразовая и скоро истечёт.</p>
          <p style="margin: 24px 0;">
            <a href="${confirmUrl}" style="background:#c21f45;color:#fff;padding:12px 24px;border-radius:999px;text-decoration:none;font-weight:bold;">
              Войти
            </a>
          </p>
          <p style="color:#888;font-size:12px;">Если вы не запрашивали вход — просто игнорируйте это письмо.</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("[mail] sendMail failed:", err);
    return { ok: false, message: "Не удалось отправить письмо — проверьте SMTP-настройки" };
  }

  return { ok: true };
}
