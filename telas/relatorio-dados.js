// Relatório (beta): busca no banco tudo o que as contas de relatorio-regras.js usam, para um ou vários eventos.
import { supabase } from '../app/js/supabase.js';

/** Tudo que o relatório de UM ou VÁRIOS eventos usa (a tela Relatórios usa a mesma busca). */
export async function dadosRelatorio(ids) {
  const [itens, med, cro, tar, atr] = await Promise.all([
    supabase.from('v_planilha').select('id, evento_id, catalogo_item_id, item_nome, descritivo, categoria_nome, categoria_ordem, tipo_memoria, unidade, quantidade_final, frequencia, valor_total, situacao, fornecedor_nome, artistico, arquivado').in('evento_id', ids),
    supabase.from('v_relatorio_medidas').select('evento_id, planilha_item_id, situacao, medida, quantidade').in('evento_id', ids),
    supabase.from('cronograma_linhas').select('evento_id, setor_id, planilha_item_id, linha_pai_id, cronograma_marcacoes(dia_relativo, fase)').in('evento_id', ids),
    supabase.from('tarefas').select('evento_id, tipo, status, prazo, criado_em, concluida_em').in('evento_id', ids),
    supabase.from('atracoes').select('id, evento_id, hospedagens(id, roomlist(id)), transportes(id)').in('evento_id', ids),
  ]);
  for (const r of [itens, med, cro, tar, atr]) if (r.error) throw r.error;
  const por = (lista) => { const m = {}; for (const x of lista) (m[x.evento_id] ||= []).push(x); return m; };
  const it = por(itens.data), md = por(med.data), cr = por(cro.data.filter((l) => !l.linha_pai_id)), tr = por(tar.data), at = por(atr.data);
  return Object.fromEntries(ids.map((e) => {
    const atracoes = at[e] || [];
    const hosp = atracoes.flatMap((a) => a.hospedagens || []);
    return [e, {
      itens: it[e] || [], medidas: md[e] || [], linhasCrono: cr[e] || [], tarefas: tr[e] || [],
      atracoes: atracoes.length, hospedagens: hosp.length, quartos: hosp.reduce((s, h) => s + (h.roomlist?.length || 0), 0),
      trechos: atracoes.reduce((s, a) => s + (a.transportes?.length || 0), 0),
    }];
  }));
}
