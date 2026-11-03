-- Asistente del panel: conversaciones de un agente sobre una vivienda.
-- La vivienda solo queda fijada cuando el agente valida su referencia catastral (verified_at).
create table if not exists public.agency_chats (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  query text not null,
  parcel_ref text,
  address text,
  candidates jsonb not null default '[]'::jsonb,  -- inmuebles de la parcela según Catastro
  suggested_ref text,
  ref_catastral text,                            -- la que validó el agente
  verified_at timestamptz,
  report_id uuid references public.reports(id) on delete set null,
  asset_id uuid references public.agency_assets(id) on delete set null,
  messages jsonb not null default '[]'::jsonb,   -- [{role, text, at}]
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_chats_user_idx on public.agency_chats (agency_id, user_id, updated_at desc);

-- RLS: los miembros leen las de su agencia; todas las escrituras pasan por el servidor.
alter table public.agency_chats enable row level security;
drop policy if exists "asistente: miembros leen" on public.agency_chats;
create policy "asistente: miembros leen" on public.agency_chats for select to authenticated using (public.is_agency_member(agency_id));
