// Pontos de atenção levantados pela equipe: o que a planilha, a aba Pontos de atenção, a Visão geral e o Painel usam em comum.
import { supabase } from './supabase.js';
import { esc } from './util.js';
import { abrirJanela } from './janela.js';

export const ICONE = '☠';
export const STATUS_PONTO = {
  aberto: { nome: 'Aberto', cor: 'var(--warn)' },
  em_andamento: { nome: 'Em andamento', cor: 'var(--link)' },
  resolvido: { nome: 'Resolvido', cor: 'var(--ok)' },
  descartado: { nome: 'Descartado', cor: 'var(--muted)' },
};
export const ABERTOS = new Set(['aberto', 'em_andamento']);

/** Faixa de prioridade: alta ≥ 70 · média 40–69 · baixa < 40 */
export function faixa(p) {
  const n = Number(p) || 0;
  return n >= 70 ? { id: 'alta', nome: 'Alta', cor: 'var(--danger)' }
    : n >= 40 ? { id: 'media', nome: 'Média', cor: 'var(--warn)' }
      : { id: 'baixa', nome: 'Baixa', cor: 'var(--muted-2)' };
}
export const FAIXAS = [{ id: 'alta', nome: 'Alta (70–100)' }, { id: 'media', nome: 'Média (40–69)' }, { id: 'baixa', nome: 'Baixa (0–39)' }];

/** Selo de prioridade: "☠ 85" na cor da faixa */
export const seloPrioridade = (p) => `<span class="selo-prio prio-${faixa(p).id}" title="Prioridade ${Number(p)} (${faixa(p).nome.toLowerCase()})">${ICONE} ${Number(p)}</span>`;
export const seloStatus = (s) => `<span class="selo-status st-ponto-${s}">${STATUS_PONTO[s]?.nome || s}</span>`;

const COLS = 'id, evento_id, planilha_item_id, mensagem, prioridade, status, edicoes, criado_por, criado_em, atualizado_em, resolvido_por, resolvido_em';

export const pontosBanco = {
  COLS,
  async doEvento(eventoId) {
    const r = await supabase.from('pontos_atencao').select(COLS).eq('evento_id', eventoId);
    if (r.error) throw r.error;
    return r.data;
  },
  async criar(campos) {
    const r = await supabase.from('pontos_atencao').insert(campos).select(COLS).single();
    if (r.error) throw r.error;
    return r.data;
  },
  async editar(id, campos) {
    const r = await supabase.from('pontos_atencao').update(campos).eq('id', id).select(COLS).maybeSingle();
    if (r.error) throw r.error;
    if (!r.data) throw new Error('Não foi possível salvar (sem permissão).');
    return r.data;
  },
  async apagar(id) {
    const r = await supabase.from('pontos_atencao').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data.length) throw new Error('Só gestor e planejamento apagam pontos de atenção.');
  },
  async comentarios(eventoId) {
    const r = await supabase.from('pontos_atencao_comentarios').select('id, ponto_id, usuario_id, texto, criado_em').eq('evento_id', eventoId).order('criado_em');
    if (r.error) throw r.error;
    return r.data;
  },
  async comentar(pontoId, texto) {
    const r = await supabase.from('pontos_atencao_comentarios').insert({ ponto_id: pontoId, evento_id: 0, texto }).select('id, ponto_id, usuario_id, texto, criado_em').single();
    if (r.error) throw r.error;
    return r.data;
  },
  async apagarComentario(id) {
    const r = await supabase.from('pontos_atencao_comentarios').delete().eq('id', id).select('id');
    if (r.error) throw r.error;
    if (!r.data.length) throw new Error('Só quem comentou (ou gestor/planejamento) apaga o comentário.');
  },
};

/**
 * Janela para levantar (ponto = null) ou editar a mensagem e a prioridade de um ponto.
 * @param ctx { titulo?, itemNome?, abertos?: [pontos abertos do item, para mostrar] , linkAba? }
 * @returns Promise<null | { mensagem, prioridade }>
 */
export function janelaPonto(ponto, ctx = {}) {
  const editar = !!ponto;
  return abrirJanela({
    titulo: editar ? 'Editar ponto de atenção' : `${ICONE} Levantar ponto de atenção`,
    rodape: `<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${editar ? 'Salvar' : 'Levantar ponto'}</button>`,
  }, (corpo, fechar, dlg) => {
    const p0 = editar ? ponto.prioridade : 50;
    corpo.innerHTML = `
      ${ctx.itemNome ? `<div class="muted">Item: <b style="color:var(--text)">${esc(ctx.itemNome)}</b></div>` : '<div class="muted">Ponto geral do evento (sem item da planilha).</div>'}
      ${ctx.abertos?.length ? `<div class="pontos-ja"><span class="muted">Já abertos neste item:</span>${ctx.abertos.map((p) =>
        `<div>${seloPrioridade(p.prioridade)} ${esc(p.mensagem)}</div>`).join('')}${ctx.linkAba ? `<a href="${ctx.linkAba}">Ver na aba Pontos de atenção →</a>` : ''}</div>` : ''}
      <div class="campo"><label for="p-msg">Mensagem</label>
        <textarea id="p-msg" rows="4" placeholder="O que precisa de atenção? Ex.: fornecedor não confirmou a entrega" autofocus>${esc(editar ? ponto.mensagem : '')}</textarea>
        ${editar ? '<span class="dica">Ao mudar o texto, a versão anterior continua visível no ponto.</span>' : ''}</div>
      <div class="campo"><label for="p-prio">Prioridade <b id="p-prio-v">${p0}</b> <span id="p-prio-f" class="muted"></span></label>
        <input id="p-prio" type="range" min="0" max="100" step="5" value="${p0}">
        <span class="dica">0 = só um lembrete · 100 = urgente. Alta a partir de 70.</span></div>
      <div class="msg msg-erro" id="p-erro" role="alert" hidden></div>`;
    const r = corpo.querySelector('#p-prio'), v = corpo.querySelector('#p-prio-v'), f = corpo.querySelector('#p-prio-f');
    const pinta = () => { v.textContent = r.value; const fx = faixa(r.value); f.textContent = `· ${fx.nome}`; v.style.color = fx.cor; };
    r.addEventListener('input', pinta); pinta();
    dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
    dlg.querySelector('[data-sim]').addEventListener('click', () => {
      const msg = corpo.querySelector('#p-msg').value.trim();
      if (!msg) { const e = corpo.querySelector('#p-erro'); e.textContent = 'Escreva a mensagem.'; e.hidden = false; return; }
      fechar({ mensagem: msg, prioridade: Number(r.value) });
    });
  });
}
