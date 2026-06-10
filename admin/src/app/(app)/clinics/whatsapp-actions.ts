"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import {
  instanceNameForTenant,
  fetchInstance,
  createInstance,
  getQr,
  getState,
  deleteInstance,
} from "@/lib/evolution";

// Создаёт (если нужно) инстанс Evolution + строку в БД, возвращает первый QR.
export async function ensureWhatsapp(
  tenantId: string,
): Promise<{ base64: string | null }> {
  await requireUser();
  const db = createServiceClient();
  const name = instanceNameForTenant(tenantId);

  const existing = await fetchInstance(name);
  if (!existing) await createInstance(name);

  const { data: row } = await db
    .from("whatsapp_instances")
    .select("id")
    .eq("tenant_id", tenantId)
    .maybeSingle();

  if (!row) {
    await db.from("whatsapp_instances").insert({
      tenant_id: tenantId,
      evolution_instance_name: name,
      status: "qr",
    });
  } else {
    await db
      .from("whatsapp_instances")
      .update({ status: "qr" })
      .eq("tenant_id", tenantId);
  }
  revalidatePath("/clinics");

  // QR после создания/логаута готов не сразу — даём несколько попыток.
  let base64: string | null = null;
  for (let i = 0; i < 5; i++) {
    try {
      base64 = (await getQr(name)).base64 ?? null;
    } catch {
      base64 = null;
    }
    if (base64) break;
    await new Promise((r) => setTimeout(r, 1500));
  }
  return { base64 };
}

// Обновлённый QR (вызывается реже статуса).
export async function whatsappQr(
  tenantId: string,
): Promise<{ base64: string | null }> {
  await requireUser();
  const name = instanceNameForTenant(tenantId);
  try {
    return { base64: (await getQr(name)).base64 ?? null };
  } catch {
    return { base64: null };
  }
}

// Статус подключения; при "open" — фиксируем номер в БД.
export async function whatsappStatus(
  tenantId: string,
): Promise<{ state: string; phone: string | null }> {
  await requireUser();
  const db = createServiceClient();
  const name = instanceNameForTenant(tenantId);
  const state = await getState(name);

  if (state === "open") {
    const inst = await fetchInstance(name);
    const owner = (inst?.ownerJid as string | undefined) ?? null;
    const phone = owner
      ? owner.split("@")[0].split(":")[0]
      : ((inst?.number as string | undefined) ?? null);
    await db
      .from("whatsapp_instances")
      .update({
        status: "connected",
        phone_number: phone,
        last_connected_at: new Date().toISOString(),
      })
      .eq("tenant_id", tenantId);
    revalidatePath("/clinics");
    revalidatePath("/dashboard");
    return { state, phone };
  }
  return { state, phone: null };
}

export async function disconnectWhatsapp(tenantId: string): Promise<void> {
  await requireUser();
  const db = createServiceClient();
  const name = instanceNameForTenant(tenantId);
  await deleteInstance(name);
  await db
    .from("whatsapp_instances")
    .update({ status: "disconnected", phone_number: null })
    .eq("tenant_id", tenantId);
  revalidatePath("/clinics");
  revalidatePath("/dashboard");
}
