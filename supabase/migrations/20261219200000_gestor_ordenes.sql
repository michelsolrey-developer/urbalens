-- Gestor IA · órdenes de trabajo: el paso que el Gestor IA propone o va a aplicar en una orden.
-- Uno por orden: { id, move, rule, amount, slot, reasons, label, lane, message, at, apply_after, from_status }.
-- apply_after null = propuesta (lo confirma una persona); con fecha = se aplica solo a esa hora (se puede deshacer antes).
alter table public.agency_work_orders add column if not exists ai_pending jsonb;
create index if not exists agency_work_orders_ai_pending_idx on public.agency_work_orders (thread_id) where ai_pending is not null;

-- El margen para deshacer pasa a depender del riesgo (bajo: al momento; medio: 2 min; alto: 5 min).
-- Los agentes guardan el de riesgo medio: por defecto 2 minutos en lugar de 5.
alter table public.agency_agents alter column undo_minutes set default 2;
update public.agency_agents set undo_minutes = 2 where undo_minutes = 5;
