-- =====================================================================
-- Backstage · migration 6 (29/11/2026)
-- As linhas das memórias de cálculo definem quantidade/valor do item.
-- Se o item da planilha está APROVADO, só gestor/planejamento podem
-- incluir, alterar ou apagar linhas da memória dele (mesma regra da
-- migration 5). Comandos sem usuário (SQL Editor) passam.
-- =====================================================================

CREATE OR REPLACE FUNCTION fn_memoria_trava_aprovado() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_item BIGINT := CASE WHEN TG_OP = 'DELETE' THEN OLD.planilha_item_id ELSE NEW.planilha_item_id END;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT fn_sou_admin() AND (
       EXISTS (SELECT 1 FROM planilha_itens WHERE id = v_item AND situacao = 'aprovado')
    OR (TG_OP = 'UPDATE' AND OLD.planilha_item_id <> NEW.planilha_item_id
        AND EXISTS (SELECT 1 FROM planilha_itens WHERE id = OLD.planilha_item_id AND situacao = 'aprovado'))) THEN
    RAISE EXCEPTION 'Item aprovado: só gestor e planejamento alteram a memória de cálculo.' USING ERRCODE = '42501';
  END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;

DO $$
DECLARE t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'mem_com_visual', 'mem_forracao', 'mem_cenografia', 'mem_piso_fechamento', 'mem_gradil_tenda',
    'mem_banheiro', 'mem_barricada', 'mem_painel_led', 'mem_mesas_cadeiras', 'mem_mobilia'
  ] LOOP
    EXECUTE format('CREATE TRIGGER trg_trava_aprovado BEFORE INSERT OR UPDATE OR DELETE ON %I
                    FOR EACH ROW EXECUTE FUNCTION fn_memoria_trava_aprovado()', t);
  END LOOP;
END $$;
