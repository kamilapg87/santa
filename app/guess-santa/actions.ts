"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function sendHint(text: string) {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("Подсказка не может быть пустой");
  if (trimmed.length > 500) throw new Error("Слишком длинная подсказка (максимум 500 символов)");

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Не авторизован");

  const { data: assignment, error: assignmentError } = await supabase
    .from("assignments")
    .select("giftee_id, draw_generation")
    .eq("santa_id", userData.user.id)
    .maybeSingle();

  if (assignmentError) throw new Error(assignmentError.message);
  if (!assignment) throw new Error("Жеребьёвка ещё не проведена");

  const { error } = await supabase.from("hints").insert({
    santa_id: userData.user.id,
    giftee_id: assignment.giftee_id,
    draw_generation: assignment.draw_generation,
    text: trimmed,
  });

  if (error) throw new Error(error.message);

  revalidatePath("/guess-santa");
}

export async function submitGuess(guessedSantaId: string) {
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Не авторизован");

  const { data: current } = await supabase.from("event_state").select("draw_generation").single();

  const { error } = await supabase.from("guesses").upsert(
    {
      giftee_id: userData.user.id,
      draw_generation: current?.draw_generation,
      guessed_santa_id: guessedSantaId,
    },
    { onConflict: "giftee_id,draw_generation" }
  );

  if (error) throw new Error(error.message);

  revalidatePath("/guess-santa");
  revalidatePath("/stats");
}
