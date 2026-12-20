-- Impagos: expediente por contrato, escalera de recordatorios por reglas (días configurables por agencia),
-- promesas de pago, planes de pago que el inquilino acepta con un enlace y registro de cada paso.
-- Los mensajes salen de plantillas; la IA solo lee las respuestas en texto libre.

alter table public.agencies
  add column if not exists arrears_days int[] not null default '{1,5,10,30}'
    check (array_length(arrears_days, 1) = 4 and arrears_days[1] >= 1 and arrears_days[1] < arrears_days[2] and arrears_days[2] < arrears_days[3] and arrears_days[3] < arrears_days[4] and arrears_days[4] <= 120),
  add column if not exists arrears_auto boolean not null default true;  -- recordatorios 1 a 3 sin aprobación

-- Un expediente por contrato: se abre al día siguiente del vencimiento y se cierra cuando la deuda llega a cero.
create table if not exists public.agency_arrears (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  status text not null default 'activo' check (status in ('activo', 'pausado', 'plan', 'cerrado')),
  since date not null,                          -- vencimiento más antiguo sin cobrar
  step int not null default 0 check (step between 0 and 4),
  step_at date,                                 -- último paso dado
  pending_step int check (pending_step between 1 and 4),  -- paso que espera aprobación de una persona
  promise_date date,
  promise_amount numeric check (promise_amount is null or promise_amount > 0),
  paused_until date,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (contract_id)
);
create index if not exists agency_arrears_agency_idx on public.agency_arrears (agency_id, status);

create table if not exists public.agency_arrears_events (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  kind text not null check (kind in (
    'abierto', 'recordatorio', 'aviso_pendiente', 'aviso_propietario', 'aviso_avalista', 'promesa', 'promesa_incumplida',
    'plan_propuesto', 'plan_aceptado', 'plan_incumplido', 'plan_cumplido', 'pausa', 'reanudar', 'requerimiento', 'cerrado'
  )),
  step int check (step between 1 and 4),
  channel text check (channel in ('correo', 'tarea', 'manual', 'portal', 'sistema')),
  amount numeric,
  due_date date,
  note text check (length(note) <= 600),
  actor text not null default 'sistema' check (actor in ('sistema', 'persona', 'ia', 'inquilino')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_arrears_events_contract_idx on public.agency_arrears_events (contract_id, created_at desc);
create index if not exists agency_arrears_events_agency_idx on public.agency_arrears_events (agency_id, created_at desc);

-- Plan de pagos: cuotas que se pagan con la renta; el inquilino lo acepta con un enlace sin contraseña.
create table if not exists public.agency_payment_plans (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contract_id uuid not null references public.agency_contracts(id) on delete cascade,
  token text not null unique check (length(token) between 20 and 40),
  total numeric not null check (total > 0),
  periods date[] not null,                      -- meses de renta que cubre el plan
  installments jsonb not null,                  -- [{ date, amount }]
  status text not null default 'propuesto' check (status in ('propuesto', 'aceptado', 'incumplido', 'cumplido', 'anulado')),
  accepted_at timestamptz,
  expires_at timestamptz not null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_payment_plans_contract_idx on public.agency_payment_plans (contract_id, created_at desc);

alter table public.agency_arrears enable row level security;
alter table public.agency_arrears_events enable row level security;
alter table public.agency_payment_plans enable row level security;
create policy "impagos: miembros leen" on public.agency_arrears for select to authenticated using (private.is_agency_member(agency_id));
create policy "impagos pasos: miembros leen" on public.agency_arrears_events for select to authenticated using (private.is_agency_member(agency_id));
create policy "planes de pago: miembros leen" on public.agency_payment_plans for select to authenticated using (private.is_agency_member(agency_id));
