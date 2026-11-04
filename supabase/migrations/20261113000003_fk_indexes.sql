-- Índices para claves foráneas que se usan en consultas o en borrados en cascada (aviso del linter de
-- Supabase). Se dejan sin índice las columnas de auditoría (created_by, uploaded_by…), que no se consultan.
create index if not exists agency_asset_contacts_agency_idx on public.agency_asset_contacts (agency_id);
create index if not exists agency_assets_agent_idx on public.agency_assets (agent_id);
create index if not exists agency_chats_asset_idx on public.agency_chats (asset_id);
create index if not exists agency_chats_report_idx on public.agency_chats (report_id);
create index if not exists agency_chats_user_idx on public.agency_chats (user_id);
create index if not exists agency_documents_file_idx on public.agency_documents (file_id);
create index if not exists agency_files_document_idx on public.agency_files (document_id);
create index if not exists agency_files_link_idx on public.agency_files (link_id);
create index if not exists agency_files_power_idx on public.agency_files (power_id);
create index if not exists agency_leads_assigned_idx on public.agency_leads (assigned_to);
create index if not exists agency_powers_agency_idx on public.agency_powers (agency_id);
create index if not exists agency_powers_contact_idx on public.agency_powers (contact_id);
create index if not exists agency_powers_evidence_idx on public.agency_powers (evidence_file_id);
create index if not exists agency_procedures_agency_idx on public.agency_procedures (agency_id);
create index if not exists agency_procedures_power_idx on public.agency_procedures (power_id);
create index if not exists agency_procedures_result_idx on public.agency_procedures (result_file_id);
create index if not exists agency_shares_agency_idx on public.agency_shares (agency_id);
create index if not exists agency_shares_report_idx on public.agency_shares (report_id);
create index if not exists agency_upload_links_agency_idx on public.agency_upload_links (agency_id);
create index if not exists agency_upload_links_contact_idx on public.agency_upload_links (contact_id);
-- Rechazos y otros textos de la actividad por inmueble y sección (alertas de documentos rechazados).
create index if not exists agency_activities_asset_section_idx on public.agency_activities (asset_id, section, created_at desc);
