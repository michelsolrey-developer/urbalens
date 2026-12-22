-- Clientes propietarios: una cartera tiene varios clientes (personas o sociedades). Cada inmueble y cada edificio
-- pertenece a uno; el informe mensual, el portal y los honorarios van por cliente.
create table if not exists public.agency_clients (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  kind text not null default 'persona' check (kind in ('persona', 'sociedad')),
  name text not null check (char_length(name) between 1 and 200),
  tax_id text check (char_length(tax_id) <= 20),
  contact_id uuid references public.agency_contacts(id) on delete set null,
  email text check (char_length(email) <= 200),
  phone text check (char_length(phone) <= 40),
  fee_type text not null default 'ninguno' check (fee_type in ('pct', 'fija', 'ninguno')),
  fee_value numeric(10, 2) check (fee_value >= 0 and fee_value <= 100000),
  notes text check (char_length(notes) <= 2000),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_clients_agency_idx on public.agency_clients (agency_id, name);
create index if not exists agency_clients_contact_idx on public.agency_clients (contact_id) where contact_id is not null;
alter table public.agency_clients enable row level security;
create policy "clientes: miembros leen" on public.agency_clients for select to authenticated using (private.is_agency_member(agency_id));

alter table public.agency_assets add column if not exists client_id uuid references public.agency_clients(id) on delete set null;
alter table public.agency_buildings add column if not exists client_id uuid references public.agency_clients(id) on delete set null;
create index if not exists agency_assets_client_idx on public.agency_assets (client_id) where client_id is not null;
create index if not exists agency_buildings_client_idx on public.agency_buildings (client_id) where client_id is not null;

-- Portal del cliente: el mismo enlace del propietario, pero para toda su cartera.
alter table public.agency_owner_links alter column asset_id drop not null;
alter table public.agency_owner_links add column if not exists client_id uuid references public.agency_clients(id) on delete cascade;
alter table public.agency_owner_links drop constraint if exists agency_owner_links_purpose_check;
alter table public.agency_owner_links add constraint agency_owner_links_purpose_check check (purpose in ('seleccion', 'gestion', 'cliente'));
alter table public.agency_owner_links drop constraint if exists agency_owner_links_target_check;
alter table public.agency_owner_links add constraint agency_owner_links_target_check check ((purpose = 'cliente' and client_id is not null) or (purpose <> 'cliente' and asset_id is not null));
create index if not exists agency_owner_links_client_idx on public.agency_owner_links (client_id, created_at desc) where client_id is not null;

-- Informe mensual por cliente: cifras calculadas por el código, texto de plantilla que una persona revisa.
create table if not exists public.agency_client_reports (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  client_id uuid not null references public.agency_clients(id) on delete cascade,
  period date not null,
  data jsonb not null default '{}'::jsonb,
  draft text check (char_length(draft) <= 8000),
  status text not null default 'borrador' check (status in ('borrador', 'enviado')),
  approved_by uuid references auth.users(id) on delete set null,
  sent_at timestamptz,
  sent_via text check (sent_via in ('correo', 'manual')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (client_id, period)
);
create index if not exists agency_client_reports_agency_idx on public.agency_client_reports (agency_id, period desc);
alter table public.agency_client_reports enable row level security;
create policy "informes de cliente: miembros leen" on public.agency_client_reports for select to authenticated using (private.is_agency_member(agency_id));

-- Sin perder nada: cada contacto que hoy es propietario de algún inmueble pasa a ser un cliente, con sus inmuebles.
with owners as (
  select distinct on (ac.agency_id, ac.contact_id) ac.agency_id, ac.contact_id, c.full_name, c.email, c.phone, c.id_doc
  from public.agency_asset_contacts ac join public.agency_contacts c on c.id = ac.contact_id
  where ac.role = 'propietario'
  order by ac.agency_id, ac.contact_id
), made as (
  insert into public.agency_clients (agency_id, kind, name, tax_id, contact_id, email, phone)
  select o.agency_id, case when o.full_name ~* '\m(s\.?l\.?u?|s\.?a\.?|sociedad|c\.?b\.?|comunitat|comunidad)\.?$' then 'sociedad' else 'persona' end,
    left(o.full_name, 200), left(o.id_doc, 20), o.contact_id, left(o.email, 200), left(o.phone, 40)
  from owners o
  where not exists (select 1 from public.agency_clients x where x.agency_id = o.agency_id and x.contact_id = o.contact_id)
  returning id, agency_id, contact_id
)
update public.agency_assets a set client_id = pick.client_id
from (
  select distinct on (ac.asset_id) ac.asset_id, m.id as client_id
  from public.agency_asset_contacts ac join made m on m.agency_id = ac.agency_id and m.contact_id = ac.contact_id
  where ac.role = 'propietario'
  order by ac.asset_id, ac.created_at
) pick
where a.id = pick.asset_id and a.client_id is null;

-- Las habitaciones son del mismo cliente que su piso.
update public.agency_assets r set client_id = p.client_id from public.agency_assets p where r.parent_id = p.id and r.client_id is null and p.client_id is not null;
