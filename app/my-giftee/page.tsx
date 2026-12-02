import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import GiftStatusPicker from "./gift-status-picker";
import type { GiftStatus } from "@/lib/supabase/types";

export default async function MyGifteePage() {
  const profile = await requireProfile();
  const supabase = await createSupabaseServerClient();

  const { data: assignment } = await supabase
    .from("assignments")
    .select(
      "status, giftee:profiles!assignments_giftee_id_fkey(first_name, last_name, department, wishes, dont_gift, message_to_santa)"
    )
    .eq("santa_id", profile.id)
    .maybeSingle();

  if (!assignment) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-heading text-3xl text-snow-100">Мой подопечный</h1>
        <p className="mt-4 text-snow-200/75">
          Жеребьёвка пока не проведена — загляните чуть позже, эльфы уже готовят список 🎄
        </p>
      </div>
    );
  }

  const giftee = Array.isArray(assignment.giftee) ? assignment.giftee[0] : assignment.giftee;

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <h1 className="font-heading text-3xl text-snow-100">Мой подопечный</h1>

      <div className="mt-6 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h2 className="font-heading text-2xl text-gold-300">
          {giftee?.first_name} {giftee?.last_name}
        </h2>
        <p className="text-sm text-snow-200/60">{giftee?.department}</p>

        <dl className="mt-4 space-y-3 text-sm">
          <div>
            <dt className="font-semibold text-snow-200/90">Пожелания к подарку</dt>
            <dd className="text-snow-200/75">{giftee?.wishes || "Не указаны — удивите!"}</dd>
          </div>
          <div>
            <dt className="font-semibold text-snow-200/90">Что точно не дарить</dt>
            <dd className="text-snow-200/75">{giftee?.dont_gift || "Без особых ограничений"}</dd>
          </div>
          <div>
            <dt className="font-semibold text-snow-200/90">Послание тайному Санте</dt>
            <dd className="italic text-snow-200/75">«{giftee?.message_to_santa || "…"}»</dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 rounded-2xl border border-white/10 bg-night-900/50 p-6">
        <h3 className="font-heading text-lg text-gold-300">Статус подготовки подарка</h3>
        <p className="mt-1 text-xs text-snow-200/50">Это видно в Деревне — свет в окне подопечного меняется.</p>
        <div className="mt-3">
          <GiftStatusPicker current={assignment.status as GiftStatus} />
        </div>
      </div>

      <p className="mt-6 text-center text-xs text-snow-200/40">Бюджет подарка — 250 000 сум 🎁</p>
    </div>
  );
}
