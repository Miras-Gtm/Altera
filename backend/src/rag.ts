import { supabase } from "./supabase";
import { embed } from "./openai";

// Возвращает топ-K релевантных кусков базы знаний клиники.
export async function retrieveContext(
  tenantId: string,
  query: string,
  k = 5,
): Promise<string[]> {
  let embedding: number[];
  try {
    embedding = await embed(query);
  } catch (e) {
    console.error("embed error:", e);
    return [];
  }

  // pgvector принимает текстовое представление вектора '[..]'
  const vectorLiteral = `[${embedding.join(",")}]`;

  const { data, error } = await supabase.rpc("match_knowledge_chunks", {
    p_tenant: tenantId,
    p_query_embedding: vectorLiteral,
    p_match_count: k,
  });

  if (error) {
    console.error("match_knowledge_chunks error:", error.message);
    return [];
  }
  return (data ?? [])
    .map((d: { content?: string }) => d.content ?? "")
    .filter(Boolean);
}
