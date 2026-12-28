// Planilha de trabalho: carrega a v_planilha do evento ?id= e grava as edições.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { lerAviso, MEMORIAS } from './util.js';
import { desenharPlanilha } from './planilha-view.js';
import { pontosBanco } from './pontos-comum.js';
import { pode } from './permissoes.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

const COLUNAS = 'id, catalogo_item_id, tipo_memoria, descritivo, fornecedor_id, fornecedor_nome, fornecedor_sem_cadastro, responsavel_id, unidade, quantidade, valor_unitario, frequencia, situacao, valor_estimado, valor_estimado_ref, status_producao, ordem, item_nome, categoria_id, categoria_nome, categoria_ordem, quantidade_final, valor_total, atracao_id';

// Mão de obra (migration 43): marca os itens dos quadros e os que já têm pessoas por dia (a quantidade vem de lá)
let quadros = new Map(), comDias = new Set();
const comMaoDeObra = (i) => ({ ...i, mao_obra: quadros.get(i.catalogo_item_id) || null, tem_dias: comDias.has(i.id) });

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome, exige_contratos').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, itens, cat, forn, usu, pontos, alt, ctr, moCat, moDias] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('v_planilha').select(COLUNAS).eq('evento_id', id),
    supabase.from('categorias').select('id, nome, ordem').order('ordem'),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('usuarios').select('id, nome, ativo').order('nome'),
    pontosBanco.doEvento(id).catch((e) => { console.warn('Pontos de atenção indisponíveis (migration 13?)', e); return []; }),
    !pode('alteracoes') ? { data: [] } : supabase.from('planilha_alteracoes').select('planilha_item_id, alterado_em, alterado_por').eq('evento_id', id),
    supabase.from('anexos').select('entidade_id').eq('evento_id', id).eq('entidade', 'planilha_item').eq('tipo', 'contrato'),
    supabase.from('catalogo_itens').select('id, mao_obra').not('mao_obra', 'is', null),
    supabase.from('mao_obra_dias').select('planilha_item_id').eq('evento_id', id),
  ]);
  if (alt.error) console.warn('Última alteração indisponível (migration 26?)', alt.error);
  if (ctr.error) console.warn('Contratos anexados indisponíveis (migration 27?)', ctr.error);
  if (moCat.error || moDias.error) console.warn('Mão de obra indisponível (migration 43?)', moCat.error || moDias.error);
  quadros = new Map((moCat.data || []).map((c) => [c.id, c.mao_obra]));
  comDias = new Set((moDias.data || []).map((d) => d.planilha_item_id));
  for (const r of [mod, itens, cat, forn, usu]) if (r.error) throw r.error;
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev.data, ativos, abas: abasDoEvento(ativos),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    itens: itens.data.map(comMaoDeObra), categorias: cat.data, fornecedores: forn.data, pontos,
    usuarios: usu.data.filter((u) => u.ativo), nomes: new Map(usu.data.map((u) => [u.id, u.nome])),
    // última alteração de cada item (inclui itens já tirados da planilha, para a atualização geral)
    // itens com contrato anexado (migration 27)
    comContrato: new Set((ctr.data || []).map((a) => a.entidade_id)),
    alteracoes: new Map((alt.data || []).map((a) => [a.planilha_item_id, { em: a.alterado_em, por: a.alterado_por }])),
  };
}

const acoes = {
  async salvar(itemId, campos) {
    const u = await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id);
    if (u.error) throw u.error;
    const r = await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single();
    if (r.error) throw r.error;
    return comMaoDeObra(r.data);
  },
  /** Grava a nova ordem: [{ id, ordem }] */
  async ordenar(lista) {
    const rs = await Promise.all(lista.map((x) => supabase.from('planilha_itens').update({ ordem: x.ordem }).eq('id', x.id).eq('evento_id', id)));
    const erro = rs.find((r) => r.error);
    if (erro) throw erro.error;
  },
  /** Nova linha do mesmo item do catálogo (ex.: 2ª parcela). Devolve a linha da v_planilha. */
  async duplicar(campos) {
    const n = await supabase.from('planilha_itens').insert({ ...campos, evento_id: id }).select('id').single();
    if (n.error) throw n.error;
    const r = await supabase.from('v_planilha').select(COLUNAS).eq('id', n.data.id).single();
    if (r.error) throw r.error;
    return comMaoDeObra(r.data);
  },
  criarPonto: (campos) => pontosBanco.criar(campos),
  async remover(itemId) {
    const { error } = await supabase.from('planilha_itens').update({ arquivado: true }).eq('id', itemId).eq('evento_id', id);
    if (error) throw error;
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Planilha · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'planilha', memorias: dados.memorias });
    const tela = desenharPlanilha(main, usuario, dados, acoes);
    const aviso = lerAviso();
    if (aviso) tela.mostrar(aviso);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar a planilha. Recarregue a página em instantes.</div>';
}
