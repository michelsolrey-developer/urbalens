-- Columnas derivadas de los CSV reales de Open Data BCN (primera ingesta, 2026-11-03).

-- Pisos turísticos: planta y puerta para cruzar con el piso concreto de Catastro.
alter table public.tourist_flats add column if not exists floor text;
alter table public.tourist_flats add column if not exists door text;

-- Locales: el censo trae la referencia catastral de la parcela (14 caracteres).
alter table public.ground_floor_premises add column if not exists parcel_ref text;
alter table public.ground_floor_premises add column if not exists nightlife boolean not null default false;
alter table public.ground_floor_premises add column if not exists vacant boolean not null default false;
create index if not exists premises_parcel_idx on public.ground_floor_premises (parcel_ref);

-- Rellenar lo ya cargado a partir de raw.
update public.tourist_flats set
  address = nullif(trim(concat_ws(' ',
    initcap(nullif(raw->>'TIPUS_CARRER', '')),
    initcap(nullif(raw->>'CARRER', '')),
    nullif(concat(raw->>'NUM1', raw->>'LLETRA1', case when coalesce(raw->>'NUM2', '') <> '' then '-' || (raw->>'NUM2') || coalesce(raw->>'LLETRA2', '') end), '')
  )), ''),
  floor = nullif(raw->>'PIS', ''),
  door = nullif(raw->>'PORTA', '')
where raw ? 'CARRER';

update public.ground_floor_premises set
  parcel_ref = case when raw->>'Referencia_Cadastral' ~ '^[0-9A-Z]{14}$' then raw->>'Referencia_Cadastral' end,
  activity_group = coalesce(nullif(raw->>'Nom_Sector_Activitat', ''), activity_group),
  nightlife = coalesce(raw->>'SN_Oci_Nocturn', '') = 'Si',
  vacant = coalesce(raw->>'Codi_Principal_Activitat', '') = '0'
where raw ? 'Referencia_Cadastral';

-- Locales de una parcela concreta (cruce exacto por referencia catastral).
create or replace function public.premises_in_parcel(p_parcel_ref text)
returns table (id text, activity text, activity_group text, nightlife boolean, vacant boolean)
language sql stable set search_path = public as $$
  select g.id, g.activity, g.activity_group, g.nightlife, g.vacant
  from public.ground_floor_premises g
  where g.parcel_ref = p_parcel_ref;
$$;

-- tourist_flats_near devuelve también planta y puerta.
drop function if exists public.tourist_flats_near(double precision, double precision, double precision);
create function public.tourist_flats_near(p_lat double precision, p_lon double precision, p_radius_m double precision default 20)
returns table (id text, address text, floor text, door text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  select t.id, t.address, t.floor, t.door, st_distance(t.geom, st_makepoint(p_lon, p_lat)::geography) as distance_m
  from public.tourist_flats t
  where st_dwithin(t.geom, st_makepoint(p_lon, p_lat)::geography, p_radius_m)
  order by distance_m;
$$;
