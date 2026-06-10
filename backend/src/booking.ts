import type { ChatCompletionTool } from "openai/resources/chat/completions";
import { findDoctors, getFreeTime, findOrCreatePatient, addZapis } from "./macdent";
import { supabase } from "./supabase";

// --- работа с временем MacDent: "DD.MM.YYYY HH:MM:SS", время клиники (Алматы, +05:00) ---
const TZ_OFFSET_MS = 5 * 3600 * 1000;

function parseMac(s: string): Date | null {
  const m = (s || "").match(
    /^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2}):(\d{2})$/,
  );
  if (!m) return null;
  const [, dd, mm, yyyy, h, mi, se] = m;
  const d = new Date(`${yyyy}-${mm}-${dd}T${h}:${mi}:${se}+05:00`);
  return isNaN(d.getTime()) ? null : d;
}
function fmtMac(d: Date): string {
  const a = new Date(d.getTime() + TZ_OFFSET_MS); // стенные часы Алматы в UTC-полях
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(a.getUTCDate())}.${p(a.getUTCMonth() + 1)}.${a.getUTCFullYear()} ${p(a.getUTCHours())}:${p(a.getUTCMinutes())}:${p(a.getUTCSeconds())}`;
}
function addMinutes(macStart: string, min: number): string | null {
  const d = parseMac(macStart);
  if (!d) return null;
  return fmtMac(new Date(d.getTime() + min * 60000));
}
function withinFreeWindow(
  start: string,
  end: string,
  windows: { from: string; to: string }[],
): boolean {
  const s = parseMac(start);
  const e = parseMac(end);
  if (!s || !e || e <= s) return false;
  return windows.some((w) => {
    const wf = parseMac(w.from);
    const wt = parseMac(w.to);
    return wf && wt && s >= wf && e <= wt;
  });
}

// Разворачиваем свободные интервалы в конкретные времена начала (шаг stepMin).
function expandSlots(
  windows: { from: string; to: string }[],
  stepMin = 30,
  maxSlots = 60,
): string[] {
  const out: string[] = [];
  const stepMs = stepMin * 60000;
  for (const w of windows) {
    let s = parseMac(w.from);
    const e = parseMac(w.to);
    if (!s || !e) continue;
    while (s.getTime() + stepMs <= e.getTime() && out.length < maxSlots) {
      out.push(fmtMac(s));
      s = new Date(s.getTime() + stepMs);
    }
    if (out.length >= maxSlots) break;
  }
  return out;
}

export const bookingTools: ChatCompletionTool[] = [
  {
    type: "function",
    function: {
      name: "list_doctors",
      description:
        "Получить список врачей клиники (id, имя, специальности). Вызывай, чтобы узнать каких врачей можно предложить.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  },
  {
    type: "function",
    function: {
      name: "get_free_slots",
      description:
        "Список КОНКРЕТНЫХ свободных времён начала приёма у врача (шаг 30 минут), формат 'DD.MM.YYYY HH:MM:SS'. doctor_id из list_doctors. Любое время из этого списка доступно для записи. Сверяйся тут перед предложением/записью — не выдумывай.",
      parameters: {
        type: "object",
        properties: {
          doctor_id: { type: "integer" },
          date: {
            type: "string",
            description:
              "День в формате DD.MM.YYYY. Если пациент назвал день — ОБЯЗАТЕЛЬНО укажи его (вернутся слоты только на этот день).",
          },
        },
        required: ["doctor_id"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "book_appointment",
      description:
        "Записать пациента к врачу. Вызывай ТОЛЬКО после того как пациент подтвердил врача, дату и время. Телефон берётся автоматически из WhatsApp. start строго в формате 'DD.MM.YYYY HH:MM:SS' и обязан попадать в свободное окно.",
      parameters: {
        type: "object",
        properties: {
          doctor_id: { type: "integer" },
          patient_name: { type: "string", description: "Имя пациента" },
          start: { type: "string", description: "DD.MM.YYYY HH:MM:SS" },
          duration_minutes: {
            type: "integer",
            description: "длительность, по умолчанию 30",
          },
          complaint: { type: "string", description: "жалоба/причина (необязательно)" },
        },
        required: ["doctor_id", "patient_name", "start"],
      },
    },
  },
];

export type BookingCtx = {
  token: string;
  tenantId: string;
  customerPhone: string; // в формате +7...
  conversationId: string;
};

export async function runBookingTool(
  ctx: BookingCtx,
  name: string,
  args: Record<string, unknown>,
): Promise<string> {
  if (name === "list_doctors") {
    const docs = await findDoctors(ctx.token);
    return JSON.stringify(
      docs.map((d) => ({
        id: d.id,
        name: d.name,
        specialties: (d.specialnosti ?? []).map((s) => s.name),
      })),
    );
  }

  if (name === "get_free_slots") {
    let windows = await getFreeTime(ctx.token, Number(args.doctor_id));
    const date = args.date ? String(args.date) : null;
    if (date) windows = windows.filter((w) => (w.from ?? "").startsWith(date));
    return JSON.stringify(expandSlots(windows, 30, 60));
  }

  if (name === "book_appointment") {
    const doctorId = Number(args.doctor_id);
    const start = String(args.start ?? "");
    const dur = Number(args.duration_minutes ?? 30) || 30;
    const patientName = String(args.patient_name ?? "").trim();
    const complaint = args.complaint ? String(args.complaint) : undefined;

    const end = addMinutes(start, dur);
    if (!end) {
      return JSON.stringify({
        ok: false,
        error: "Неверный формат времени. Нужен 'DD.MM.YYYY HH:MM:SS'.",
      });
    }
    if (!patientName) {
      return JSON.stringify({ ok: false, error: "Нужно имя пациента." });
    }

    // ГАРД: время обязано быть в свободном окне (защита от выдуманных слотов)
    const windows = await getFreeTime(ctx.token, doctorId);
    if (!withinFreeWindow(start, end, windows)) {
      return JSON.stringify({
        ok: false,
        error:
          "Это время недоступно/занято. Предложи пациенту другое время из свободных окон (get_free_slots).",
      });
    }

    // имя врача — для подтверждения и хранения
    let doctorName = String(doctorId);
    try {
      const docs = await findDoctors(ctx.token);
      doctorName = docs.find((d) => d.id === doctorId)?.name ?? doctorName;
    } catch {
      // не критично
    }

    const patientId = await findOrCreatePatient(
      ctx.token,
      patientName,
      ctx.customerPhone,
    );
    const zapis = await addZapis(ctx.token, {
      doctor: doctorId,
      patient: patientId,
      start,
      end,
      zhaloba: complaint,
    });

    const toIso = (mac: string) => {
      const d = parseMac(mac);
      return d ? d.toISOString() : null;
    };
    await supabase.from("bookings").insert({
      tenant_id: ctx.tenantId,
      conversation_id: ctx.conversationId,
      customer_phone: ctx.customerPhone,
      customer_name: patientName,
      crm_appointment_id: String(zapis.id),
      doctor_id: String(doctorId),
      doctor_name: doctorName,
      service: complaint ?? null,
      starts_at: toIso(start),
      ends_at: toIso(end),
      status: "confirmed",
      raw: zapis as Record<string, unknown>,
    });

    return JSON.stringify({
      ok: true,
      appointment_id: zapis.id,
      doctor_name: doctorName,
      start,
      end,
      cabinet: zapis.cabinet ?? null,
    });
  }

  return JSON.stringify({ ok: false, error: "unknown tool" });
}
