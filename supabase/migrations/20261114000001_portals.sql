-- Publicación en portales: datos que piden los portales, estado comercial, feed por agencia y claves de
-- cada portal.

alter table public.agency_assets
  add column if not exists property_type text check (property_type in ('piso','atico','duplex','estudio','casa','chalet','local','oficina','garaje','trastero','terreno','edificio','otro')),
  add column if not exists bedrooms smallint check (bedrooms between 0 and 50),
  add column if not exists bathrooms smallint check (bathrooms between 0 and 50),
  add column if not exists postcode text check (postcode ~ '^[0-9]{5}$'),
  add column if not exists features text[] not null default '{}',
  add column if not exists market_status text not null default 'disponible' check (market_status in ('disponible','reservado','vendido','alquilado','retirado')),
  add column if not exists publish_portals boolean not null default false,
  add column if not exists portals_updated_at timestamptz;

-- Código secreto de la URL del feed de la agencia (se puede regenerar).
alter table public.agencies add column if not exists feed_token text unique;

-- Conexión con cada portal (estado y claves que da el portal). Solo la usa el servidor.
create table if not exists public.agency_portals (
  agency_id uuid not null references public.agencies(id) on delete cascade,
  portal text not null check (portal in ('kyero','thinkspain','fotocasa','pisoscom','yaencontre')),
  status text not null default 'pendiente' check (status in ('pendiente','solicitado','activo','pausado')),
  credentials jsonb,
  notes text,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  primary key (agency_id, portal)
);
alter table public.agency_portals enable row level security;  -- sin políticas: solo el servidor

create index if not exists agency_assets_portals_idx on public.agency_assets (agency_id) where publish_portals;
