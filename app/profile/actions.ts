"use server";

import { revalidatePath } from "next/cache";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function updateProfile(formData: FormData) {
  const supabase = await createSupabaseServerClient();
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) {
    throw new Error("Не авторизован");
  }

  const firstName = String(formData.get("first_name") ?? "").trim();
  const lastName = String(formData.get("last_name") ?? "").trim();
  const department = String(formData.get("department") ?? "").trim();

  if (!firstName || !lastName || !department) {
    throw new Error("Имя, фамилия и отдел обязательны");
  }

  const payload = {
    first_name: firstName,
    last_name: lastName,
    department,
    wishes: String(formData.get("wishes") ?? "").trim() || null,
    dont_gift: String(formData.get("dont_gift") ?? "").trim() || null,
    message_to_santa: String(formData.get("message_to_santa") ?? "").trim() || null,
  };

  const { error, data } = await supabase
    .from("profiles")
    .update(payload)
    .eq("id", userData.user.id)
    .select("id");

  if (error) {
    throw new Error(error.message);
  }
  if (!data || data.length === 0) {
    throw new Error("Анкету больше нельзя редактировать — жеребьёвка уже прошла.");
  }

  revalidatePath("/profile");
  revalidatePath("/");
}
