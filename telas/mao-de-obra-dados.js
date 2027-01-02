// Mão de obra: leitura e gravação no banco.
import { supabase } from '../app/js/supabase.js';
import { ok } from './comum/tela.jsx';

// ---------- banco ----------
export const id = Number(new URLSearchParams(location.search).get('id'));
const COLUNAS = 'id, catalogo_item_id, fornecedor_nome, fornecedor_sem_cadastro, quantidade, frequencia, valor_unitario, situacao, ordem';

export async function buscar(evento, usuario, ativos) {
  const [cat, pla, dias, fornecedores, equipe, resp] = (await Promise.all([
    supabase.from('catalogo_itens').select('id, mao_obra').not('mao_obra', 'is', null),
    supabase.from('v_planilha').select(COLUNAS).eq('evento_id', id),
    supabase.from('mao_obra_dias').select('planilha_item_id, dia_relativo, quantidade').eq('evento_id', id),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('evento_equipe').select('usuario_id, usuarios(nome, ativo)').eq('evento_id', id),
    supabase.from('mao_obra_responsaveis').select('quadro, usuario_id').eq('evento_id', id),
  ])).map(ok);
  const quadroDe = new Map(cat.map((c) => [c.id, c.mao_obra]));
  const linhas = pla.filter((i) => quadroDe.has(i.catalogo_item_id)).map((i) => ({ ...i, quadro: quadroDe.get(i.catalogo_item_id), dias: new Map() }));
  const porId = new Map(linhas.map((l) => [l.id, l]));
  for (const d of dias) porId.get(d.planilha_item_id)?.dias.set(d.dia_relativo, d.quantidade);
  return {
    ligada: ativos.includes('mao_de_obra'), linhas, fornecedores,
    catalogo: Object.fromEntries(cat.map((c) => [c.mao_obra, c.id])),   // quadro → item do catálogo
    equipe: equipe.filter((e) => e.usuarios?.ativo).map((e) => ({ id: e.usuario_id, nome: e.usuarios.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    responsaveis: Object.fromEntries(resp.map((r) => [r.quadro, r.usuario_id])),
  };
}

export const banco = {
  /** Grava as pessoas dos dias de uma linha: [{ dia, pessoas }] (0 = apaga o dia). */
  async marcar(itemId, lista) {
    const gravar = lista.filter((x) => x.pessoas > 0).map((x) => ({ evento_id: id, planilha_item_id: itemId, dia_relativo: x.dia, quantidade: x.pessoas }));
    const apagar = lista.filter((x) => !x.pessoas).map((x) => x.dia);
    if (gravar.length) ok(await supabase.from('mao_obra_dias').upsert(gravar, { onConflict: 'planilha_item_id,dia_relativo' }));
    if (apagar.length) ok(await supabase.from('mao_obra_dias').delete().eq('planilha_item_id', itemId).in('dia_relativo', apagar));
  },
  /** Novo fornecedor no quadro = novo item na planilha. */
  async criar(catalogoItemId, fornecedor) {
    const n = ok(await supabase.from('planilha_itens').insert({ evento_id: id, catalogo_item_id: catalogoItemId, fornecedor_nome: fornecedor,
      unidade: 'Diária', quantidade: 0, frequencia: 1, valor_unitario: 0 }).select('id').single());
    return this.ler(n.id);
  },
  async ler(itemId) { return ok(await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single()); },
  async salvar(itemId, campos) {
    ok(await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id));
    return this.ler(itemId);
  },
  /** Quem recebe a tarefa diária do quadro (vazio = Planejamento). */
  async responsavel(quadro, usuarioId) {
    if (usuarioId) ok(await supabase.from('mao_obra_responsaveis').upsert({ evento_id: id, quadro, usuario_id: usuarioId }, { onConflict: 'evento_id,quadro' }));
    else ok(await supabase.from('mao_obra_responsaveis').delete().eq('evento_id', id).eq('quadro', quadro));
  },
  /** Tira da planilha (arquiva, como na Planilha de trabalho). */
  async tirar(itemId) { ok(await supabase.from('planilha_itens').update({ arquivado: true }).eq('id', itemId).eq('evento_id', id)); },
};
