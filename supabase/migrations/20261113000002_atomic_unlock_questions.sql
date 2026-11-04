-- Desbloqueo de informes y preguntas del chat del informe sin condiciones de carrera.

-- Desbloquea un informe si al usuario le quedan informes gratis. Bloquea por usuario mientras cuenta y
-- actualiza, así dos peticiones a la vez no pueden pasar del límite.
create or replace function public.unlock_report(p_report uuid, p_user uuid, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare used integer;
begin
  perform pg_advisory_xact_lock(hashtextextended('unlock:' || p_user::text, 0));
  if exists (select 1 from public.reports where id = p_report and user_id = p_user and unlocked_at is not null) then
    return true;
  end if;
  select count(*) into used from public.reports where user_id = p_user and unlocked_at is not null;
  if used >= p_limit then
    return false;
  end if;
  update public.reports set user_id = p_user, unlocked_at = now() where id = p_report and unlocked_at is null;
  return found;
end;
$$;

-- Reserva una pregunta del chat del informe. Devuelve las preguntas usadas tras reservar, o -1 si ya no quedan.
create or replace function public.take_report_question(p_chat uuid, p_limit integer)
returns integer
language sql
security definer
set search_path = public
as $$
  with u as (
    update public.report_chats set questions = questions + 1 where id = p_chat and questions < p_limit returning questions
  )
  select coalesce((select questions from u), -1);
$$;

-- Devuelve una pregunta reservada si la respuesta falló.
create or replace function public.refund_report_question(p_chat uuid)
returns void
language sql
security definer
set search_path = public
as $$
  update public.report_chats set questions = greatest(questions - 1, 0) where id = p_chat;
$$;

revoke all on function public.unlock_report(uuid, uuid, integer) from public, anon, authenticated;
revoke all on function public.take_report_question(uuid, integer) from public, anon, authenticated;
revoke all on function public.refund_report_question(uuid) from public, anon, authenticated;
grant execute on function public.unlock_report(uuid, uuid, integer) to service_role;
grant execute on function public.take_report_question(uuid, integer) to service_role;
grant execute on function public.refund_report_question(uuid) to service_role;
