-- Gestión del alquiler tras la firma: cobros, actualizaciones de renta, incidencias con aprobación del
-- propietario e informe mensual al propietario (redactado por la IA, aprobado por una persona).

alter table public.agencies add column if not exists incident_threshold numeric not null default 300 check (incident_threshold >= 0);

create table if not exists public.agency_rent_payments (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  period date not null,                       -- primer día del mes
  amount_due numeric not null check (amount_due >= 0),
  amount_paid numeric not null default 0 check (amount_paid >= 0),
  paid_at date,
  note text check (length(note) <= 500),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (contract_id, period)
);
create index if not exists agency_rent_payments_agency_idx on public.agency_rent_payments (agency_id, period desc);

create table if not exists public.agency_rent_updates (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  effective_date date not null,
  old_rent numeric not null check (old_rent > 0),
  new_rent numeric not null check (new_rent > 0),
  pct numeric not null,
  index_name text not null check (index_name in ('ipc', 'irav', 'pactado', 'otro')),
  index_ref text check (length(index_ref) <= 300),  -- periodo y fuente que ha consultado la persona
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_rent_updates_contract_idx on public.agency_rent_updates (contract_id, effective_date desc);

create table if not exists public.agency_incidents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  contract_id uuid references public.agency_contracts(id) on delete set null,
  title text not null check (length(title) between 3 and 160),
  description text check (length(description) <= 2000),
  reported_by text not null default 'inquilino' check (reported_by in ('inquilino', 'propietario', 'agencia')),
  urgency text not null default 'normal' check (urgency in ('normal', 'urgente')),
  status text not null default 'abierta' check (status in ('abierta', 'aprobacion', 'aprobada', 'rechazada', 'en_curso', 'resuelta')),
  supplier text check (length(supplier) <= 160),
  cost_estimate numeric check (cost_estimate is null or cost_estimate >= 0),
  cost_final numeric check (cost_final is null or cost_final >= 0),
  payer text check (payer in ('propietario', 'inquilino', 'comunidad', 'seguro')),
  owner_decision jsonb,                        -- {approved, comment, at, via}
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists agency_incidents_asset_idx on public.agency_incidents (asset_id, created_at desc);
create index if not exists agency_incidents_agency_idx on public.agency_incidents (agency_id, status);

create table if not exists public.agency_owner_reports (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  period date not null,                        -- mes del informe (primer día)
  data jsonb not null default '{}'::jsonb,     -- cifras del mes, calculadas, no por la IA
  draft text check (length(draft) <= 6000),
  status text not null default 'borrador' check (status in ('borrador', 'aprobado', 'enviado')),
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  sent_via text check (sent_via in ('correo', 'manual')),
  created_at timestamptz not null default now(),
  unique (contract_id, period)
);

alter table public.agency_rent_payments enable row level security;
alter table public.agency_rent_updates enable row level security;
alter table public.agency_incidents enable row level security;
alter table public.agency_owner_reports enable row level security;
create policy "cobros: miembros leen" on public.agency_rent_payments for select to authenticated using (public.is_agency_member(agency_id));
create policy "actualizaciones: miembros leen" on public.agency_rent_updates for select to authenticated using (public.is_agency_member(agency_id));
create policy "incidencias: miembros leen" on public.agency_incidents for select to authenticated using (public.is_agency_member(agency_id));
create policy "informes propietario: miembros leen" on public.agency_owner_reports for select to authenticated using (public.is_agency_member(agency_id));
