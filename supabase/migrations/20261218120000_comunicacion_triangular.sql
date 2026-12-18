-- Comunicación triangular entre gestor, proveedor y cliente (ver docs/arquitectura/comunicacion.md).
-- Proveedores, conversaciones con carriles por participante, mensajes con estado de entrega, órdenes de trabajo
-- con máquina de estados y eventos crudos de los canales (idempotencia).

create table if not exists public.agency_suppliers (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  name text not null check (length(name) between 2 and 160),
  company text check (length(company) <= 160),
  trades text[] not null default '{}',             -- fontaneria, electricidad, cerrajeria…
  zones text[] not null default '{}',              -- municipios o barrios donde trabaja
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),  -- E.164
  email text check (length(email) <= 200),
  preferred_channel text not null default 'enlace' check (preferred_channel in ('whatsapp', 'email', 'enlace')),
  callout_fee numeric check (callout_fee is null or callout_fee >= 0),
  notes text check (length(notes) <= 1000),
  rating numeric check (rating is null or (rating >= 1 and rating <= 5)),
  jobs_done integer not null default 0,
  active boolean not null default true,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_suppliers_agency_idx on public.agency_suppliers (agency_id, active, name);
create unique index if not exists agency_suppliers_phone_uq on public.agency_suppliers (agency_id, phone) where phone is not null;

create table if not exists public.agency_threads (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid references public.agency_assets(id) on delete set null,
  incident_id uuid references public.agency_incidents(id) on delete set null,
  ref text not null,                               -- referencia corta para el asunto de los correos
  subject text not null check (length(subject) between 2 and 200),
  status text not null default 'abierta' check (status in ('abierta', 'cerrada')),
  needs_reply boolean not null default false,      -- hay un mensaje entrante sin contestar
  assigned_to uuid references auth.users(id) on delete set null,
  last_message_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (agency_id, ref)
);
create index if not exists agency_threads_inbox_idx on public.agency_threads (agency_id, status, last_message_at desc);
create unique index if not exists agency_threads_incident_uq on public.agency_threads (incident_id) where incident_id is not null;

create table if not exists public.agency_thread_participants (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  thread_id uuid not null references public.agency_threads(id) on delete cascade,
  role text not null check (role in ('inquilino', 'propietario', 'residente', 'proveedor', 'otro')),
  contact_id uuid references public.agency_contacts(id) on delete set null,
  supplier_id uuid references public.agency_suppliers(id) on delete set null,
  display_name text not null check (length(display_name) between 1 and 160),
  phone text check (phone ~ '^\+[1-9][0-9]{6,14}$'),
  email text check (length(email) <= 200),
  channel text not null default 'enlace' check (channel in ('whatsapp', 'email', 'enlace')),
  token_hash text not null unique,                 -- SHA-256 del token del enlace; el token nunca se guarda
  token_expires_at timestamptz not null,
  revoked_at timestamptz,
  share_contact boolean not null default false,    -- el gestor comparte el contacto de esta persona con las demás
  wa_window_until timestamptz,                     -- ventana de 24 h de WhatsApp desde su último mensaje
  last_notified_at timestamptz,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  unique (thread_id, role, contact_id),
  unique (thread_id, role, supplier_id)
);
create index if not exists agency_thread_participants_thread_idx on public.agency_thread_participants (thread_id);
create index if not exists agency_thread_participants_phone_idx on public.agency_thread_participants (phone) where phone is not null and revoked_at is null;
create index if not exists agency_thread_participants_email_idx on public.agency_thread_participants (lower(email)) where email is not null and revoked_at is null;

