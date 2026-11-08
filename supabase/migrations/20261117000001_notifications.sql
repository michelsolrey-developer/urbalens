-- Avisos fuera del panel: centro de avisos, preferencias de cada persona y suscripciones push.
-- Todo lo usa solo el servidor (RLS activado sin políticas).

-- Un aviso por persona. «dedupe_key» evita repetir el mismo aviso (p. ej. la misma caducidad).
create table if not exists public.agency_notifications (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  asset_id uuid references public.agency_assets(id) on delete cascade,
  kind text not null check (kind in ('bloqueante', 'caducidad', 'plazo', 'rechazo', 'revision', 'agenda', 'prueba')),
  level text not null default 'info' check (level in ('red', 'amber', 'info')),
  title text not null,
  body text not null,
  href text,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz,
  unique (user_id, dedupe_key)
);
create index if not exists agency_notifications_user_idx on public.agency_notifications (user_id, created_at desc);
create index if not exists agency_notifications_unread_idx on public.agency_notifications (user_id) where read_at is null;
create index if not exists agency_notifications_agency_idx on public.agency_notifications (agency_id);
create index if not exists agency_notifications_asset_idx on public.agency_notifications (asset_id);
create index if not exists agency_notifications_push_idx on public.agency_notifications (created_at) where pushed_at is null;
alter table public.agency_notifications enable row level security;

-- Qué quiere recibir cada persona. Sin fila: valores por defecto (según su rol).
create table if not exists public.notification_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  scope text check (scope in ('mios', 'agencia')),
  kinds text[] not null default array['bloqueante', 'caducidad', 'plazo', 'rechazo', 'revision', 'agenda'],
  email text not null default 'diario' check (email in ('nunca', 'diario', 'semanal')),
  quiet boolean not null default true,
  last_digest_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;

-- Dispositivos (navegadores) que reciben notificaciones push.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_ok_at timestamptz,
  failures integer not null default 0
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
