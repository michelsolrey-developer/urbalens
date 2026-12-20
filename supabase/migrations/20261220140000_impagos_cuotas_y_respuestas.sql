-- Impagos (parte 3): el historial también guarda el recordatorio de cada cuota del plan y las respuestas
-- del inquilino leídas del correo (con la promesa que se haya entendido).
alter table public.agency_arrears_events drop constraint if exists agency_arrears_events_kind_check;
alter table public.agency_arrears_events add constraint agency_arrears_events_kind_check check (kind in (
  'abierto', 'recordatorio', 'aviso_pendiente', 'aviso_propietario', 'aviso_avalista', 'promesa', 'promesa_incumplida',
  'plan_propuesto', 'plan_aceptado', 'plan_incumplido', 'plan_cumplido', 'pausa', 'reanudar', 'requerimiento', 'cerrado',
  'recordatorio_cuota', 'respuesta'
));
create index if not exists agency_arrears_closed_idx on public.agency_arrears (agency_id, closed_at desc) where status = 'cerrado';
