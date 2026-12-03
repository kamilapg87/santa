import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getChatMessages } from "@/lib/advent-server";
import GeneralChat from "@/components/advent/general-chat";

export default async function AdventChatPage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const messages = await getChatMessages(supabase);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-heading text-3xl text-snow-100">Общий чат</h1>
        <p className="mt-1 text-sm text-snow-200/70">
          Один чат для всех участников на весь декабрь — не зависит от дня и заданий. Обсуждения конкретных заданий —
          во вкладке «Календарь».
        </p>
      </div>
      <GeneralChat messages={messages} viewerId={profile.id} isAdmin={profile.role === "admin"} tall />
    </div>
  );
}
