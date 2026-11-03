-- Fase 2: CRM propio, agentes de IA (anuncio y contratos) y conexión con CRMs existentes.
-- Datos personales solo en el plan de agencias: la agencia es la responsable del tratamiento y
-- Urbalens el encargado (ver /privacidad y /encargo-tratamiento). Todo se escribe desde el servidor.

-- Anuncio generado por el agente de anuncios (ES/CA/EN, ficha técnica y avisos), con su aprobación.
alter table public.agency_assets add column if not exists listing jsonb;

-- Feed XML del CRM de la agencia (formato Kyero u otros): última sincronización.
alter table public.agencies add column if not exists feed_synced_at timestamptz;
alter table public.agencies add column if not exists feed_error text;

-- Contactos: propietarios, compradores, inquilinos y otros.
create table if not exists public.agency_contacts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  full_name text not null,
  email text,
  phone text,
  id_doc text,                -- DNI/NIE/pasaporte: solo para contratos
  address text,               -- domicilio a efectos de notificaciones
  roles text[] not null default '{}',  -- propietario, comprador, inquilino, otro
  notes text,
  source text not null default 'manual',
  external_ref text,          -- id en el CRM de origen
  legal_basis text not null default 'precontractual' check (legal_basis in ('precontractual', 'contrato', 'consentimiento', 'interes_legitimo')),
  consent_at timestamptz,
  marketing_consent boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_contacts_agency_idx on public.agency_contacts (agency_id, updated_at desc);
create index if not exists agency_contacts_email_idx on public.agency_contacts (agency_id, lower(email)) where email is not null;
create index if not exists agency_contacts_phone_idx on public.agency_contacts (agency_id, phone) where phone is not null;
create unique index if not exists agency_contacts_ext_idx on public.agency_contacts (agency_id, external_ref) where external_ref is not null;

-- Relación contacto ↔ inmueble con su papel.
create table if not exists public.agency_asset_contacts (
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  contact_id uuid not null references public.agency_contacts(id) on delete cascade,
  agency_id uuid not null references public.agencies(id) on delete cascade,
  role text not null check (role in ('propietario', 'comprador', 'inquilino', 'avalista', 'otro')),
  created_at timestamptz not null default now(),
  primary key (asset_id, contact_id, role)
);
create index if not exists agency_asset_contacts_contact_idx on public.agency_asset_contacts (contact_id);

-- Leads: interesados en comprar o alquilar (y propietarios en captación).
create table if not exists public.agency_leads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contact_id uuid not null references public.agency_contacts(id) on delete cascade,
  asset_id uuid references public.agency_assets(id) on delete set null,
  kind text not null default 'comprador' check (kind in ('comprador', 'inquilino', 'propietario')),
  status text not null default 'nuevo' check (status in ('nuevo', 'contactado', 'visita', 'oferta', 'ganado', 'perdido')),
  budget numeric,
  zone text,
  needs text,
  source text not null default 'manual',
  assigned_to uuid references auth.users(id) on delete set null,
  lost_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_leads_agency_idx on public.agency_leads (agency_id, status, updated_at desc);
create index if not exists agency_leads_contact_idx on public.agency_leads (contact_id);
create index if not exists agency_leads_asset_idx on public.agency_leads (asset_id);

-- Actividad: notas, llamadas, mensajes, visitas y tareas.
create table if not exists public.agency_activities (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  contact_id uuid references public.agency_contacts(id) on delete cascade,
  asset_id uuid references public.agency_assets(id) on delete cascade,
  lead_id uuid references public.agency_leads(id) on delete cascade,
  kind text not null default 'nota' check (kind in ('nota', 'llamada', 'email', 'whatsapp', 'visita', 'tarea', 'sistema')),
  body text not null,
  due_at timestamptz,
  done_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists agency_activities_contact_idx on public.agency_activities (contact_id, created_at desc);
create index if not exists agency_activities_asset_idx on public.agency_activities (asset_id, created_at desc);
create index if not exists agency_activities_lead_idx on public.agency_activities (lead_id, created_at desc);
create index if not exists agency_activities_agency_idx on public.agency_activities (agency_id, created_at desc);

-- Contratos redactados por el agente de IA y validados por la agencia.
create table if not exists public.agency_contracts (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  kind text not null check (kind in ('alquiler', 'arras')),
  status text not null default 'borrador' check (status in ('borrador', 'validado', 'firmado', 'anulado')),
  data jsonb not null default '{}'::jsonb,        -- partes, importes, fechas y cláusulas elegidas
  checks jsonb not null default '[]'::jsonb,      -- comprobaciones automáticas
  body text,                                      -- texto del contrato
  notes_for_agent text,                           -- lo que el agente de IA pide revisar
  template_version text not null,
  checklist jsonb not null default '{}'::jsonb,   -- puntos que marca la persona al validar
  start_date date,
  end_date date,
  monthly_rent numeric,
  generated_at timestamptz,
  validated_by uuid references auth.users(id) on delete set null,
  validated_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_contracts_asset_idx on public.agency_contracts (asset_id, created_at desc);
create index if not exists agency_contracts_agency_idx on public.agency_contracts (agency_id, status);

-- RLS: los miembros leen lo de su agencia; las escrituras pasan por el servidor con comprobación de pertenencia.
alter table public.agency_contacts enable row level security;
alter table public.agency_asset_contacts enable row level security;
alter table public.agency_leads enable row level security;
alter table public.agency_activities enable row level security;
alter table public.agency_contracts enable row level security;
create policy "contactos: miembros leen" on public.agency_contacts for select to authenticated using (public.is_agency_member(agency_id));
create policy "contactos de inmueble: miembros leen" on public.agency_asset_contacts for select to authenticated using (public.is_agency_member(agency_id));
create policy "leads: miembros leen" on public.agency_leads for select to authenticated using (public.is_agency_member(agency_id));
create policy "actividad: miembros leen" on public.agency_activities for select to authenticated using (public.is_agency_member(agency_id));
create policy "contratos: miembros leen" on public.agency_contracts for select to authenticated using (public.is_agency_member(agency_id));
