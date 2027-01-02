// Relatório (beta): busca no banco tudo o que as contas de relatorio-regras.js usam, para um ou vários eventos.
import { supabase } from '../app/js/supabase.js';
import { lerTudo } from '../app/js/util.js';

/** Tudo que o relatório de UM ou VÁRIOS eventos usa (a tela Relatórios usa a mesma busca). */
export async function dadosRelatorio(ids) {
  const ler = (tabela, colunas, ordem = ['id']) => lerTudo((de, ate) => ordem
    .reduce((q, c) => q.order(c), supabase.from(tabela).select(colunas).in('evento_id', ids)).range(de, ate));
  const [itens, med, cro, tar, atr] = await Promise.all([
    ler('v_planilha', 'id, evento_id, catalogo_item_id, item_nome, descritivo, categoria_nome, categoria_ordem, tipo_memoria, unidade, quantidade_final, frequencia, valor_total, situacao, fornecedor_nome, artistico, arquivado'),
    ler('v_relatorio_medidas', 'evento_id, planilha_item_id, situacao, medida, quantidade', ['planilha_item_id', 'medida', 'quantidade']),
    ler('cronograma_linhas', 'evento_id, setor_id, planilha_item_id, linha_pai_id, cronograma_marcacoes(dia_relativo, fase)'),
    ler('tarefas', 'evento_id, tipo, status, prazo, criado_em, concluida_em'),
    ler('atracoes', 'id, evento_id, hospedagens(id, roomlist(id)), transportes(id)'),
  ]);
  const por = (lista) => { const m = {}; for (const x of lista) (m[x.evento_id] ||= []).push(x); return m; };
  const it = por(itens), md = por(med), cr = por(cro.filter((l) => !l.linha_pai_id)), tr = por(tar), at = por(atr);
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
