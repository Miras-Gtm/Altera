// Демо-наполнение базы знаний для "Демо Клиники" (эмбеддинги + чанки).
// Запуск из папки admin:  node scripts/seed-knowledge.mjs
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
    }),
);

const supabase = createClient(
  env.NEXT_PUBLIC_SUPABASE_URL,
  env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { persistSession: false } },
);
const OPENAI = env.OPENAI_API_KEY;
const tenantId = "f04bc8a7-7e42-496b-b877-db25c264c081";

async function embed(text) {
  const r = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${OPENAI}` },
    body: JSON.stringify({ model: "text-embedding-3-small", input: text }),
  });
  if (!r.ok) throw new Error("embed " + r.status + " " + (await r.text()));
  return (await r.json()).data[0].embedding;
}

const chunks = [
  "Цены: чистка зубов (ультразвуковая) — 15000 тенге. Лечение кариеса — от 20000 тенге. Удаление зуба — от 12000 тенге. Отбеливание зубов — 45000 тенге. Первичная консультация стоматолога — бесплатно.",
  "Адрес клиники: город Алматы, улица Абая 1, 2 этаж. Часы работы: ежедневно с 9:00 до 19:00, без выходных. Телефон: +7 700 123 45 67.",
  "Врачи клиники: Иванова Анна Кирилловна — врач терапевт-стоматолог, стаж 12 лет. Петров Сергей Олегович — хирург-имплантолог. Запись на приём — через WhatsApp или по телефону.",
];

const { data: doc, error: de } = await supabase
  .from("knowledge_documents")
  .insert({ tenant_id: tenantId, title: "Цены, адрес, врачи (демо)", source: "seed" })
  .select("id")
  .single();
if (de) {
  console.error("doc error:", de.message);
  process.exit(1);
}

for (const ch of chunks) {
  const e = await embed(ch);
  const { error } = await supabase.from("knowledge_chunks").insert({
    tenant_id: tenantId,
    document_id: doc.id,
    content: ch,
    embedding: `[${e.join(",")}]`,
    metadata: {},
  });
  if (error) {
    console.error("chunk insert error:", error.message);
    process.exit(1);
  }
  console.log("inserted:", ch.slice(0, 45) + "…");
}
console.log("seed done. document id:", doc.id);
