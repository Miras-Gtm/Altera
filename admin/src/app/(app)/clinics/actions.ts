"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";

export type ClinicFormState = { ok?: boolean; error?: string } | undefined;

export async function createClinic(
  _prev: ClinicFormState,
  formData: FormData,
): Promise<ClinicFormState> {
  await requireUser();
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return { error: "Введите название" };

  const db = createServiceClient();
  const { error } = await db.from("tenants").insert({ name });
  if (error) return { error: "Не удалось создать клинику" };

  revalidatePath("/clinics");
  revalidatePath("/dashboard");
  return { ok: true };
}

export async function deleteClinic(formData: FormData) {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;

  const db = createServiceClient();
  await db.from("tenants").delete().eq("id", id);

  revalidatePath("/clinics");
  revalidatePath("/dashboard");
}
