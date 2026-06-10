# Dental SaaS — WhatsApp AI receptionist + MacDent booking

Мульти-тенантный SaaS: клиники подключают WhatsApp-номер, ИИ (RAG на OpenAI)
консультирует клиентов и записывает их в CRM **MacDent**, проверяя реальные
свободные слоты. Управление — из одной админ-панели владельца.

## Архитектура (всё на одном DigitalOcean дроплете)

- **Evolution API** (self-hosted, Baileys) — WhatsApp-шлюз, мульти-инстанс.
- **Postgres + Redis** (контейнеры) — БД/кэш для Evolution + очередь BullMQ.
- **Supabase** (внешний) — основная БД приложения (тенанты, диалоги, записи,
  база знаний на pgvector), Auth для входа владельца.
- **Backend-оркестратор** (Node + TS) — вебхуки, очередь (дебаунс, имитация
  печати, rate-limit), RAG, OpenAI, интеграция MacDent.
- **Admin-панель** (Next.js + Tailwind + shadcn/ui) — дашборд, клиенты, QR.
- **Caddy** — реверс-прокси + авто-HTTPS.

## Структура

- `infra/` — docker-compose, конфиги Caddy, пример .env. Реальный `.env`
  живёт только на сервере (секреты не в git).

## Домены

- `panel.gtmproduction.xyz` — админ-панель
- `api.gtmproduction.xyz` — приём вебхуков (MacDent)
- Evolution API — только внутри сервера (наружу не выставлен)

> Деплой и сервер: DigitalOcean droplet `YOUR_SERVER_IP`.
