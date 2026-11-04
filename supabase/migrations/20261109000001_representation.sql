-- Representación ante organismos públicos: el propietario apodera a la agencia (Represent@ o REA)
-- y la agencia hace los trámites con su propio certificado digital. Urbalens no guarda certificados.

-- Datos legales de la agencia que figuran como representante.
alter table public.agencies add column if not exists legal_name text;
alter table public.agencies add column if not exists tax_id text;

-- Poderes otorgados por el propietario a la agencia.
create table if not exists public.agency_powers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  contact_id uuid references public.agency_contacts(id) on delete set null,
  token text not null unique,                       -- enlace del propietario con las instrucciones
  scopes text[] not null default '{}',              -- ibi, cedula, catastro
  status text not null default 'pendiente' check (status in ('pendiente', 'declarado', 'verificado', 'rechazado', 'revocado')),
  registries text[] not null default '{}',          -- represent, rea, documento (lo que declara el propietario)
  evidence_file_id uuid references public.agency_files(id) on delete set null,
  expires_at date,
  declared_at timestamptz,
  verified_at timestamptz,
  verified_by uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_powers_asset_idx on public.agency_powers (asset_id, created_at desc);

-- Trámites que hace la agencia como representante.
create table if not exists public.agency_procedures (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  power_id uuid references public.agency_powers(id) on delete set null,
  kind text not null check (kind in ('ibi', 'cedula', 'catastro')),
  status text not null default 'preparado' check (status in ('preparado', 'presentado', 'recibido', 'rechazado')),
  entry_number text,                                -- número de registro de entrada de la sede
  submitted_at timestamptz,
  received_at timestamptz,
  result_file_id uuid references public.agency_files(id) on delete set null,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_procedures_asset_idx on public.agency_procedures (asset_id, created_at desc);

alter table public.agency_files add column if not exists power_id uuid references public.agency_powers(id) on delete set null;

alter table public.agency_powers enable row level security;
alter table public.agency_procedures enable row level security;
create policy "poderes: miembros leen" on public.agency_powers for select to authenticated using (public.is_agency_member(agency_id));
create policy "tramites: miembros leen" on public.agency_procedures for select to authenticated using (public.is_agency_member(agency_id));