create table if not exists public.agency_messages (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  thread_id uuid not null references public.agency_threads(id) on delete cascade,
  lane_participant_id uuid references public.agency_thread_participants(id) on delete cascade, -- null = nota interna
  direction text not null check (direction in ('entrante', 'saliente', 'interno', 'sistema')),
  author_kind text not null check (author_kind in ('persona', 'ia', 'sistema', 'participante')),
  author_user_id uuid references auth.users(id) on delete set null,
  author_participant_id uuid references public.agency_thread_participants(id) on delete set null,
  body text not null check (length(body) between 1 and 4000),
  attachments jsonb not null default '[]'::jsonb,  -- [{path, name, mime, size}] en el almacén privado
  channel text not null check (channel in ('whatsapp', 'email', 'enlace', 'panel')),
  status text not null check (status in ('borrador', 'aprobacion', 'en_cola', 'enviado', 'entregado', 'leido', 'fallido', 'recibido')),
  provider_message_id text,
  error text check (length(error) <= 500),
  ai_generated boolean not null default false,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  check (direction <> 'interno' or lane_participant_id is null),
  check (direction = 'interno' or direction = 'sistema' or lane_participant_id is not null)
);
create index if not exists agency_messages_thread_idx on public.agency_messages (thread_id, created_at);
create index if not exists agency_messages_pending_idx on public.agency_messages (agency_id, status) where status in ('aprobacion', 'fallido', 'en_cola');
create unique index if not exists agency_messages_provider_uq on public.agency_messages (channel, provider_message_id) where provider_message_id is not null;

create table if not exists public.agency_work_orders (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  incident_id uuid not null references public.agency_incidents(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  supplier_id uuid not null references public.agency_suppliers(id) on delete restrict,
  thread_id uuid not null references public.agency_threads(id) on delete cascade,
  status text not null default 'borrador' check (status in ('borrador', 'enviada', 'aceptada', 'rechazada', 'presupuestada', 'aprobada', 'programada', 'hecha', 'verificada', 'cancelada')),
  description text not null check (length(description) between 3 and 2000),
  access_notes text check (length(access_notes) <= 600),
  needs_quote boolean not null default true,
  quote_amount numeric check (quote_amount is null or quote_amount >= 0),
  quote_note text check (length(quote_note) <= 1000),
  quote_at timestamptz,
  approved_override text check (length(approved_override) <= 300), -- motivo si se aprueba sin el propietario por urgencia
  final_amount numeric check (final_amount is null or final_amount >= 0),
  slots jsonb not null default '[]'::jsonb,        -- franjas propuestas por el proveedor [{start, end}]
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  done_at timestamptz,
  done_note text check (length(done_note) <= 1000),
  photos jsonb not null default '[]'::jsonb,
  verified_at timestamptz,
  verified_via text check (verified_via in ('cliente', 'gestor')),
  rating integer check (rating between 1 and 5),
  history jsonb not null default '[]'::jsonb,      -- [{from, to, by, at, note}]
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_work_orders_agency_idx on public.agency_work_orders (agency_id, status, updated_at desc);
create index if not exists agency_work_orders_incident_idx on public.agency_work_orders (incident_id);
create index if not exists agency_work_orders_supplier_idx on public.agency_work_orders (supplier_id, status);

create table if not exists public.channel_events (
  id bigserial primary key,
  channel text not null check (channel in ('whatsapp', 'email')),
  provider_event_id text not null,
  payload jsonb not null,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  error text,
  unique (channel, provider_event_id)
);

alter table public.agency_suppliers enable row level security;
alter table public.agency_threads enable row level security;
alter table public.agency_thread_participants enable row level security;
alter table public.agency_messages enable row level security;
alter table public.agency_work_orders enable row level security;
alter table public.channel_events enable row level security; -- solo el servidor
create policy "proveedores: miembros leen" on public.agency_suppliers for select to authenticated using (public.is_agency_member(agency_id));
create policy "conversaciones: miembros leen" on public.agency_threads for select to authenticated using (public.is_agency_member(agency_id));
create policy "participantes: miembros leen" on public.agency_thread_participants for select to authenticated using (public.is_agency_member(agency_id));
create policy "mensajes: miembros leen" on public.agency_messages for select to authenticated using (public.is_agency_member(agency_id));
create policy "ordenes: miembros leen" on public.agency_work_orders for select to authenticated using (public.is_agency_member(agency_id));
