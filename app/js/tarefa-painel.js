// Painel lateral da tarefa: ver, responder, comentar e mudar.
import { esc, brl, lerNumero } from './util.js';
import { janelaPonto, pontosBanco, ICONE } from './pontos-comum.js';
import { janelaTarefa, tarefasBanco, textoErro } from './tarefas-comum.js';
import { corpoDaTarefa } from './tarefa-painel-html.js';

/** Fechar, prazo, comentar, editar, ponto de atenção e apagar. */
function ligarPainel({ d, $, t, u, ctx, agir, desenhar }) {
  $('[data-fechar]').addEventListener('click', () => d.close());
  $('#g-prazo')?.addEventListener('change', (e) => e.target.value && agir(null, () => tarefasBanco.editar(t.id, { prazo: e.target.value }), 'Prazo alterado.'));
  $('.g-comentar').addEventListener('submit', (e) => {
    e.preventDefault();
    const txt = e.target.querySelector('textarea').value.trim();
    if (txt) agir(e.submitter, () => tarefasBanco.comentar(t.id, txt), 'Comentário enviado.');
  });
  $('[data-editar]')?.addEventListener('click', async () => {
    const r = await janelaTarefa({ tarefa: t, usuarios: ctx.usuarios || [], eu: u });
    if (r) agir(null, () => tarefasBanco.editar(t.id, r), 'Tarefa alterada.');
  });
  $('[data-ponto]')?.addEventListener('click', async () => {
    const r = await janelaPonto(null, { itemNome: t.item_nome || t.titulo_final, linkAba: `pontos.html?id=${t.evento_id}${t.planilha_item_id ? `&item=${t.planilha_item_id}` : ''}` });
    if (!r) return;
    agir(null, async () => {
      await pontosBanco.criar({ evento_id: t.evento_id, planilha_item_id: t.planilha_item_id || null, ...r });
      await tarefasBanco.comentar(t.id, `${ICONE} Levantou ponto de atenção (prioridade ${r.prioridade}): ${r.mensagem}`);
    }, `${ICONE} Ponto de atenção levantado no evento ${t.evento_nome}.`);
  });
  $('[data-apagar]')?.addEventListener('click', async () => {
    if (!confirm(`Apagar a tarefa "${t.titulo_final}"?`)) return;
    try { await tarefasBanco.apagar(t.id); ctx.aoMudar?.(); d.close(); } catch (e) { desenhar({ texto: textoErro(e), tipo: 'erro' }); }
  });
}

/** O motivo escrito no formulário. */
const motivoDe = ($) => $('#g-motivo')?.value.trim() || null;
/** Erro de preenchimento: aparece no formulário, sem apagar o que foi digitado. */
function avisarNoForm($, txt) {
  const f = $('.g-resp') || $('.g-botoes');
  let m = f.querySelector('.msg-erro');
  if (!m) { m = document.createElement('div'); m.className = 'msg msg-erro'; m.setAttribute('role', 'alert'); f.append(m); }
  m.textContent = txt;
}

/** Negociar: mostra o total enquanto digita e envia o orçamento. */
function ligarNegociacao({ $, t, agir }, motivo, erroForm) {
  const unitIn = $('#g-unit'), totalEl = $('#g-total');
  // custo do artista: a quantidade e as diárias também são combinadas na tarefa
  const qtdIn = $('#g-qtd'), freqIn = $('#g-freq');
  const qtdDe = () => (qtdIn ? lerNumero(qtdIn.value) : Number(t.item_quantidade)) || 0;
  const freqDe = () => (freqIn ? lerNumero(freqIn.value) : Number(t.item_frequencia)) || 1;
  const calcTotal = () => {
    const n = lerNumero(unitIn.value);
    const tot = qtdDe() * freqDe() * (n || 0);
    const est = Number(t.item_valor) || 0;
    totalEl.innerHTML = n ? `Total: <b>${brl.format(tot)}</b>${est ? ` <span class="${tot > est ? 'txt-bad' : 'txt-ok'}">(${brl.format(Math.abs(tot - est))} ${tot > est ? 'acima' : 'abaixo'} do estimado)</span>` : ''}` : '';
  };
  if (unitIn && totalEl) { [unitIn, qtdIn, freqIn].forEach((x) => x?.addEventListener('input', calcTotal)); calcTotal(); }
  $('[data-negociar]')?.addEventListener('click', (e) => {
    const forn = $('#g-forn').value.trim();
    const unit = $('#g-unit') ? lerNumero($('#g-unit').value) : undefined;
    if (!forn) return erroForm('Diga o fornecedor.');
    if (qtdIn && !(qtdDe() > 0)) return erroForm('Diga a quantidade.');
    if (unit !== undefined && (unit == null || Number.isNaN(unit) || unit <= 0)) return erroForm('Diga o valor unitário negociado.');
    const qtd = qtdIn ? { quantidade: qtdDe(), frequencia: freqDe() } : {};
    agir(e.target, async () => {
      await tarefasBanco.salvarItem(t.planilha_item_id, { fornecedor_nome: forn, ...qtd, ...(unit !== undefined ? { valor_unitario: unit } : {}) });
      await tarefasBanco.responder(t.id, 'concluir', motivo());
    }, 'Enviado para aprovação: o item virou Orçado.');
  });
}

