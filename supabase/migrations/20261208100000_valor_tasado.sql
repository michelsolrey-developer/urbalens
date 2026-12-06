-- Valor tasado medio de vivienda libre por municipio (MIVAU, municipios de más de 25.000 habitantes, €/m², trimestral).
-- Referencia de precio mientras no haya precios de compraventa reutilizables: son tasaciones para hipoteca, no precios de venta.
create table if not exists public.valor_tasado (
  province_code text not null,
  mkey text not null,
  period text not null,
  municipality text not null,
  eur_m2 numeric not null,
  eur_m2_new numeric,
  eur_m2_old numeric,
  appraisals integer,
  updated_at timestamptz not null default now(),
  primary key (province_code, mkey, period)
);
alter table public.valor_tasado enable row level security;
drop policy if exists valor_tasado_read on public.valor_tasado;
create policy valor_tasado_read on public.valor_tasado for select using (true);
