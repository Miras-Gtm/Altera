import { Queue, Worker, type ConnectionOptions } from "bullmq";
import { redis } from "./redis";
import { config } from "./config";
import { supabase } from "./supabase";
import { processConversation } from "./pipeline";

// BullMQ получает опции подключения (не инстанс) — иначе конфликт версий ioredis.
const redisUrl = new URL(config.redisUrl);
const bullConnection: ConnectionOptions = {
  host: redisUrl.hostname,
  port: Number(redisUrl.port || 6379),
  ...(redisUrl.password ? { password: redisUrl.password } : {}),
  maxRetriesPerRequest: null,
};

const QUEUE_NAME = "wa-messages";
export const queue = new Queue(QUEUE_NAME, { connection: bullConnection });

function bufKey(tenantId: string, jid: string): string {
  return `wabuf:${tenantId}:${jid}`;
}

async function debounceSeconds(tenantId: string): Promise<number> {
  const { data } = await supabase
    .from("ai_config")
    .select("debounce_seconds")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  return (data?.debounce_seconds as number | undefined) ?? 6;
}

export type Incoming = {
  tenantId: string;
  instance: string;
  customerJid: string;
  text: string;
  pushName?: string;
};

// Буферизуем сообщения и откладываем обработку; новое сообщение сбрасывает таймер (дебаунс).
export async function enqueueIncoming(msg: Incoming): Promise<void> {
  const key = bufKey(msg.tenantId, msg.customerJid);
  await redis.rpush(key, msg.text);
  await redis.expire(key, 180);

  // Дебаунс: каждое сообщение планирует отложенную задачу. jobId НЕ фиксируем.
  // Раньше из-за дедупа по jobId сообщение, пришедшее пока задача уже выполнялась,
  // терялось (add с тем же jobId = no-op). Теперь каждая задача сливает ВЕСЬ буфер:
  // первая сработавшая обрабатывает все накопленные сообщения, остальные — no-op.
  const delay = (await debounceSeconds(msg.tenantId)) * 1000;
  await queue.add(
    "process",
    {
      tenantId: msg.tenantId,
      instance: msg.instance,
      customerJid: msg.customerJid,
      pushName: msg.pushName,
    },
    { delay, removeOnComplete: true, removeOnFail: 50 },
  );
}

// Воркер: собирает буфер сообщений и обрабатывает одним вызовом.
export const worker = new Worker(
  QUEUE_NAME,
  async (job) => {
    const { tenantId, instance, customerJid, pushName } = job.data as {
      tenantId: string;
      instance: string;
      customerJid: string;
      pushName?: string;
    };
    const key = bufKey(tenantId, customerJid);
    // атомарно забираем и очищаем буфер: сообщение, пришедшее между чтением и
    // очисткой, не потеряется (MULTI/EXEC исполняется без вклинивания rpush).
    const res = await redis.multi().lrange(key, 0, -1).del(key).exec();
    const parts = (res?.[0]?.[1] as string[] | null) ?? [];
    const combined = parts.join("\n").trim();
    if (!combined) return;
    await processConversation(tenantId, instance, customerJid, combined, pushName);
  },
  { connection: bullConnection, concurrency: 4 },
);

worker.on("failed", (job, err) => {
  console.error("job failed:", job?.id, err?.message);
});
