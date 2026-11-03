-- Plataforma para inmobiliarias: add-on del CRM con cartera, expedientes, alertas e informes con marca.

-- Agencia: marca y contacto que aparecen en los informes compartidos.
alter table public.agencies add column if not exists slug text unique;
alter table public.agencies add column if not exists logo_url text;
alter table public.agencies add column if not exists contact_email text;
alter table public.agencies add column if not exists contact_phone text;
alter table public.agencies add column if not exists website text;
alter table public.agencies add column if not exists plan text not null default 'piloto';
alter table public.agencies add column if not exists created_by uuid references auth.users(id) on delete set null;

alter table public.agency_members add column if not exists created_at timestamptz not null default now();

-- Activos: datos del CRM + estado del expediente.
alter table public.agency_assets add column if not exists ref_catastral text;
alter table public.agency_assets add column if not exists floor text;
alter table public.agency_assets add column if not exists door text;
alter table public.agency_assets add column if not exists m2 numeric;
alter table public.agency_assets add column if not exists title text;
alter table public.agency_assets add column if not exists agent_id uuid references auth.users(id) on delete set null;
alter table public.agency_assets add column if not exists source text not null default 'manual';
alter table public.agency_assets add column if not exists report_status text not null default 'pendiente' check (report_status in ('pendiente','generando','listo','error'));
alter table public.agency_assets add column if not exists report_error text;
alter table public.agency_assets add column if not exists alerts jsonb not null default '[]'::jsonb;
alter table public.agency_assets add column if not exists alert_level text not null default 'unknown' check (alert_level in ('red','amber','green','unknown'));
alter table public.agency_assets add column if not exists updated_at timestamptz not null default now();
create index if not exists agency_assets_agency_idx on public.agency_assets (agency_id, created_at desc);
create index if not exists agency_assets_pending_idx on public.agency_assets (report_status) where report_status in ('pendiente','generando');

-- Documentos del expediente (lo extraído por el lector, sin nombres ni DNI).
create table if not exists public.agency_documents (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  kind text not null check (kind in ('nota_simple','cedula','cee','ite','ibi','deudas','actas','otro')),
  issued_at date,
  expires_at date,
  summary text,
  extracted jsonb,
  checks jsonb not null default '[]'::jsonb,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_documents_asset_idx on public.agency_documents (asset_id, kind, created_at desc);
create index if not exists agency_documents_agency_idx on public.agency_documents (agency_id);

-- Invitaciones al equipo.
create table if not exists public.agency_invites (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  email text not null,
  role text not null default 'agent' check (role in ('admin','agent')),
  token uuid not null default gen_random_uuid() unique,
  invited_by uuid references auth.users(id) on delete set null,
  accepted_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists agency_invites_agency_idx on public.agency_invites (agency_id);

-- Claves de API para integrar el CRM (solo se guarda el hash).
create table if not exists public.agency_api_keys (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null,
  prefix text not null,
  key_hash text not null unique,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index if not exists agency_api_keys_agency_idx on public.agency_api_keys (agency_id);

-- Informes compartidos con la marca de la agencia y el comentario firmado del agente.
create table if not exists public.agency_shares (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  report_id uuid not null references public.reports(id) on delete cascade,
  agent_comment text,
  agent_name text,
  created_by uuid references auth.users(id) on delete set null,
  views integer not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists agency_shares_asset_idx on public.agency_shares (asset_id);

-- RLS: los miembros leen lo de su agencia. Todas las escrituras pasan por el servidor con comprobación de pertenencia.
alter table public.agency_documents enable row level security;
alter table public.agency_invites enable row level security;
alter table public.agency_api_keys enable row level security;
alter table public.agency_shares enable row level security;
drop policy if exists "documentos: miembros leen" on public.agency_documents;
create policy "documentos: miembros leen" on public.agency_documents for select to authenticated using (public.is_agency_member(agency_id));
drop policy if exists "invitaciones: miembros leen" on public.agency_invites;
create policy "invitaciones: miembros leen" on public.agency_invites for select to authenticated using (public.is_agency_member(agency_id));
drop policy if exists "compartidos: miembros leen" on public.agency_shares;
create policy "compartidos: miembros leen" on public.agency_shares for select to authenticated using (public.is_agency_member(agency_id));
-- agency_api_keys: sin política de lectura (solo service role).

-- Contador de visitas del enlace compartido sin exponer la tabla.
create or replace function public.share_viewed(p_token text) returns void
language sql security definer set search_path = '' as $$
  update public.agency_shares set views = views + 1 where token = p_token and revoked_at is null;
$$;
revoke execute on function public.share_viewed(text) from public, anon, authenticated;
