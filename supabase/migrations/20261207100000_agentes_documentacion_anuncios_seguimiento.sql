-- Agentes de documentación, anuncios y seguimiento configurables desde Agentes.
-- Sus propuestas no siempre responden a un correo: llevan su propio asunto y destinatario.
alter table public.agency_agent_runs add column if not exists subject text;
alter table public.agency_agent_runs add column if not exists recipient text;
-- Búsquedas de «¿ya se le ha recordado / hecho seguimiento?» por inmueble y por oportunidad.
create index if not exists agency_agent_runs_kind_asset_idx on public.agency_agent_runs (agency_id, agent_kind, asset_id, created_at desc);
create index if not exists agency_agent_runs_kind_lead_idx on public.agency_agent_runs (agency_id, agent_kind, lead_id, created_at desc);
