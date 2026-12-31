// Artístico: leitura e gravação no banco.
import { supabase } from '../app/js/supabase.js';
import { ok } from './comum/tela.jsx';

const ITEM = 'id, atracao_id, catalogo_item_id, artistico, item_nome, descritivo, fornecedor_nome, fornecedor_id, responsavel_id, unidade, quantidade, quantidade_final, frequencia, valor_unitario, valor_total, situacao, ordem';
export const HOTEL = 'id, nome, cidade, endereco, contato, ativo';

export async function buscar({ id }, usuario, ativos) {
  const [atracoes, hoteis, fornecedores, custos, usuarios] = await Promise.all([
    supabase.from('atracoes').select('*').eq('evento_id', id).then(ok),
    supabase.from('hoteis').select(HOTEL).order('nome').then(ok),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok),
    supabase.from('v_planilha').select(ITEM).eq('evento_id', id).not('atracao_id', 'is', null).then(ok),
    supabase.from('usuarios').select('id, nome').then(ok),
  ]);
  /** Linhas de uma tabela ligadas às de cima; sem nenhuma em cima, nem pergunta. */
  const ligadas = (tabela, coluna, acima) => (acima.length ? supabase.from(tabela).select('*').in(coluna, acima.map((x) => x.id)).then(ok) : []);
  const [hospedagens, transportes] = await Promise.all([ligadas('hospedagens', 'atracao_id', atracoes), ligadas('transportes', 'atracao_id', atracoes)]);
  return { atracoes, hoteis, fornecedores, custos, usuarios, hospedagens, transportes, roomlist: await ligadas('roomlist', 'hospedagem_id', hospedagens), ligada: ativos.includes('artistico') };
}

export const banco = {
  criar: async (tabela, campos, colunas = '*') => ok(await supabase.from(tabela).insert(campos).select(colunas).single()),
  criarVarios: async (tabela, linhas) => ok(await supabase.from(tabela).insert(linhas).select('*')),
  salvar: async (tabela, id, campos) => ok(await supabase.from(tabela).update(campos).eq('id', id).select('*').single()),
  apagar: async (tabela, id) => ok(await supabase.from(tabela).delete().eq('id', id)),
  itensDa: async (atracaoId) => ok(await supabase.from('v_planilha').select(ITEM).eq('atracao_id', atracaoId)),
  /** Grava na planilha e lê de volta com as contas feitas. */
  async salvarItem(id, campos) {
    ok(await supabase.from('planilha_itens').update(campos).eq('id', id));
    return ok(await supabase.from('v_planilha').select(ITEM).eq('id', id).single());
  },
};
