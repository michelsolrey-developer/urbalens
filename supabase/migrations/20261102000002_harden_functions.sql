revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.is_agency_member(uuid) from public, anon;
grant execute on function public.is_agency_member(uuid) to authenticated;
comment on table public.source_cache is 'Solo service role: caché de respuestas de fuentes externas. Sin políticas a propósito.';
