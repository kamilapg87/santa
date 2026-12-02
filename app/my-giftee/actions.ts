"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { GiftStatus } from "@/lib/supabase/types";

const VALID_STATUSES: GiftStatus[] = ["not_started", "bought", "wrapped", "ready"];

export async function updateGiftStatus(status: string) {
  if (!VALID_STATUSES.includes(status as GiftStatus)) {
    throw new Error("Некорректный статус подарка");
  }

  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) throw new Error("Не авторизован");

  const { error } = await supabase
    .from("assignments")
    .update({ status })
    .eq("santa_id", userData.user.id);

  if (error) throw new Error(error.message);

  revalidatePath("/my-giftee");
  revalidatePath("/village");
  revalidatePath("/stats");
  revalidatePath("/admin");
}
