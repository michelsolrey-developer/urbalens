-- Paso 6: reglas de decisión de la IA por agencia y resultado de cada propuesta (para que la autonomía se gane).
-- El catálogo de acciones, el riesgo por defecto y el suelo fijo viven en código (src/lib/agency/decision-core.ts).
-- Aquí solo se guarda lo que cada agencia cambia. Escribe solo el servidor; los miembros pueden leer lo suyo.

create table if not exists public.agency_ai_rules (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  scope text not null check (scope in ('gestor', 'asistente', 'interesados', 'documentacion', 'anuncios', 'captacion', 'seguimiento')),
  action text not null check (char_length(action) between 1 and 60),
  risk text check (risk in ('bajo', 'medio', 'alto')),
  mode text check (mode in ('sola', 'propuesta', 'persona')),
  limits jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (agency_id, scope, action)
);
create index if not exists agency_ai_rules_updated_by_idx on public.agency_ai_rules (updated_by);
alter table public.agency_ai_rules enable row level security;
create policy "reglas ia: miembros leen" on public.agency_ai_rules for select to authenticated using (public.is_agency_member(agency_id));

create table if not exists public.agency_ai_outcomes (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  scope text not null check (scope in ('gestor', 'asistente', 'interesados', 'documentacion', 'anuncios', 'captacion', 'seguimiento')),
  action text not null check (char_length(action) between 1 and 60),
  outcome text not null check (outcome in ('tal_cual', 'corregida', 'descartada')),
  ref text check (ref is null or char_length(ref) <= 80),
  actor uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_ai_outcomes_lookup_idx on public.agency_ai_outcomes (agency_id, scope, action, created_at desc);
create index if not exists agency_ai_outcomes_actor_idx on public.agency_ai_outcomes (actor);
alter table public.agency_ai_outcomes enable row level security;
create policy "resultados ia: miembros leen" on public.agency_ai_outcomes for select to authenticated using (public.is_agency_member(agency_id));
