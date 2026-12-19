-- Resumen de cada caso en la propia fila del caso, para que la bandeja sea una sola consulta con índice en vez de
-- leer hasta 1.000 mensajes y 1.000 órdenes en cada carga (patrón CQRS ligero). Lo mantienen triggers de la base de
-- datos: da igual qué parte del código escriba el mensaje o mueva la orden, el resumen no se desincroniza.

alter table public.agency_threads
  add column if not exists last_body text,
  add column if not exists last_direction text,
  add column if not exists last_author_participant_id uuid,
  add column if not exists pending_approval int not null default 0,
  add column if not exists failed_count int not null default 0,
  add column if not exists order_status text,
  add column if not exists step_pending int not null default 0;

create index if not exists agency_work_orders_thread_idx on public.agency_work_orders (thread_id, updated_at desc);

create or replace function public.thread_summary_messages(p_thread uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.agency_threads t set
    (last_body, last_direction, last_author_participant_id) = (
      select left(m.body, 160), m.direction, m.author_participant_id from public.agency_messages m
       where m.thread_id = p_thread and m.direction <> 'sistema' order by m.created_at desc limit 1),
    pending_approval = (select count(*) from public.agency_messages m where m.thread_id = p_thread and m.status = 'aprobacion'),
    failed_count = (select count(*) from public.agency_messages m where m.thread_id = p_thread and m.status = 'fallido')
  where t.id = p_thread;
$$;

create or replace function public.thread_summary_orders(p_thread uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.agency_threads t set
    order_status = (select o.status from public.agency_work_orders o where o.thread_id = p_thread order by o.updated_at desc limit 1),
    step_pending = (select count(*) from public.agency_work_orders o where o.thread_id = p_thread and o.ai_pending is not null and (o.ai_pending->>'apply_after') is null)
  where t.id = p_thread;
$$;

create or replace function public.thread_summary_on_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then perform public.thread_summary_messages(old.thread_id); return old; end if;
  perform public.thread_summary_messages(new.thread_id);
  if tg_op = 'UPDATE' and old.thread_id is distinct from new.thread_id then perform public.thread_summary_messages(old.thread_id); end if;
  return new;
end $$;

create or replace function public.thread_summary_on_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if old.thread_id is not null then perform public.thread_summary_orders(old.thread_id); end if;
    return old;
  end if;
  if new.thread_id is not null then perform public.thread_summary_orders(new.thread_id); end if;
  if tg_op = 'UPDATE' and old.thread_id is distinct from new.thread_id and old.thread_id is not null then perform public.thread_summary_orders(old.thread_id); end if;
  return new;
end $$;

drop trigger if exists thread_summary_messages_trg on public.agency_messages;
create trigger thread_summary_messages_trg after insert or delete or update of status, body, direction, thread_id
  on public.agency_messages for each row execute function public.thread_summary_on_message();

drop trigger if exists thread_summary_orders_trg on public.agency_work_orders;
create trigger thread_summary_orders_trg after insert or delete or update of status, ai_pending, thread_id
  on public.agency_work_orders for each row execute function public.thread_summary_on_order();

revoke execute on function public.thread_summary_messages(uuid) from public, anon, authenticated;
revoke execute on function public.thread_summary_orders(uuid) from public, anon, authenticated;
revoke execute on function public.thread_summary_on_message() from public, anon, authenticated;
revoke execute on function public.thread_summary_on_order() from public, anon, authenticated;

-- Rellenar los casos que ya existen.
select public.thread_summary_messages(id), public.thread_summary_orders(id) from public.agency_threads;
