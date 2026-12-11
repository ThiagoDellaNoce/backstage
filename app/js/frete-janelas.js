// Janelas da Lista de frete: Registrar saída, Registrar retorno, Copiar de outro evento e perguntas simples.
import { esc, numBr, lerNumero, dataCurta } from './util.js';
import { abrirJanela } from './janela.js';
import { linhasSaida, movimentosSaida, movimentosRetorno, ordenarFrete } from './estoque-regras.js';
import { mapaNoDeposito } from './estoque-dados.js';
import { agoraLocal, paraIso } from './estoque-movimento.js';

const N = (v) => Number(v) || 0;
const rodape = (sim, extra = '') => `${extra}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${sim}</button>`;

/** Pergunta um texto (nome de grupo, item avulso…). Devolve o texto ou null. */
export function perguntarTexto(titulo, rotulo, valor = '', dica = '') {
  return abrirJanela({ titulo, rodape: rodape('OK') }, (corpo, fechar, d) => {
    corpo.innerHTML = `<div class="campo"><label for="pt-v">${esc(rotulo)}</label><input id="pt-v" value="${esc(valor)}" placeholder="${esc(dica)}"></div>`;
    const i = corpo.querySelector('#pt-v');
    const ok = () => { const v = i.value.trim(); if (v) fechar(v); else i.focus(); };
    d.querySelector('[data-nao]').onclick = () => fechar(null);
    d.querySelector('[data-sim]').onclick = ok;
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok(); } });
    setTimeout(() => { i.focus(); i.select(); }, 30);
  });
}

/** Confirmação simples (texto em HTML já escapado). */
export function confirmar(titulo, html, sim) {
  return abrirJanela({ titulo, rodape: rodape(sim) }, (corpo, fechar, d) => {
    corpo.innerHTML = `<p style="margin:0">${html}</p>`;
    d.querySelector('[data-nao]').onclick = () => fechar(false);
    d.querySelector('[data-sim]').onclick = () => fechar(true);
  });
}

