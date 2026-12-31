// O que a Planilha de trabalho lê e grava no banco.
import { pode } from '../app/js/permissoes.js';
import { pontosBanco } from '../app/js/pontos-comum.js';
import { supabase } from '../app/js/supabase.js';
import { lerAviso } from '../app/js/util.js';
import { ok } from './comum/tela.jsx';
import { gravarItem, lerItem } from './item-dados.js';

export async function buscarPlanilha(evento, usuario, ativos) {
  const doEvento = (tabela, colunas) => supabase.from(tabela).select(colunas).eq('evento_id', evento.id);
  const [itens, categorias, fornecedores, usuarios, pontos, alteracoes, contratos, quadros, dias] = await Promise.all([
    doEvento('v_planilha', '*').then(ok),
    supabase.from('categorias').select('id, nome, ordem').order('ordem').then(ok),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok),
    supabase.from('usuarios').select('id, nome, ativo').order('nome').then(ok),
    pontosBanco.doEvento(evento.id),
    pode('alteracoes') ? doEvento('planilha_alteracoes', 'planilha_item_id, alterado_em, alterado_por').then(ok) : [],
    doEvento('anexos', 'entidade_id').eq('entidade', 'planilha_item').eq('tipo', 'contrato').then(ok),
    supabase.from('catalogo_itens').select('id').not('mao_obra', 'is', null).then(ok),
    doEvento('mao_obra_dias', 'planilha_item_id').then(ok),
  ]);
  const deMaoDeObra = new Set(quadros.map((c) => c.id)), comDias = new Set(dias.map((d) => d.planilha_item_id));
  document.title = `Backstage · Planilha · ${evento.nome}`;
  return {
    itens: itens.map((i) => ({ ...i, mao_obra: deMaoDeObra.has(i.catalogo_item_id), tem_dias: comDias.has(i.id) })),
    categorias, fornecedores, pontos, aviso: lerAviso(), comAbaMaoDeObra: ativos.includes('mao_de_obra'),
    usuarios: usuarios.filter((u) => u.ativo), nomes: new Map(usuarios.map((u) => [u.id, u.nome])),
    comContrato: new Set(contratos.map((a) => a.entidade_id)),
    alteracoes: new Map(alteracoes.map((a) => [a.planilha_item_id, { em: a.alterado_em, por: a.alterado_por }])),   // inclui itens já tirados
  };
}

/** Grava e devolve o item como o banco deixou. Item sem valor que ganhou valor vira Estimado (liberado para negociar). */
export async function salvarItem(item, eventoId, campos) {
  await gravarItem(item.id, eventoId, campos);
  const novo = { ...item, ...await lerItem(item.id, eventoId) };
  return novo.situacao === 'sem_valor' && Number(novo.valor_total) > 0 && !campos.situacao ? salvarItem(novo, eventoId, { situacao: 'estimado' }) : novo;
}

/** Cria a linha nova com os `campos` da cópia. Devolve o item. */
export async function criarCopia(item, eventoId, campos) {
  const { id } = ok(await supabase.from('planilha_itens').insert({ ...campos, evento_id: eventoId }).select('id').single());
  const nova = { mao_obra: item.mao_obra, ...await lerItem(id, eventoId) };
  return Number(nova.valor_total) > 0 ? salvarItem(nova, eventoId, { situacao: 'estimado' }) : nova;
}

/** ordens: [{ id, ordem }] */
export const gravarOrdem = (ordens, eventoId) => Promise.all(ordens.map(({ id, ordem }) => gravarItem(id, eventoId, { ordem })));
