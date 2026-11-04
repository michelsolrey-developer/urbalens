-- Asistente con herramientas: además de las consultas sobre una vivienda, conversaciones con el agente
-- de IA que busca en el CRM, consulta la analítica y propone altas (contactos, oportunidades, notas)
-- que la persona confirma antes de guardarse.

alter table public.agency_chats add column if not exists kind text not null default 'vivienda';
alter table public.agency_chats drop constraint if exists agency_chats_kind_check;
alter table public.agency_chats add constraint agency_chats_kind_check check (kind in ('vivienda', 'agente'));

-- Acciones que propone el agente: [{id, type, input, status, result, created_at, decided_at, decided_by}]
alter table public.agency_chats add column if not exists actions jsonb not null default '[]'::jsonb;

create index if not exists agency_chats_kind_idx on public.agency_chats (agency_id, user_id, kind, updated_at desc);
