-- Embudo de particulares: en qué paso se queda la gente (buscar, elegir, generar, desbloquear, compartir).
-- Anónimo: sin usuario, sin IP, sin dirección. Solo el paso, la operación, la duración y el tipo de pantalla.
create table if not exists public.funnel_events (
  id bigint generated always as identity primary key,
  step text not null check (step in (
    'buscar_ok', 'buscar_error', 'informe_generado', 'informe_error', 'vista_previa',
    'desbloqueo', 'compartir', 'pdf', 'lista_marcada', 'nota_visita'
  )),
  kind text check (kind in ('compra', 'alquiler')),
  ms integer check (ms >= 0 and ms < 600000),
  lang text check (lang in ('es', 'en')),
  device text check (device in ('movil', 'escritorio')),
  created_at timestamptz not null default now()
);
create index if not exists funnel_events_created_at_idx on public.funnel_events (created_at);

-- Sin políticas: solo el servidor (clave secreta) escribe y lee.
alter table public.funnel_events enable row level security;

-- Resumen por día y paso, con la mediana y el percentil 90 de lo que tarda generar un informe.
create or replace view public.funnel_daily with (security_invoker = true) as
select
  date_trunc('day', created_at)::date as day,
  step,
  count(*) as events,
  percentile_cont(0.5) within group (order by ms) filter (where ms is not null) as p50_ms,
  percentile_cont(0.9) within group (order by ms) filter (where ms is not null) as p90_ms
from public.funnel_events
group by 1, 2;

comment on table public.funnel_events is 'Embudo anónimo de particulares (sin usuario, IP ni dirección).';
