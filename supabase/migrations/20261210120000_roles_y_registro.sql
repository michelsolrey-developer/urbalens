-- Roles más finos y registro de auditoría que no se puede tocar.
--
-- Roles de una agencia, de menos a más:
--   viewer (Lectura)     · ve todo, no cambia nada.
--   editor (Prepara)     · crea y edita: inmuebles, contactos, documentos, borradores.
--   agent  (Aprueba)     · además aprueba: publica, envía a clientes, firma, decide lo que proponen los agentes de IA.
--   admin / owner        · además administra: equipo, marca, claves, conexiones y borrados.
-- Los miembros que ya eran «agent» no cambian de permisos. Las invitaciones nuevas empiezan en Lectura.

alter table public.agency_members drop constraint if exists agency_members_role_check;
alter table public.agency_members add constraint agency_members_role_check check (role in ('owner', 'admin', 'agent', 'editor', 'viewer'));
alter table public.agency_invites drop constraint if exists agency_invites_role_check;
alter table public.agency_invites add constraint agency_invites_role_check check (role in ('admin', 'agent', 'editor', 'viewer'));
alter table public.agency_invites alter column role set default 'viewer';

-- Registro de auditoría: cada acción que cambia algo, de una persona, de un agente de IA o del sistema.
-- Solo se añade: la base de datos rechaza cualquier cambio o borrado. Cada fila guarda el hash de la anterior de la
-- misma agencia, así que si alguien manipulara una fila (incluso con acceso directo) la cadena dejaría de cuadrar.
-- Sin datos personales en claro: quién (id de usuario), qué acción, sobre qué (tipo e id) y cuándo.
create table if not exists public.agency_audit_log (
  id bigint generated always as identity primary key,
  agency_id uuid not null,                 -- sin clave ajena: el registro sobrevive aunque se borre la agencia
  at timestamptz not null default now(),
  actor text not null check (actor in ('persona', 'ia', 'sistema')),
  user_id uuid,                            -- la persona (o quien aprobó lo que hizo la IA)
  role text,                               -- su rol en ese momento
  action text not null check (length(action) between 1 and 80),
  label text check (length(label) <= 200),
  entity text check (length(entity) <= 40),
  entity_id text check (length(entity_id) <= 80),
  via text check (via in ('panel', 'api', 'agente', 'sistema')),
  prev_hash text,
  hash text not null
);
create index if not exists agency_audit_log_agency_idx on public.agency_audit_log (agency_id, id desc);
alter table public.agency_audit_log enable row level security;   -- sin políticas: solo el servidor lee y escribe

-- El texto que se firma: campos en orden fijo, vacíos como '' y la hora en UTC (no depende de la sesión).
create or replace function public.audit_log_text(prev text, a public.agency_audit_log) returns text
language sql stable set search_path = public as $$
  select concat_ws('|', coalesce(prev, ''), a.agency_id::text, to_char(a.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US'),
    a.actor, coalesce(a.user_id::text, ''), coalesce(a.role, ''), a.action, coalesce(a.label, ''), coalesce(a.entity, ''),
    coalesce(a.entity_id, ''), coalesce(a.via, ''));
$$;

-- Hash encadenado. El candado por agencia evita que dos inserciones a la vez apunten a la misma fila anterior.
create or replace function public.audit_log_chain() returns trigger
language plpgsql set search_path = public, extensions as $$
declare last text;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.agency_id::text, 7));
  select hash into last from public.agency_audit_log where agency_id = new.agency_id order by id desc limit 1;
  new.prev_hash := last;
  new.at := now();
  new.hash := encode(digest(public.audit_log_text(last, new), 'sha256'), 'hex');
  return new;
end $$;

create or replace function public.audit_log_append_only() returns trigger
language plpgsql set search_path = public as $$
begin
  raise exception 'El registro de auditoría no se puede modificar ni borrar.';
end $$;

drop trigger if exists audit_log_chain on public.agency_audit_log;
create trigger audit_log_chain before insert on public.agency_audit_log for each row execute function public.audit_log_chain();
drop trigger if exists audit_log_no_update on public.agency_audit_log;
create trigger audit_log_no_update before update or delete on public.agency_audit_log for each row execute function public.audit_log_append_only();
drop trigger if exists audit_log_no_truncate on public.agency_audit_log;
create trigger audit_log_no_truncate before truncate on public.agency_audit_log for each statement execute function public.audit_log_append_only();

-- Comprobar la cadena de una agencia: devuelve la primera fila que no cuadra (ninguna = todo intacto).
create or replace function public.audit_log_verify(p_agency uuid) returns table (broken_id bigint)
language sql stable set search_path = public, extensions as $$
  with r as (
    select l.id, l.hash, l.prev_hash, lag(l.hash) over (order by l.id) as real_prev,
      encode(digest(public.audit_log_text(lag(l.hash) over (order by l.id), l), 'sha256'), 'hex') as recomputed
    from public.agency_audit_log l where l.agency_id = p_agency
  )
  select id from r where hash <> recomputed or coalesce(prev_hash, '') <> coalesce(real_prev, '') order by id limit 1;
$$;
revoke all on function public.audit_log_verify(uuid) from public, anon, authenticated;
revoke all on function public.audit_log_text(text, public.agency_audit_log) from public, anon, authenticated;

comment on table public.agency_audit_log is 'Registro de auditoría de solo añadir, con hash encadenado por agencia.';
