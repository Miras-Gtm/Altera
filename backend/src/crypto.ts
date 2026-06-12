import crypto from "node:crypto";

// Симметричное шифрование секретов клиник (CRM-токены) в БД.
// Ключ — в env CRM_ENC_KEY (base64 от 32 случайных байт), НЕ в базе.
// Формат значения: enc:v1:<iv_b64>:<tag_b64>:<ciphertext_b64> (AES-256-GCM).

const PREFIX = "enc:v1:";

function getKey(): Buffer {
  const raw = process.env.CRM_ENC_KEY ?? "";
  if (!raw) throw new Error("CRM_ENC_KEY is not set");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) {
    throw new Error("CRM_ENC_KEY must be base64 of exactly 32 bytes");
  }
  return key;
}

export function isEncrypted(stored: string): boolean {
  return stored.startsWith(PREFIX);
}

export function encryptSecret(plain: string): string {
  const key = getKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ct.toString("base64")}`;
}

// Дешифрует. Значение не в формате enc:v1: считаем legacy-плейнтекстом и
// возвращаем как есть — обратная совместимость на время миграции.
export function decryptSecret(stored: string): string {
  if (!isEncrypted(stored)) return stored;
  const key = getKey();
  const parts = stored.split(":"); // ["enc","v1",iv,tag,ct]
  const iv = Buffer.from(parts[2], "base64");
  const tag = Buffer.from(parts[3], "base64");
  const ct = Buffer.from(parts[4], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const pt = Buffer.concat([decipher.update(ct), decipher.final()]);
  return pt.toString("utf8");
}
