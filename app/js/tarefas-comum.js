// Tarefas (substituem o Asana): o que o Painel e a aba Tarefas do evento usam em comum.
// Banco: tabelas tarefas e tarefas_atividade, visão v_tarefas, função fn_tarefa_responder (migration 15).
import { supabase } from './supabase.js';
import { esc, brl, numBr, hoje, somarDias, diasEntre, dataCurta, LIMITE_CONTRATO } from './util.js';
import { abrirJanela } from './janela.js';
import { pode as permitido } from './permissoes.js';
import { ehDoPlanejamento } from './tarefas-regras.js';

export * from './tarefas-regras.js';

/** Tipos de tarefa: nome do selo, cor e etapa do ciclo automático. */
export const TIPO = {
  negociar: { nome: 'Negociar', cor: 'var(--warn)', etapa: 1 },
  aprovar: { nome: 'Aprovar', cor: 'var(--danger)', etapa: 2 },
  contratar: { nome: 'Contratar', cor: 'var(--ok)', etapa: 3 },
  pagamento: { nome: 'Pagamento', cor: 'var(--link)', etapa: 4 },
  frete: { nome: 'Frete', cor: 'var(--secondary)', etapa: 0 },
  manual: { nome: 'Geral', cor: 'var(--muted-2)', etapa: 0 },
};
export const seloTipo = (t) => `<span class="selo-tarefa tt-${t}">${TIPO[t].nome}</span>`;
const PRAZO_PADRAO = 3;   // dias (decisão de 02/12/2026)

/** Texto e cor do prazo: "Hoje", "Amanhã", "28/11 · atrasada 4 dias" */
export function prazoInfo(t, h = hoje()) {
  if (t.status !== 'aberta') return { texto: dataCurta(t.prazo), cls: 'muted' };
  const n = diasEntre(h, t.prazo);
  if (n < 0) return { texto: `${dataCurta(t.prazo)} · atrasada${-n > 1 ? ` ${-n} dias` : ''}`, cls: 'txt-bad', atrasada: true };
  if (n === 0) return { texto: 'Hoje', cls: 'txt-warn', hoje: true };
  if (n === 1) return { texto: 'Amanhã', cls: '' };
  return { texto: dataCurta(t.prazo), cls: '' };
}

/** Quem responde: o responsável; a Aprovar é de todos os gestores e planejamento. */
export const nomeResponsavel = (t) => (t.tipo === 'aprovar' ? 'Gestão' : t.responsavel_nome || (ehDoPlanejamento(t) ? 'Planejamento' : 'sem responsável'));

/** A tarefa está na fila desta pessoa? */
export const ehMinha = (t, u) => t.responsavel_id === u.id || (t.tipo === 'aprovar' && u.admin) || (ehDoPlanejamento(t) && u.papel === 'planejamento');

/** Pode responder (concluir, devolver…)? Mesmas regras do banco (fn_tarefa_responder). */
export function podeResponder(t, u) {
  if (t.status !== 'aberta') return false;
  if (t.tipo === 'frete') return false;   // anda sozinha com a lista de frete
  if (t.tipo === 'aprovar') return u.admin;
  if (['negociar', 'contratar', 'pagamento'].includes(t.tipo) && !permitido('valores')) return false;   // mexem com valores
  return u.admin || t.responsavel_id === u.id || t.criado_por === u.id;
}

