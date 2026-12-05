-- Índices para las claves ajenas a usuarios que no tenían (aviso del asesor de rendimiento de Supabase):
-- sin ellos, borrar un usuario obliga a recorrer cada tabla entera. Y la lista de inmuebles del panel,
-- que se ordena por la última actualización de cada agencia.

create index if not exists agencies_created_by_idx on public.agencies (created_by);
create index if not exists agency_activities_created_by_idx on public.agency_activities (created_by);
create index if not exists agency_api_keys_created_by_idx on public.agency_api_keys (created_by);
create index if not exists agency_chats_user_id_idx on public.agency_chats (user_id);
create index if not exists agency_contacts_created_by_idx on public.agency_contacts (created_by);
create index if not exists agency_contracts_created_by_idx on public.agency_contracts (created_by);
create index if not exists agency_contracts_validated_by_idx on public.agency_contracts (validated_by);
create index if not exists agency_documents_uploaded_by_idx on public.agency_documents (uploaded_by);
create index if not exists agency_documents_reviewed_by_idx on public.agency_documents (reviewed_by);
create index if not exists agency_files_uploaded_by_idx on public.agency_files (uploaded_by);
create index if not exists agency_invites_invited_by_idx on public.agency_invites (invited_by);
create index if not exists agency_lead_stages_changed_by_idx on public.agency_lead_stages (changed_by);
create index if not exists agency_portals_updated_by_idx on public.agency_portals (updated_by);
create index if not exists agency_powers_verified_by_idx on public.agency_powers (verified_by);
create index if not exists agency_powers_created_by_idx on public.agency_powers (created_by);
create index if not exists agency_procedures_created_by_idx on public.agency_procedures (created_by);
create index if not exists agency_shares_created_by_idx on public.agency_shares (created_by);
create index if not exists agency_upload_links_created_by_idx on public.agency_upload_links (created_by);
create index if not exists agency_assets_agency_updated_idx on public.agency_assets (agency_id, updated_at desc);
