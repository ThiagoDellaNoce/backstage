// Cronograma: leitura e gravação no banco.
import { MEMORIAS_CONFIG } from '../app/js/memoria-config.js';
import { supabase } from '../app/js/supabase.js';
import { ok } from './comum/tela.jsx';

const LINHA = 'id, setor_id, planilha_item_id, memoria_tipo, memoria_id, linha_pai_id, titulo, ordem';
export const chaveDe = (linha, dia, periodo) => `${linha}|${dia}|${periodo}`;
export const porOrdem = (a, b) => a.ordem - b.ordem || a.id - b.id;

export const buscarTarefas = (eventoId) => supabase.from('tarefas').select('id, cronograma_linha_id, status, responsavel_id, prazo, concluida_em')
  .eq('evento_id', eventoId).not('cronograma_linha_id', 'is', null).neq('status', 'cancelada').order('id').then(ok);

export async function buscar({ id }, usuario, ativos) {
  const [setores, linhas, planilha, categorias, marcos, tarefas, equipe, usuarios] = await Promise.all([
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id).then(ok),
    supabase.from('cronograma_linhas').select(`${LINHA}, cronograma_marcacoes(dia_relativo, periodo, fase)`).eq('evento_id', id).then(ok),
    supabase.from('v_planilha').select('id, item_nome, tipo_memoria, categoria_id, categoria_nome, categoria_ordem, quantidade_final, unidade, fornecedor_nome').eq('evento_id', id).then(ok),
    supabase.from('categorias').select('id, entra_no_cronograma').then(ok),
    supabase.from('v_cronograma_marcos').select('tipo, titulo, dia_relativo, horario').eq('evento_id', id).then(ok),
    buscarTarefas(id),
    supabase.from('evento_equipe').select('usuario_id').eq('evento_id', id).then(ok),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).then(ok),
  ]);
  const entram = new Set(categorias.filter((c) => c.entra_no_cronograma).map((c) => c.id));
  const nome = (u) => usuarios.find((x) => x.id === u)?.nome || '—';
  return {
    setores: setores.sort(porOrdem), linhas, tarefas, usuarios,
    itens: new Map(planilha.map((i) => [i.id, i])),
    estruturas: planilha.filter((i) => entram.has(i.categoria_id)).sort((a, b) => a.categoria_ordem - b.categoria_ordem || a.item_nome.localeCompare(b.item_nome)),
    marcos: marcos.filter((m) => m.tipo !== 'documento' || ativos.includes('documentacao')),
    equipe: equipe.map((e) => ({ id: e.usuario_id, nome: nome(e.usuario_id) })).sort((a, b) => a.nome.localeCompare(b.nome)),
  };
}

const semRepetir = (nome) => (r) => { if (r.error?.code === '23505') throw new Error(`Já existe um setor "${nome}".`); return ok(r); };
export const banco = (eventoId) => {
  const tabela = (nome) => supabase.from(nome);
  return {
    /** marcas: [{ linha_id, dia_relativo, periodo, fase }]; sem fase = apagar. */
    async marcar(marcas) {
      const comFase = marcas.filter((m) => m.fase);
      if (comFase.length) ok(await tabela('cronograma_marcacoes').upsert(comFase, { onConflict: 'linha_id,dia_relativo,periodo' }));
      for (const m of marcas.filter((x) => !x.fase)) ok(await tabela('cronograma_marcacoes').delete().eq('linha_id', m.linha_id).eq('dia_relativo', m.dia_relativo).eq('periodo', m.periodo));
    },
    novoSetor: (nome, ordem) => tabela('setores').insert({ evento_id: eventoId, nome, ordem }).select('id, nome, ordem').single().then(semRepetir(nome)),
    renomearSetor: (id, nome) => tabela('setores').update({ nome }).eq('id', id).eq('evento_id', eventoId).then(semRepetir(nome)),
    apagarSetor: (id) => tabela('setores').delete().eq('id', id).eq('evento_id', eventoId).then(ok),
    ordenarSetores: (setores) => Promise.all(setores.map((s) => tabela('setores').update({ ordem: s.ordem }).eq('id', s.id).eq('evento_id', eventoId).then(ok))),
    novaLinha: (campos) => tabela('cronograma_linhas').insert({ evento_id: eventoId, ...campos }).select(LINHA).single().then(ok),
    renomearLinha: (id, titulo) => tabela('cronograma_linhas').update({ titulo }).eq('id', id).eq('evento_id', eventoId).then(ok),
    apagarLinha: (id) => tabela('cronograma_linhas').delete().eq('id', id).eq('evento_id', eventoId).then(ok),
    linhasDaMemoria: (item) => tabela(MEMORIAS_CONFIG[item.tipo_memoria].tabela).select('*').eq('planilha_item_id', item.id).order('ordem').then(ok),
    criarTarefa: (linha, responsavel) => supabase.rpc('fn_atividade_tarefa', { p_linha: linha, p_responsavel: responsavel }).then(ok),
    trocarResponsavel: (linha, responsavel) => supabase.rpc('fn_atividade_responsavel', { p_linha: linha, p_responsavel: responsavel }).then(ok),
  };
};
