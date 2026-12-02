import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** Supabase-клиент для Server Components / Route Handlers / Server Actions. Работает в контексте текущего запроса (сессия из cookie). */
export async function createSupabaseServerClient() {
  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Вызов из Server Component, где нельзя установить cookie —
            // сессия всё равно обновится в proxy.ts.
          }
        },
      },
    }
  );
}
