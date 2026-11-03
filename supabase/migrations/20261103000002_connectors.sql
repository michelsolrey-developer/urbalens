-- Tablas y funciones para todas las fuentes conectadas (nov. 2026).

-- Eventos urbanos: algunos se conocen por distrito o ciudad, no por punto.
alter table public.urban_events add column if not exists scope text not null default 'punto' check (scope in ('punto','distrito','ciudad'));
alter table public.urban_events add column if not exists district text;
alter table public.urban_events add column if not exists amount_eur numeric;
alter table public.urban_events add column if not exists status text;
create index if not exists urban_events_district_idx on public.urban_events (district);
create index if not exists urban_events_date_idx on public.urban_events (event_date desc);

-- Puntos de interés: Bicing, metro, escuelas, salud, mercados…
create table if not exists public.pois (
  id text primary key,
  kind text not null,
  name text not null,
  lat double precision,
  lon double precision,
  geom extensions.geography(point, 4326),
  source text not null,
  raw jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists pois_geom_idx on public.pois using gist (geom);
create index if not exists pois_kind_idx on public.pois (kind);

-- Zonas (polígonos): ZBE, densidad de pisos turísticos por manzana, ruido…
create table if not exists public.zones (
  id text primary key,
  kind text not null,
  name text,
  props jsonb not null default '{}'::jsonb,
  geom extensions.geography(multipolygon, 4326),
  source text not null,
  updated_at timestamptz not null default now()
);
create index if not exists zones_geom_idx on public.zones using gist (geom);
create index if not exists zones_kind_idx on public.zones (kind);

-- Ruido por tramo de calle o fachada (Mapa estratègic de soroll).
create table if not exists public.noise_segments (
  id text primary key,
  lden numeric, ld numeric, le numeric, ln numeric,
  props jsonb not null default '{}'::jsonb,
  geom extensions.geography(geometry, 4326),
  source text not null,
  updated_at timestamptz not null default now()
);
create index if not exists noise_geom_idx on public.noise_segments using gist (geom);

-- Ayudas y subvenciones vigentes (BDNS).
create table if not exists public.subsidies (
  id text primary key,
  title text not null,
  organ text,
  level text,
  region text,
  published date,
  url text,
  source text not null,
  raw jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists subsidies_published_idx on public.subsidies (published desc);

-- Estado de cada fuente (última ingesta o última consulta correcta).
create table if not exists public.source_status (
  source text primary key,
  label text not null,
  kind text not null,
  ok boolean not null,
  rows integer,
  detail text,
  checked_at timestamptz not null default now()
);

-- RLS: lectura pública, escritura solo con service role.
do $$
declare t text;
begin
  foreach t in array array['pois','zones','noise_segments','subsidies','source_status'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_read', t);
    execute format('create policy %I on public.%I for select using (true)', t || '_read', t);
  end loop;
end $$;

-- Barrio y distrito de un punto: el local censado más cercano (el censo cubre toda la ciudad).
create or replace function public.barri_at(p_lat double precision, p_lon double precision)
returns table (barri text, barri_code text, district text, district_code text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select g.raw->>'Nom_Barri', g.raw->>'Codi_Barri', g.raw->>'Nom_Districte', g.raw->>'Codi_Districte',
         st_distance(g.geom, st_makepoint(p_lon, p_lat)::geography)
  from public.ground_floor_premises g
  where st_dwithin(g.geom, st_makepoint(p_lon, p_lat)::geography, 600)
  order by g.geom <-> st_makepoint(p_lon, p_lat)::geography
  limit 1;
$$;

create or replace function public.pois_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 600)
returns table (id text, kind text, name text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select p.id, p.kind, p.name, st_distance(p.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.pois p
  where st_dwithin(p.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by distance_m;
$$;

create or replace function public.zones_at(p_lat double precision, p_lon double precision)
returns table (id text, kind text, name text, props jsonb)
language sql stable set search_path = public, extensions as $$
  select z.id, z.kind, z.name, z.props
  from public.zones z
  where st_intersects(z.geom, st_makepoint(p_lon, p_lat)::geography);
$$;

create or replace function public.noise_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 40)
returns table (id text, lden numeric, ld numeric, le numeric, ln numeric, props jsonb, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select n.id, n.lden, n.ld, n.le, n.ln, n.props, st_distance(n.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.noise_segments n
  where st_dwithin(n.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by distance_m
  limit 5;
$$;

create or replace function public.events_in_district(p_district text, p_limit int default 12)
returns table (id text, kind text, title text, description text, event_date date, url text, source text, amount_eur numeric, scope text)
language sql stable set search_path = public as $$
  select e.id, e.kind, e.title, e.description, e.event_date, e.url, e.source, e.amount_eur, e.scope
  from public.urban_events e
  where (e.scope = 'distrito' and e.district = p_district) or e.scope = 'ciudad'
  order by e.event_date desc nulls last
  limit p_limit;
$$;
