-- «Pepino» (2): agentes configurables por agencia. Instrucciones en texto, reglas entendidas, autonomía por acción,
-- versiones con historial y registro de cada acción del agente (para auditar y ganar confianza).

create table if not exists public.agency_agents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  kind text not null check (kind in ('interesados', 'documentacion', 'visitas', 'anuncios', 'captacion', 'seguimiento')),
  enabled boolean not null default false,
  instructions text not null default '',
  rules jsonb not null default '{}',        -- lo que ha entendido de las instrucciones (validado)
  autonomy jsonb not null default '{}',     -- acción → borrador | aprobacion | automatico
  version int not null default 1,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (agency_id, kind)
);
create index if not exists agency_agents_updated_by_idx on public.agency_agents (updated_by);
alter table public.agency_agents enable row level security;

create table if not exists public.agency_agent_versions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agency_agents(id) on delete cascade,
  version int not null,
  instructions text not null,
  rules jsonb not null,
  autonomy jsonb not null,
  note text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (agent_id, version)
);
create index if not exists agency_agent_versions_created_by_idx on public.agency_agent_versions (created_by);
alter table public.agency_agent_versions enable row level security;

-- Cada cosa que hace o propone un agente: qué, a quién, por qué y en qué estado está.
create table if not exists public.agency_agent_runs (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  agent_kind text not null,
  agent_version int not null,
  lead_id uuid references public.agency_leads(id) on delete cascade,
  contact_id uuid references public.agency_contacts(id) on delete cascade,
  asset_id uuid references public.agency_assets(id) on delete set null,
  action text not null,                     -- pedir_documentos | no_encaja | proponer_visita | alternativa | revisar
  decision text not null,                   -- frase corta: qué haría y por qué
  draft text,                               -- borrador del mensaje al interesado
  status text not null default 'propuesta' check (status in ('ensayo', 'propuesta', 'aprobada', 'enviada', 'descartada')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists agency_agent_runs_agency_idx on public.agency_agent_runs (agency_id, created_at desc);
create index if not exists agency_agent_runs_pending_idx on public.agency_agent_runs (agency_id) where status = 'propuesta';
create index if not exists agency_agent_runs_lead_idx on public.agency_agent_runs (lead_id);
create index if not exists agency_agent_runs_contact_idx on public.agency_agent_runs (contact_id);
create index if not exists agency_agent_runs_asset_idx on public.agency_agent_runs (asset_id);
create index if not exists agency_agent_runs_decided_by_idx on public.agency_agent_runs (decided_by);
alter table public.agency_agent_runs enable row level security;
