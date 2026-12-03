"use server";

import { revalidatePath } from "next/cache";
import type { PostgrestError } from "@supabase/supabase-js";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isUuid } from "@/lib/advent-server";
import {
  ADVENT_BUCKET,
  MAX_BODY_LENGTH,
  MAX_CHAT_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_IMAGES,
  REACTIONS,
  type ReactionKind,
} from "@/lib/advent";

// Ошибки возвращаются значением, а не throw: в production Next.js скрывает
// текст исключений Server Actions, а пользователю нужно понятное сообщение.
export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

function fail(error: PostgrestError | { message: string; code?: string } | null): { ok: false; error: string } {
  if (!error) return { ok: false, error: "Что-то пошло не так" };
  // P0001 — наши собственные `raise exception` с текстом для пользователя.
  if (error.code === "P0001") return { ok: false, error: error.message };
  if (error.code === "42501") return { ok: false, error: "Недостаточно прав для этого действия" };
  if (error.code === "23505") return { ok: false, error: "Такая запись уже существует" };
  console.error("[advent]", error);
  return { ok: false, error: "Не удалось сохранить — попробуйте ещё раз" };
}

async function requireUser() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
}

function revalidateAdvent() {
  revalidatePath("/advent", "layout");
  revalidatePath("/village");
  revalidatePath("/stats");
}

function cleanBody(body: unknown, max: number) {
  if (body !== null && typeof body !== "string") return null;
  const trimmed = (body ?? "").trim();
  return trimmed.length > max ? null : trimmed;
}

function cleanPaths(paths: unknown, userId: string): string[] | null {
  if (!Array.isArray(paths) || paths.length > MAX_IMAGES) return null;
  const ok = paths.every(
    (p) => typeof p === "string" && p.startsWith(`${userId}/`) && !p.includes("..") && p.length < 300
  );
  return ok ? (paths as string[]) : null;
}

async function removeFiles(supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>, paths: string[]) {
  if (paths.length === 0) return;
  const { error } = await supabase.storage.from(ADVENT_BUCKET).remove(paths);
  // Запись в БД уже удалена — осиротевший файл не критичен, просто логируем.
  if (error) console.error("[advent] storage remove failed:", error);
}

export async function createSubmissionAction(
  day: number,
  body: string | null,
  imagePaths: string[]
): Promise<ActionResult<{ id: string }>> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!Number.isInteger(day)) return { ok: false, error: "Неверный день" };

  const text = cleanBody(body, MAX_BODY_LENGTH);
  if (text === null) return { ok: false, error: `Текст до ${MAX_BODY_LENGTH} символов` };
  const paths = cleanPaths(imagePaths, user.id);
  if (!paths) return { ok: false, error: `Можно прикрепить до ${MAX_IMAGES} своих изображений` };

  const { data, error } = await supabase.rpc("advent_create_submission", {
    p_day: day,
    p_body: text,
    p_image_paths: paths,
  });
  if (error) return fail(error);

  revalidateAdvent();
  return { ok: true, data: { id: data as string } };
}

export async function updateSubmissionAction(
  submissionId: string,
  body: string | null,
  imagePaths: string[]
): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(submissionId)) return { ok: false, error: "Публикация не найдена" };

  const text = cleanBody(body, MAX_BODY_LENGTH);
  if (text === null) return { ok: false, error: `Текст до ${MAX_BODY_LENGTH} символов` };
  const paths = cleanPaths(imagePaths, user.id);
  if (!paths) return { ok: false, error: `Можно прикрепить до ${MAX_IMAGES} своих изображений` };

  const { data, error } = await supabase.rpc("advent_update_submission", {
    p_submission_id: submissionId,
    p_body: text,
    p_image_paths: paths,
  });
  if (error) return fail(error);

  await removeFiles(supabase, (data as string[] | null) ?? []);
  revalidateAdvent();
  return { ok: true, data: undefined };
}

