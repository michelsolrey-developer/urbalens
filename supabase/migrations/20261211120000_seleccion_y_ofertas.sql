-- Selección de candidatos y negociación: ofertas y contraofertas, candidato elegido y enlace para el propietario.

-- Ofertas de un interesado por un inmueble y contraofertas del propietario (cadena con parent_id).
create table if not exists public.agency_offers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  lead_id uuid not null references public.agency_leads(id) on delete cascade,
  parent_id uuid references public.agency_offers(id) on delete set null,
  party text not null default 'interesado' check (party in ('interesado', 'propietario')),
  amount numeric not null check (amount > 0 and amount < 100000000),
  financing text check (financing in ('contado', 'hipoteca_aprobada', 'hipoteca_en_estudio', 'sin_definir')),
  move_in date,
  deposit_months numeric check (deposit_months >= 0 and deposit_months <= 12),
  conditions text check (length(conditions) <= 1000),
  valid_until date,
  status text not null default 'abierta' check (status in ('abierta', 'aceptada', 'rechazada', 'retirada', 'superada')),
  created_by uuid,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  decided_via text check (decided_via in ('panel', 'propietario'))
);
create index if not exists agency_offers_asset_idx on public.agency_offers (asset_id, created_at desc);
create index if not exists agency_offers_lead_idx on public.agency_offers (lead_id);
alter table public.agency_offers enable row level security;
create policy "ofertas: miembros leen" on public.agency_offers for select to authenticated using (public.is_agency_member(agency_id));

-- El candidato que la agencia elige para el inmueble (y por qué).
alter table public.agency_assets
  add column if not exists chosen_lead_id uuid references public.agency_leads(id) on delete set null,
  add column if not exists chosen_at timestamptz,
  add column if not exists chosen_by uuid,
  add column if not exists chosen_reason text check (length(chosen_reason) <= 500);

-- Enlace para el propietario: ve la terna de candidatos (sin datos personales de más) y elige, o sigue la gestión.
create table if not exists public.agency_owner_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  contact_id uuid references public.agency_contacts(id) on delete set null,
  purpose text not null check (purpose in ('seleccion', 'gestion')),
  lead_ids uuid[] not null default '{}',
  note text check (length(note) <= 1000),
  decision jsonb,
  views integer not null default 0,
  viewed_at timestamptz,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index if not exists agency_owner_links_asset_idx on public.agency_owner_links (asset_id, created_at desc);
alter table public.agency_owner_links enable row level security;
create policy "enlaces propietario: miembros leen" on public.agency_owner_links for select to authenticated using (public.is_agency_member(agency_id));
