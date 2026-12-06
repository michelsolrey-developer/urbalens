-- «Pepino» · base para crecer: conexiones de correo por agencia, cola de trabajos duradera y bandeja.
-- Todas las tablas son solo de servidor (RLS activado sin políticas: nada se lee desde el navegador).

-- Conexiones con proveedores de correo. Hoy solo Google; Microsoft queda pendiente (ver docs/ESTADO.md).
create table if not exists public.agency_connections (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  provider text not null check (provider in ('google', 'microsoft')),
  account_email text not null,
  secret_enc text not null,               -- token de refresco cifrado (AES-256-GCM, clave en CONNECTIONS_KEY)
  scopes text[] not null default '{}',
  status text not null default 'activa' check (status in ('activa', 'revocada', 'error')),
  last_error text,
  sync_cursor text,                       -- Gmail: historyId del último correo procesado
  watch_expires_at timestamptz,           -- Gmail: caducidad del aviso por Pub/Sub (se renueva cada día)
  last_synced_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (agency_id, provider, account_email)
);
create index if not exists agency_connections_created_by_idx on public.agency_connections (created_by);
create index if not exists agency_connections_email_idx on public.agency_connections (provider, lower(account_email));
alter table public.agency_connections enable row level security;

-- Cola de trabajos: cada correo, documento o informe es un trabajo que se reintenta solo
-- y nunca se procesa dos veces (dedupe_key).
create table if not exists public.agent_jobs (
  id bigint generated always as identity primary key,
  agency_id uuid references public.agencies(id) on delete cascade,
  kind text not null,
  payload jsonb not null default '{}',
  dedupe_key text,
  status text not null default 'pendiente' check (status in ('pendiente', 'en_curso', 'hecho', 'fallido')),
  attempts int not null default 0,
  max_attempts int not null default 5,
  run_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create unique index if not exists agent_jobs_dedupe_idx on public.agent_jobs (dedupe_key) where dedupe_key is not null;
create index if not exists agent_jobs_due_idx on public.agent_jobs (run_at) where status = 'pendiente';
create index if not exists agent_jobs_agency_idx on public.agent_jobs (agency_id, created_at desc);
alter table public.agent_jobs enable row level security;

-- Reserva trabajos pendientes sin pisarse entre procesos (SKIP LOCKED). Los que llevan más de
-- 10 minutos «en curso» se consideran caídos y se vuelven a intentar.
create or replace function public.claim_agent_jobs(p_limit int default 10)
returns setof public.agent_jobs
language sql
security definer
set search_path = ''
as $$
  update public.agent_jobs j
     set status = 'en_curso', locked_at = now(), attempts = j.attempts + 1
   where j.id in (
     select id from public.agent_jobs
      where (status = 'pendiente' and run_at <= now())
         or (status = 'en_curso' and locked_at < now() - interval '10 minutes')
      order by run_at
      limit greatest(1, least(p_limit, 50))
      for update skip locked)
  returning j.*;
$$;
revoke execute on function public.claim_agent_jobs(int) from public, anon, authenticated;

-- Bandeja: un registro por correo leído (para no procesarlo dos veces y para el historial del agente).
-- No se guarda el cuerpo del correo: solo lo necesario para auditar qué hizo el agente.
create table if not exists public.agency_inbox_messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  connection_id uuid not null references public.agency_connections(id) on delete cascade,
  provider_id text not null,
  thread_id text,
  from_email text,
  from_name text,
  subject text,
  received_at timestamptz,
  kind text check (kind in ('portal', 'interesado', 'otro')),
  portal text,
  lead_id uuid references public.agency_leads(id) on delete set null,
  processed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (connection_id, provider_id)
);
create index if not exists agency_inbox_messages_agency_idx on public.agency_inbox_messages (agency_id, received_at desc);
create index if not exists agency_inbox_messages_lead_idx on public.agency_inbox_messages (lead_id);
alter table public.agency_inbox_messages enable row level security;
