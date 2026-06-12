-- ============================================================
-- 0001_init.sql — начальная схема Dental SaaS (Supabase / Postgres)
-- Мульти-тенант: всё скоупится по tenant_id.
-- Бэкенд ходит через service_role (обходит RLS),
-- админ-панель — под аккаунтом владельца (authenticated).
-- ============================================================

create extension if not exists pgcrypto;
create extension if not exists vector;

-- авто-обновление updated_at
create or replace function public.set_updated_at()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at = now();
  return new;
end; $$;

-- 1) КЛИНИКИ (тенанты)
create table if not exists public.tenants (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  niche       text not null default 'dental',
  status      text not null default 'active' check (status in ('active','paused','disabled')),
  timezone    text not null default 'Asia/Almaty',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create or replace trigger trg_tenants_updated before update on public.tenants
  for each row execute function public.set_updated_at();

-- 2) WHATSAPP-ИНСТАНСЫ
create table if not exists public.whatsapp_instances (
  id                       uuid primary key default gen_random_uuid(),
  tenant_id                uuid not null references public.tenants(id) on delete cascade,
  evolution_instance_name  text not null unique,
  phone_number             text,
  status                   text not null default 'created'
                             check (status in ('created','qr','connected','disconnected')),
  last_connected_at        timestamptz,
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);
create index if not exists idx_wa_tenant on public.whatsapp_instances(tenant_id);
create or replace trigger trg_wa_updated before update on public.whatsapp_instances
  for each row execute function public.set_updated_at();

-- 3) КЛЮЧИ CRM (MacDent) — токен шифруется на стороне бэкенда
create table if not exists public.crm_credentials (
  id                      uuid primary key default gen_random_uuid(),
  tenant_id               uuid not null unique references public.tenants(id) on delete cascade,
  provider                text not null default 'macdent',
  base_url                text not null default 'https://api-developer.macdent.kz',
  access_token_encrypted  text not null,
  default_filial_id       text,
  meta                    jsonb not null default '{}',
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);
create or replace trigger trg_crm_updated before update on public.crm_credentials
  for each row execute function public.set_updated_at();

-- 4) ИИ-КОНФИГ (на тенанта)
create table if not exists public.ai_config (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null unique references public.tenants(id) on delete cascade,
  model            text not null default 'gpt-4o-mini',
  system_prompt    text,
  temperature      numeric not null default 0.3,
  language         text not null default 'ru',
  typing_min_ms    int not null default 1500,
  typing_max_ms    int not null default 4500,
  debounce_seconds int not null default 6,
  memory_messages  int not null default 15,
  enabled          boolean not null default true,
  test_number      text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create or replace trigger trg_ai_updated before update on public.ai_config
  for each row execute function public.set_updated_at();

-- 5) ДОКУМЕНТЫ БАЗЫ ЗНАНИЙ
create table if not exists public.knowledge_documents (
  id          uuid primary key default gen_random_uuid(),
  tenant_id   uuid not null references public.tenants(id) on delete cascade,
  title       text,
  source      text not null default 'manual',
  created_at  timestamptz not null default now()
);
create index if not exists idx_kdoc_tenant on public.knowledge_documents(tenant_id);

-- 6) ЧАНКИ БАЗЫ ЗНАНИЙ (RAG). embedding 1536 = OpenAI text-embedding-3-small
create table if not exists public.knowledge_chunks (
  id           uuid primary key default gen_random_uuid(),
  tenant_id    uuid not null references public.tenants(id) on delete cascade,
  document_id  uuid not null references public.knowledge_documents(id) on delete cascade,
  content      text not null,
  embedding    vector(1536),
  metadata     jsonb not null default '{}',
  created_at   timestamptz not null default now()
);
create index if not exists idx_kchunk_tenant on public.knowledge_chunks(tenant_id);
create index if not exists idx_kchunk_embedding on public.knowledge_chunks
  using hnsw (embedding vector_cosine_ops);

-- 7) ДИАЛОГИ (один на пару клиника↔клиент)
create table if not exists public.conversations (
  id              uuid primary key default gen_random_uuid(),
  tenant_id       uuid not null references public.tenants(id) on delete cascade,
  customer_phone  text not null,
  customer_name   text,
  status          text not null default 'open' check (status in ('open','closed','handoff')),
  last_message_at timestamptz,
  created_at      timestamptz not null default now(),
  unique (tenant_id, customer_phone)
);
create index if not exists idx_conv_tenant on public.conversations(tenant_id);

-- 8) СООБЩЕНИЯ
create table if not exists public.messages (
  id               uuid primary key default gen_random_uuid(),
  tenant_id        uuid not null references public.tenants(id) on delete cascade,
  conversation_id  uuid not null references public.conversations(id) on delete cascade,
  role             text not null check (role in ('customer','assistant','system')),
  content          text,
  wa_message_id    text,
  created_at       timestamptz not null default now()
);
create index if not exists idx_msg_conv on public.messages(conversation_id, created_at);
-- защита от дублей входящих (Evolution может прислать вебхук повторно)
create unique index if not exists uq_msg_wa on public.messages(tenant_id, wa_message_id)
  where wa_message_id is not null;

-- 9) ЗАПИСИ НА ПРИЁМ
create table if not exists public.bookings (
  id                  uuid primary key default gen_random_uuid(),
  tenant_id           uuid not null references public.tenants(id) on delete cascade,
  conversation_id     uuid references public.conversations(id) on delete set null,
  customer_phone      text,
  customer_name       text,
  crm_appointment_id  text,
  doctor_id           text,
  doctor_name         text,
  service             text,
  filial_id           text,
  starts_at           timestamptz not null,
  ends_at             timestamptz,
  status              text not null default 'pending'
                        check (status in ('pending','confirmed','cancelled','failed')),
  raw                 jsonb not null default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index if not exists idx_book_tenant on public.bookings(tenant_id);
create or replace trigger trg_book_updated before update on public.bookings
  for each row execute function public.set_updated_at();

-- RAG: поиск похожих чанков по косинусной близости в пределах тенанта
create or replace function public.match_knowledge_chunks(
  p_tenant uuid,
  p_query_embedding vector(1536),
  p_match_count int default 5
) returns table (id uuid, content text, metadata jsonb, similarity float)
language sql stable set search_path = public, extensions as $$
  select c.id, c.content, c.metadata,
         1 - (c.embedding <=> p_query_embedding) as similarity
  from public.knowledge_chunks c
  where c.tenant_id = p_tenant and c.embedding is not null
  order by c.embedding <=> p_query_embedding
  limit p_match_count;
$$;

-- ============================================================
-- RLS включён на всех таблицах БЕЗ политик => deny by default.
-- Доступ к данным только через service_role (серверная сторона
-- панели/бэкенда), который обходит RLS. anon/authenticated из
-- браузера данные не видят — так безопаснее для медданных.
-- (на будущее: при логине клиник добавим SELECT-политики со скоупом
--  по tenant_id для Realtime/клиентского доступа)
-- ============================================================
do $$
declare t text;
begin
  foreach t in array array[
    'tenants','whatsapp_instances','crm_credentials','ai_config',
    'knowledge_documents','knowledge_chunks','conversations','messages','bookings'
  ] loop
    execute format('alter table public.%I enable row level security;', t);
  end loop;
end $$;
