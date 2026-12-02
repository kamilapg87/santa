"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildSingleCycleDraw } from "@/lib/draw";

export async function runDraw() {
  const supabase = await createSupabaseServerClient();

  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id")
    .eq("is_participant", true)
    .eq("is_active", true);

  if (error) throw new Error(error.message);

  const ids = (profiles ?? []).map((p) => p.id as string);
  if (ids.length < 3) {
    throw new Error("Нужно минимум 3 участника для жеребьёвки");
  }

  const pairs = buildSingleCycleDraw(ids);

  const { error: rpcError } = await supabase.rpc("apply_draw", { p_pairs: pairs });
  if (rpcError) throw new Error(rpcError.message);

  revalidatePath("/admin");
  revalidatePath("/profile");
  revalidatePath("/my-giftee");
}

export async function revealSantas() {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.rpc("reveal_santas");
  if (error) throw new Error(error.message);

  revalidatePath("/admin");
  revalidatePath("/guess-santa");
}
