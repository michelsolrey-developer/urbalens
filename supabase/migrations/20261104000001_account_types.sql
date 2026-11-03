-- Separación B2C / B2B.
-- Cada email es de un solo tipo: «particular» (informes) o «agencia» (plataforma de gestión).
-- Se fija la primera vez que la persona entra o actúa; null = aún sin decidir.
insert into public.profiles (id) select id from auth.users on conflict do nothing;
alter table public.profiles add column if not exists account_type text check (account_type in ('particular', 'agencia'));
update public.profiles set account_type = 'agencia'
  where account_type is null and id in (select user_id from public.agency_members);

-- Informes: la vista previa es gratis; el informe completo se desbloquea con la cuenta del particular.
-- Una vez desbloqueado se puede compartir y descargar libremente. Los informes que ya existían quedan desbloqueados.
alter table public.reports add column if not exists unlocked_at timestamptz;
update public.reports set unlocked_at = created_at where unlocked_at is null;
create index if not exists reports_user_unlocked_idx on public.reports (user_id) where unlocked_at is not null;

-- Agencias: prueba gratuita de 30 días hasta tener el cobro. Las del piloto conservan el plan «piloto».
alter table public.agencies add column if not exists trial_ends_at timestamptz;

-- Asistente de IA del particular sobre su informe (máximo de preguntas por informe en el servidor).
create table if not exists public.report_chats (
  id uuid primary key default gen_random_uuid(),
  report_id uuid not null references public.reports(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  messages jsonb not null default '[]'::jsonb,
  questions integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (report_id, user_id)
);
create index if not exists report_chats_user_idx on public.report_chats (user_id);
alter table public.report_chats enable row level security;
drop policy if exists "chat del informe: el dueño lee" on public.report_chats;
create policy "chat del informe: el dueño lee" on public.report_chats for select to authenticated using (user_id = (select auth.uid()));
