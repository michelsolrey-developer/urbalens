-- Seguridad: is_agency_member sale del esquema public.
-- En public, PostgREST la expone como RPC (/rest/v1/rpc/is_agency_member): cualquiera
-- con sesión podía preguntar «¿soy miembro de esta agencia?» por ids ajenos. En un
-- esquema privado, no expuesto por la API, las políticas la siguen usando igual.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_agency_member(p_agency uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.agency_members m
    where m.agency_id = p_agency and m.user_id = (select auth.uid())
  );
$$;

revoke all on function private.is_agency_member(uuid) from public, anon;
grant execute on function private.is_agency_member(uuid) to authenticated;

-- Recrear las 31 políticas de lectura con la función privada (mismo nombre, misma regla).
do $$
declare
  p record;
  col text;
begin
  for p in
    select tablename, policyname, qual
    from pg_policies
    where schemaname = 'public' and qual ~ '^is_agency_member\('
  loop
    col := substring(p.qual from '^is_agency_member\((\w+)\)$');
    if col is null then
      raise exception 'Política inesperada en %: %', p.tablename, p.qual;
    end if;
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
    execute format(
      'create policy %I on public.%I for select to authenticated using (private.is_agency_member(%I))',
      p.policyname, p.tablename, col
    );
  end loop;
end $$;

-- Sin cascade: si algo más dependiera de la función pública, la migración falla.
drop function public.is_agency_member(uuid);
