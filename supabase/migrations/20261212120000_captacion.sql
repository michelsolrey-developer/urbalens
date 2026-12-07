-- Captación de propietarios: propuesta con datos oficiales en un enlace público, su respuesta y la fase del inmueble.

-- Fase del inmueble: en captación (aún sin encargo firmado) o en cartera. Lo que está en captación no se publica.
alter table public.agency_assets add column if not exists stage text not null default 'cartera' check (stage in ('captacion', 'cartera'));

create table if not exists public.agency_proposals (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  lead_id uuid references public.agency_leads(id) on delete set null,
  contact_id uuid references public.agency_contacts(id) on delete set null,
  operation text not null check (operation in ('venta', 'alquiler', 'alquiler_temporada')),
  price_suggested numeric check (price_suggested is null or price_suggested > 0),
  price_note text,
  fee text,
  plan text[] not null default '{}',
  note text,
  facts jsonb not null default '{}'::jsonb,       -- foto fija de los datos oficiales al crearla, con su fuente
  views int not null default 0,
  viewed_at timestamptz,
  response jsonb,                                  -- {kind: llamar|encargar|ahora_no, comment, phone, at}
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_proposals_asset_idx on public.agency_proposals (asset_id, created_at desc);
create index if not exists agency_proposals_agency_idx on public.agency_proposals (agency_id, created_at desc);

alter table public.agency_proposals enable row level security;
create policy "propuestas: miembros leen" on public.agency_proposals for select to authenticated using (public.is_agency_member(agency_id));
