import type { ChatCompletionMessageParam } from "openai/resources/chat/completions";
import { supabase } from "./supabase";
import { openai } from "./openai";
import { retrieveContext } from "./rag";
import { sendText } from "./evolution";
import { bookingTools, runBookingTool, type BookingCtx } from "./booking";
import { isHumanActive, recordAiSent } from "./handoff";
import { decryptSecret } from "./crypto";

const DEFAULT_PROMPT =
  "Ты — вежливый ассистент-администратор стоматологической клиники. " +
  "Отвечай кратко, помогай узнать цены/адрес/услуги и записаться на приём. " +
  "Если не знаешь точную информацию (цена, адрес, врач) — не выдумывай, скажи, что уточнишь.";

type AiConfig = {
  enabled?: boolean;
  model?: string;
  system_prompt?: string | null;
  temperature?: number;
  typing_min_ms?: number;
  typing_max_ms?: number;
  test_number?: string | null;
  memory_messages?: number;
};

type ConvRow = {
  id: string;
  status?: string | null;
  last_human_at?: string | null;
};

async function upsertConversation(
  tenantId: string,
  phone: string,
  name?: string,
): Promise<ConvRow> {
  const { data: existing } = await supabase
    .from("conversations")
    .select("id,status,last_human_at")
    .eq("tenant_id", tenantId)
    .eq("customer_phone", phone)
    .maybeSingle();
  if (existing) return existing as ConvRow;

  const { data, error } = await supabase
    .from("conversations")
    .insert({ tenant_id: tenantId, customer_phone: phone, customer_name: name ?? null })
    .select("id,status,last_human_at")
    .single();
  if (error) throw new Error(`conversation insert: ${error.message}`);
  return data as ConvRow;
}

