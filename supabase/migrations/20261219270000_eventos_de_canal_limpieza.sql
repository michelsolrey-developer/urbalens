-- Entrada idempotente de eventos externos: la limpieza diaria borra los procesados hace más de 30 días.
create index if not exists channel_events_processed_idx on public.channel_events (processed_at) where processed_at is not null;
