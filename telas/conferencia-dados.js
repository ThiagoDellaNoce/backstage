// Conferência em campo: leitura e gravação no banco. Um registro por item e fase.
import { supabase } from '../app/js/supabase.js';
import { ok } from './comum/tela.jsx';

const COLUNAS = 'id, planilha_item_id, fase, qtd_contratada, qtd_recebida, status, observacao, conferido_por, conferido_em';

export async function buscar({ id }) {
  const [itens, dias, conferencias, fotos, usuarios] = (await Promise.all([
    supabase.from('v_planilha').select('id, item_nome, descritivo, fornecedor_nome, unidade, quantidade_final, situacao, atracao_id, categoria_ordem, ordem').eq('evento_id', id),
    supabase.from('v_cronograma').select('planilha_item_id, dia_relativo, fase').eq('evento_id', id).not('planilha_item_id', 'is', null),
    supabase.from('conferencias').select(COLUNAS).eq('evento_id', id),
    supabase.from('anexos').select('entidade_id').eq('evento_id', id).eq('entidade', 'conferencia'),
    supabase.from('usuarios').select('id, nome'),
  ])).map(ok);
  const quantas = {};
  for (const f of fotos) quantas[f.entidade_id] = (quantas[f.entidade_id] || 0) + 1;
  return { itens, dias, conferencias, fotos: quantas, usuarios };
}

/** Cria ou muda a conferência do item na fase; só os `campos` enviados mudam. Devolve como ficou. */
export const gravar = async (eventoId, itemId, fase, campos = {}) => ok(await supabase.from('conferencias')
  .upsert({ evento_id: eventoId, planilha_item_id: itemId, fase, ...campos }, { onConflict: 'planilha_item_id,fase' }).select(COLUNAS).single());
