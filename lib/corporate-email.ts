/** Корпоративные домены, с которых разрешена регистрация (дублирует public.is_corporate_email). */
export const CORPORATE_DOMAINS = ["uzum.com", "kapitalbank.uz"] as const;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** Только точный домен и без «+»-алиасов, чтобы нельзя было завести несколько аккаунтов. */
export function isCorporateEmail(email: string): boolean {
  const [local, domain, ...rest] = normalizeEmail(email).split("@");
  if (!local || !domain || rest.length) return false;
  return !local.includes("+") && (CORPORATE_DOMAINS as readonly string[]).includes(domain);
}