function ligarRespostas(painel) {
  const { $, t, agir } = painel, motivo = () => motivoDe($), erroForm = (txt) => avisarNoForm($, txt);
  ligarNegociacao(painel, motivo, erroForm);
  $('[data-concluir]')?.addEventListener('click', (e) => agir(e.target, () => tarefasBanco.responder(t.id, 'concluir', motivo()),
    { aprovar: 'Aprovado: o item virou Aprovado e o responsável recebeu a tarefa Contratar.', contratar: 'Contratado: o item virou Contratado e nasceu a tarefa de pagamento.', pagamento: 'Pagamento solicitado: o item virou Pagamento solicitado e o ciclo terminou.' }[t.tipo] || 'Tarefa concluída.'));
  $('[data-devolver]')?.addEventListener('click', (e) => {
    if (!motivo()) return erroForm('Para devolver, escreva o motivo.');
    agir(e.target, () => tarefasBanco.responder(t.id, 'devolver', motivo()), 'Devolvido: o item voltou a Estimado e a negociação foi reaberta.');
  });
  $('[data-cancelar-item]')?.addEventListener('click', (e) => {
    if (!confirm(`Cancelar o item "${t.item_nome}"? Ele deixa de somar no evento.`)) return;
    agir(e.target, () => tarefasBanco.responder(t.id, 'cancelar_item', motivo()), 'Item cancelado.');
  });
}

/**
 * Abre o painel lateral da tarefa (à direita, como no Asana).
 * @param id      tarefa
 * @param u       usuário logado
 * @param ctx     { usuarios: [{id,nome}], aoMudar(): chamado depois de qualquer alteração (para redesenhar a lista) }
 */
export async function abrirTarefa(id, u, ctx = {}) {
  document.querySelector('dialog.gaveta')?.close();
  const d = document.createElement('dialog');
  d.className = 'gaveta';
  d.setAttribute('aria-label', 'Tarefa');
  d.innerHTML = '<div class="g-corpo"><span class="sk sk-titulo"></span><span class="sk" style="height:120px"></span><span class="sk" style="height:200px"></span></div>';
  document.body.appendChild(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });   // clique fora fecha
  d.showModal();
  const nome = (uid) => ctx.usuarios?.find((x) => x.id === uid)?.nome || '';
  let mudou = false;

  async function desenhar(aviso) {
    let t, ativ;
    try { [t, ativ] = await Promise.all([tarefasBanco.uma(id), tarefasBanco.atividade(id)]); }
    catch (e) { console.error(e); d.innerHTML = `<div class="g-corpo"><div class="msg msg-erro">${esc(textoErro(e))}</div></div>`; return; }
    if (!t) { d.innerHTML = '<div class="g-corpo"><div class="msg msg-info">Tarefa não encontrada.</div></div>'; return; }

    d.innerHTML = corpoDaTarefa(t, ativ, { u, nome, aviso });
    const agir = async (btn, fn, ok) => {
      if (btn) btn.disabled = true;
      try { await fn(); mudou = true; await desenhar({ texto: ok, tipo: 'ok' }); ctx.aoMudar?.(); }
      catch (e) { console.error(e); if (btn) btn.disabled = false; await desenhar({ texto: `Não foi possível: ${textoErro(e)}`, tipo: 'erro' }); }
    };
    const painel = { d, $: (s) => d.querySelector(s), t, u, ctx, agir, desenhar };
    ligarPainel(painel);
    ligarRespostas(painel);
  }

  d.addEventListener('close', () => { if (mudou) ctx.aoMudar?.(); });
  await desenhar();
}
