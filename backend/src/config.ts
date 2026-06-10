import "dotenv/config";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing required env: ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 8090),
  supabaseUrl: req("SUPABASE_URL"),
  supabaseServiceKey: req("SUPABASE_SERVICE_ROLE_KEY"),
  openaiApiKey: req("OPENAI_API_KEY"),
  embedModel: process.env.EMBED_MODEL ?? "text-embedding-3-small",
  evolutionUrl: process.env.EVOLUTION_API_URL ?? "http://evolution:8080",
  evolutionKey: req("EVOLUTION_API_KEY"),
  redisUrl: process.env.REDIS_URL ?? "redis://redis:6379",
  webhookToken: process.env.WEBHOOK_TOKEN ?? "",
  // Тест-режим: если задан, ИИ отвечает ТОЛЬКО этим номерам (через запятую).
  // Пусто = отвечать всем (боевой режим).
  replyAllowlist: (process.env.REPLY_ALLOWLIST ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
  // через сколько минут молчания живого администратора ИИ продолжает
  handoffMinutes: Number(process.env.HANDOFF_MINUTES ?? 7),
};
