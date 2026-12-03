"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildSingleCycleDraw } from "@/lib/draw";
import { DELIVERY_STATUSES, type DeliveryStatus } from "@/lib/delivery";

export type ActionResult = { ok: true } | { ok: false; error: string };

const DRAW_ERRORS: [RegExp, string][] = [
  [/after santas have been revealed/, "Кто-то из Сант уже раскрыт — перезапустить нельзя. Используйте «Сбросить игру»."],
  [/need at least 3/, "Нужно минимум 3 участника с заполненной анкетой"],
  [/does not match participant pool/, "Список участников изменился — обновите страницу и попробуйте снова"],
];

function revalidateGame() {
  for (const path of ["/admin", "/profile", "/guess-santa", "/stats", "/village", "/notifications"]) {
    revalidatePath(path);
  }
}

function fail(error: { code?: string; message: string }, fallback: string): ActionResult {
  const known = DRAW_ERRORS.find(([re]) => re.test(error.message));
  if (known) return { ok: false, error: known[1] };
  if (error.code === "P0001") return { ok: false, error: error.message };
  console.error("[admin]", error);
  return { ok: false, error: fallback };
}

async function rpc(name: string, args: Record<string, unknown>, fallback: string): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc(name, args);
  if (error) return fail(error, fallback);
  revalidateGame();
  return { ok: true };
}

export async function runDraw(): Promise<ActionResult> {
  const supabase = await createSupabaseServerClient();
  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("is_participant", true)
    .eq("is_active", true);
  if (error) return fail(error, "Не удалось получить список участников");

  const ids = (profiles ?? []).map((p) => p.id as string);
  if (ids.length < 3) return { ok: false, error: "Нужно минимум 3 участника для жеребьёвки" };

  const { error: rpcError } = await supabase.rpc("apply_draw", { p_pairs: buildSingleCycleDraw(ids) });
  if (rpcError) return fail(rpcError, "Не удалось провести жеребьёвку");
  revalidateGame();
  return { ok: true };
}

/** Статус вручения подарка по паре. Права админа проверяет admin_set_delivery_status() в БД. */
export async function setDeliveryStatus(assignmentId: string, status: DeliveryStatus): Promise<ActionResult> {
  if (!DELIVERY_STATUSES.includes(status)) return { ok: false, error: "Неизвестный статус" };
  return rpc("admin_set_delivery_status", { p_assignment_id: assignmentId, p_status: status }, "Не удалось сохранить статус");
}

export async function resetGame(): Promise<ActionResult> {
  return rpc("admin_reset_game", {}, "Не удалось сбросить игру");
}

export async function addLateParticipants(ids: string[], mode: "circle" | "splice"): Promise<ActionResult> {
  if (!Array.isArray(ids) || ids.length === 0) return { ok: false, error: "Выберите участников" };
  if (mode !== "circle" && mode !== "splice") return { ok: false, error: "Неизвестный режим" };
  return rpc("admin_add_late_participants", { p_ids: ids, p_mode: mode }, "Не удалось добавить участников");
}

export async function reviewHint(hintId: string, approve: boolean): Promise<ActionResult> {
  return rpc("admin_review_hint", { p_hint_id: hintId, p_approve: Boolean(approve) }, "Не удалось сохранить решение");
}

export async function askSanta(requestId: string): Promise<ActionResult> {
  return rpc("admin_ask_santa", { p_request_id: requestId }, "Не удалось отправить вопрос");
}

export async function removeFromGame(userId: string): Promise<ActionResult> {
  return rpc("admin_remove_from_game", { p_user: userId }, "Не удалось исключить участника");
}

export async function returnToGame(userId: string): Promise<ActionResult> {
  return rpc("admin_return_to_game", { p_user: userId }, "Не удалось вернуть участника");
}

export async function revealSanta(requestId: string): Promise<ActionResult> {
  return rpc("admin_reveal_santa", { p_request_id: requestId }, "Не удалось раскрыть");
}
