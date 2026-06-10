import { config } from "./config";

async function evo(path: string, body: unknown): Promise<unknown> {
  const res = await fetch(`${config.evolutionUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: config.evolutionKey },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Evolution ${path} ${res.status}: ${text}`);
  return text ? JSON.parse(text) : null;
}

function numberFromJid(jid: string): string {
  return jid.split("@")[0];
}

// Показать "печатает…" в течение delayMs.
export async function sendPresence(
  instance: string,
  jid: string,
  presence: "composing" | "paused",
  delayMs: number,
): Promise<void> {
  await evo(`/chat/sendPresence/${encodeURIComponent(instance)}`, {
    number: numberFromJid(jid),
    presence,
    delay: delayMs,
  });
}

// Отправить текст. delay (мс) заставляет Evolution показать "печатает…" перед отправкой.
export async function sendText(
  instance: string,
  jid: string,
  text: string,
  delayMs = 0,
): Promise<unknown> {
  return evo(`/message/sendText/${encodeURIComponent(instance)}`, {
    number: numberFromJid(jid),
    text,
    delay: delayMs,
  });
}
