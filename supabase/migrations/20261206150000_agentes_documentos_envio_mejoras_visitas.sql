-- «Pepino» (3-6): documentos de los interesados, envío desde Urbalens, mejoras propuestas y visitas en jornadas.

-- Datos sacados de los documentos que envía el interesado (nóminas, contratos…). El archivo no se guarda:
-- solo lo necesario para valorar la solvencia, y se borra a los 30 días si el interesado no sigue adelante.
create table if not exists public.agency_lead_documents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  lead_id uuid not null references public.agency_leads(id) on delete cascade,
  kind text not null check (kind in ('dni', 'nomina', 'contrato', 'renta', 'trimestre', 'vida_laboral', 'otro')),
  holder text,                       -- nombre del titular (para sumar ingresos por persona); nunca el número de documento
  net_monthly numeric,               -- ingreso neto mensual (nómina) o equivalente (renta/12)
  period text,                       -- «octubre 2026», «2025»…
  employer text,
  contract_type text,                -- indefinido | temporal | autonomo | otro
  file_name text,
  provider_message_id text,
  expires_at timestamptz not null default (now() + interval '30 days'),
  created_at timestamptz not null default now()
);
create index if not exists agency_lead_documents_lead_idx on public.agency_lead_documents (lead_id);
create index if not exists agency_lead_documents_agency_idx on public.agency_lead_documents (agency_id, created_at desc);
create index if not exists agency_lead_documents_expires_idx on public.agency_lead_documents (expires_at);
alter table public.agency_lead_documents enable row level security;

-- Envío: el mensaje original (para responder en el mismo hilo) y el borrador que escribió el agente
-- (para aprender de lo que la agencia cambia antes de enviar).
alter table public.agency_inbox_messages add column if not exists rfc_message_id text;
alter table public.agency_agent_runs add column if not exists inbox_message_id uuid references public.agency_inbox_messages(id) on delete set null;
alter table public.agency_agent_runs add column if not exists draft_original text;
alter table public.agency_agent_runs add column if not exists sent_via text;   -- gmail | manual
create index if not exists agency_agent_runs_inbox_idx on public.agency_agent_runs (inbox_message_id);

-- Mejoras que propone el agente a partir de lo que funcionó; la agencia las acepta o las descarta.
create table if not exists public.agency_agent_suggestions (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  agent_kind text not null,
  title text not null,
  evidence text not null,
  instruction text not null,         -- frase que se añadiría a las instrucciones
  status text not null default 'pendiente' check (status in ('pendiente', 'aceptada', 'descartada', 'bloqueada')),
  blocked_reason text,
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists agency_agent_suggestions_agency_idx on public.agency_agent_suggestions (agency_id, created_at desc);
create index if not exists agency_agent_suggestions_decided_by_idx on public.agency_agent_suggestions (decided_by);
alter table public.agency_agent_suggestions enable row level security;

-- Visitas en jornadas: horario de la agencia y reservas desde un enlace por interesado.
create table if not exists public.agency_visit_settings (
  agency_id uuid primary key references public.agencies(id) on delete cascade,
  days int[] not null default '{1,2,3,4,5}',      -- 1 = lunes … 7 = domingo
  start_time time not null default '17:00',
  end_time time not null default '20:00',
  slot_minutes int not null default 20 check (slot_minutes between 10 and 120),
  max_per_day int not null default 6 check (max_per_day between 1 and 30),
  updated_at timestamptz not null default now()
);
alter table public.agency_visit_settings enable row level security;

create table if not exists public.agency_visit_links (
  token text primary key,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  lead_id uuid not null references public.agency_leads(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);
create index if not exists agency_visit_links_lead_idx on public.agency_visit_links (lead_id);
create index if not exists agency_visit_links_asset_idx on public.agency_visit_links (asset_id);
create index if not exists agency_visit_links_agency_idx on public.agency_visit_links (agency_id);
alter table public.agency_visit_links enable row level security;

create table if not exists public.agency_visit_bookings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  lead_id uuid references public.agency_leads(id) on delete set null,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  activity_id uuid references public.agency_activities(id) on delete set null,
  starts_at timestamptz not null,
  status text not null default 'reservada' check (status in ('reservada', 'cancelada')),
  created_at timestamptz not null default now()
);
-- Un hueco solo se puede reservar una vez por inmueble.
create unique index if not exists agency_visit_bookings_slot_idx on public.agency_visit_bookings (asset_id, starts_at) where status = 'reservada';
create index if not exists agency_visit_bookings_agency_idx on public.agency_visit_bookings (agency_id, starts_at);
create index if not exists agency_visit_bookings_lead_idx on public.agency_visit_bookings (lead_id);
create index if not exists agency_visit_bookings_activity_idx on public.agency_visit_bookings (activity_id);
alter table public.agency_visit_bookings enable row level security;
