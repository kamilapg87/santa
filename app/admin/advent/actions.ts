"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { ADVENT_BUCKET, type SubmissionType } from "@/lib/advent";

export type AdminTaskInput = {
  day_number: number;
  title: string;
  content: string;
  submission_type: SubmissionType;
  image_path: string | null;
  is_active: boolean;
  /** С какого дня задание видно участникам (YYYY-MM-DD); пусто — накануне. */
  visible_from?: string | null;
};

/** Создание/редактирование задания. Права админа проверяет admin_upsert_advent_day() в БД. */
export async function saveAdventTaskAction(input: AdminTaskInput): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();

  const { data: previous } = await supabase
    .from("advent_days")
    .select("image_path")
    .eq("day_number", input.day_number)
    .maybeSingle();

  const { error } = await supabase.rpc("admin_upsert_advent_day", {
    p_day: input.day_number,
    p_title: input.title,
    p_content: input.content,
    p_submission_type: input.submission_type,
    p_image_path: input.image_path,
    p_is_active: input.is_active,
  });
  if (error) {
    if (error.code === "P0001") return { ok: false, error: error.message };
    console.error("[admin/advent]", error);
    return { ok: false, error: "Не удалось сохранить задание" };
  }

  const visibleFrom = input.visible_from && /^\d{4}-\d{2}-\d{2}$/.test(input.visible_from) ? input.visible_from : null;
  const { error: visibleError } = await supabase.rpc("admin_set_advent_visible_from", {
    p_day: input.day_number,
    p_date: visibleFrom,
  });
  if (visibleError) {
    if (visibleError.code === "P0001") return { ok: false, error: visibleError.message };
    console.error("[admin/advent] visible_from", visibleError);
    return { ok: false, error: "Задание сохранено, но не удалось сохранить дату открытия" };
  }

  const oldPath = (previous as { image_path: string | null } | null)?.image_path;
  if (oldPath && oldPath !== input.image_path) {
    await supabase.storage.from(ADVENT_BUCKET).remove([oldPath]);
  }

  revalidatePath("/admin/advent");
  revalidatePath("/advent", "layout");
  return { ok: true };
}
