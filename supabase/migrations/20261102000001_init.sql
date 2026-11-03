-- Urbalens · esquema inicial
-- Datos de referencia (lectura pública), informes de usuario (RLS por dueño) y base del canal B2B.

create extension if not exists postgis with schema extensions;

-- ---------- Perfiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  locale text not null default 'es',
  created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
create policy "perfil propio: leer" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "perfil propio: actualizar" on public.profiles for update to authenticated using (id = (select auth.uid()));

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- Inmuebles (cache de Catastro) ----------
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  ref_catastral text not null unique,          -- 20 caracteres (inmueble) o 14 (parcela)
  parcel_ref text generated always as (left(ref_catastral, 14)) stored,
  address text,
  municipality text,
  province text,
  floor text,
  door text,
  use text,
  built_m2 numeric,
  year_built int,
  lat double precision,
  lon double precision,
  geom extensions.geography(point, 4326),
  catastro jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create index properties_geom_idx on public.properties using gist (geom);
create index properties_parcel_idx on public.properties (parcel_ref);
alter table public.properties enable row level security;
create policy "inmuebles: lectura pública" on public.properties for select to anon, authenticated using (true);

-- ---------- Informes ----------
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties(id) on delete set null,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null default 'compra' check (kind in ('compra','alquiler')),
  status text not null default 'pending' check (status in ('pending','ready','error')),
  input jsonb not null default '{}'::jsonb,     -- lo que escribió el usuario: dirección, precio, renta…
  summary jsonb not null default '{}'::jsonb,   -- recuento rojo/ámbar/verde y principales asuntos
  sections jsonb not null default '{}'::jsonb,  -- comprobaciones por bloque
  share_token uuid not null default gen_random_uuid(),
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reports_user_idx on public.reports (user_id, created_at desc);
create index reports_property_idx on public.reports (property_id);
alter table public.reports enable row level security;
create policy "informes: el dueño lee" on public.reports for select to authenticated using (user_id = (select auth.uid()));
-- La creación y la lectura por enlace compartido pasan por el servidor (service role).

-- ---------- Documentos aportados ----------
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('actas','ite','ibi','nota_simple','cedula','cee','deudas','anuncio','otro')),
  storage_path text,
  text_excerpt text,
  extracted jsonb,
  created_at timestamptz not null default now()
);
create index documents_report_idx on public.documents (report_id);
create index documents_user_idx on public.documents (user_id);
alter table public.documents enable row level security;
create policy "documentos: el dueño lee" on public.documents for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Caché de llamadas a fuentes externas ----------
create table public.source_cache (
  source text not null,
  key text not null,
  payload jsonb not null,
  fetched_at timestamptz not null default now(),
  primary key (source, key)
);
alter table public.source_cache enable row level security; -- solo service role

-- ---------- Datos de referencia ingeridos (Open Data BCN, Generalitat…) ----------
create table public.tourist_flats (
  id text primary key,
  address text,
  lat double precision,
  lon double precision,
  geom extensions.geography(point, 4326),
  source text not null default 'opendata-bcn:habitatges-us-turistic',
  raw jsonb,
  updated_at timestamptz not null default now()
);
create index tourist_flats_geom_idx on public.tourist_flats using gist (geom);

create table public.ground_floor_premises (
  id text primary key,
  activity text,
  activity_group text,
  status text,
  lat double precision,
  lon double precision,
  geom extensions.geography(point, 4326),
  source text not null default 'opendata-bcn:cens-locals-planta-baixa',
  raw jsonb,
  updated_at timestamptz not null default now()
);
create index premises_geom_idx on public.ground_floor_premises using gist (geom);

create table public.neighborhoods (
  id int primary key,
  name text not null,
  district text,
  grid_col int,            -- posición en el mapa esquemático
  grid_row int,
  metrics jsonb not null default '{}'::jsonb, -- noise_night_db, tourist_pct, green, schools, transit, buy_eur_m2, rent_eur_m2
  metrics_source text not null default 'ilustrativo',
  geom extensions.geography(multipolygon, 4326),
  updated_at timestamptz not null default now()
);

create table public.rent_index (
  neighborhood_id int references public.neighborhoods(id) on delete cascade,
  period text not null,             -- p. ej. 2026-T3
  eur_m2 numeric not null,
  source text not null,
  primary key (neighborhood_id, period, source)
);

create table public.urban_events (
  id text primary key,
  kind text not null check (kind in ('planeamiento','licitacion','licencia','boletin','otro')),
  title text not null,
  description text,
  event_date date,
  url text,
  source text not null,
  geom extensions.geography(point, 4326),
  raw jsonb,
  created_at timestamptz not null default now()
);
create index urban_events_geom_idx on public.urban_events using gist (geom);

do $$
declare t text;
begin
  foreach t in array array['tourist_flats','ground_floor_premises','neighborhoods','rent_index','urban_events'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "lectura pública" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
end $$;

-- ---------- Consultas espaciales ----------
create or replace function public.tourist_flats_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 20)
returns table (id text, address text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select t.id, t.address, st_distance(t.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.tourist_flats t
  where st_dwithin(t.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by distance_m;
$$;

create or replace function public.premises_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 15)
returns table (id text, activity text, activity_group text, status text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select g.id, g.activity, g.activity_group, g.status, st_distance(g.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.ground_floor_premises g
  where st_dwithin(g.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by distance_m;
$$;

create or replace function public.events_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 500)
returns table (id text, kind text, title text, description text, event_date date, url text, source text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select e.id, e.kind, e.title, e.description, e.event_date, e.url, e.source,
         st_distance(e.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.urban_events e
  where e.geom is not null and st_dwithin(e.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by e.event_date desc nulls last;
$$;

-- ---------- Canal B2B (base) ----------
create table public.agencies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  brand_color text not null default '#0F5B57',
  logo_path text,
  feed_url text,
  created_at timestamptz not null default now()
);
create table public.agency_members (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'agent' check (role in ('owner','admin','agent')),
  primary key (agency_id, user_id)
);
create index agency_members_user_idx on public.agency_members (user_id);
create table public.agency_assets (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  property_id uuid references public.properties(id) on delete set null,
  external_ref text,
  operation text check (operation in ('venta','alquiler','alquiler_temporada')),
  price numeric,
  address text,
  status text not null default 'activo',
  report_id uuid references public.reports(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (agency_id, external_ref)
);
create index agency_assets_property_idx on public.agency_assets (property_id);
create index agency_assets_report_idx on public.agency_assets (report_id);
alter table public.agencies enable row level security;
alter table public.agency_members enable row level security;
alter table public.agency_assets enable row level security;

create or replace function public.is_agency_member(p_agency uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.agency_members m where m.agency_id = p_agency and m.user_id = (select auth.uid()));
$$;
create policy "agencia: miembros leen" on public.agencies for select to authenticated using (public.is_agency_member(id));
create policy "miembros: ven su agencia" on public.agency_members for select to authenticated using (public.is_agency_member(agency_id));
create policy "activos: miembros leen" on public.agency_assets for select to authenticated using (public.is_agency_member(agency_id));
