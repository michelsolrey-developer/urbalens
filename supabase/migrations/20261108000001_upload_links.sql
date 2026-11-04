-- Enlaces de subida para el propietario o el administrador de fincas: entregan los documentos
-- sin cuenta y la IA los lee y los añade al expediente.
create table if not exists public.agency_upload_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  audience text not null check (audience in ('propietario', 'administrador')),
  contact_id uuid references public.agency_contacts(id) on delete set null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  uploads integer not null default 0,
  last_used_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_upload_links_asset_idx on public.agency_upload_links (asset_id, audience);
alter table public.agency_upload_links enable row level security;
create policy "enlaces de subida: miembros leen" on public.agency_upload_links for select to authenticated using (public.is_agency_member(agency_id));

alter table public.agency_files add column if not exists link_id uuid references public.agency_upload_links(id) on delete set null;

-- El administrador de fincas pasa a ser un papel del contacto en el inmueble.
alter table public.agency_asset_contacts drop constraint if exists agency_asset_contacts_role_check;
alter table public.agency_asset_contacts add constraint agency_asset_contacts_role_check check (role in ('propietario', 'comprador', 'inquilino', 'avalista', 'administrador', 'otro'));
