import Fastify from "fastify";
import { config } from "./config";
import { supabase } from "./supabase";
import { enqueueIncoming } from "./queue";
import { fetchAudioBase64, transcribe } from "./transcribe";
import { isAiSent, markHumanTakeover } from "./handoff";

const app = Fastify({ logger: true });

app.get("/health", async () => ({ ok: true }));

app.post("/webhook/evolution", async (req, reply) => {
  if (config.webhookToken) {
    const token = (req.query as Record<string, string | undefined>)?.token;
    if (token !== config.webhookToken) {
      reply.code(401);
      return { error: "unauthorized" };
    }
  }
  // обрабатываем в фоне, сразу отвечаем 200 (чтобы Evolution не ждал/не ретраил)
  void handleEvent(req.body as EvolutionEvent).catch((e) => app.log.error(e));
  return { received: true };
});

type EvolutionEvent = {
  event?: string;
  instance?: string;
  data?: unknown;
};

type WaMessage = {
  key?: { remoteJid?: string; fromMe?: boolean; id?: string };
  message?: Record<string, unknown>;
  pushName?: string;
};

function extractText(message?: Record<string, unknown>): string | null {
  if (!message) return null;
  const m = message as Record<string, any>;
  return (
    m.conversation ??
    m.extendedTextMessage?.text ??
    m.imageMessage?.caption ??
    m.videoMessage?.caption ??
    m.buttonsResponseMessage?.selectedDisplayText ??
    m.listResponseMessage?.title ??
    null
  );
}

async function handleEvent(body: EvolutionEvent): Promise<void> {
  const event = (body?.event ?? "").toLowerCase();
  if (event !== "messages.upsert") return;

  const instance = body.instance;
  if (!instance) return;

  const data = body.data as { messages?: WaMessage[] } | WaMessage | undefined;
  const list: WaMessage[] = Array.isArray((data as { messages?: WaMessage[] })?.messages)
    ? (data as { messages: WaMessage[] }).messages
    : [data as WaMessage];

  // маппинг инстанс -> клиника (один раз на событие)
  const { data: row } = await supabase
    .from("whatsapp_instances")
    .select("tenant_id")
    .eq("evolution_instance_name", instance)
    .maybeSingle();
  if (!row) return;
  const tenantId = row.tenant_id as string;

  for (const m of list) {
    if (!m?.key) continue;
    const jid = m.key.remoteJid ?? "";
    if (!jid || jid.endsWith("@g.us") || jid === "status@broadcast") continue;

    // исходящее от номера клиники: либо ИИ, либо живой администратор
    if (m.key.fromMe) {
      const ht = extractText(m.message);
      if (ht && !(await isAiSent(instance, ht))) {
        // написал живой человек вручную → ставим ИИ на паузу
        await markHumanTakeover(tenantId, jid.split("@")[0], m.pushName);
      }
      continue;
    }

    // тест-режим: отвечаем только разрешённым номерам
    const number = jid.split("@")[0];
    if (config.replyAllowlist.length && !config.replyAllowlist.includes(number))
      continue;
    let text = extractText(m.message);
    // голосовое сообщение → транскрибируем
    if (!text && (m.message as Record<string, unknown> | undefined)?.audioMessage) {
      try {
        const media = await fetchAudioBase64(instance, m);
        if (media?.base64) text = await transcribe(media.base64, media.mimetype);
      } catch (e) {
        console.error("transcribe error:", e);
      }
    }
    if (!text) continue;
    await enqueueIncoming({
      tenantId,
      instance,
      customerJid: jid,
      text,
      pushName: m.pushName,
    });
  }
}

app
  .listen({ port: config.port, host: "0.0.0.0" })
  .then(() => app.log.info(`backend listening on :${config.port}`))
  .catch((e) => {
    app.log.error(e);
    process.exit(1);
  });
