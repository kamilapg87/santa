"use server";

import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { sendMail } from "@/lib/mailer";
import { isCorporateEmail, normalizeEmail } from "@/lib/corporate-email";

async function getBaseUrl() {
  const requestHeaders = await headers();
  const host = requestHeaders.get("host");
  const proto =
    requestHeaders.get("x-forwarded-proto") ??
    (host?.startsWith("localhost") || host?.startsWith("127.0.0.1") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function sendMagicLink(email: string): Promise<{ ok: true } | { ok: false; message: string }> {
  if (typeof email !== "string" || !email.includes("@")) {
    return { ok: false, message: "Введите почту" };
  }
  email = normalizeEmail(email);
  const admin = createSupabaseAdminClient();

  // Новые аккаунты — только с корпоративной почты. Уже зарегистрированные
  // (например, админ с личной почтой) входят как раньше.
  if (!isCorporateEmail(email)) {
    const { data: existing } = await admin.from("profiles").select("id").eq("email", email).maybeSingle();
    if (!existing) {
      return {
        ok: false,
        message: "Регистрация только с корпоративной почты @uzum.com или @kapitalbank.uz (без «+» в адресе)",
      };
    }
  }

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

  // Для только что созданного пользователя (первая ссылка на новую почту)
  // GoTrue фактически выпускает токен с verification_type "signup", а не
  // "magiclink" — несмотря на то что мы запросили type: "magiclink". Поэтому
  // берём реальный тип из ответа, а не используем хардкод.
  const confirmUrl = `${baseUrl}/auth/confirm?token_hash=${data.properties.hashed_token}&type=${data.properties.verification_type}&next=/profile`;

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

/**
 * Вход по паролю — доступен всем, кто задал себе пароль в профиле
 * (см. app/profile/password-actions.ts), а не только админам. Остальные
 * по-прежнему входят по ссылке на почту. Сессия записывается в cookie тем же
 * серверным клиентом, что и при magic link. Лимит попыток входа держит сам
 * Supabase Auth (rate_limit.sign_in_sign_ups).
 */
export async function signInWithPassword(
  email: string,
  password: string
): Promise<{ ok: true; redirectTo: string } | { ok: false; message: string }> {
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return { ok: false, message: "Введите почту и пароль" };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim().toLowerCase(),
    password,
  });
  if (error || !data.user) {
    // Одинаковый ответ на «нет такого пользователя» и «неверный пароль».
    return { ok: false, message: "Неверная почта или пароль" };
  }

  const { data: profile } = await supabase.from("profiles").select("role").eq("id", data.user.id).single();
  return { ok: true, redirectTo: profile?.role === "admin" ? "/admin" : "/profile" };
}
