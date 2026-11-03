-- Estadísticas por barrio de Open Data BCN (renta, precio de segunda mano…).
create table if not exists public.barri_stats (
  dataset text not null,
  barri_code text not null,
  barri text,
  period text not null,
  value numeric not null,
  unit text,
  source text not null,
  updated_at timestamptz not null default now(),
  primary key (dataset, barri_code, period)
);
alter table public.barri_stats enable row level security;
drop policy if exists barri_stats_read on public.barri_stats;
create policy barri_stats_read on public.barri_stats for select using (true);
