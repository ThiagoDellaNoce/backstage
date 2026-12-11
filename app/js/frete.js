// Aba "Lista de frete" do evento: frete.html?id= (#saida / #retorno abrem a janela direto).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { carregarBase, gravarMovimentos, conferir } from './estoque-dados.js';
import { desenharFrete } from './frete-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id')) || null;

async function carregar() {
  const ev = await supabase.from('eventos').select('id, nome, data_evento, data_fim, hora_inicio, hora_fim, local, cidade, status').eq('id', id).maybeSingle();
  if (ev.error) throw ev.error;
  if (!ev.data) return null;
  const [mod, gru, lin, lis, usu, base] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('frete_grupos').select('*').eq('evento_id', id),
    supabase.from('v_frete_itens').select('*').eq('evento_id', id),
    supabase.from('frete_listas').select('*').eq('evento_id', id).maybeSingle(),
    supabase.from('usuarios').select('id, nome'),
    carregarBase(),
  ]);
  const ativos = conferir(mod).filter((m) => m.ativo).map((m) => m.modulo);
  return {
    evento: ev.data, ativos, abas: abasDoEvento(ativos), ligada: ativos.includes('frete'),
    memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    grupos: conferir(gru), linhas: conferir(lin), imagem: conferir(lis)?.imagem || {},
    usuarios: new Map(conferir(usu).map((u) => [u.id, u.nome])), base,
  };
}

const proxOrdem = (linhas, grupoId) => Math.max(0, ...linhas.filter((l) => (l.grupo_id ?? null) === (grupoId ?? null)).map((l) => l.ordem)) + 1;

const acoes = {
  carregar,
  async adicionar(dados, { estoqueItemId, nome, quantidade, depositoId, grupoId }) {
    const linha = { evento_id: id, grupo_id: grupoId ?? null, ordem: proxOrdem(dados.linhas, grupoId), quantidade,
      ...(estoqueItemId ? { estoque_item_id: estoqueItemId, deposito_id: depositoId } : { nome }) };
    conferir(await supabase.from('frete_itens').insert(linha).select('id'));
  },
  async atualizar(linhaId, campos) {
    conferir(await supabase.from('frete_itens').update(campos).eq('id', linhaId).eq('evento_id', id).select('id'));
  },
  async apagar(linhaId) {
    conferir(await supabase.from('frete_itens').delete().eq('id', linhaId).eq('evento_id', id).select('id'));
  },
  /** Grava a ordem (e o grupo) das linhas que mudaram: [{ id, grupo_id, ordem }] */
  async reordenar(mudancas) {
    for (const m of mudancas) conferir(await supabase.from('frete_itens').update({ grupo_id: m.grupo_id, ordem: m.ordem }).eq('id', m.id).select('id'));
  },
  async novoGrupo(dados, nome) {
    const ordem = Math.max(0, ...dados.grupos.map((g) => g.ordem)) + 1;
    conferir(await supabase.from('frete_grupos').insert({ evento_id: id, nome, ordem }).select('id'));
  },
  async renomearGrupo(grupoId, nome) {
    conferir(await supabase.from('frete_grupos').update({ nome }).eq('id', grupoId).select('id'));
  },
  async apagarGrupo(grupoId) {
    conferir(await supabase.from('frete_grupos').delete().eq('id', grupoId).select('id'));
  },
  /** Troca a ordem de dois grupos vizinhos. */
  async trocarGrupos(a, b) {
    conferir(await supabase.from('frete_grupos').update({ ordem: b.ordem }).eq('id', a.id).select('id'));
    conferir(await supabase.from('frete_grupos').update({ ordem: a.ordem }).eq('id', b.id).select('id'));
  },
  /** Eventos (que a pessoa acessa) com lista de frete, para "Copiar de outro evento". */
  async eventosComLista() {
    const r = conferir(await supabase.from('frete_itens').select('evento_id, eventos(nome, data_evento)').neq('evento_id', id));
    const m = new Map();
    for (const l of r) { const e = m.get(l.evento_id) || { id: l.evento_id, nome: l.eventos?.nome, data: l.eventos?.data_evento, n: 0 }; e.n++; m.set(l.evento_id, e); }
    return [...m.values()].sort((a, b) => String(b.data).localeCompare(String(a.data)));
  },
  /** Copia grupos e linhas de outro evento para o fim desta lista (sem marcar separado). */
  async copiarDe(dados, origemId) {
    const [g, l] = await Promise.all([
      supabase.from('frete_grupos').select('*').eq('evento_id', origemId).order('ordem'),
      supabase.from('frete_itens').select('*').eq('evento_id', origemId).order('ordem'),
    ]);
    const mapa = new Map();
    let ordem = Math.max(0, ...dados.grupos.map((x) => x.ordem));
    for (const gr of conferir(g)) {
      const existe = dados.grupos.find((x) => x.nome.toLowerCase() === gr.nome.toLowerCase());
      if (existe) { mapa.set(gr.id, existe.id); continue; }
      const novo = conferir(await supabase.from('frete_grupos').insert({ evento_id: id, nome: gr.nome, ordem: ++ordem }).select('id').single());
      mapa.set(gr.id, novo.id);
    }
    const linhas = conferir(l).map((x) => ({ evento_id: id, grupo_id: x.grupo_id ? mapa.get(x.grupo_id) : null, ordem: x.ordem + 1000,
      estoque_item_id: x.estoque_item_id, nome: x.nome, quantidade: x.quantidade, deposito_id: x.deposito_id, observacao: x.observacao }));
    if (linhas.length) conferir(await supabase.from('frete_itens').insert(linhas).select('id'));
    return linhas.length;
  },
  gravarMovimentos,
  async salvarImagem(opcoes) {
    conferir(await supabase.from('frete_listas').upsert({ evento_id: id, imagem: opcoes, alterado_em: new Date().toISOString() }).select('evento_id'));
  },
};

try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Lista de frete · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'frete', memorias: dados.memorias });
    desenharFrete(main, usuario, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = `<div class="msg msg-erro">Não foi possível carregar a lista de frete. ${String(e.message).includes('frete') ? 'O banco ainda não tem o módulo de estoque (migration 29).' : 'Recarregue a página em instantes.'}</div>`;
}
