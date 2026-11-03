-- Actividad: quién la hace (persona del equipo, agente de IA o sistema) y a qué sección pertenece,
-- para agrupar en la línea de tiempo lo automático. Revisión de los documentos con datos sensibles.

alter table public.agency_activities add column if not exists actor text not null default 'persona' check (actor in ('persona', 'ia', 'sistema'));
alter table public.agency_activities add column if not exists section text;
create index if not exists agency_activities_agenda_idx on public.agency_activities (agency_id, due_at) where done_at is null and due_at is not null;

-- Lo anterior: los registros automáticos pasan a «ia» o «sistema» con su sección.
update public.agency_activities
  set actor = case when body like 'El agente%' then 'ia' else 'sistema' end,
      section = case when body ilike '%anuncio%' then 'anuncio' when body ilike '%contrato%' then 'contrato' else 'crm' end
  where kind = 'sistema' and section is null;
-- Lo que se registró después de hacerlo queda hecho; solo lo futuro sigue en la agenda.
update public.agency_activities set done_at = coalesce(due_at, created_at)
  where done_at is null and (kind not in ('tarea', 'visita') or due_at is null or due_at <= created_at);

-- Documentos: los que tienen datos monetarios, personales o financieros se revisan antes de usarlos.
alter table public.agency_documents add column if not exists needs_review boolean not null default false;
alter table public.agency_documents add column if not exists reviewed_at timestamptz;
alter table public.agency_documents add column if not exists reviewed_by uuid references auth.users(id) on delete set null;
update public.agency_documents set needs_review = true where kind in ('nota_simple', 'ibi', 'deudas', 'actas') and reviewed_at is null;