/** Registrar saída da lista. Devolve { itens, pecas } ou null. */
export function janelaSaida({ dados, usuario, acoes }) {
  const ordem = ordenarFrete(dados.grupos, dados.linhas).flatMap((b) => b.linhas);
  const escolhas = linhasSaida(ordem, mapaNoDeposito(dados.base.porDeposito));
  const depNome = (id) => dados.base.depositos.find((d) => d.id === id)?.nome || '—';
  const avulsos = dados.linhas.filter((l) => !l.estoque_item_id).length;
  return abrirJanela({ titulo: `Registrar saída · ${dados.evento.nome}`,
    rodape: rodape('Registrar saída', `<span class="muted" style="margin-right:auto">Lançado por ${esc(usuario.nome)}</span>`) },
  (corpo, fechar, d) => {
    d.classList.add('janela-larga');
    corpo.innerHTML = `
      <div class="form-grid">
        <div class="campo"><label for="s-resp">Responsável (quem levou)</label><input id="s-resp" placeholder="Nome de quem pegou no depósito"></div>
        <div class="campo"><label for="s-data">Data e hora</label><input id="s-data" type="datetime-local" value="${agoraLocal()}"></div>
        <div class="campo"><label for="s-transp">Transporte</label><input id="s-transp" placeholder="Ex.: caminhão Jean, carro da Yasmini"></div>
        <div class="campo"><label for="s-volta">Volta prevista</label><input id="s-volta" type="date" value="${dados.evento.data_fim || dados.evento.data_evento}"></div>
      </div>
      ${escolhas.length ? `<div class="tw"><table class="cartoes-movel frete-saida"><thead><tr><th></th><th>Item</th><th class="dir">Na lista</th><th>Sai de</th><th class="dir">Qtd que saiu</th><th>No depósito</th></tr></thead><tbody>${escolhas.map((e, k) =>
        `<tr><td><input type="checkbox" data-k="${k}" data-c="marcado" aria-label="Saiu"${e.marcado ? ' checked' : ''}${e.max ? '' : ' disabled'}></td>
          <td><b>${esc(e.nome)}</b></td><td class="dir">${numBr(e.pendente)}</td><td>${esc(depNome(e.deposito_id))}</td>
          <td class="dir"><input data-k="${k}" data-c="qtd" inputmode="decimal" value="${numBr(e.qtd)}" aria-label="Quantidade que saiu" style="max-width:80px"${e.max ? '' : ' disabled'}></td>
          <td>${e.aviso ? `<span class="txt-bad">${esc(e.aviso)}</span>` : '<span class="muted">ok</span>'}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="vazio">Nada do estoque esperando para sair.</div>'}
      <p class="muted" style="margin:0">Desmarcado continua reservado.${avulsos ? ` ${avulsos} ${avulsos === 1 ? 'item avulso' : 'itens avulsos'} (bebidas, copos, compras) não ${avulsos === 1 ? 'entra' : 'entram'} aqui: não mexem no estoque.` : ''}</p>
      <div class="msg msg-erro" id="s-erro" hidden></div>`;
    const btn = d.querySelector('[data-sim]');
    const $ = (s) => corpo.querySelector(s);
    const contar = () => {
      const m = escolhas.filter((e) => e.marcado && N(e.qtd) > 0);
      btn.textContent = m.length ? `Registrar saída · ${m.length} ${m.length === 1 ? 'item' : 'itens'}, ${numBr(m.reduce((s, e) => s + N(e.qtd), 0))} peças` : 'Registrar saída';
      btn.disabled = !m.length;
    };
    corpo.addEventListener('input', (ev) => {
      const x = ev.target.closest('[data-k]'); if (!x) return;
      const e = escolhas[Number(x.dataset.k)];
      if (x.dataset.c === 'marcado') e.marcado = x.checked; else e.qtd = lerNumero(x.value) || 0;
      contar();
    });
    d.querySelector('[data-nao]').onclick = () => fechar(null);
    btn.onclick = async () => {
      const ruim = escolhas.find((e) => e.marcado && (N(e.qtd) < 0 || N(e.qtd) > e.max));
      if (ruim) { $('#s-erro').textContent = `"${ruim.nome}": no máximo ${numBr(ruim.max)} (o que há no depósito e falta sair).`; $('#s-erro').hidden = false; return; }
      const movs = movimentosSaida(escolhas, { evento_id: dados.evento.id, responsavel: $('#s-resp').value, data: paraIso($('#s-data').value),
        transporte: $('#s-transp').value, volta_prevista: $('#s-volta').value });
      btn.disabled = true;
      try { await acoes.gravarMovimentos(movs); fechar({ itens: movs.length, pecas: movs.reduce((s, m) => s + m.quantidade, 0) }); }
      catch (e) { $('#s-erro').textContent = e.message; $('#s-erro').hidden = false; btn.disabled = false; }
    };
    contar();
  });
}

/** Registrar retorno da lista. Devolve o resumo { ok, avaria, perda, fica } ou null. */
export function janelaRetorno({ dados, usuario, acoes }) {
  const linhas = ordenarFrete(dados.grupos, dados.linhas).flatMap((b) => b.linhas).filter((l) => l.estoque_item_id && N(l.fora) > 0);
  const deps = dados.base.depositos.filter((x) => x.ativo);
  const ent = linhas.map((l) => ({ linha: l, ok: '', avaria: '', perda: '', para_deposito_id: l.deposito_id, obs: '' }));
  return abrirJanela({ titulo: `Registrar retorno · ${dados.evento.nome}`,
    rodape: rodape('Registrar retorno', `<span class="muted" style="margin-right:auto">Lançado por ${esc(usuario.nome)}</span>`) },
  (corpo, fechar, d) => {
    d.classList.add('janela-larga');
    corpo.innerHTML = `
      <div class="form-grid">
        <div class="campo"><label for="r-resp">Responsável (quem devolveu)</label><input id="r-resp" placeholder="Nome de quem trouxe de volta"></div>
        <div class="campo"><label for="r-data">Data e hora</label><input id="r-data" type="datetime-local" value="${agoraLocal()}"></div>
      </div>
      <div><button type="button" class="btn btn-ghost btn-sm" data-tudo>Marcar tudo como voltou ok</button></div>
      <div class="tw"><table class="cartoes-movel frete-retorno"><thead><tr><th>Item</th><th class="dir">Fora</th><th class="dir">Voltou ok</th>
        <th class="dir">Com avaria → manutenção</th><th class="dir">Não voltou → perda</th><th>Volta para</th><th>Obs.</th></tr></thead><tbody>${ent.map((e, k) =>
        `<tr><td><b>${esc(e.linha.item_nome)}</b></td><td class="dir">${numBr(e.linha.fora)}</td>
          ${['ok', 'avaria', 'perda'].map((c) => `<td class="dir"><input data-k="${k}" data-c="${c}" inputmode="decimal" placeholder="0" aria-label="${c}" style="max-width:70px"></td>`).join('')}
          <td><select data-k="${k}" data-c="para_deposito_id" aria-label="Volta para">${deps.map((x) => `<option value="${x.id}"${x.id === e.para_deposito_id ? ' selected' : ''}>${esc(x.nome)}</option>`).join('')}</select></td>
          <td><input data-k="${k}" data-c="obs" placeholder="Ex.: tela trincada" aria-label="Observação"></td></tr>`).join('')}</tbody></table></div>
      <p class="muted" id="r-resumo" style="margin:0"></p>
      <div class="msg msg-erro" id="r-erro" hidden></div>`;
    const $ = (s) => corpo.querySelector(s);
    const resumo = () => {
      const s = { ok: 0, avaria: 0, perda: 0, fica: 0 };
      for (const e of ent) {
        const v = ['ok', 'avaria', 'perda'].map((c) => lerNumero(String(e[c] || '0')) || 0);
        s.ok += v[0]; s.avaria += v[1]; s.perda += v[2]; s.fica += Math.max(0, N(e.linha.fora) - v[0] - v[1] - v[2]);
      }
      $('#r-resumo').textContent = `Resumo: ${numBr(s.ok)} ${s.ok === 1 ? 'volta' : 'voltam'} ao depósito · ${numBr(s.avaria)} para manutenção · ${numBr(s.perda)} perda · ${numBr(s.fica)} ${s.fica === 1 ? 'continua' : 'continuam'} fora. Em branco = continua fora (retorno parcial).`;
    };
    corpo.addEventListener('input', (ev) => {
      const x = ev.target.closest('[data-k]'); if (!x) return;
      ent[Number(x.dataset.k)][x.dataset.c] = x.dataset.c === 'para_deposito_id' ? Number(x.value) : x.value;
      resumo();
    });
    corpo.addEventListener('change', (ev) => { if (ev.target.matches('select[data-k]')) ent[Number(ev.target.dataset.k)].para_deposito_id = Number(ev.target.value); });
    $('[data-tudo]').onclick = () => {
      ent.forEach((e, k) => { e.ok = numBr(e.linha.fora); corpo.querySelector(`[data-k="${k}"][data-c="ok"]`).value = e.ok; });
      resumo();
    };
    d.querySelector('[data-nao]').onclick = () => fechar(null);
    const btn = d.querySelector('[data-sim]');
    btn.onclick = async () => {
      const entradas = ent.map((e) => ({ ...e, ok: lerNumero(String(e.ok || '0')), avaria: lerNumero(String(e.avaria || '0')), perda: lerNumero(String(e.perda || '0')) }));
      const r = movimentosRetorno(entradas, { evento_id: dados.evento.id, responsavel: $('#r-resp').value, data: paraIso($('#r-data').value) });
      if (r.erro) { $('#r-erro').textContent = r.erro; $('#r-erro').hidden = false; return; }
      btn.disabled = true;
      try { await acoes.gravarMovimentos(r.movs); fechar(r.resumo); }
      catch (e) { $('#r-erro').textContent = e.message; $('#r-erro').hidden = false; btn.disabled = false; }
    };
    resumo();
  });
}

/** Copiar a lista de outro evento. Devolve quantos itens copiou ou null. */
export function janelaCopiar({ acoes, dados }) {
  return abrirJanela({ titulo: 'Copiar lista de outro evento', rodape: rodape('Copiar') }, async (corpo, fechar, d) => {
    corpo.innerHTML = '<div class="muted">Carregando eventos…</div>';
    d.querySelector('[data-nao]').onclick = () => fechar(null);
    let eventos = [];
    try { eventos = await acoes.eventosComLista(); } catch (e) { corpo.innerHTML = `<div class="msg msg-erro">${esc(e.message)}</div>`; return; }
    if (!eventos.length) { corpo.innerHTML = '<div class="vazio">Nenhum outro evento com lista de frete.</div>'; d.querySelector('[data-sim]').disabled = true; return; }
    corpo.innerHTML = `<div class="campo"><label for="c-ev">Evento</label><select id="c-ev">${eventos.map((e) =>
      `<option value="${e.id}">${esc(e.nome)}${e.data ? ` · ${dataCurta(e.data)}` : ''} · ${e.n} ${e.n === 1 ? 'item' : 'itens'}</option>`).join('')}</select></div>
      <p class="muted" style="margin:0">Os grupos e itens entram no fim desta lista, sem marcar separado. Itens do estoque já entram reservados.</p>
      <div class="msg msg-erro" id="c-erro" hidden></div>`;
    const btn = d.querySelector('[data-sim]');
    btn.onclick = async () => {
      btn.disabled = true;
      try { fechar(await acoes.copiarDe(dados, Number(corpo.querySelector('#c-ev').value))); }
      catch (e) { corpo.querySelector('#c-erro').textContent = e.message; corpo.querySelector('#c-erro').hidden = false; btn.disabled = false; }
    };
  });
}
