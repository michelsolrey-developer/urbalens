-- Listas de visita y de firma guardadas en la cuenta: lo marcado y las notas siguen ahí en otro móvil u ordenador.
-- Una fila por informe, persona y lista. Solo la propia persona la lee y la escribe (y el servidor).
create table if not exists public.report_checklists (
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  list text not null check (list in ('visita', 'firma')),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object' and pg_column_size(state) < 32768),
  updated_at timestamptz not null default now(),
  primary key (report_id, user_id, list)
);
create index if not exists report_checklists_user_idx on public.report_checklists (user_id);

alter table public.report_checklists enable row level security;
create policy "listas: la persona lee las suyas" on public.report_checklists for select to authenticated using (user_id = (select auth.uid()));
create policy "listas: la persona crea las suyas" on public.report_checklists for insert to authenticated with check (user_id = (select auth.uid()));
create policy "listas: la persona cambia las suyas" on public.report_checklists for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "listas: la persona borra las suyas" on public.report_checklists for delete to authenticated using (user_id = (select auth.uid()));

comment on table public.report_checklists is 'Lo marcado y las notas de las listas de visita y firma de un informe, por persona.';
