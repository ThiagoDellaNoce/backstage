// Aba Agentes do evento ?id= — só gestão e planejamento (blocos 2 a 4, 28/12/2026 · docs/agentes.md).
import { supabase } from './supabase.js';
import { exigirLogin } from './auth.js';
import { montarLayout, abasDoEvento } from './layout.js';
import { MEMORIAS } from './util.js';
import { barrarTela } from './permissoes.js';
import { abrirAnexo } from './anexos.js';
import { PECAS } from './agentes-comum.js';
import { lerResposta, marca, montarSugestoes } from './agentes-leitor.js';
import { desenharAgentes } from './agentes-view.js';

const usuario = await exigirLogin();
let main = montarLayout(usuario, 'eventos');
const id = Number(new URLSearchParams(location.search).get('id'));
const ok = (r) => { if (r.error) throw r.error; return r.data; };

/** Pendentes do evento e a última vez que cada agente rodou nele. */
async function situacao() {
  const [sug, exe] = await Promise.all([
    supabase.from('agente_sugestoes').select('id, evento_id, agente, chave, acao, titulo, motivo, dados, status, criado_em')
      .eq('evento_id', id).eq('status', 'pendente').order('id').then(ok),
    supabase.from('agente_execucoes').select('id, agente, criado_em, saida').eq('evento_id', id).eq('ok', true)
      .order('criado_em', { ascending: false }).limit(100).then(ok),
  ]);
  const ultimas = {};
  for (const e of exe) ultimas[e.agente] ??= e;
  return { sugestoes: sug, ultimas };
}

async function carregar() {
  const ev = ok(await supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle());
  if (!ev) return null;
  const [mod, sit, doc, atr, itens, anx] = await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id).then(ok),
    situacao(),
    supabase.from('documentos').select('id, descricao, tipos_documento(nome)').eq('evento_id', id).then(ok),
    supabase.from('atracoes').select('id, nome').eq('evento_id', id).order('ordem').then(ok),
    supabase.from('v_planilha').select('id, item_nome, descritivo').eq('evento_id', id).eq('arquivado', false).is('atracao_id', null).then(ok),
    supabase.from('anexos').select('id, entidade, entidade_id, nome_arquivo, storage_path, tipo').eq('evento_id', id).order('id').then(ok),
  ]);
  const ativos = mod.filter((m) => m.ativo).map((m) => m.modulo);
  return { evento: ev, ativos, abas: abasDoEvento(ativos), memorias: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)), ...sit,
    documentos: doc.map((d) => ({ id: d.id, nome: d.tipos_documento?.nome || d.descricao || 'Documento' })), atracoes: atr, itens, anexos: anx };
}

// Memórias: só medidas e quantidades vão no pedido, nunca valores
const SEM_VALOR = /valor|preco|teto|total|_id$|^id$|ordem|tipo_memoria/;

