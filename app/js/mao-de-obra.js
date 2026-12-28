// Mão de obra do evento ?id=. Cada linha é um item da planilha (categoria Staff) e os dias ficam em mao_obra_dias (migration 43).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { desenharMaoDeObra } from './mao-de-obra-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));

const COLUNAS = 'id, catalogo_item_id, fornecedor_nome, fornecedor_sem_cadastro, quantidade, frequencia, valor_unitario, situacao, ordem';
const conferir = (r) => { if (r.error) throw r.error; return r.data; };

async function carregar() {
  const ev = conferir(await supabase.from('eventos').select('id, nome, data_evento, data_fim').eq('id', id).maybeSingle());
  if (!ev) return null;
  const [mod, cat, pla, dias, forn, equipe, resp] = (await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('catalogo_itens').select('id, mao_obra').not('mao_obra', 'is', null),
    supabase.from('v_planilha').select(COLUNAS).eq('evento_id', id),
    supabase.from('mao_obra_dias').select('planilha_item_id, dia_relativo, quantidade').eq('evento_id', id),
    supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome'),
    supabase.from('evento_equipe').select('usuario_id, usuarios(nome, ativo)').eq('evento_id', id),
    supabase.from('mao_obra_responsaveis').select('quadro, usuario_id').eq('evento_id', id),
  ])).map(conferir);
  const ativos = mod.filter((m) => m.ativo).map((m) => m.modulo);
  const quadroDe = new Map(cat.map((c) => [c.id, c.mao_obra]));
  const linhas = pla.filter((i) => quadroDe.has(i.catalogo_item_id)).map((i) => ({ ...i, quadro: quadroDe.get(i.catalogo_item_id), dias: new Map() }));
  const porId = new Map(linhas.map((l) => [l.id, l]));
  for (const d of dias) porId.get(d.planilha_item_id)?.dias.set(d.dia_relativo, d.quantidade);
  return {
    evento: ev, ativos, abas: abasDoEvento(ativos), ligada: ativos.includes('mao_de_obra'),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    catalogo: Object.fromEntries(cat.map((c) => [c.mao_obra, c.id])),
    linhas, fornecedores: forn,
    equipe: equipe.filter((e) => e.usuarios?.ativo).map((e) => ({ id: e.usuario_id, nome: e.usuarios.nome })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')),
    responsaveis: Object.fromEntries(resp.map((r) => [r.quadro, r.usuario_id])),
  };
}

const acoes = {
  /** Grava as pessoas dos dias de uma linha: [{ dia, pessoas }] (0 = apaga o dia). */
  async marcar(itemId, lista) {
    const gravar = lista.filter((x) => x.pessoas > 0).map((x) => ({ evento_id: id, planilha_item_id: itemId, dia_relativo: x.dia, quantidade: x.pessoas }));
    const apagar = lista.filter((x) => !x.pessoas).map((x) => x.dia);
    if (gravar.length) conferir(await supabase.from('mao_obra_dias').upsert(gravar, { onConflict: 'planilha_item_id,dia_relativo' }));
    if (apagar.length) conferir(await supabase.from('mao_obra_dias').delete().eq('planilha_item_id', itemId).in('dia_relativo', apagar));
  },
  /** Novo fornecedor no quadro = novo item na planilha. */
  async criar(catalogoItemId, fornecedor) {
    const n = conferir(await supabase.from('planilha_itens').insert({ evento_id: id, catalogo_item_id: catalogoItemId, fornecedor_nome: fornecedor,
      unidade: 'Diária', quantidade: 0, frequencia: 1, valor_unitario: 0 }).select('id').single());
    return this.ler(n.id);
  },
  async ler(itemId) { return conferir(await supabase.from('v_planilha').select(COLUNAS).eq('id', itemId).single()); },
  async salvar(itemId, campos) {
    conferir(await supabase.from('planilha_itens').update(campos).eq('id', itemId).eq('evento_id', id));
    return this.ler(itemId);
  },
  /** Quem recebe a tarefa diária do quadro (vazio = Planejamento). */
  async responsavel(quadro, usuarioId) {
    if (usuarioId) conferir(await supabase.from('mao_obra_responsaveis').upsert({ evento_id: id, quadro, usuario_id: usuarioId }, { onConflict: 'evento_id,quadro' }));
    else conferir(await supabase.from('mao_obra_responsaveis').delete().eq('evento_id', id).eq('quadro', quadro));
  },
  /** Tira da planilha (arquiva, como na Planilha de trabalho). */
  async tirar(itemId) { conferir(await supabase.from('planilha_itens').update({ arquivado: true }).eq('id', itemId).eq('evento_id', id)); },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Mão de obra · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'mao_de_obra', memorias: dados.memorias });
    desenharMaoDeObra(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar a mão de obra. Recarregue a página em instantes.</div>';
}
