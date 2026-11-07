-- Backoffice de Urbalens: errores de la aplicación y analítica de uso del panel. Solo los usa el servidor.

-- Errores agrupados: misma huella (origen + mensaje normalizado + ruta) = una fila con su contador.
create table if not exists public.app_errors (
  id uuid primary key default gen_random_uuid(),
  fingerprint text not null unique,
  source text not null check (source in ('servidor', 'navegador')),
  message text not null,
  stack text,
  path text,
  digest text,
  user_agent text,
  count integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  last_user_id uuid references auth.users(id) on delete set null,
  last_agency_id uuid references public.agencies(id) on delete set null,
  resolved_at timestamptz
);
create index if not exists app_errors_last_seen_idx on public.app_errors (last_seen desc);
create index if not exists app_errors_last_user_idx on public.app_errors (last_user_id);
create index if not exists app_errors_last_agency_idx on public.app_errors (last_agency_id);
alter table public.app_errors enable row level security;  -- sin políticas: solo el servidor (service role)

-- Suma una ocurrencia. Si el error estaba resuelto y vuelve, se reabre.
create or replace function public.log_app_error(
  p_fingerprint text, p_source text, p_message text, p_stack text, p_path text, p_digest text,
  p_user_agent text, p_user_id uuid, p_agency_id uuid
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.app_errors as e (fingerprint, source, message, stack, path, digest, user_agent, last_user_id, last_agency_id)
  values (p_fingerprint, p_source, left(p_message, 1000), left(p_stack, 8000), left(p_path, 500), left(p_digest, 100), left(p_user_agent, 300), p_user_id, p_agency_id)
  on conflict (fingerprint) do update set
    count = e.count + 1,
    last_seen = now(),
    stack = coalesce(excluded.stack, e.stack),
    digest = coalesce(excluded.digest, e.digest),
    user_agent = coalesce(excluded.user_agent, e.user_agent),
    last_user_id = coalesce(excluded.last_user_id, e.last_user_id),
    last_agency_id = coalesce(excluded.last_agency_id, e.last_agency_id),
    resolved_at = null;
end;
$$;
revoke all on function public.log_app_error(text, text, text, text, text, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.log_app_error(text, text, text, text, text, text, text, uuid, uuid) to service_role;

-- Uso del panel: una fila por página vista (sección normalizada, sin parámetros ni identificadores).
create table if not exists public.app_events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid references auth.users(id) on delete cascade,
  agency_id uuid references public.agencies(id) on delete cascade,
  kind text not null default 'vista',
  section text not null
);
create index if not exists app_events_at_idx on public.app_events (at desc);
create index if not exists app_events_agency_at_idx on public.app_events (agency_id, at desc);
create index if not exists app_events_user_idx on public.app_events (user_id);
alter table public.app_events enable row level security;  -- sin políticas: solo el servidor (service role)

-- Resumen para el backoffice en una sola consulta (las cuentas se hacen en la base de datos).
create or replace function public.backoffice_usage(p_days integer default 30)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with ev as (select * from public.app_events where at >= now() - make_interval(days => p_days))
  select jsonb_build_object(
    'daily', coalesce((select jsonb_agg(d order by d.day) from (
        select to_char(date_trunc('day', at at time zone 'Europe/Madrid'), 'YYYY-MM-DD') as day,
               count(distinct user_id) as users, count(distinct agency_id) as agencies, count(*) as views
        from ev group by 1) d), '[]'::jsonb),
    'sections', coalesce((select jsonb_agg(s order by s.views desc) from (
        select section, count(*) as views, count(distinct user_id) as users, count(distinct agency_id) as agencies
        from ev group by section order by count(*) desc limit 15) s), '[]'::jsonb),
    'by_agency', coalesce((select jsonb_object_agg(agency_id, jsonb_build_object('views', views, 'users', users, 'last', last))
        from (select agency_id, count(*) as views, count(distinct user_id) as users, max(at) as last from ev where agency_id is not null group by agency_id) a), '{}'::jsonb),
    'last_seen', coalesce((select jsonb_object_agg(agency_id, last) from (
        select agency_id, max(at) as last from public.app_events where agency_id is not null group by agency_id) l), '{}'::jsonb),
    'active', jsonb_build_object(
        'users_1d', (select count(distinct user_id) from public.app_events where at >= now() - interval '1 day'),
        'users_7d', (select count(distinct user_id) from public.app_events where at >= now() - interval '7 days'),
        'users_30d', (select count(distinct user_id) from public.app_events where at >= now() - interval '30 days'),
        'agencies_7d', (select count(distinct agency_id) from public.app_events where at >= now() - interval '7 days'),
        'agencies_30d', (select count(distinct agency_id) from public.app_events where at >= now() - interval '30 days'))
  );
$$;
revoke all on function public.backoffice_usage(integer) from public, anon, authenticated;
grant execute on function public.backoffice_usage(integer) to service_role;

-- Tamaño de cada agencia (miembros e inmuebles), contado en la base de datos.
create or replace function public.backoffice_agency_sizes()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_object_agg(a.id, jsonb_build_object(
    'members', (select count(*) from public.agency_members m where m.agency_id = a.id),
    'assets', (select count(*) from public.agency_assets s where s.agency_id = a.id))), '{}'::jsonb)
  from public.agencies a;
$$;
revoke all on function public.backoffice_agency_sizes() from public, anon, authenticated;
grant execute on function public.backoffice_agency_sizes() to service_role;
