-- Analítica: cuándo cambia de etapa cada oportunidad.
-- «updated_at» se mueve con cualquier edición, así que no sirve para saber cuánto lleva una oportunidad
-- en su etapa. Guardamos la fecha del último cambio de etapa y el historial completo de cambios.

alter table public.agency_leads add column if not exists stage_changed_at timestamptz;
update public.agency_leads set stage_changed_at = coalesce(updated_at, created_at) where stage_changed_at is null;
alter table public.agency_leads alter column stage_changed_at set default now();
alter table public.agency_leads alter column stage_changed_at set not null;
create index if not exists agency_leads_stage_idx on public.agency_leads (agency_id, status, stage_changed_at);

create table if not exists public.agency_lead_stages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  lead_id uuid not null references public.agency_leads(id) on delete cascade,
  from_status text,
  to_status text not null check (to_status in ('nuevo', 'contactado', 'visita', 'oferta', 'ganado', 'perdido')),
  changed_at timestamptz not null default now(),
  changed_by uuid references auth.users(id) on delete set null
);
create index if not exists agency_lead_stages_agency_idx on public.agency_lead_stages (agency_id, changed_at desc);
create index if not exists agency_lead_stages_lead_idx on public.agency_lead_stages (lead_id, changed_at);

-- Historial de partida para las oportunidades que ya existen: alta y etapa actual (mejor estimación).
insert into public.agency_lead_stages (agency_id, lead_id, from_status, to_status, changed_at)
select l.agency_id, l.id, null, 'nuevo', l.created_at from public.agency_leads l
where not exists (select 1 from public.agency_lead_stages s where s.lead_id = l.id);
insert into public.agency_lead_stages (agency_id, lead_id, from_status, to_status, changed_at)
select l.agency_id, l.id, 'nuevo', l.status, l.stage_changed_at from public.agency_leads l
where l.status <> 'nuevo' and not exists (select 1 from public.agency_lead_stages s where s.lead_id = l.id and s.to_status = l.status);

alter table public.agency_lead_stages enable row level security;
drop policy if exists "etapas: miembros leen" on public.agency_lead_stages;
create policy "etapas: miembros leen" on public.agency_lead_stages for select to authenticated using (public.is_agency_member(agency_id));
