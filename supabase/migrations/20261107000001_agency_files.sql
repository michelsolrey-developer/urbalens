-- Archivos del inmueble: documentos (PDF, imágenes, ofimática…), fotos, planos y vídeos.
-- Los originales se guardan en un almacén privado (sin acceso público: solo enlaces firmados
-- desde el servidor) y no se borran mientras la agencia tenga cuenta.

insert into storage.buckets (id, name, public, file_size_limit)
values ('agency-files', 'agency-files', false, 209715200)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

create table if not exists public.agency_files (
  id uuid primary key default gen_random_uuid(),
  agency_id uuid not null references public.agencies(id) on delete cascade,
  asset_id uuid not null references public.agency_assets(id) on delete cascade,
  category text not null check (category in ('documento', 'foto', 'plano', 'video', 'otro')),
  name text not null,
  mime text not null,
  size bigint not null,
  path text not null unique,
  status text not null default 'pendiente' check (status in ('pendiente', 'subido', 'leido', 'sin_lectura', 'error')),
  error text,
  doc_kind text,                       -- tipo detectado (nota_simple, cedula…) si es un documento leído
  document_id uuid references public.agency_documents(id) on delete set null,
  room text,                           -- estancia detectada en una foto (salón, cocina…)
  ai_description text,                 -- lo que el agente ve en la foto, para el anuncio
  sort_order integer not null default 0,
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agency_files_asset_idx on public.agency_files (asset_id, category, sort_order, created_at);
create index if not exists agency_files_agency_idx on public.agency_files (agency_id);
alter table public.agency_documents add column if not exists file_id uuid references public.agency_files(id) on delete set null;

alter table public.agency_files enable row level security;
create policy "archivos: miembros leen" on public.agency_files for select to authenticated using (public.is_agency_member(agency_id));
