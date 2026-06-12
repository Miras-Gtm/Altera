// Серверный клиент Evolution API (WhatsApp-шлюз). Только server-side.
// EVOLUTION_API_URL: в дев — SSH-туннель к дроплету (127.0.0.1:8080),
// в проде — внутренний адрес контейнера.

const BASE = process.env.EVOLUTION_API_URL ?? "http://127.0.0.1:8080";
const KEY = process.env.EVOLUTION_API_KEY ?? "";

async function evo(path: string, init?: RequestInit): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      apikey: KEY,
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const msg = typeof data === "string" ? data : JSON.stringify(data);
    throw new Error(`Evolution ${path} -> ${res.status}: ${msg}`);
  }
  return data;
}

export type EvoQr = {
  base64?: string;
  code?: string;
  pairingCode?: string | null;
  count: number;
};

export type EvoState = "open" | "connecting" | "close" | "unknown";

export function instanceNameForTenant(tenantId: string): string {
  return `clinic_${tenantId}`;
}

export async function createInstance(instanceName: string): Promise<unknown> {
  return evo("/instance/create", {
    method: "POST",
    body: JSON.stringify({
      instanceName,
      integration: "WHATSAPP-BAILEYS",
      qrcode: true,
    }),
  });
}

// Возвращает инстанс из списка по имени (или null, если нет).
export async function fetchInstance(
  instanceName: string,
): Promise<Record<string, unknown> | null> {
  const list = (await evo("/instance/fetchInstances")) as
    | Array<Record<string, unknown>>
    | null;
  if (!Array.isArray(list)) return null;
  return list.find((i) => i.name === instanceName) ?? null;
}

// Живые статусы ВСЕХ инстансов одним запросом (масштабируется на много клиник):
// имя инстанса -> реальное состояние подключения по версии Evolution.
export async function fetchAllStates(): Promise<Map<string, EvoState>> {
  const map = new Map<string, EvoState>();
  try {
    const list = (await evo("/instance/fetchInstances")) as
      | Array<Record<string, unknown>>
      | null;
    if (Array.isArray(list)) {
      for (const i of list) {
        const name = i.name as string | undefined;
        if (!name) continue;
        map.set(name, (i.connectionStatus as EvoState | undefined) ?? "unknown");
      }
    }
  } catch {
    // Evolution недоступен — пустая карта, UI покажет "статус неизвестен".
  }
  return map;
}

// QR в формате data:image/png;base64 (готов для <img src>).
export async function getQr(instanceName: string): Promise<EvoQr> {
  return (await evo(
    `/instance/connect/${encodeURIComponent(instanceName)}`,
  )) as EvoQr;
}

export async function getState(instanceName: string): Promise<EvoState> {
  try {
    const r = (await evo(
      `/instance/connectionState/${encodeURIComponent(instanceName)}`,
    )) as { instance?: { state?: EvoState } };
    return r?.instance?.state ?? "unknown";
  } catch {
    return "unknown";
  }
}

export async function deleteInstance(instanceName: string): Promise<void> {
  // logout (отвязать телефон) затем удалить инстанс
  try {
    await evo(`/instance/logout/${encodeURIComponent(instanceName)}`, {
      method: "DELETE",
    });
  } catch {
    // мог быть уже отключён — игнорируем
  }
  try {
    await evo(`/instance/delete/${encodeURIComponent(instanceName)}`, {
      method: "DELETE",
    });
  } catch {
    // уже удалён — игнорируем
  }
}