/** Linha de resumo do item para a lista (ex.: "Técnica · 2 UND · estimado R$ 3.000,00"). */
export function resumoItem(t) {
  if (t.tipo === 'manual') return [t.criado_por_nome && `criada por ${t.criado_por_nome}`, t.comentarios ? `${t.comentarios} comentário(s)` : ''].filter(Boolean).join(' · ');
  if (t.tipo === 'frete') return resumoFrete(t);
  const qtd = Number(t.item_quantidade) ? `${numBr(t.item_quantidade)} ${t.item_unidade || ''}${Number(t.item_frequencia) > 1 ? ` × ${numBr(t.item_frequencia)} diárias` : ''}` : 'sem quantidade';
  const v = Number(t.item_valor) || 0;
  if (!permitido('valores')) return `${t.categoria_nome} · ${qtd}`;
  const forn = t.item_fornecedor ? `${t.item_fornecedor} · ` : '';
  // descritivo curto na frente: separa linhas do mesmo item (ex.: Seguranças 1ª e 2ª parcela)
  const desc = t.item_descritivo && !t.atracao_id ? `${t.item_descritivo.length > 40 ? `${t.item_descritivo.slice(0, 39)}…` : t.item_descritivo} · ` : '';
  const partes = {
    negociar: `${desc}${t.categoria_nome} · ${qtd} · ${v ? `estimado ${brl.format(v)}` : 'sem valor ainda'}`,
    aprovar: `${desc}${forn}orçado ${brl.format(v)}${t.item_valor_estimado ? ` (estimado ${brl.format(t.item_valor_estimado)}${diferenca(t)})` : ''}`,
    contratar: `${desc}${forn}aprovado ${brl.format(v)}${v > LIMITE_CONTRATO ? ' · contrato importante' : ''}`,
    pagamento: `${desc}${forn}${brl.format(v)}`,
  };
  return partes[t.tipo];
}
/** "3 de 9 itens do estoque saíram · 5 avulsos" */
export function resumoFrete(t) {
  const n = Number(t.frete_itens) || 0, s = Number(t.frete_saidos) || 0, a = Number(t.frete_avulsos) || 0;
  const avulsos = a ? ` · ${a} ${a === 1 ? 'avulso' : 'avulsos'}` : '';
  if (!n) return `lista sem itens do estoque ainda${avulsos}`;
  return `${s} de ${n} ${n === 1 ? 'item do estoque saiu' : 'itens do estoque saíram'}${avulsos}`;
}

export function diferenca(t) {
  const e = Number(t.item_valor_estimado), v = Number(t.item_valor);
  if (!e) return '';
  const p = Math.round(((v - e) / e) * 100);
  return p ? ` · ${p > 0 ? '+' : ''}${p}%` : '';
}

// ---------------------------------------------------------------- banco
export const tarefasBanco = {
  /** Fila da pessoa: abertas dela, aprovações (gestão), manuais que ela criou e as que concluiu nos últimos 30 dias. */
  async minhas(u) {
    const base = () => supabase.from('v_tarefas').select('*');
    const qs = [
      base().eq('status', 'aberta').eq('responsavel_id', u.id),
      base().eq('status', 'aberta').eq('criado_por', u.id).eq('tipo', 'manual'),
      base().eq('concluida_por', u.id).gte('concluida_em', somarDias(hoje(), -30)).order('concluida_em', { ascending: false }).limit(30),
    ];
    if (u.admin) qs.push(base().eq('status', 'aberta').eq('tipo', 'aprovar'));
    if (u.papel === 'planejamento') {
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).not('atracao_id', 'is', null).neq('tipo', 'aprovar'));
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).eq('tipo', 'frete'));
      qs.push(base().eq('status', 'aberta').is('responsavel_id', null).not('mao_obra_data', 'is', null));
    }
    const rs = await Promise.all(qs);
    const m = new Map();
    for (const r of rs) { if (r.error) throw r.error; for (const t of r.data) m.set(t.id, t); }
    return [...m.values()];
  },
  async doEvento(eventoId) {
    const r = await supabase.from('v_tarefas').select('*').eq('evento_id', eventoId);
    if (r.error) throw r.error;
    return r.data;
  },
  async uma(id) {
    const r = await supabase.from('v_tarefas').select('*').eq('id', id).maybeSingle();
    if (r.error) throw r.error;
    return r.data;
  },
  async atividade(id) {
    const r = await supabase.from('tarefas_atividade').select('id, usuario_id, sistema, texto, criado_em').eq('tarefa_id', id).order('criado_em');
    if (r.error) throw r.error;
    return r.data;
  },
  async comentar(id, texto) {
    const r = await supabase.from('tarefas_atividade').insert({ tarefa_id: id, texto }).select('id').single();
    if (r.error) throw r.error;
  },
  async criar(campos) {
    const r = await supabase.from('tarefas').insert({ tipo: 'manual', ...campos }).select('id').single();
    if (r.error) throw r.error;
    return r.data.id;
  },
  async editar(id, campos) {
    const r = await supabase.from('tarefas').update(campos).eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Sem permissão para alterar esta tarefa.');
  },
  async apagar(id) {
    const r = await supabase.from('tarefas').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Só gestor e planejamento apagam tarefas.');
  },
  async responder(id, acao, motivo = null) {
    const r = await supabase.rpc('fn_tarefa_responder', { p_tarefa: id, p_acao: acao, p_motivo: motivo });
    if (r.error) throw r.error;
  },
  /** Grava fornecedor e valor unitário no item (resposta da Negociar) */
  async salvarItem(itemId, campos) {
    const r = await supabase.from('planilha_itens').update(campos).eq('id', itemId).select('id');
    if (r.error) throw r.error;
    if (!r.data?.length) throw new Error('Sem permissão para alterar o item.');
  },
};

