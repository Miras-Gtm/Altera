"use server";

import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type PwState = { ok?: boolean; error?: string } | undefined;

export async function changePassword(
  _prev: PwState,
  formData: FormData,
): Promise<PwState> {
  await requireUser();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "Минимум 8 символов" };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: "Не удалось сменить пароль" };
  return { ok: true };
}
