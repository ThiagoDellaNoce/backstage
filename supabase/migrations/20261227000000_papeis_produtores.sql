-- =====================================================================
-- Backstage · migration 41 (27/12/2026)
-- Dois tipos de produtor novos: mão de obra e estrutural.
-- Só acrescenta valores à lista (o PostgreSQL não deixa usar um valor novo na mesma transação em que nasce;
-- por isso o resto das permissões está na migration 42).
-- =====================================================================
ALTER TYPE papel_usuario ADD VALUE IF NOT EXISTS 'produtor_mao_obra' AFTER 'produtor_geral';
ALTER TYPE papel_usuario ADD VALUE IF NOT EXISTS 'produtor_estrutural' AFTER 'produtor_mao_obra';
