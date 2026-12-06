-- Modo autónomo de los agentes, con botón de parada y cola que no satura el servidor.

-- Parada de todos los agentes de la agencia (cualquier persona del equipo puede pararlos).
create table if not exists public.agency_agent_state (
  agency_id uuid primary key references public.agencies(id) on delete cascade,
  paused boolean not null default false,
  paused_reason text,
  paused_at timestamptz,
  paused_by uuid references auth.users(id) on delete set null,
  resumed_at timestamptz,
  resumed_by uuid references auth.users(id) on delete set null
);
create index if not exists agency_agent_state_paused_by_idx on public.agency_agent_state (paused_by);
create index if not exists agency_agent_state_resumed_by_idx on public.agency_agent_state (resumed_by);
alter table public.agency_agent_state enable row level security;

-- Modo autónomo por agente: todo automático, con plazo para deshacer y horario de envío.
alter table public.agency_agents add column if not exists autonomous boolean not null default false;
alter table public.agency_agents add column if not exists undo_minutes int not null default 5 check (undo_minutes between 0 and 60);
alter table public.agency_agents add column if not exists send_from time not null default '09:00';
alter table public.agency_agents add column if not exists send_to time not null default '21:00';

-- Envíos programados (se pueden cancelar hasta que salen) y desde qué bandeja salió cada uno.
alter table public.agency_agent_runs drop constraint if exists agency_agent_runs_status_check;
alter table public.agency_agent_runs add constraint agency_agent_runs_status_check check (status in ('ensayo', 'propuesta', 'programada', 'aprobada', 'enviada', 'descartada', 'cancelada'));
alter table public.agency_agent_runs add column if not exists scheduled_send_at timestamptz;
alter table public.agency_agent_runs add column if not exists sent_connection_id uuid references public.agency_connections(id) on delete set null;
create index if not exists agency_agent_runs_scheduled_idx on public.agency_agent_runs (agency_id) where status = 'programada';
create index if not exists agency_agent_runs_sent_conn_idx on public.agency_agent_runs (sent_connection_id, decided_at) where sent_via = 'gmail';

-- Cola con capacidad limitada: como mucho p_max_running trabajos a la vez en total y p_per_agency por agencia,
-- para que una agencia con mucho volumen no frene a las demás ni sature la base de datos o las APIs.
drop function if exists public.claim_agent_jobs(int);
create or replace function public.claim_agent_jobs(p_limit int default 10, p_max_running int default 10, p_per_agency int default 3)
returns setof public.agent_jobs
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_free int;
  v_ids bigint[];
begin
  select greatest(0, p_max_running - count(*)) into v_free
    from public.agent_jobs where status = 'en_curso' and locked_at >= now() - interval '10 minutes';
  if v_free = 0 then return; end if;
  with running as (
    select agency_id, count(*) as n from public.agent_jobs
     where status = 'en_curso' and locked_at >= now() - interval '10 minutes' group by agency_id
  ), cand as (
    select j.id, j.run_at,
           row_number() over (partition by j.agency_id order by j.run_at) + coalesce(r.n, 0) as slot
      from public.agent_jobs j left join running r on r.agency_id is not distinct from j.agency_id
     where (j.status = 'pendiente' and j.run_at <= now())
        or (j.status = 'en_curso' and j.locked_at < now() - interval '10 minutes')
  )
  select array_agg(id) into v_ids from (
    select id from cand where slot <= p_per_agency order by run_at limit least(greatest(1, least(p_limit, 50)), v_free)
  ) c;
  if v_ids is null then return; end if;
  return query
    update public.agent_jobs j
       set status = 'en_curso', locked_at = now(), attempts = j.attempts + 1
     where j.id in (select id from public.agent_jobs where id = any(v_ids) for update skip locked)
    returning j.*;
end;
$$;
revoke execute on function public.claim_agent_jobs(int, int, int) from public, anon, authenticated;
