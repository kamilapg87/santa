"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Ошибки бизнес-правил из БД (P0001) показываем как есть, остальное — общим текстом. */
function fail(error: { code?: string; message: string }, fallback: string): ActionResult {
  if (error.code === "P0001") return { ok: false, error: error.message };
  if (error.code === "42501") return { ok: false, error: "Сейчас это действие недоступно" };
  console.error("[guess-santa]", error);
  return { ok: false, error: fallback };
}

function done(): ActionResult {
  revalidatePath("/guess-santa");
  revalidatePath("/admin");
  revalidatePath("/stats");
  return { ok: true };
}

export async function sendHint(text: string): Promise<ActionResult> {
  const trimmed = typeof text === "string" ? text.trim() : "";
  if (!trimmed) return { ok: false, error: "Подсказка не может быть пустой" };
  if (trimmed.length > 500) return { ok: false, error: "Слишком длинная подсказка (максимум 500 символов)" };

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { ok: false, error: "Не авторизован" };

  const { data: assignment } = await supabase
    .from("assignments")
    .select("giftee_id, draw_generation")
    .eq("santa_id", userData.user.id)
    .maybeSingle();
  if (!assignment) return { ok: false, error: "У вас пока нет подопечного" };

  const { error } = await supabase.from("hints").insert({
    santa_id: userData.user.id,
    giftee_id: assignment.giftee_id,
    draw_generation: assignment.draw_generation,
    text: trimmed,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Лимит подсказок (5) исчерпан" };
    return fail(error, "Не удалось отправить подсказку");
  }
  return done();
}

export async function submitGuess(guessedSantaId: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return { ok: false, error: "Не авторизован" };
  const { data: current } = await supabase.from("event_state").select("draw_generation").single();

  const { error } = await supabase.from("guesses").upsert(
    { giftee_id: userData.user.id, draw_generation: current?.draw_generation, guessed_santa_id: guessedSantaId },
    { onConflict: "giftee_id,draw_generation" }
  );
  if (error) {
    if (error.code === "42501") return { ok: false, error: "Догадку можно сделать после получения подарка" };
    return fail(error, "Не удалось сохранить догадку");
  }
  return done();
}

async function rpc(name: string, args: Record<string, unknown> = {}, fallback = "Не удалось выполнить действие") {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(name, args);
  return error ? fail(error, fallback) : done();
}

export async function confirmGiftReceived() {
  return rpc("confirm_gift_received");
}

export async function requestReveal() {
  return rpc("request_santa_reveal");
}

export async function answerReveal(agree: boolean) {
  return rpc("santa_answer_reveal", { p_agree: Boolean(agree) });
}
