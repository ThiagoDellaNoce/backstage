// O que o Detalhe do item lê e grava no banco.
import { fornecedoresBanco } from '../app/js/cadastros-dados.js';
import { janelaFornecedor } from '../app/js/cadastros-parceiros.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { ok } from './comum/tela.jsx';

const COLUNAS = 'id, evento_id, catalogo_item_id, tipo_memoria, descritivo, observacao, fornecedor_id, fornecedor_nome, fornecedor_sem_cadastro, categoria_id, responsavel_id, unidade, quantidade, valor_unitario, frequencia, situacao, valor_estimado, valor_estimado_ref, status_producao, item_nome, categoria_nome, quantidade_final, valor_total, atracao_id';
export const lerItem = async (id, eventoId) => ok(await supabase.from('v_planilha').select(COLUNAS).eq('id', id).eq('evento_id', eventoId).maybeSingle());

async function ultimaAlteracao(itemId, usuarios) {
  const a = pode('alteracoes') && ok(await supabase.from('planilha_alteracoes').select('alterado_em, alterado_por').eq('planilha_item_id', itemId).maybeSingle());
  if (!a) return null;
  const { nome } = usuarios.find((u) => u.id === a.alterado_por)   // quem alterou pode já estar sem acesso
    || (a.alterado_por && ok(await supabase.from('usuarios').select('nome').eq('id', a.alterado_por).maybeSingle())) || {};
  return { em: a.alterado_em, por: nome };
}

/** Tudo da tela, ou null se o item não existe. */
export async function buscarItem(id, eventoId) {
  const item = id ? await lerItem(id, eventoId) : null;
  if (!item || item.atracao_id) return item && { item };
  const contar = (tabela) => supabase.from(tabela).select('*', { count: 'exact', head: true }).eq('planilha_item_id', id).then((r) => { ok(r); return r.count ?? 0; });
  const [usuarios, fornecedores, cronograma, linhasMemoria, catalogo, dias] = await Promise.all([
    supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome').then(ok),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok),
    supabase.from('v_cronograma').select('dia_relativo, fase').eq('evento_id', eventoId).eq('planilha_item_id', id).then(ok),
    item.tipo_memoria === 'nenhuma' ? 0 : contar(`mem_${item.tipo_memoria}`),
    supabase.from('catalogo_itens').select('mao_obra').eq('id', item.catalogo_item_id).maybeSingle().then(ok),
    contar('mao_obra_dias'),
  ]);
  // mao_obra: em qual quadro da aba Mão de obra o item fica
  return { item: { ...item, mao_obra: catalogo?.mao_obra, tem_dias: dias }, usuarios, fornecedores, cronograma, linhasMemoria, alteracao: await ultimaAlteracao(id, usuarios) };
}

export const gravarItem = async (id, eventoId, campos) => { ok(await supabase.from('planilha_itens').update(campos).eq('id', id).eq('evento_id', eventoId)); };

/** Abre a janela do cadastro com o nome digitado. Devolve o fornecedor, ou undefined se a pessoa cancelou. */
export async function cadastrarFornecedor(nome, categoriaId, empresaId) {
  const categorias = ok(await supabase.from('categorias').select('id, nome, ordem').order('ordem'));
  const r = await janelaFornecedor(null, { admin: true, categorias, nomePadrao: nome, categoriasPadrao: categoriaId ? [categoriaId] : [],
    salvar: (campos, cats) => fornecedoresBanco.salvar(campos, cats, null, empresaId) });
  return r?.fornecedor;
}
