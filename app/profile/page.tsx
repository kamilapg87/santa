import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import ProfileForm from "./profile-form";

export default async function ProfilePage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const { data: eventState } = await supabase
    .from("event_state")
    .select("draw_status")
    .single();

  const locked = eventState?.draw_status !== "not_run";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-heading text-3xl text-snow-100">Анкета участника</h1>
      <p className="mt-2 text-sm text-snow-200/75">
        Эти данные увидит только ваш тайный Санта — после жеребьёвки.
      </p>

      {locked ? (
        <div className="mt-6 rounded-2xl border border-gold-500/30 bg-night-900/60 p-6">
          <p className="text-gold-300">Жеребьёвка уже прошла — анкету больше нельзя изменить.</p>
          <dl className="mt-4 space-y-2 text-sm text-snow-200/80">
            <div><dt className="inline font-semibold">Имя: </dt><dd className="inline">{profile.first_name} {profile.last_name}</dd></div>
            <div><dt className="inline font-semibold">Отдел: </dt><dd className="inline">{profile.department}</dd></div>
            <div><dt className="inline font-semibold">Пожелания: </dt><dd className="inline">{profile.wishes || "—"}</dd></div>
            <div><dt className="inline font-semibold">Не дарить: </dt><dd className="inline">{profile.dont_gift || "—"}</dd></div>
            <div><dt className="inline font-semibold">Послание Санте: </dt><dd className="inline">{profile.message_to_santa || "—"}</dd></div>
          </dl>
        </div>
      ) : (
        <div className="mt-6 rounded-2xl border border-white/10 bg-night-900/50 p-6">
          <ProfileForm profile={profile} />
        </div>
      )}
    </div>
  );
}
