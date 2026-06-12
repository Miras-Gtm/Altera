"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { encryptSecret } from "@/lib/crypto";

export type AiState = { ok?: boolean; error?: string } | undefined;

export async function saveAiConfig(
  _prev: AiState,
  formData: FormData,
): Promise<AiState> {
  await requireUser();
  const tenantId = String(formData.get("tenantId") ?? "");
  if (!tenantId) return { error: "Не выбрана клиника" };

  const num = (k: string, d: number) => {
    const v = Number(formData.get(k));
    return Number.isFinite(v) ? v : d;
  };

  const row = {
    tenant_id: tenantId,
    system_prompt: String(formData.get("system_prompt") ?? "").trim() || null,
    model: String(formData.get("model") ?? "gpt-4o-mini"),
    temperature: Math.min(1, Math.max(0, num("temperature", 0.3))),
    debounce_seconds: Math.max(1, Math.round(num("debounce_seconds", 6))),
    memory_messages: Math.min(50, Math.max(2, Math.round(num("memory_messages", 15)))),
    typing_min_ms: Math.max(0, Math.round(num("typing_min_ms", 1500))),
    typing_max_ms: Math.max(0, Math.round(num("typing_max_ms", 4500))),
    enabled: formData.get("enabled") === "on",
    test_number: String(formData.get("test_number") ?? "").trim() || null,
  };

  const db = createServiceClient();
  const { error } = await db
    .from("ai_config")
    .upsert(row, { onConflict: "tenant_id" });
  if (error) return { error: "Не удалось сохранить: " + error.message };

  revalidatePath("/ai");
  return { ok: true };
}

export type CrmState = { ok?: boolean; error?: string } | undefined;

// Подключение CRM (MacDent) клинике: сохраняем access_token.
export async function saveCrmCredentials(
  _prev: CrmState,
  formData: FormData,
): Promise<CrmState> {
  await requireUser();
  const tenantId = String(formData.get("tenantId") ?? "");
  if (!tenantId) return { error: "Не выбрана клиника" };
  const token = String(formData.get("access_token") ?? "").trim();
  const baseUrl =
    String(formData.get("base_url") ?? "").trim() ||
    "https://api-developer.macdent.kz";

  if (!token) return { ok: true }; // пусто = ничего не менять

  const db = createServiceClient();
  const { error } = await db.from("crm_credentials").upsert(
    {
      tenant_id: tenantId,
      provider: "macdent",
      base_url: baseUrl,
      access_token_encrypted: encryptSecret(token),
    },
    { onConflict: "tenant_id" },
  );
  if (error) return { error: "Не удалось сохранить: " + error.message };

  revalidatePath("/ai");
  return { ok: true };
}
