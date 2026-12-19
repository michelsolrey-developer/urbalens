-- Reloj de cada minuto: lo programado (pasos del Gestor IA, mensajes con rato para deshacer, envíos de los
-- agentes y trabajos de la cola) sale a su hora aunque nadie abra el panel. Vercel solo permite tareas
-- diarias en este plan, así que el reloj vive en Supabase (pg_cron) y llama a /api/cron/cola con pg_net.
-- La clave se genera aquí dentro y se guarda cifrada en el Vault: nadie la ve (decisión de Michel, 2026-12-19).

create extension if not exists pg_cron;
create extension if not exists pg_net schema extensions;

do $$
begin
  if not exists (select 1 from vault.secrets where name = 'cron_tick_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'cron_tick_key', 'Clave del reloj de cada minuto (/api/cron/cola)');
  end if;
end $$;

-- La ruta comprueba la clave contra el Vault. Solo la puede llamar el servidor (service_role).
create or replace function public.cron_tick_ok(p_key text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'cron_tick_key' and decrypted_secret = p_key);
$$;
revoke execute on function public.cron_tick_ok(text) from public, anon, authenticated;

-- ¿Hay algo que ya toca? Así solo se llama a Vercel cuando hace falta (cuesta casi nada en reposo).
create or replace function public.cron_work_due()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.agent_jobs where status = 'pendiente' and run_at <= now())
      or exists (select 1 from public.agent_jobs where status = 'en_curso' and locked_at < now() - interval '10 minutes')
      or exists (select 1 from public.agency_messages where status = 'programado' and send_after <= now())
      or exists (select 1 from public.agency_work_orders where ai_pending is not null and (ai_pending->>'apply_after') is not null and (ai_pending->>'apply_after')::timestamptz <= now());
$$;
revoke execute on function public.cron_work_due() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('urbalens-reloj', 'urbalens-reloj-limpieza');

select cron.schedule('urbalens-reloj', '* * * * *', $job$
  select net.http_get(
    url := 'https://urbalens-pied.vercel.app/api/cron/cola',
    headers := jsonb_build_object('authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'cron_tick_key')),
    timeout_milliseconds := 55000
  ) where public.cron_work_due();
$job$);

-- El historial de pg_cron crece una fila por minuto: se guardan 3 días.
select cron.schedule('urbalens-reloj-limpieza', '7 3 * * *', $job$
  delete from cron.job_run_details where end_time < now() - interval '3 days';
$job$);
