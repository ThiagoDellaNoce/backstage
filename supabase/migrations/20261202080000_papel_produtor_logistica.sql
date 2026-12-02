-- =====================================================================
-- Backstage · migration 22 (02/12/2026)
-- Novo papel "Produtor de logística" (equipe do evento e usuários).
-- Rode SOZINHA e só depois a 23 (o Postgres só usa valor novo de enum
-- depois do commit).
-- =====================================================================

ALTER TYPE papel_usuario ADD VALUE IF NOT EXISTS 'produtor_logistica' AFTER 'produtor_geral';
