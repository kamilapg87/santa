import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { GiftStatus } from "@/lib/supabase/types";
import GiftStatusPicker from "./gift-status-picker";
import GifteeReveal from "./giftee-reveal";
import ProfileForm from "./profile-form";
import PasswordForm from "./password-form";

export default async function ProfilePage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();
  const [{ data: eventState }, { data: assignment }, { data: hasPassword }] = await Promise.all([
    supabase.from("event_state").select("draw_status").single(),
    supabase
      .from("assignments")
      .select(
        "status, giftee:profiles!assignments_giftee_id_fkey(first_name, last_name, department, wishes, dont_gift, message_to_santa)",
      )
      .eq("santa_id", profile.id)
      .maybeSingle(),
    supabase.rpc("current_user_has_password"),
  ]);

  // Анкета закрывается, только когда человек попал в игру: её уже видит Санта.
  // Кто зарегистрировался после жеребьёвки (лист ожидания), может её заполнять.
  const { data: gameRows } = await supabase.rpc("get_my_game");
  const game = gameRows?.[0] as { is_santa: boolean; has_santa: boolean } | undefined;
  const locked = Boolean(game?.is_santa || game?.has_santa);
  const waiting = !locked && eventState?.draw_status === "run";
  const giftee = assignment
    ? Array.isArray(assignment.giftee)
      ? assignment.giftee[0]
      : assignment.giftee
    : null;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-heading text-3xl text-snow-100">Профиль</h1>

      <section id="password" className="mt-6 scroll-mt-24 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-xl text-gold-300">Пароль для входа</h2>
        <p className="mt-1 text-sm text-snow-200/75">
          По умолчанию вход — по ссылке на почту. Если хотите входить быстрее, задайте пароль.
        </p>
        <div className="mt-4">
          <PasswordForm hasPassword={Boolean(hasPassword)} />
        </div>
      </section>

      {profile.role === "admin" ? (
        <section className="mt-6 rounded-2xl border border-white/10 bg-night-900/50 p-6">
          <h2 className="font-heading text-xl text-gold-300">
            Вы администратор 👑
          </h2>
          <p className="mt-2 text-sm text-snow-200/75">
            Админ не участвует в обмене подарками. Анкеты, пары, подсказки и
            догадки всех участников — в{" "}
            <a
              href="/admin"
              className="text-gold-300 underline underline-offset-2"
            >
              админ-панели
            </a>
            .
          </p>
        </section>
      ) : (
        <section
          id="giftee"
          className="mt-6 scroll-mt-24 rounded-2xl border border-white/10 bg-night-900/50 p-6"
        >
          <h2 className="font-heading text-xl text-gold-300">Мой подопечный</h2>
          {!assignment ? (
            <p className="mt-3 text-sm text-snow-200/75">
              {!profile.is_participant
                ? "Сейчас вы не участвуете в обмене подарками. Если это ошибка — напишите админу."
                : waiting
                ? "Жеребьёвка уже прошла, вы в листе ожидания. Заполните анкету ниже — админ добавит вас в игру, и здесь появится ваш подопечный."
                : "Жеребьёвка пока не проведена — загляните чуть позже, эльфы уже готовят список 🎄"}
            </p>
          ) : (
            <>
              <div className="mt-4">
                <GifteeReveal>
                  <div className="rounded-xl bg-night-950/40 p-4">
                    <p className="font-heading text-2xl text-gold-300">
                      {giftee?.first_name} {giftee?.last_name}
                    </p>
                    <p className="text-sm text-snow-200/60">
                      {giftee?.department}
                    </p>
                    <dl className="mt-4 space-y-3 text-sm">
                      <div>
                        <dt className="font-semibold text-snow-200/90">
                          Пожелания к подарку
                        </dt>
                        <dd className="text-snow-200/75">
                          {giftee?.wishes || "Не указаны — удивите!"}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-snow-200/90">
                          Что точно не дарить
                        </dt>
                        <dd className="text-snow-200/75">
                          {giftee?.dont_gift || "Без особых ограничений"}
                        </dd>
                      </div>
                      <div>
                        <dt className="font-semibold text-snow-200/90">
                          Послание тайному Санте
                        </dt>
                        <dd className="italic text-snow-200/75">
                          «{giftee?.message_to_santa || "…"}»
                        </dd>
                      </div>
                    </dl>
                  </div>
                </GifteeReveal>
              </div>

              <div className="mt-6">
                <h3 className="font-heading text-lg text-gold-300">
                  Статус подготовки подарка
                </h3>
                <p className="mt-1 text-xs text-snow-200/50">
                  Видите только вы и админ. Остальным — лишь общие цифры в статистике, без имён.
                </p>
                <div className="mt-3">
                  <GiftStatusPicker current={assignment.status as GiftStatus} />
                </div>
                <p className="mt-4 text-xs text-snow-200/40">
                  Бюджет подарка — 250 000 сум 🎁
                </p>
              </div>
            </>
          )}
        </section>
      )}

      <section className="mt-8">
        <h2 className="font-heading text-xl text-snow-100">Анкета участника</h2>
        <p className="mt-1 text-sm text-snow-200/75">
          Анкету видит только ваш тайный Санта (и админ — чтобы вовремя заметить ошибку).
        </p>

        {locked ? (
          <div className="mt-4 rounded-2xl border border-gold-500/30 bg-night-900/60 p-6">
            <p className="text-gold-300">
              Вы уже в игре — анкету видит ваш Санта, поэтому изменить её нельзя. Если нужно что-то поправить, напишите админу.
            </p>
            <dl className="mt-4 space-y-2 text-sm text-snow-200/80">
              <div>
                <dt className="inline font-semibold">Имя: </dt>
                <dd className="inline">
                  {profile.first_name} {profile.last_name}
                </dd>
              </div>
              <div>
                <dt className="inline font-semibold">Отдел: </dt>
                <dd className="inline">{profile.department}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Пожелания: </dt>
                <dd className="inline">{profile.wishes || "—"}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Не дарить: </dt>
                <dd className="inline">{profile.dont_gift || "—"}</dd>
              </div>
              <div>
                <dt className="inline font-semibold">Послание Санте: </dt>
                <dd className="inline">{profile.message_to_santa || "—"}</dd>
              </div>
            </dl>
          </div>
        ) : (
          <div className="mt-4 rounded-2xl border border-white/10 bg-night-900/50 p-6">
            <ProfileForm profile={profile} />
          </div>
        )}
      </section>
    </div>
  );
}
