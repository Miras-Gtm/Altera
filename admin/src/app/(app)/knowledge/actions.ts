"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { createServiceClient } from "@/lib/supabase/service";
import { extractText, getDocumentProxy } from "unpdf";
import { chunkText, embed } from "@/lib/embeddings";

export type KbState = { ok?: boolean; error?: string } | undefined;

// Общая загрузка: документ -> чанки -> эмбеддинги -> knowledge_chunks.
async function ingest(
  tenantId: string,
  title: string,
  content: string,
): Promise<KbState> {
  const db = createServiceClient();
  const { data: doc, error: de } = await db
    .from("knowledge_documents")
    .insert({ tenant_id: tenantId, title, source: "manual" })
    .select("id")
    .single();
  if (de || !doc) return { error: "Не удалось сохранить документ" };

  const chunks = chunkText(content);
  try {
    for (const ch of chunks) {
      const e = await embed(ch);
      const { error } = await db.from("knowledge_chunks").insert({
        tenant_id: tenantId,
        document_id: doc.id,
        content: ch,
        embedding: `[${e.join(",")}]`,
        metadata: {},
      });
      if (error) throw new Error(error.message);
    }
  } catch (err) {
    await db.from("knowledge_documents").delete().eq("id", doc.id);
    console.error("ingest error:", err);
    return { error: "Ошибка индексации (проверь OpenAI-ключ)" };
  }

  revalidatePath("/knowledge");
  return { ok: true };
}

export async function addKnowledge(
  _prev: KbState,
  formData: FormData,
): Promise<KbState> {
  await requireUser();
  const tenantId = String(formData.get("tenantId") ?? "");
  const title = String(formData.get("title") ?? "").trim() || "Без названия";
  const content = String(formData.get("content") ?? "").trim();
  if (!tenantId || !content) return { error: "Введите текст материала" };
  return ingest(tenantId, title, content);
}

export async function addKnowledgeFromPdf(
  _prev: KbState,
  formData: FormData,
): Promise<KbState> {
  await requireUser();
  const tenantId = String(formData.get("tenantId") ?? "");
  const file = formData.get("file");
  if (!tenantId || !(file instanceof File) || file.size === 0) {
    return { error: "Выберите PDF-файл" };
  }
  if (
    file.type !== "application/pdf" &&
    !file.name.toLowerCase().endsWith(".pdf")
  ) {
    return { error: "Только PDF-файлы" };
  }

  let text = "";
  try {
    const buf = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocumentProxy(buf);
    const res = await extractText(pdf, { mergePages: true });
    text = (Array.isArray(res.text) ? res.text.join("\n") : res.text).trim();
  } catch (err) {
    console.error("pdf parse error:", err);
    return { error: "Не удалось прочитать PDF" };
  }
  if (!text) {
    return {
      error: "В PDF не найден текст (возможно, это скан-картинка без текста)",
    };
  }
  return ingest(tenantId, file.name.replace(/\.pdf$/i, ""), text);
}

export async function deleteKnowledge(formData: FormData): Promise<void> {
  await requireUser();
  const id = String(formData.get("id") ?? "");
  if (!id) return;
  const db = createServiceClient();
  await db.from("knowledge_documents").delete().eq("id", id);
  revalidatePath("/knowledge");
}
