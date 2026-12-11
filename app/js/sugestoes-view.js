// Sugestões dos agentes: desenho da tela (sem acesso ao banco). Branch agentes · docs/agentes.md.
import { esc, dataCurta } from './util.js';
import { seloPrioridade, ICONE } from './pontos-comum.js';

export const AGENTES = { vigia: 'Vigia' };
const ACAO = { ponto_atencao: (d) => `vira ponto de atenção do evento (${ICONE} ${Number(d.prioridade) || 70})` };
const STATUS = {
  pendente: { nome: 'Pendentes', vazio: 'Nenhuma sugestão esperando aprovação. 🎉' },
  aprovada: { nome: 'Aprovadas', vazio: 'Nenhuma sugestão aprovada ainda.' },
  recusada: { nome: 'Recusadas', vazio: 'Nenhuma sugestão recusada.' },
};
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Agrupa por evento (o mais próximo primeiro), mantendo a ordem de chegada dentro do evento. */
export function porEvento(lista) {
  const grupos = new Map();
  for (const s of lista) {
    if (!grupos.has(s.evento_id)) grupos.set(s.evento_id, { evento: s.eventos || { nome: 'Evento' }, id: s.evento_id, itens: [] });
    grupos.get(s.evento_id).itens.push(s);
  }
  return [...grupos.values()].sort((a, b) => String(a.evento.data_evento || '').localeCompare(String(b.evento.data_evento || '')) || a.id - b.id);
}

function cartao(s, nomeUsuario) {
  const d = s.dados || {};
  const decidida = s.status !== 'pendente';
  const destino = s.acao === 'ponto_atencao' && s.resultado_id ? `pontos.html?id=${s.evento_id}` : null;
  return `<article class="box sug-card${decidida ? ' sug-decidida' : ''}" data-id="${s.id}">
    <div class="sug-topo">
      <div class="selos">${s.acao === 'ponto_atencao' ? seloPrioridade(d.prioridade ?? 70) : ''}
        <span class="tag info">${esc(AGENTES[s.agente] || s.agente)}</span></div>
      <span class="muted">${quando(s.criado_em)}</span>
    </div>
    <div class="sug-titulo">${esc(s.titulo)}</div>
    ${s.motivo ? `<div class="muted">${esc(s.motivo)}</div>` : ''}
    <div class="muted">Ao aprovar: ${ACAO[s.acao] ? ACAO[s.acao](d) : esc(s.acao)}.</div>
    ${decidida
      ? `<div class="sug-decisao">${s.status === 'aprovada' ? '<span class="tag ok">Aprovada</span>' : '<span class="tag">Recusada</span>'}
          <span class="muted">por ${esc(nomeUsuario(s.decidido_por))} · ${quando(s.decidido_em)}</span>
          ${destino ? `<a href="${destino}">ver ponto de atenção →</a>` : ''}</div>`
      : `<div class="sug-acoes">
          <button type="button" class="btn btn-primary btn-sm" data-aprovar="${s.id}">✓ Aprovar</button>
          <button type="button" class="btn btn-ghost btn-sm" data-recusar="${s.id}">Recusar</button>
        </div>`}
  </article>`;
}

/**
 * @param dados { sugestoes, usuarios }
 * @param acoes { decidir(id, aprovar): Promise<{status, resultado_id}> }
 */
export function desenharSugestoes(main, dados, acoes) {
  let filtro = 'pendente';
  let aviso = null;
  const nomeUsuario = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '—';

  function desenhar() {
    const conta = (st) => dados.sugestoes.filter((s) => s.status === st).length;
    const lista = dados.sugestoes.filter((s) => s.status === filtro);
    const grupos = porEvento(lista);
    main.innerHTML = `
      <div class="cabecalho"><div>
        <h1>Sugestões dos agentes</h1>
        <div class="muted">Os agentes só sugerem. Nada muda no evento até alguém da equipe aprovar.</div>
      </div></div>
      ${aviso ? `<div class="msg msg-${aviso.tipo}" role="status">${aviso.html}</div>` : ''}
      <div class="chips">${Object.entries(STATUS).map(([k, v]) =>
        `<button type="button" class="chip" data-filtro="${k}" aria-pressed="${filtro === k}">${v.nome} (${conta(k)})</button>`).join('')}</div>
      ${grupos.length ? grupos.map((g) => `
        <section class="sug-grupo">
          <h2><a href="evento.html?id=${g.id}">${esc(g.evento.nome)}</a>${g.evento.data_evento ? ` <span class="muted">· ${dataCurta(g.evento.data_evento)}</span>` : ''}</h2>
          <div class="sug-lista">${g.itens.map((s) => cartao(s, nomeUsuario)).join('')}</div>
        </section>`).join('')
      : `<div class="box vazio">${STATUS[filtro].vazio}</div>`}`;
  }

  main.addEventListener('click', async (e) => {
    const chip = e.target.closest('[data-filtro]');
    if (chip) { filtro = chip.dataset.filtro; aviso = null; desenhar(); return; }
    const b = e.target.closest('[data-aprovar], [data-recusar]');
    if (!b) return;
    const aprovar = b.hasAttribute('data-aprovar');
    const id = Number(aprovar ? b.dataset.aprovar : b.dataset.recusar);
    const s = dados.sugestoes.find((x) => x.id === id);
    b.closest('.sug-acoes').querySelectorAll('button').forEach((x) => { x.disabled = true; });
    try {
      const r = await acoes.decidir(id, aprovar);
      Object.assign(s, { status: r.status, resultado_id: r.resultado_id, decidido_por: dados.eu, decidido_em: new Date().toISOString() });
      aviso = aprovar
        ? { tipo: 'info', html: `Aprovada: virou ponto de atenção em <b>${esc(s.eventos?.nome || 'evento')}</b>. <a href="pontos.html?id=${s.evento_id}">Abrir pontos de atenção →</a>` }
        : { tipo: 'info', html: 'Recusada. O agente não vai sugerir isso de novo.' };
    } catch (err) {
      console.error(err);
      aviso = { tipo: 'erro', html: esc(err?.message || 'Não foi possível salvar a decisão. Tente de novo.') };
    }
    desenhar();
  });

  desenhar();
}
