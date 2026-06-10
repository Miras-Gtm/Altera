// Серверный util: эмбеддинги OpenAI + нарезка текста на куски. Только server-side.

const EMBED_MODEL = "text-embedding-3-small";

export async function embed(text: string): Promise<number[]> {
  const res = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ""}`,
    },
    body: JSON.stringify({ model: EMBED_MODEL, input: text.slice(0, 8000) }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI embed ${res.status}: ${await res.text()}`);
  }
  const json = (await res.json()) as { data: { embedding: number[] }[] };
  return json.data[0].embedding;
}

// Простая нарезка: по абзацам, объединяя до ~maxLen символов.
export function chunkText(text: string, maxLen = 700): string[] {
  const paras = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const merged: string[] = [];
  let cur = "";
  for (const p of paras) {
    if (cur && (cur + "\n\n" + p).length > maxLen) {
      merged.push(cur);
      cur = p;
    } else {
      cur = cur ? cur + "\n\n" + p : p;
    }
  }
  if (cur) merged.push(cur);

  // длинные абзацы режем жёстко
  const out: string[] = [];
  for (const c of merged) {
    if (c.length <= maxLen) out.push(c);
    else for (let i = 0; i < c.length; i += maxLen) out.push(c.slice(i, i + maxLen));
  }
  return out;
}
