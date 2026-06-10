import { redis } from "./redis";
import { supabase } from "./supabase";
import { config } from "./config";

// Различаем сообщения, отправленные ИИ, по тексту (без зависимости от id Evolution).
function aiKey(instance: string, text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) | 0;
  return `aisent:${instance}:${h}`;
}

export async function recordAiSent(instance: string, text: string): Promise<void> {
  const t = (text || "").trim();
  if (!t) return;
  await redis.set(aiKey(instance, t), "1", "EX", 900);
}

export async function isAiSent(instance: string, text: string): Promise<boolean> {
  const t = (text || "").trim();
  if (!t) return false;
  return (await redis.exists(aiKey(instance, t))) === 1;
}

// Живой администратор написал вручную → ставим диалог на паузу.
export async function markHumanTakeover(
  tenantId: string,
  customerPhone: string,
  name?: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { data: existing } = await supabase
    .from("conversations")
    .select("id")
    .eq("tenant_id", tenantId)
    .eq("customer_phone", customerPhone)
    .maybeSingle();
  if (existing) {
    await supabase
      .from("conversations")
      .update({ status: "handoff", last_human_at: now })
      .eq("id", existing.id);
  } else {
    await supabase.from("conversations").insert({
      tenant_id: tenantId,
      customer_phone: customerPhone,
      customer_name: name ?? null,
      status: "handoff",
      last_human_at: now,
    });
  }
}

// Человек «активен», если статус handoff и он писал недавно (< handoffMinutes).
export function isHumanActive(
  status?: string | null,
  lastHumanAt?: string | null,
): boolean {
  if (status !== "handoff" || !lastHumanAt) return false;
  const elapsedMin = (Date.now() - new Date(lastHumanAt).getTime()) / 60000;
  return elapsedMin < config.handoffMinutes;
}
