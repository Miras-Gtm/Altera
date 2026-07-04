# Altera — AI Receptionist for Clinics (WhatsApp + CRM booking)

> Multi-tenant SaaS that puts an AI administrator inside a clinic's WhatsApp: it answers
> patients 24/7 in their own language and **books appointments straight into the clinic's
> CRM**, checking real free slots with a double-booking guard.

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-000?logo=next.js&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?logo=node.js&logoColor=white)
![Fastify](https://img.shields.io/badge/Fastify-000?logo=fastify&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![Postgres](https://img.shields.io/badge/pgvector-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-FF4438?logo=redis&logoColor=white)
![OpenAI](https://img.shields.io/badge/OpenAI-412991?logo=openai&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?logo=docker&logoColor=white)

---

## The problem

Clinics lose patients who message on WhatsApp in the evening, at night, or on weekends —
when no administrator is online. People don't wait; they book somewhere else. Front desks
are also buried in repetitive questions (price, address, "any slots tomorrow?") and manual
scheduling that causes errors and double-bookings.

## What it does

**Altera** is a virtual receptionist — not a button-based chatbot. It understands natural
language (text **and** voice notes), answers from each clinic's own knowledge base, and
drives the conversation to a booked appointment in the clinic's CRM. When a human is needed,
it steps aside for the live administrator.

The AI "brain" is channel-agnostic and multi-tenant — the same pipeline serves every clinic,
and new messaging channels or CRMs plug in as adapters.

## Key features

- 🗓️ **Real appointment booking** — matches doctor to service, reads **real free slots** from
  the CRM, creates/finds the patient by phone, and books with a **double-booking guard**.
- 🌐 **Multilingual** — replies in the patient's language (Kazakh / Russian / …) automatically.
- 🎙️ **Voice notes** — transcribes incoming voice messages and answers them.
- 📚 **Per-clinic knowledge base** — text/PDF ingested → chunked → embedded (pgvector) →
  semantic RAG, so answers are accurate and never hallucinate prices.
- 🤝 **Human handoff** — when a live admin replies manually, the AI pauses that conversation
  and resumes only if the admin goes quiet (per-conversation, not global).
- ⚙️ **Per-clinic configuration** — system prompt, model, memory window, typing simulation,
  debounce, and a test mode (bot replies only to a test number until you go live).
- 🛡️ **Anti-ban behavior** — typing simulation and debounced message batching for a natural,
  safe presence on WhatsApp.
- 🧑‍💼 **Single-owner admin panel** — onboard a clinic, link WhatsApp by QR, connect the CRM,
  upload the knowledge base, and watch live connection status.

## Architecture

```mermaid
flowchart LR
    P["Patient · WhatsApp"] --> E["Evolution API<br/>(Baileys gateway)"]
    E -- webhook --> B["Backend orchestrator<br/>Fastify + BullMQ"]
    B <--> R[("Redis<br/>queue + cache")]
    B <--> S[("Supabase<br/>Postgres + pgvector")]
    B --> AI["OpenAI<br/>chat · embeddings · transcription"]
    B --> CRM["Clinic CRM<br/>(MacDent)"]
    B -- reply --> E --> P
    Owner["Clinic owner"] --> Panel["Admin panel<br/>Next.js"]
    Panel <--> S
    Panel --> E
```

**Message flow:** incoming WhatsApp message → Evolution webhook → backend enqueues with a
per-clinic **debounce** (rapid messages merge into one) → worker pulls tenant config + CRM
token → **RAG** over the knowledge base → OpenAI chat with **booking tools** → reply sent back
with a human-like typing delay → stored for context and handoff detection.

## Tech stack

| Layer | Tech |
|---|---|
| Admin panel | Next.js 16, React 19, Tailwind v4, shadcn/ui, Supabase Auth |
| Backend | Node.js + TypeScript, Fastify, BullMQ, ioredis, OpenAI SDK |
| Data | Supabase (Postgres + **pgvector** + RLS), Redis |
| Messaging | Evolution API (self-hosted WhatsApp gateway, Baileys) |
| AI | OpenAI — chat, `text-embedding-3-small`, speech-to-text |
| Infra | Docker Compose, Caddy (auto-HTTPS), DigitalOcean |

## Repository structure

```
admin/     Next.js owner panel (clinics, WhatsApp QR, knowledge base, AI settings, CRM)
backend/   Fastify orchestrator — webhooks, queue, RAG, booking tools, MacDent adapter
db/        SQL migrations (tenants, ai_config, knowledge, conversations, bookings)
infra/     docker-compose, Caddyfile, .env examples (real secrets never committed)
```

## Security & reliability

- **Clinic CRM tokens encrypted at rest** (AES-256-GCM; key in env, not in DB).
- **Owner-only panel access** — allowlist enforced in middleware + server actions; RLS is
  deny-by-default (data reachable only via server-side service role).
- **Daily backups** — app data, WhatsApp session state, and server config, with rotation.
- **Resilient WhatsApp sessions** — persisted in the DB; survive container restarts and
  auto-reconnect without re-scanning a QR code.
- **Graceful degradation** — if CRM decryption fails, the bot still consults but skips booking
  instead of going silent.
- No secrets in the repo — every `.env` is git-ignored; only `.env.example` templates are tracked.

## Status & roadmap

Working multi-tenant MVP running in production for a pilot. On the roadmap:
appointment reminders (anti no-show), patient reactivation, ROI analytics, Instagram Direct
& Telegram channels, voice replies (TTS), and multi-CRM adapters.

---

*Built solo — architecture, backend, panel, AI pipeline, and infrastructure.*
