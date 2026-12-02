import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Service-role клиент — только для серверного кода, который должен обходить
 * RLS (например, admin.generateLink для собственной отправки писем).
 * Никогда не импортировать из клиентских компонентов.
 */
export function createSupabaseAdminClient() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
