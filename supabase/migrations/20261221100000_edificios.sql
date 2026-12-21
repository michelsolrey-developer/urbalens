-- Edificios y unidades: un edificio agrupa inmuebles (viviendas, locales, oficinas, garajes, trasteros) con datos
-- comunes; un piso puede dividirse en habitaciones (inmuebles hijos), cada una con su contrato, cobros e impagos.
create table if not exists public.agency_buildings (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  address text check (char_length(address) <= 300),
  parcel_ref text check (parcel_ref ~ '^[0-9A-Z]{14}$'),
  province text check (char_length(province) <= 4),
  year_built smallint check (year_built between 1500 and 2100),
  units_in_parcel smallint check (units_in_parcel between 0 and 5000),
  admin_name text check (char_length(admin_name) <= 200),
  admin_phone text check (char_length(admin_phone) <= 40),
  admin_email text check (char_length(admin_email) <= 200),
  ite_last date,
  ite_result text check (ite_result in ('favorable', 'condicionada', 'desfavorable')),
  ite_next date,
  notes text check (char_length(notes) <= 2000),
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists agency_buildings_parcel_uidx on public.agency_buildings (agency_id, parcel_ref) where parcel_ref is not null;
create index if not exists agency_buildings_agency_idx on public.agency_buildings (agency_id, name);
alter table public.agency_buildings enable row level security;
create policy "edificios: miembros leen" on public.agency_buildings for select to authenticated using (private.is_agency_member(agency_id));

alter table public.agency_assets add column if not exists building_id uuid references public.agency_buildings(id) on delete set null;
alter table public.agency_assets add column if not exists parent_id uuid references public.agency_assets(id) on delete cascade;
create index if not exists agency_assets_building_idx on public.agency_assets (building_id) where building_id is not null;
create index if not exists agency_assets_parent_idx on public.agency_assets (parent_id) where parent_id is not null;

alter table public.agency_assets drop constraint if exists agency_assets_property_type_check;
alter table public.agency_assets add constraint agency_assets_property_type_check check (property_type in
  ('piso','atico','duplex','estudio','casa','chalet','local','oficina','garaje','trastero','terreno','edificio','habitacion','otro'));
