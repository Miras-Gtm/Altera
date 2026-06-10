// Клиент MacDent CRM. Контракт проверен на живом тестовом API.
// База + POST form-data, access_token — per-tenant.
const BASE = "https://api-developer.macdent.kz";

type MacResponse = Record<string, unknown>;

async function call(
  token: string,
  method: string,
  params: Record<string, string | number> = {},
): Promise<MacResponse> {
  const form = new FormData();
  form.set("access_token", token);
  for (const [k, v] of Object.entries(params)) form.set(k, String(v));

  const res = await fetch(`${BASE}/${method}`, { method: "POST", body: form });
  const data = (await res.json()) as MacResponse;
  if (data?.error) throw new Error(`MacDent ${method}: ${data.error as string}`);
  return data;
}

export type MacDoctor = {
  id: number;
  name: string;
  specialnosti?: { id: string; name: string }[];
};
export type MacFreeWindow = { from: string; to: string };
export type MacZapis = {
  id: number;
  date?: string;
  start?: string;
  end?: string;
  cabinet?: string;
};

export async function findDoctors(token: string): Promise<MacDoctor[]> {
  const d = await call(token, "doctor/find");
  return (d.doctors ?? []) as MacDoctor[];
}

// Свободные окна врача: [{from,to}] в формате "DD.MM.YYYY HH:MM:SS".
export async function getFreeTime(
  token: string,
  doctorId: number,
): Promise<MacFreeWindow[]> {
  const d = await call(token, "doctor/get_free_time", { doctor: doctorId });
  return (d.schedules ?? []) as MacFreeWindow[];
}

function digits(s: string): string {
  return (s || "").replace(/\D/g, "");
}

// Ищем пациента по телефону, иначе создаём. Возвращаем id.
export async function findOrCreatePatient(
  token: string,
  name: string,
  phone: string,
): Promise<number> {
  try {
    const d = await call(token, "patient/find", { phone });
    const list = (d.patients ?? []) as { id: number; phone?: string }[];
    const want = digits(phone);
    const hit = list.find((p) => digits(p.phone ?? "") === want && want.length >= 9);
    if (hit) return hit.id;
  } catch {
    // патиент/find мог не сработать — создадим нового
  }
  const c = await call(token, "patient/add", { name, phone });
  return (c.patient as { id: number }).id;
}

// Создаём запись. start/end в формате "DD.MM.YYYY HH:MM:SS".
export async function addZapis(
  token: string,
  p: { doctor: number; patient: number; start: string; end: string; zhaloba?: string },
): Promise<MacZapis> {
  const params: Record<string, string | number> = {
    doctor: p.doctor,
    patient: p.patient,
    start: p.start,
    end: p.end,
  };
  if (p.zhaloba) params.zhaloba = p.zhaloba;
  const d = await call(token, "zapis/add", params);
  return d.zapis as MacZapis;
}