export async function deleteSubmissionAction(submissionId: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(submissionId)) return { ok: false, error: "Публикация не найдена" };

  const { data, error } = await supabase.rpc("advent_delete_submission", { p_submission_id: submissionId });
  if (error) return fail(error);

  await removeFiles(supabase, (data as string[] | null) ?? []);
  revalidateAdvent();
  revalidatePath("/notifications");
  return { ok: true, data: undefined };
}

export async function toggleReactionAction(
  submissionId: string,
  reaction: ReactionKind
): Promise<ActionResult<{ reaction: ReactionKind | null }>> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(submissionId) || !REACTIONS.some((r) => r.kind === reaction)) {
    return { ok: false, error: "Неизвестная реакция" };
  }

  const { data, error } = await supabase.rpc("advent_toggle_reaction", {
    p_submission_id: submissionId,
    p_reaction: reaction,
  });
  if (error) return fail(error);

  revalidatePath("/advent", "layout");
  return { ok: true, data: { reaction: (data as ReactionKind | null) ?? null } };
}

export async function addCommentAction(submissionId: string, body: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(submissionId)) return { ok: false, error: "Публикация не найдена" };

  const text = cleanBody(body, MAX_COMMENT_LENGTH);
  if (!text) return { ok: false, error: `Комментарий от 1 до ${MAX_COMMENT_LENGTH} символов` };

  const { error } = await supabase
    .from("advent_comments")
    .insert({ submission_id: submissionId, user_id: user.id, body: text });
  if (error) {
    if (error.code === "23503") return { ok: false, error: "Публикация была удалена" };
    return fail(error);
  }

  revalidatePath("/advent", "layout");
  return { ok: true, data: undefined };
}

export async function editCommentAction(commentId: string, body: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(commentId)) return { ok: false, error: "Комментарий не найден" };

  const text = cleanBody(body, MAX_COMMENT_LENGTH);
  if (!text) return { ok: false, error: `Комментарий от 1 до ${MAX_COMMENT_LENGTH} символов` };

  // RLS пропустит только собственный комментарий; 0 строк — значит, чужой или удалён.
  const { data, error } = await supabase
    .from("advent_comments")
    .update({ body: text })
    .eq("id", commentId)
    .select("id");
  if (error) return fail(error);
  if (!data || data.length === 0) return { ok: false, error: "Можно редактировать только свои комментарии" };

  revalidatePath("/advent", "layout");
  return { ok: true, data: undefined };
}

export async function sendChatMessageAction(body: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };

  const text = cleanBody(body, MAX_CHAT_LENGTH);
  if (!text) return { ok: false, error: `Сообщение от 1 до ${MAX_CHAT_LENGTH} символов` };

  const { error } = await supabase.from("chat_messages").insert({ user_id: user.id, body: text });
  if (error) return fail(error);

  revalidatePath("/advent/chat");
  return { ok: true, data: undefined };
}

export async function deleteChatMessageAction(messageId: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(messageId)) return { ok: false, error: "Сообщение не найдено" };

  const { data, error } = await supabase.from("chat_messages").delete().eq("id", messageId).select("id");
  if (error) return fail(error);
  if (!data || data.length === 0) return { ok: false, error: "Можно удалять только свои сообщения" };

  revalidatePath("/advent/chat");
  return { ok: true, data: undefined };
}

export async function deleteCommentAction(commentId: string): Promise<ActionResult> {
  const { supabase, user } = await requireUser();
  if (!user) return { ok: false, error: "Нужно войти" };
  if (!isUuid(commentId)) return { ok: false, error: "Комментарий не найден" };

  const { data, error } = await supabase.from("advent_comments").delete().eq("id", commentId).select("id");
  if (error) return fail(error);
  if (!data || data.length === 0) return { ok: false, error: "Можно удалять только свои комментарии" };

  revalidatePath("/advent", "layout");
  revalidatePath("/notifications");
  return { ok: true, data: undefined };
}