export async function processConversation(
  tenantId: string,
  instance: string,
  customerJid: string,
  combinedText: string,
  pushName?: string,
): Promise<void> {
  const { data: ai } = (await supabase
    .from("ai_config")
    .select("*")
    .eq("tenant_id", tenantId)
    .maybeSingle()) as { data: AiConfig | null };

  if (ai?.enabled === false) return;

  const model = ai?.model ?? "gpt-4o-mini";
  const systemPrompt = ai?.system_prompt || DEFAULT_PROMPT;
  const temperature = ai?.temperature ?? 0.3;
  const typingMin = ai?.typing_min_ms ?? 1500;
  const typingMax = ai?.typing_max_ms ?? 4500;
  // сколько последних сообщений ИИ держит в памяти (настройка клиники, дефолт 15)
  const memoryN = Math.min(50, Math.max(2, Math.round(ai?.memory_messages ?? 15)));

  const phone = customerJid.split("@")[0];

  // тест-режим клиники: если задан тестовый номер — отвечаем только ему
  const testNum = (ai?.test_number ?? "").replace(/\D/g, "");
  if (testNum && phone.replace(/\D/g, "") !== testNum) return;

  const conv = await upsertConversation(tenantId, phone, pushName);

  // токен CRM клиники (если подключён MacDent) — включает запись на приём
  const { data: cred } = await supabase
    .from("crm_credentials")
    .select("access_token_encrypted")
    .eq("tenant_id", tenantId)
    .maybeSingle();
  let macToken: string | null = null;
  const rawToken = (cred?.access_token_encrypted as string | undefined) ?? null;
  if (rawToken) {
    try {
      macToken = decryptSecret(rawToken);
    } catch (e) {
      // ключ не совпал/повреждён — деградируем мягко: бот консультирует, но не пишет в CRM
      console.error("CRM token decrypt failed for tenant", tenantId, e);
      macToken = null;
    }
  }

  // сохраняем входящее
  await supabase.from("messages").insert({
    tenant_id: tenantId,
    conversation_id: conv.id,
    role: "customer",
    content: combinedText,
  });

  // если в диалоге сейчас живой администратор — ИИ молчит.
  // если администратор молчит дольше handoffMinutes — ИИ продолжает.
  if (isHumanActive(conv.status, conv.last_human_at)) {
    return;
  }
  if (conv.status === "handoff") {
    await supabase
      .from("conversations")
      .update({ status: "open" })
      .eq("id", conv.id);
  }

  // история по возрастанию — уже включает текущее сообщение.
  // память ИИ = последние memoryN сообщений (настройка клиники ai_config.memory_messages)
  const { data: recent } = await supabase
    .from("messages")
    .select("role,content")
    .eq("conversation_id", conv.id)
    .order("created_at", { ascending: false })
    .limit(memoryN);
  const hist = (recent ?? []).slice().reverse();

  // RAG
  const ctx = await retrieveContext(tenantId, combinedText, 5);
  const contextBlock = ctx.length
    ? `\n\nИнформация о клинике (опирайся на неё, не выдумывай цены и факты):\n- ${ctx.join("\n- ")}`
    : "";

  const nowAlmaty = new Date(Date.now() + 5 * 3600 * 1000);
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const today = `${pad2(nowAlmaty.getUTCDate())}.${pad2(nowAlmaty.getUTCMonth() + 1)}.${nowAlmaty.getUTCFullYear()}`;

  const bookingInstr = macToken
    ? "\n\nЗАПИСЬ НА ПРИЁМ. Единственный источник правды о врачах, их специальностях, свободном времени и самой записи — инструменты list_doctors, get_free_slots, book_appointment. НИКОГДА не называй врачей и расписание из базы знаний/контекста выше (там бывает устаревшее/неверное) — если речь о враче или записи, ОБЯЗАТЕЛЬНО сначала вызови list_doctors и опирайся только на его ответ. Если пациент назвал врача — найди его через list_doctors (учитывай разные формы фамилии). Если пациент назвал услугу (брекеты, имплант, чистка и т.п.) — подбирай врача по подходящей специальности из list_doctors (брекеты → ортодонтия; имплантация → хирургия/имплантология; и т.п.), не предлагай врача не той специальности. Свободное время бери только из get_free_slots, не выдумывай. get_free_slots возвращает СПИСОК конкретных свободных времён начала (шаг 30 мин); если пациент назвал день — ОБЯЗАТЕЛЬНО передай его параметром date (DD.MM.YYYY). НЕ вываливай весь список времён простынёй — это перегружает пациента: назови 2–3 ближайших свободных ДНЯ и спроси, какой день удобен; конкретные времена показывай только на выбранный пациентом день. Если запрошенное пациентом время есть в этом списке — записывай именно на него, не отказывай и не подменяй без причины. Перед book_appointment подтверди с пациентом врача, дату и время и узнай имя пациента. Телефон не спрашивай — он из WhatsApp. После записи кратко подтверди детали (ОБЯЗАТЕЛЬНО назови врача, дату, время, кабинет). ВАЖНО: после успешной записи она ОФОРМЛЕНА. На дальнейшие вопросы пациента об этой записи (например «к какому врачу?», «во сколько?») отвечай из её деталей, НЕ вызывай get_free_slots заново и НЕ предлагай другое время. Перепроверяй слоты только если пациент явно хочет перенести или отменить запись."
    : "";

  const messages: ChatCompletionMessageParam[] = [
    {
      role: "system",
      content:
        `Сегодня ${today} (формат ДД.ММ.ГГГГ).\n` +
        systemPrompt +
        "\n\nЯЗЫК: отвечай на том же языке, на котором написал пациент (казахский, русский и т.д.). Если пациент сменил язык — перейди на него." +
        "\n\nОтвечай на ТЕКУЩИЙ вопрос пациента полностью и кратко. Цены и услуги бери только из информации о клинике ниже; если её там нет — честно скажи, что уточнишь, и не выдумывай. НЕ переноси даты, время и имя врача из прошлых сообщений, если пациент спрашивает заново или о другом." +
        contextBlock +
        bookingInstr,
    },
    ...(hist ?? []).map((m): ChatCompletionMessageParam => {
      const role =
        m.role === "customer" ? "user" : m.role === "assistant" ? "assistant" : "system";
      return { role, content: m.content ?? "" } as ChatCompletionMessageParam;
    }),
  ];

  const bookCtx: BookingCtx | null = macToken
    ? {
        token: macToken,
        tenantId,
        customerPhone: "+" + phone,
        conversationId: conv.id,
      }
    : null;

  let reply = "";
  try {
    // цикл вызова инструментов (max 8 шагов). На последнем шаге — без инструментов,
    // чтобы модель ОБЯЗАТЕЛЬНО дала текстовый ответ, а не зациклилась.
    for (let step = 0; step < 8; step++) {
      const useTools = !!bookCtx && step < 7;
      const completion = await openai.chat.completions.create({
        model,
        temperature,
        messages,
        ...(useTools ? { tools: bookingTools } : {}),
      });
      const msg = completion.choices[0]?.message;
      if (!msg) break;

      if (useTools && msg.tool_calls?.length) {
        messages.push(msg);
        for (const tc of msg.tool_calls) {
          console.log("tool:", tc.function.name, tc.function.arguments);
          let result: string;
          try {
            const args = JSON.parse(tc.function.arguments || "{}");
            result = await runBookingTool(bookCtx, tc.function.name, args);
          } catch (e) {
            console.error("tool error:", tc.function.name, e);
            result = JSON.stringify({ ok: false, error: String(e) });
          }
          messages.push({
            role: "tool",
            tool_call_id: tc.id,
            content: result,
          });
        }
        continue;
      }

      reply = msg.content?.trim() ?? "";
      break;
    }
  } catch (e) {
    console.error("openai/tool error:", e);
  }

  // никогда не молчим
  if (!reply) {
    console.warn("empty reply -> fallback for tenant", tenantId);
    reply =
      "Извините, не получилось обработать запрос с первого раза. Подскажите, пожалуйста, к какому врачу и на какую дату хотите записаться?";
  }

  // имитация печати: время пропорционально длине ответа, в пределах [min,max]
  const typingMs = Math.min(typingMax, Math.max(typingMin, reply.length * 45));

  try {
    await sendText(instance, customerJid, reply, typingMs);
    await recordAiSent(instance, reply); // чтобы не принять свой ответ за «живого человека»
  } catch (e) {
    console.error("sendText error:", e);
  }

  await supabase.from("messages").insert({
    tenant_id: tenantId,
    conversation_id: conv.id,
    role: "assistant",
    content: reply,
  });
  await supabase
    .from("conversations")
    .update({ last_message_at: new Date().toISOString() })
    .eq("id", conv.id);
}
