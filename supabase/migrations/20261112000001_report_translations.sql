-- Versión en inglés: el contenido de cada informe (comprobaciones, asuntos, mercado…) se traduce con IA
-- la primera vez que alguien lo abre en inglés y se guarda aquí, junto con una huella del original para
-- volver a traducirlo si el informe cambia. {"en": {"hash": "…", "sections": {…}, "summary": {…}, "at": "…"}}
alter table public.reports add column if not exists translations jsonb not null default '{}'::jsonb;
