-- Avisos en directo para el panel (Supabase Realtime, canales privados).
-- Cuando cambia un caso, un inmueble (informe), un archivo o una propuesta de agente, la base de datos
-- emite un aviso SIN contenido ({tipo, id}) al canal privado «agencia:<agency_id>». El panel, al recibirlo,
-- vuelve a pedir la página al servidor (que aplica permisos como siempre). Ningún texto viaja por el canal.

create or replace function private.avisar_agencia()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  begin
    perform realtime.send(
      jsonb_build_object('tipo', tg_argv[0], 'id', new.id),
      'cambio',
      'agencia:' || new.agency_id::text,
      true
    );
  exception when others then
    -- Un aviso perdido nunca debe impedir guardar el dato.
    raise warning 'aviso en directo: %', sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function private.avisar_agencia() from public, anon, authenticated;

drop trigger if exists aviso_caso on public.agency_threads;
create trigger aviso_caso after insert or update on public.agency_threads
  for each row execute function private.avisar_agencia('caso');

drop trigger if exists aviso_informe on public.agency_assets;
create trigger aviso_informe after update of report_status on public.agency_assets
  for each row when (old.report_status is distinct from new.report_status)
  execute function private.avisar_agencia('inmueble');

drop trigger if exists aviso_archivo_nuevo on public.agency_files;
create trigger aviso_archivo_nuevo after insert on public.agency_files
  for each row execute function private.avisar_agencia('archivo');
drop trigger if exists aviso_archivo on public.agency_files;
create trigger aviso_archivo after update of status on public.agency_files
  for each row when (old.status is distinct from new.status)
  execute function private.avisar_agencia('archivo');

drop trigger if exists aviso_agente_nuevo on public.agency_agent_runs;
create trigger aviso_agente_nuevo after insert on public.agency_agent_runs
  for each row execute function private.avisar_agencia('agente');
drop trigger if exists aviso_agente on public.agency_agent_runs;
create trigger aviso_agente after update of status on public.agency_agent_runs
  for each row when (old.status is distinct from new.status)
  execute function private.avisar_agencia('agente');

-- Solo los miembros de una agencia pueden escuchar su canal. Nadie puede emitir desde el navegador.
drop policy if exists "avisos: miembros escuchan su agencia" on realtime.messages;
create policy "avisos: miembros escuchan su agencia" on realtime.messages
  for select to authenticated
  using (
    realtime.messages.extension = 'broadcast'
    and realtime.topic() ~ '^agencia:[0-9a-f-]{36}$'
    and private.is_agency_member(substr(realtime.topic(), 9)::uuid)
  );
