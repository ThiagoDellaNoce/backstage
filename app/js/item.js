// Detalhe do item: carrega o item ?item= do evento ?id= e grava as alterações.
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { avisar, MEMORIAS } from './util.js';
import { desenharItem } from './item-view.js';
import { montarAnexos } from './anexos-view.js';
import { janelaFornecedor } from './cadastros-parceiros.js';
import { fornecedoresBanco } from './cadastros-dados.js';
import { pode } from './permissoes.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const p = new URLSearchParams(location.search);
const id = Number(p.get('id')), itemId = Number(p.get('item'));

const COLUNAS = 'id, evento_id, catalogo_item_id, tipo_memoria, descritivo, observacao, fornecedor_id, fornecedor_nome, fornecedor_sem_cadastro, categoria_id, responsavel_id, unidade, quantidade, valor_unitario, frequencia, situacao, valor_estimado, valor_estimado_ref, status_producao, item_nome, categoria_nome, quantidade_final, valor_total, atracao_id';

async function carregar() {
  const [ev, it] = await Promise.all([
    supabase.from('eventos').select('id, nome, exige_contratos').eq('id', id).maybeSingle(),
    supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).eq('evento_id', id).maybeSingle(),
  ]);
  if (ev.error) throw ev.error;
  if (it.error) throw it.error;
  if (!ev.data || !it.data) return null;
  const item = it.data;
  const tabelaMem = item.tipo_memoria !== 'nenhuma' ? `mem_${item.tipo_memoria}` : null;
  const [mod, usu, forn, cro, mem, alt, moCat, moDias] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('v_cronograma').select('dia_relativo, fase').eq('evento_id', id).eq('planilha_item_id', itemId),
    tabelaMem ? supabase.from(tabelaMem).select('*', { count: 'exact', head: true }).eq('planilha_item_id', itemId) : Promise.resolve({ count: 0 }),
    !pode('alteracoes') ? { data: null } : supabase.from('planilha_alteracoes').select('alterado_em, alterado_por').eq('planilha_item_id', itemId).maybeSingle(),
    supabase.from('catalogo_itens').select('mao_obra').eq('id', item.catalogo_item_id).maybeSingle(),
    supabase.from('mao_obra_dias').select('dia_relativo').eq('planilha_item_id', itemId),
  ]);
  if (moCat.error || moDias.error) console.warn('Mão de obra indisponível (migration 43?)', moCat.error || moDias.error);
  item.mao_obra = moCat.data?.mao_obra || null;   // quadro da aba Mão de obra (migration 43)
  item.tem_dias = (moDias.data || []).length;
  // última alteração (migration 26); quem alterou pode já estar sem acesso, por isso busca o nome à parte
  let alteracao = null;
  if (alt.error) console.warn('Última alteração indisponível (migration 26?)', alt.error);
  else if (alt.data) {
    const a = alt.data;
    const nome = a.alterado_por ? (usu.data?.find((u) => u.id === a.alterado_por)?.nome
      || (await supabase.from('usuarios').select('nome').eq('id', a.alterado_por).maybeSingle()).data?.nome) : null;
    alteracao = { em: a.alterado_em, por: nome || '' };
  }
  for (const r of [mod, usu, forn, cro]) if (r.error) throw r.error;
  const ativos = mod.data.filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev.data, item,
    abas: abasDoEvento(ativos),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    usuarios: usu.data, fornecedores: forn.data, cronograma: cro.data,
    memoria: tabelaMem ? { linhas: mem.count ?? 0 } : null,
    alteracao,
  };
}

const acoes = {
  /** Bloco de anexos do item (Storage, migration 27). */
  anexos: (el, ctx) => montarAnexos(el, { eventoId: id, entidade: 'planilha_item', entidadeId: itemId, ...ctx }),
  async salvar(campos) {
    const u = await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id);
    if (u.error) throw u.error;
    const r = await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single();
    if (r.error) throw r.error;
    return r.data;
  },
  /** + Cadastrar fornecedor (gestor/planejamento): abre a janela do cadastro com o nome digitado. Devolve o fornecedor ou null. */
  async cadastrarFornecedor(nome, categoriaId) {
    const cat = await supabase.from('categorias').select('id, nome, ordem').order('ordem');
    if (cat.error) throw cat.error;
    const r = await janelaFornecedor(null, {
      admin: true, categorias: cat.data, nomePadrao: nome, categoriasPadrao: categoriaId ? [categoriaId] : [],
      salvar: (campos, cats) => fornecedoresBanco.salvar(campos, cats, null, usuario.empresa_id),
    });
    return r?.fornecedor || null;
  },
  async recarregar() {
    const r = await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single();
    if (r.error) throw r.error;
    return r.data;
  },
  async tirar() {
    const { error } = await supabase.from('planilha_itens').update({ arquivado: true }).eq('id', itemId).eq('evento_id', id);
    if (error) throw error;
    avisar('Item tirado da planilha.');
    location.href = `planilha.html?id=${id}`;
  },
};

try {
  const dados = id && itemId ? await carregar() : null;
  if (!dados) {
    main.innerHTML = `<div class="msg msg-info">Item não encontrado (pode ter sido tirado da planilha), ou você não está na equipe do evento. <a href="${id ? `planilha.html?id=${id}` : 'eventos.html'}">Voltar</a></div>`;
  } else if (dados.item.atracao_id) {
    location.replace(`artistico.html?id=${id}&at=${dados.item.atracao_id}`);   // custo do artista: só se edita no Artístico
  } else {
    document.title = `Backstage · ${dados.item.item_nome} · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'planilha', memorias: dados.memorias });
    desenharItem(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar o item. Recarregue a página em instantes.</div>';
}