/** Erro do banco em texto para a pessoa. */
export const textoErro = (e) => (e?.code === '42P01' || /v_tarefas|tarefas/.test(e?.message || '') && /does not exist|não existe/.test(e?.message || '')
  ? 'Falta rodar as migrations 14 e 15 (tarefas) no Supabase.'
  : e?.message || 'Erro desconhecido.');

// ---------------------------------------------------------------- lista
/** Título sem "no evento X" (quando a lista já está agrupada pelo evento). */
export const tituloCurto = (t) => (t.tipo === 'manual' ? t.titulo_final : t.titulo_final.replace(/ (?:no|do) evento .*?(?= ·|$)/, ''));

// ---------------------------------------------------------------- nova tarefa
/**
 * Janela de tarefa manual.
 * @param ctx { eventos?: [{id,nome}] (escolher; eventoId = já escolhido), evento?: {id,nome} (fixo), usuarios: [{id,nome}], eu: usuario, tarefa?: (editar) }
 * @returns Promise<null | campos>
 */
export function janelaTarefa(ctx) {
  const t = ctx.tarefa;
  return abrirJanela({
    titulo: t ? 'Editar tarefa' : 'Nova tarefa',
    rodape: `<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${t ? 'Salvar' : 'Criar tarefa'}</button>`,
  }, (corpo, fechar, dlg) => {
    const pr = t?.prazo || somarDias(hoje(), PRAZO_PADRAO);
    const resp = t ? t.responsavel_id : ctx.eu.id;
    corpo.innerHTML = `
      <div class="campo"><label for="t-tit">O que precisa ser feito?</label>
        <input id="t-tit" value="${esc(t?.titulo || '')}" placeholder="Ex.: Confirmar acesso de caminhões no portão 2" autofocus></div>
      <div class="campo"><label for="t-desc">Detalhes <span class="muted">(opcional)</span></label>
        <textarea id="t-desc" rows="3">${esc(t?.descricao || '')}</textarea></div>
      <div class="grade-2">
        <div class="campo"><label for="t-resp">Responsável</label>
          <select id="t-resp">${t && ehDoPlanejamento(t) ? '<option value="" selected>Planejamento (todos)</option>' : ''}${ctx.usuarios.map((x) => `<option value="${x.id}"${x.id === resp ? ' selected' : ''}>${esc(x.nome)}${x.id === ctx.eu.id ? ' (eu)' : ''}</option>`).join('')}</select></div>
        <div class="campo"><label for="t-prazo">Prazo</label><input id="t-prazo" type="date" value="${pr}"></div>
      </div>
      ${ctx.evento ? `<div class="muted">Evento: <b style="color:var(--text)">${esc(ctx.evento.nome)}</b></div>`
        : t ? '' : `<div class="campo"><label for="t-ev">Evento</label><select id="t-ev"><option value="">Nenhum (tarefa geral)</option>${(ctx.eventos || []).map((e) => `<option value="${e.id}"${e.id === ctx.eventoId ? ' selected' : ''}>${esc(e.nome)}</option>`).join('')}</select></div>`}
      <div class="msg msg-erro" id="t-erro" role="alert" hidden></div>`;
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    dlg.querySelector('[data-sim]').addEventListener('click', () => {
      const titulo = corpo.querySelector('#t-tit').value.trim();
      const prazo = corpo.querySelector('#t-prazo').value;
      const erro = corpo.querySelector('#t-erro');
      if (!titulo || !prazo) { erro.textContent = titulo ? 'Escolha o prazo.' : 'Escreva o que precisa ser feito.'; erro.hidden = false; return; }
      const r = { titulo, descricao: corpo.querySelector('#t-desc').value.trim() || null, responsavel_id: corpo.querySelector('#t-resp').value || null, prazo };
      if (!t) r.evento_id = ctx.evento?.id ?? (Number(corpo.querySelector('#t-ev')?.value) || null);
      fechar(r);
    });
  });
}
