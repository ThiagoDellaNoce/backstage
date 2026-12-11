-- Backstage · migration 30 (11/12/2026)
-- Tipo de tarefa "frete" (arquivo separado: o Postgres só usa um valor novo de enum depois do commit).
ALTER TYPE tipo_tarefa ADD VALUE IF NOT EXISTS 'frete';
