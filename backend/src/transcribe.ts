import { toFile } from "openai";
import { openai } from "./openai";
import { config } from "./config";

// Берём base64 медиа (голосового) из Evolution по ключу сообщения.
export async function fetchAudioBase64(
  instance: string,
  msg: { key?: unknown },
): Promise<{ base64: string; mimetype?: string } | null> {
  const res = await fetch(
    `${config.evolutionUrl}/chat/getBase64FromMediaMessage/${encodeURIComponent(instance)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: config.evolutionKey },
      body: JSON.stringify({ message: { key: msg.key }, convertToMp4: false }),
    },
  );
  if (!res.ok) {
    console.error(
      "getBase64FromMediaMessage failed:",
      res.status,
      await res.text(),
    );
    return null;
  }
  const data = (await res.json()) as { base64?: string; mimetype?: string };
  return data.base64 ? { base64: data.base64, mimetype: data.mimetype } : null;
}

// Транскрибируем аудио через OpenAI.
export async function transcribe(
  base64: string,
  mimetype = "audio/ogg",
): Promise<string> {
  const buf = Buffer.from(base64, "base64");
  const ext =
    mimetype.includes("mpeg") || mimetype.includes("mp3")
      ? "mp3"
      : mimetype.includes("wav")
        ? "wav"
        : mimetype.includes("m4a")
          ? "m4a"
          : "ogg";
  const file = await toFile(buf, `audio.${ext}`, { type: mimetype });
  const r = await openai.audio.transcriptions.create({
    file,
    model: "gpt-4o-mini-transcribe",
  });
  return (r.text ?? "").trim();
}