/** O que o agente precisa saber: paraIA vai no pedido; o resto fica aqui para montar as sugestões. */
async function contexto(agente, alvoId, fase) {
  const e = ok(await supabase.from('eventos').select('nome, data_evento, data_fim, publico_estimado, local, cidade').eq('id', id).single());
  const evento = { nome: e.nome, data: e.data_evento, data_fim: e.data_fim, publico: e.publico_estimado, local: e.local, cidade: e.cidade };
  const base = { eventoId: id, alvoId };

  if (agente === 'documentacao') {
    const d = ok(await supabase.from('documentos').select('id, descricao, protocolo, data_emissao, validade, tipos_documento(nome)').eq('id', alvoId).eq('evento_id', id).single());
    const documento = { ...d, nome: d.tipos_documento?.nome || d.descricao || 'Documento' };
    return { ...base, documento, paraIA: { evento, documento: { nome: documento.nome, descricao: d.descricao } } };
  }
  if (agente === 'check') {
    const i = ok(await supabase.from('v_planilha').select('id, item_nome, descritivo, unidade, quantidade_final, tipo_memoria').eq('id', alvoId).eq('evento_id', id).single());
    const memoria = i.tipo_memoria === 'nenhuma' ? [] : ok(await supabase.from(`mem_${i.tipo_memoria}`).select('*').eq('planilha_item_id', i.id).limit(40));
    return { ...base, fase, item: { id: i.id, nome: i.item_nome }, paraIA: { fase, item: { nome: i.item_nome, descritivo: i.descritivo, quantidade: i.quantidade_final, unidade: i.unidade,
      medidas: memoria.map((m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== null && !SEM_VALOR.test(k)))) } } };
  }

  const [catalogo, planilha] = await Promise.all([
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categorias(nome)').eq('ativo', true).is('artistico', null).order('id').then(ok),
    supabase.from('v_planilha').select('id, item_nome, descritivo, quantidade, observacao, situacao, atracao_id, artistico').eq('evento_id', id).then(ok),
  ]);
  const vivos = planilha.filter((p) => p.situacao !== 'cancelado');
  const pecas = (memoria) => { const l = Object.keys(PECAS).filter((k) => PECAS[k].memoria === memoria); return l.length ? l : undefined; };   // as que o item aceita em "medidas"
  const comum = { evento, catalogo: catalogo.map((c) => ({ id: c.id, nome: c.nome, unidade: c.unidade, categoria: c.categorias?.nome, pecas: pecas(c.tipo_memoria) })),
    na_planilha: vivos.filter((p) => !p.atracao_id).map((p) => [p.item_nome, p.descritivo].filter(Boolean).join(' · ')) };
  if (agente === 'rider') {
    const atracao = ok(await supabase.from('atracoes').select('id, nome').eq('id', alvoId).eq('evento_id', id).single());
    return { ...base, atracao, catalogo, custos: vivos.filter((p) => p.atracao_id === atracao.id), paraIA: { ...comum, atracao: atracao.nome } };
  }
  const [modulos, ligados] = await Promise.all([
    supabase.from('modulos').select('codigo, nome, pergunta').eq('disponivel', true).eq('sempre_ativo', false).then(ok),
    supabase.from('evento_modulos').select('modulo').eq('evento_id', id).eq('ativo', true).then(ok),
  ]);
  const telas = modulos.filter((m) => !ligados.some((l) => l.modulo === m.codigo));
  return { ...base, catalogo, telas, paraIA: { ...comum, telas_desligadas: telas } };
}

const acoes = {
  situacao, contexto, abrirAnexo,
  async rodar(agente) { return ok(await supabase.rpc('fn_agente_rodar', { p_agente: agente, p_evento: id })); },
  /** Resposta colada → sugestões. O banco confere tudo de novo ao gravar e ao aprovar. */
  async ler(agente, ctx, colado) {
    const { sugestoes, saida } = montarSugestoes(agente, lerResposta(agente, ctx, colado), { ...ctx, idFoto: marca(colado) });
    return ok(await supabase.rpc('fn_agente_registrar', { p_agente: agente, p_evento: id, p_sugestoes: sugestoes, p_saida: saida, p_modelo: 'Claude da assinatura' }));
  },
  async decidir(ids, aprovar) { return ok(await supabase.rpc('fn_sugestoes_decidir', { p_ids: ids, p_aprovar: aprovar })); },
  async corrigir(sugestao, mudancas) { return ok(await supabase.rpc('fn_sugestao_corrigir', { p_id: sugestao, p_mudancas: mudancas })); },
};

if (!barrarTela(main, 'sugestoes', 'A aba Agentes')) try {
  const dados = id ? await carregar() : null;
  if (!dados) {
    main.innerHTML = '<div class="msg msg-info">Evento não encontrado, ou você não está na equipe dele. <a href="eventos.html">Voltar para Eventos</a></div>';
  } else {
    document.title = `Backstage · Agentes · ${dados.evento.nome}`;
    main = montarLayout(usuario, 'eventos', { evento: dados.evento, abas: dados.abas, aba: 'agentes', memorias: dados.memorias });
    desenharAgentes(main, dados, acoes);
  }
} catch (e) {
  console.error(e);
  main.innerHTML = '<div class="msg msg-erro">Não foi possível carregar os agentes. Recarregue a página em instantes.</div>';
}
