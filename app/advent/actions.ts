"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function completeTaskAction(day: number): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("complete_task", { p_day: day });
  if (error) throw new Error(error.message);

  revalidatePath("/advent");
  revalidatePath("/village");
  revalidatePath("/stats");
  return Boolean(data);
}

export async function submitRiddleGuessAction(day: number, guess: string): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.rpc("submit_riddle_guess", {
    p_day: day,
    p_guess: guess,
  });
  if (error) throw new Error(error.message);

  revalidatePath("/advent");
  revalidatePath("/village");
  revalidatePath("/stats");
  return Boolean(data);
}
