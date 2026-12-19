-- Paso 7: el Gestor IA actúa solo con «Deshacer» y cada caso se puede «tomar».
-- 1) Mensajes «programado»: la IA lo ha enviado, pero no sale hasta send_after (ventana para deshacer).
--    También se guarda qué regla se aplicó y por qué (motivos fijos, para enseñarlos y contarlos).
-- 2) Conversaciones con el control tomado por una persona: el Gestor IA no actúa en ellas.

alter table public.agency_messages drop constraint if exists agency_messages_status_check;
alter table public.agency_messages add constraint agency_messages_status_check
  check (status in ('borrador', 'aprobacion', 'programado', 'en_cola', 'enviado', 'entregado', 'leido', 'fallido', 'recibido'));
alter table public.agency_messages add column if not exists send_after timestamptz;
alter table public.agency_messages add column if not exists rule_action text check (rule_action is null or char_length(rule_action) <= 60);
alter table public.agency_messages add column if not exists ai_reasons jsonb;
create index if not exists agency_messages_scheduled_idx on public.agency_messages (thread_id, send_after) where status = 'programado';

alter table public.agency_threads add column if not exists ai_paused boolean not null default false;
alter table public.agency_threads add column if not exists ai_paused_by uuid references auth.users(id) on delete set null;
alter table public.agency_threads add column if not exists ai_paused_at timestamptz;
create index if not exists agency_threads_ai_paused_by_idx on public.agency_threads (ai_paused_by);
