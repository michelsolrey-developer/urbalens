-- Roles de la plataforma Urbalens (no de una agencia). «superadmin» da acceso al backoffice.
-- Tabla aparte de «profiles» a propósito: cada usuario puede editar su perfil, y este permiso no
-- debe poder concedérselo nadie a sí mismo. Sin políticas: solo el servidor (service role) la lee
-- y solo se concede desde la base de datos.
create table if not exists public.platform_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('superadmin')),
  note text,
  granted_at timestamptz not null default now()
);
alter table public.platform_roles enable row level security;

-- Para conceder el permiso (en el editor SQL de Supabase):
--   insert into public.platform_roles (user_id, role)
--   select id, 'superadmin' from auth.users where email = 'tu@correo.com'
--   on conflict (user_id) do update set role = excluded.role;
