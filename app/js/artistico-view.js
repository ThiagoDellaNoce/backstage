// Artístico do evento: lista de atrações e, da selecionada, cachê, hospedagem, roomlist e transporte. Sem acesso ao banco.
import { pode } from './permissoes.js';
import { esc, diasEntre, somarDias, dx, brl, numBr, SITUACAO, FECHADO } from './util.js';
import { htmlAbas } from './layout.js';
import { abrirJanela } from './janela.js';
import { montarLineup, linhasLineup, PASSOS, COLUNAS } from './lineup.js';

export const TIPO_ATRACAO = { artistico: 'Artístico', staff: 'Staff', fornecedor: 'Fornecedor', esportivo: 'Esportivo' };
export const TIPO_QUARTO = { single: 'Single', duplo: 'Duplo', triplo: 'Triplo', quadruplo: 'Quádruplo' };
export const VEICULO = { carro: 'Carro', van: 'Van', onibus: 'Ônibus', aviao: 'Avião' };
export const TRECHO = {
  chegada_cidade: 'Chegada na cidade', ida_passagem_som: 'Ida passagem de som', volta_passagem_som: 'Volta passagem de som',
  ida_show: 'Ida show', volta_show: 'Volta show', saida_cidade: 'Saída da cidade',
};
const ORDEM_TRECHO = Object.keys(TRECHO);

// ---------- datas (timestamptz ↔ campo datetime-local, no fuso do navegador) ----------
export const paraLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const deLocal = (v) => (v ? new Date(v).toISOString() : null);
const horaBr = (iso) => (iso ? paraLocal(iso).slice(11, 16) : '');
const dataBr = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
const dataHoraBr = (iso) => (iso ? `${dataBr(paraLocal(iso))} ${horaBr(iso)}` : '—');

/** Lê a roomlist colada do Excel (ou texto com ; ou tab): Hóspede · Função · Tipo de quarto · Nº quarto. */
export function lerRoomlist(txt) {
  const quarto = (v) => {
    const s = String(v || '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (!s) return null;
    if (/^(single|sgl|solteiro|individual|1)/.test(s)) return 'single';
    if (/^(duplo|dbl|double|casal|twin|2)/.test(s)) return 'duplo';
    if (/^(triplo|tpl|triple|3)/.test(s)) return 'triplo';
    if (/^(quadruplo|quad|4)/.test(s)) return 'quadruplo';
    return null;
  };
  return String(txt || '').split(/\r?\n/).map((l) => l.split(l.includes('\t') ? '\t' : ';').map((c) => c.trim()))
    .filter((c) => c[0] && !/^(hospede|hóspede|nome)$/i.test(c[0]))
    .map(([hospede, funcao, tipo, numero]) => ({ hospede, funcao: funcao || null, tipo_quarto: quarto(tipo), numero_quarto: numero || null }));
}

/** Texto do arquivo para o hotel (CSV com ; e BOM, abre direto no Excel). */
export function csvRoomlist(linhas, cab) {
  const c = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const corpo = [cab.map(c).join(';'), '', ['Hóspede', 'Função', 'Tipo de quarto', 'Nº quarto'].join(';'),
    ...linhas.map((r) => [r.hospede, r.funcao, TIPO_QUARTO[r.tipo_quarto] || '', r.numero_quarto].map(c).join(';'))];
  return `﻿${corpo.join('\r\n')}\r\n`;
}

/**
 * @param dados { evento, abas, ligada, atracoes, custos (v_planilha dos itens do artista), usuarios, hospedagens, transportes, roomlist, hoteis, fornecedores }
 * @param acoes { salvarItem(id, campos), itensDaAtracao(atracao_id), criar(tabela, campos), criarVarios(tabela, linhas), salvar(tabela, id, campos), apagar(tabela, id), novoHotel(campos) }
 */
export function desenharArtistico(main, usuario, dados, acoes) {
  const { evento } = dados;
  const url = new URL(location.href);
  let atSel = Number(url.searchParams.get('at')) || null;
  let hospSel = null;
  let ver = localStorage.getItem('backstage-artistico-ver') === 'lineup' ? 'lineup' : 'atracoes';
  let passo = Number(localStorage.getItem('backstage-lineup-passo')) || 10;

  main.innerHTML = `
    <div class="cabecalho">
      <div>
        <div class="muted"><a href="eventos.html">Eventos</a> / <a href="evento.html?id=${evento.id}">${esc(evento.nome)}</a></div>
        <h1>${esc(evento.nome)}</h1>
      </div>
      <div class="lado"><button type="button" class="btn btn-primary" data-nova-atracao>+ Atração</button></div>
    </div>
    <div id="aviso" class="msg" role="status" hidden></div>
    ${dados.ligada ? '' : '<div class="msg msg-info">A tela Artístico está desligada neste evento: os dados ficam guardados. Para ligar, use “Editar evento”.</div>'}
    ${htmlAbas(evento, dados.abas, 'artistico')}
    <div class="kpis sem-print" id="kpis"></div>
    <div class="chips sem-print" id="ver">
      <button type="button" class="chip" data-ver="atracoes">Atrações</button>
      <button type="button" class="chip" data-ver="lineup">Lineup (grade de horários)</button>
      <span class="espaco"></span>
      <span class="lu-ferr" hidden>
        <label class="muted" style="font-size:13px">Faixas de <select id="lu-passo" aria-label="Tamanho da faixa">${PASSOS.map((p) => `<option value="${p}">${p} min</option>`).join('')}</select></label>
        <button type="button" class="btn btn-ghost btn-sm" data-copiar-lineup title="Copia a grade para colar no Excel">Copiar p/ Excel</button>
        <button type="button" class="btn btn-ghost btn-sm" data-imprimir>Imprimir</button>
      </span>
    </div>
    <div class="art" id="art"></div>`;
  const $ = (s) => main.querySelector(s);
  const aviso = $('#aviso');
  const mostrar = (t, tipo = 'info') => { aviso.className = `msg msg-${tipo}`; aviso.textContent = t; aviso.hidden = false; };
  const erro = (e, t) => { console.error(e); mostrar(`${t} ${e?.message || ''}`.trim(), 'erro'); };

  const hotel = (id) => dados.hoteis.find((h) => h.id === id);
  const forn = (id) => dados.fornecedores.find((f) => f.id === id);
  const atual = () => dados.atracoes.find((a) => a.id === atSel);
  // custos = itens da planilha (v_planilha) ligados à atração
  const custosDe = (a) => dados.custos.filter((c) => c.atracao_id === a.id).sort((x, y) => (x.ordem ?? 0) - (y.ordem ?? 0) || x.id - y.id);
  const hospDe = (a) => dados.hospedagens.filter((h) => h.atracao_id === a.id).sort((x, y) => (x.checkin || '9').localeCompare(y.checkin || '9') || x.id - y.id);
  const roomDe = (h) => dados.roomlist.filter((r) => r.hospedagem_id === h.id).sort((x, y) => x.id - y.id);
  const transpDe = (a) => dados.transportes.filter((t) => t.atracao_id === a.id)
    .sort((x, y) => (x.saida_em || '9').localeCompare(y.saida_em || '9') || ORDEM_TRECHO.indexOf(x.trecho) - ORDEM_TRECHO.indexOf(y.trecho));
  const total = (c) => (c.situacao === 'cancelado' ? 0 : Number(c.valor_total) || 0);   // não necessário não soma
  const ordenadas = () => [...dados.atracoes].sort((a, b) => (a.show_em || '9').localeCompare(b.show_em || '9') || a.ordem - b.ordem || a.nome.localeCompare(b.nome));
  const quando = (iso) => (iso ? `${dataHoraBr(iso)} · ${dx(diasEntre(evento.data_evento, paraLocal(iso).slice(0, 10)))}` : '—');

  // ---------- janela de formulário genérica ----------
  /** campos: [{ n, rot, tipo: text|num|select|date|datetime|area, opcoes: [[v, nome]], v, largo, dica, obrig }] */
  function formulario(titulo, campos, { apagar = false, botao = 'Salvar', extra } = {}) {
    return abrirJanela({
      titulo,
      rodape: `${apagar && pode('apagar') ? '<button type="button" class="btn btn-ghost" data-apagar style="margin-right:auto;color:var(--danger)">Apagar</button>' : ''}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${botao}</button>`,
    }, (corpo, fechar, dlg) => {
      const input = (c) => {
        const id = `f-${c.n}`, v = c.v ?? '';
        if (c.tipo === 'select') return `<select id="${id}" name="${c.n}">${c.opcoes.map(([k, nome]) => `<option value="${esc(k)}"${String(k) === String(v) ? ' selected' : ''}>${esc(nome)}</option>`).join('')}</select>`;
        if (c.tipo === 'area') return `<textarea id="${id}" name="${c.n}" rows="8" placeholder="${esc(c.ph || '')}">${esc(v)}</textarea>`;
        const tipo = { num: 'number', date: 'date', datetime: 'datetime-local' }[c.tipo] || 'text';
        return `<input id="${id}" name="${c.n}" type="${tipo}"${c.tipo === 'num' ? ' step="any" min="0"' : ''} value="${esc(v)}" placeholder="${esc(c.ph || '')}">`;
      };
      corpo.innerHTML = `<div class="form-grid">${campos.map((c) => `<div class="campo${c.largo ? ' largo' : ''}" data-campo="${c.n}"${c.oculto ? ' hidden' : ''}>
        <label for="f-${c.n}">${esc(c.rot)}${c.obrig ? ' *' : ''}</label>${input(c)}${c.dica ? `<span class="dica">${c.dica}</span>` : ''}</div>`).join('')}</div>
        <div class="msg msg-erro" id="f-erro" hidden></div>`;
      extra?.(corpo);
      corpo.querySelector('input, select, textarea')?.focus();
      dlg.querySelector('[data-nao]').addEventListener('click', () => fechar(null));
      dlg.querySelector('[data-apagar]')?.addEventListener('click', () => fechar('apagar'));
      dlg.querySelector('[data-sim]').addEventListener('click', () => {
        const r = {};
        for (const c of campos) {
          const el = corpo.querySelector(`[name="${c.n}"]`);
          const v = el.value.trim();
          if (c.obrig && !v && !el.closest('[hidden]')) { const e = corpo.querySelector('#f-erro'); e.textContent = `Preencha ${c.rot.toLowerCase()}.`; e.hidden = false; el.focus(); return; }
          r[c.n] = c.tipo === 'num' ? (v === '' ? null : Number(v)) : c.tipo === 'datetime' ? deLocal(v) : (v || null);
        }
        fechar(r);
      });
    });
  }

  // ---------- desenho ----------
  function desenharKpis() {
    const custo = dados.custos.reduce((s, c) => s + total(c), 0);
    const cache = dados.custos.filter((c) => c.artistico === 'cache').reduce((s, c) => s + total(c), 0);
    $('#kpis').innerHTML = `
      <div class="box kpi"><span class="muted">Atrações</span><b>${dados.atracoes.length}</b></div>
      <div class="box kpi" data-pode="valores"><span class="muted">Custo do artístico</span><b>${brl.format(custo)}</b>${cache ? `<span class="muted" style="font-size:12px">cachês ${brl.format(cache)}</span>` : ''}</div>
      <div class="box kpi"><span class="muted">Hóspedes na roomlist</span><b>${dados.roomlist.length}</b></div>
      <div class="box kpi"><span class="muted">Trechos de transporte</span><b>${dados.transportes.length}</b></div>`;
  }

  function cartaoAtracao(a) {
    const partes = [a.show_em ? `Show ${dataBr(paraLocal(a.show_em))} ${horaBr(a.show_em)}` : 'Show sem horário', a.passagem_som_em ? `passagem ${horaBr(a.passagem_som_em)}` : ''].filter(Boolean);
    return `<button type="button" class="at${a.id === atSel ? ' on' : ''}" data-at="${a.id}"${a.id === atSel ? ' aria-current="true"' : ''}>
      <b>${esc(a.nome)}</b>${a.tipo !== 'artistico' ? ` <span class="tag">${TIPO_ATRACAO[a.tipo]}</span>` : ''}
      <span class="muted">${partes.join(' · ')}</span></button>`;
  }

  function boxCustos(a) {
    const cs = custosDe(a);
    const soma = cs.reduce((s, c) => s + total(c), 0);
    const resp = cs.find((c) => c.situacao !== 'cancelado') || cs[0];
    const quem = resp ? (dados.usuarios.find((u) => u.id === resp.responsavel_id)?.nome
      ? `<b>${esc(dados.usuarios.find((u) => u.id === resp.responsavel_id).nome)}</b> (produtor de logística)` : '<b>Planejamento</b> (o evento não tem produtor de logística na equipe)') : '';
    const sit = (c) => (c.situacao === 'cancelado' ? '<span class="muted">—</span>'
      : c.situacao === 'orcado' ? (usuario.admin
        ? `<button type="button" class="selo-sit sit-orcado btn-aprovar" data-aprovar="${c.id}" title="Aprovar o valor negociado">✓ Aprovar</button>`
        : '<span class="selo-sit sit-orcado" title="Esperando aprovação do gestor/planejamento">Aguardando aprovação</span>')
      : `<span class="selo-sit sit-${c.situacao}">${esc(SITUACAO[c.situacao]?.nome || c.situacao)}</span>`);
    return `<section class="box">
      <div class="cab-box"><h3>${pode('valores') ? 'Custos' : 'Itens'} do artista</h3><a class="muted" style="font-size:12px" href="planilha.html?id=${evento.id}">Na Planilha de trabalho (categoria Artístico) ↗</a></div>
      ${cs.length ? `<div class="tw"><table class="art-tab art-custos">
        <thead><tr><th>Item</th><th>Necessário?</th><th>Fornecedor</th><th class="num">Qtd</th><th class="num">Diárias</th><th class="num" data-pode="valores">Unitário</th><th class="num" data-pode="valores">Total</th><th>Situação</th></tr></thead>
        <tbody>${cs.map((c) => { const nao = c.situacao === 'cancelado'; return `<tr class="${nao ? 'nao-nec' : pode('valores') ? 'clicavel' : ''}" data-custo="${c.id}"${nao || !pode('valores') ? '' : ' tabindex="0" title="Editar valores"'}>
          <td><b>${esc(c.item_nome)}</b></td>
          <td><button type="button" class="nec${nao ? '' : ' on'}" data-nec="${c.id}" aria-pressed="${!nao}" title="${nao ? 'Marcar como necessário' : 'Marcar como não necessário (fica Cancelado na planilha)'}">${nao ? 'Não necessário' : '✓ Necessário'}</button></td>
          <td>${esc(c.fornecedor_nome || '—')}</td>
          <td class="num">${nao ? '' : `${numBr(c.quantidade_final)} <span class="muted">${esc(c.unidade || '')}</span>`}</td>
          <td class="num">${nao ? '' : numBr(c.frequencia)}</td>
          <td class="num" data-pode="valores">${nao || !Number(c.valor_unitario) ? '' : brl.format(c.valor_unitario)}</td>
          <td class="num" data-pode="valores"><b>${nao ? '' : brl.format(total(c))}</b></td>
          <td>${sit(c)}</td></tr>`; }).join('')}</tbody>
        <tfoot data-pode="valores"><tr><td colspan="6">Total (sem os não necessários)</td><td class="num"><b>${brl.format(soma)}</b></td><td></td></tr></tfoot></table></div>
        <div class="muted" style="font-size:12px;margin-top:6px">Tarefas destes itens: ${quem}.${pode('valores') ? ' Os valores andam junto com a planilha e as tarefas (Negociar → Aprovar → Contratar → Pagamento).' : ''}</div>`
        : '<div class="vazio">Os itens de custo ainda não foram criados para esta atração.</div>'}
    </section>`;
  }

  function boxHospedagem(a) {
    const hs = hospDe(a);
    if (!hs.some((h) => h.id === hospSel)) hospSel = hs[0]?.id ?? null;
    const noites = (h) => (h.checkin && h.checkout ? diasEntre(h.checkin, h.checkout) : null);
    return `<section class="box">
      <div class="cab-box"><h3>Hospedagem</h3><button type="button" class="btn btn-ghost btn-sm" data-nova-hosp>+ Hotel</button></div>
      ${hs.length ? `<div class="tw"><table class="art-tab">
        <thead><tr><th>Hotel</th><th>Quem</th><th>Check-in / out</th><th class="num">Hóspedes</th><th></th></tr></thead>
        <tbody>${hs.map((h) => { const n = noites(h); return `<tr class="clicavel${h.id === hospSel ? ' sel' : ''}" data-hosp="${h.id}" tabindex="0" title="Ver a roomlist">
          <td><b>${esc(hotel(h.hotel_id)?.nome || 'Hotel')}</b>${h.observacao ? `<div class="muted">${esc(h.observacao)}</div>` : ''}</td><td>${esc(h.quem || '—')}</td>
          <td>${h.checkin ? dataBr(h.checkin) : '—'} – ${h.checkout ? dataBr(h.checkout) : '—'}${n != null ? ` <span class="muted">· ${n} ${n === 1 ? 'noite' : 'noites'}</span>` : ''}</td>
          <td class="num">${roomDe(h).length}</td><td class="dir"><button type="button" class="btn btn-ghost btn-sm" data-editar-hosp="${h.id}" title="Editar hospedagem">✎</button></td></tr>`; }).join('')}</tbody></table></div>`
        : '<div class="vazio">Nenhuma hospedagem. Use “+ Hotel”.</div>'}
    </section>`;
  }

  function boxRoomlist() {
    const h = dados.hospedagens.find((x) => x.id === hospSel);
    if (!h) return '';
    const rs = roomDe(h);
    const porTipo = Object.keys(TIPO_QUARTO).map((k) => [k, rs.filter((r) => r.tipo_quarto === k).length]).filter(([, n]) => n);
    const opc = (v) => `<option value=""></option>${Object.entries(TIPO_QUARTO).map(([k, n]) => `<option value="${k}"${k === v ? ' selected' : ''}>${n}</option>`).join('')}`;
    const linha = (r) => `<tr data-room="${r?.id ?? 'novo'}">
      <td class="w-desc"><input class="cel" data-c="hospede" value="${esc(r?.hospede ?? '')}" placeholder="${r ? '' : 'Novo hóspede (ou cole do Excel)'}" aria-label="Hóspede"></td>
      <td class="w-desc"><input class="cel" data-c="funcao" value="${esc(r?.funcao ?? '')}" aria-label="Função"></td>
      <td class="w-st"><select class="cel" data-c="tipo_quarto" aria-label="Tipo de quarto">${opc(r?.tipo_quarto)}</select></td>
      <td class="w-num"><input class="cel" data-c="numero_quarto" value="${esc(r?.numero_quarto ?? '')}" aria-label="Nº quarto"></td>
      <td class="dir">${r ? `<button type="button" class="btn-x" data-pode="apagar" data-apagar-room="${r.id}" title="Tirar da roomlist" aria-label="Tirar ${esc(r.hospede)} da roomlist">×</button>` : ''}</td></tr>`;
    return `<section class="box" id="roomlist">
      <div class="cab-box"><h3>Roomlist · ${esc(hotel(h.hotel_id)?.nome || 'Hotel')}${h.quem ? ` <span class="muted">(${esc(h.quem)})</span>` : ''}</h3>
        <div class="lado"><button type="button" class="btn btn-ghost btn-sm" data-importar>Importar lista</button>
        <button type="button" class="btn btn-ghost btn-sm" data-exportar${rs.length ? '' : ' disabled'}>Exportar p/ hotel</button></div></div>
      <div class="tw"><table class="planilha art-room">
        <thead><tr><th>Hóspede</th><th>Função</th><th>Tipo de quarto</th><th>Nº quarto</th><th></th></tr></thead>
        <tbody>${rs.map(linha).join('')}${linha(null)}</tbody></table></div>
      <div class="muted" style="font-size:12px;margin-top:6px">${rs.length} ${rs.length === 1 ? 'hóspede' : 'hóspedes'}${porTipo.length ? ` · ${porTipo.map(([k, n]) => `${n} ${TIPO_QUARTO[k].toLowerCase()}`).join(' · ')}` : ''}
        · Enter vai para a próxima linha; dá para colar várias linhas do Excel (Hóspede, Função, Tipo de quarto, Nº).</div>
    </section>`;
  }

  function boxTransporte(a) {
    const ts = transpDe(a);
    const quem = (t) => [forn(t.fornecedor_id)?.nome, t.motorista, t.voo_localizador ? `Voo ${t.voo_localizador}` : ''].filter(Boolean).map(esc).join(' · ') || '—';
    const chegada = (t) => (!t.chegada_em ? '—' : t.saida_em && paraLocal(t.saida_em).slice(0, 10) === paraLocal(t.chegada_em).slice(0, 10) ? horaBr(t.chegada_em) : dataHoraBr(t.chegada_em));
    return `<section class="box">
      <div class="cab-box"><h3>Transporte</h3><button type="button" class="btn btn-ghost btn-sm" data-novo-trecho>+ Trecho</button></div>
      ${ts.length ? `<div class="tw"><table class="art-tab">
        <thead><tr><th>Trecho</th><th>Veículo</th><th>Saída</th><th>Chegada</th><th>Origem → destino</th><th class="num">Pax</th><th>Fornecedor / motorista (ou voo)</th></tr></thead>
        <tbody>${ts.map((t) => `<tr class="clicavel" data-trecho="${t.id}" tabindex="0" title="Editar"><td>${TRECHO[t.trecho]}</td><td>${VEICULO[t.veiculo]}</td>
          <td>${dataHoraBr(t.saida_em)}</td><td>${chegada(t)}</td><td>${esc(t.origem || '?')} → ${esc(t.destino || '?')}</td>
          <td class="num">${t.passageiros ?? '—'}</td><td>${quem(t)}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="vazio">Nenhum trecho. Chegada na cidade, ida e volta da passagem de som, ida e volta do show, saída da cidade.</div>'}
    </section>`;
  }

  function desenhar() {
    desenharKpis();
    main.querySelectorAll('[data-ver]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ver === ver)));
    main.querySelector('.lu-ferr').hidden = ver !== 'lineup';
    main.querySelector('#lu-passo').value = String(passo);
    if (ver === 'lineup') {
      $('#art').className = 'art-lineup';
      montarLineup($('#art'), {
        evento, passo, atracoes: () => dados.atracoes, redesenhar: desenhar,
        abrir: (a) => editarAtracao(a), escolher: escolherNaGrade,
        salvar: async (a, campos) => {
          try { Object.assign(a, await acoes.salvar('atracoes', a.id, campos)); mostrar(`${a.nome}: horário salvo.`); }
          catch (e) { erro(e, 'Não foi possível salvar o horário.'); }
          desenhar();
        },
      });
      return;
    }
    $('#art').className = 'art';
    const lista = ordenadas();
    if (!lista.some((a) => a.id === atSel)) atSel = lista[0]?.id ?? null;
    url.searchParams[atSel ? 'set' : 'delete']('at', atSel); history.replaceState(null, '', url);
    const a = atual();
    $('#art').innerHTML = !a
      ? '<div class="box vazio" style="padding:24px">Nenhuma atração neste evento ainda. Use “+ Atração” para cadastrar artistas, horários de passagem de som e show, hospedagem e transporte.</div>'
      : `<div class="art-lista" role="list">${lista.map(cartaoAtracao).join('')}</div>
      <div class="art-det">
        <section class="box art-cab">
          <div><h2>${esc(a.nome)} <span class="tag">${TIPO_ATRACAO[a.tipo]}</span></h2>
            <div class="muted">Contato produção: ${esc(a.contato_producao || '—')}${a.telefone_producao ? ` · ${esc(a.telefone_producao)}` : ''}</div></div>
          <div class="art-horas">
            <div><span class="muted">♪ Passagem de som</span><b>${quando(a.passagem_som_em)}${a.passagem_som_min ? ` · ${a.passagem_som_min} min` : ''}</b></div>
            <div><span class="muted">★ Show</span><b>${quando(a.show_em)}${a.duracao_min ? ` · ${a.duracao_min} min` : ''}</b></div>
            <button type="button" class="btn btn-ghost btn-sm" data-editar-atracao>✎ Editar</button>
          </div>
        </section>
        ${boxCustos(a)}${boxHospedagem(a)}
        ${boxRoomlist()}
        ${boxTransporte(a)}
        <div class="muted" style="font-size:12px">Passagem de som e show aparecem como marcos no Cronograma.</div>
      </div>`;
  }

  // ---------- atração ----------
  const camposAtracao = (a = {}) => [
    { n: 'nome', rot: 'Nome', v: a.nome, obrig: true, largo: true, ph: 'Ex.: Banda X' },
    { n: 'tipo', rot: 'Tipo', tipo: 'select', opcoes: Object.entries(TIPO_ATRACAO), v: a.tipo || 'artistico' },
    { n: 'passagem_som_em', rot: 'Passagem de som', tipo: 'datetime', v: paraLocal(a.passagem_som_em) },
    { n: 'passagem_som_min', rot: 'Duração da passagem (min)', tipo: 'num', v: a.passagem_som_min },
    { n: 'show_em', rot: 'Show', tipo: 'datetime', v: paraLocal(a.show_em) },
    { n: 'duracao_min', rot: 'Duração do show (min)', tipo: 'num', v: a.duracao_min },
    { n: 'contato_producao', rot: 'Contato da produção', v: a.contato_producao },
    { n: 'telefone_producao', rot: 'Telefone da produção', v: a.telefone_producao },
  ];
  const validarAtracao = (r) => ([r.duracao_min, r.passagem_som_min].some((v) => v != null && !(v > 0)) ? 'A duração precisa ser maior que zero.' : null);
  const inteiros = (r) => ({ ...r, duracao_min: r.duracao_min ? Math.round(r.duracao_min) : null, passagem_som_min: r.passagem_som_min ? Math.round(r.passagem_som_min) : null });

  /** Arrastou numa faixa vazia da grade: quem toca (ou passa o som) nesse horário? */
  async function escolherNaGrade(col, iniIso, dur) {
    const c = COLUNAS[col];
    const fim = new Date(Date.parse(iniIso) + dur * 60000).toISOString();
    const opc = [...ordenadas().map((a) => [a.id, a[c.ini] ? `${a.nome} (muda de ${dataHoraBr(a[c.ini])})` : a.nome]), ['__nova', '+ Nova atração…']];
    const semHora = ordenadas().find((a) => !a[c.ini]);
    const r = await formulario(`${col === 'show' ? 'Show' : 'Passagem de som'} · ${dataHoraBr(iniIso)} às ${horaBr(fim)} (${dur} min)`, [
      { n: 'at', rot: 'Atração', tipo: 'select', opcoes: opc, v: semHora?.id ?? '__nova', largo: true },
      { n: 'nome', rot: 'Nome da nova atração', obrig: true, largo: true, oculto: !!semHora, ph: 'Ex.: DJ X' },
    ], {
      botao: 'Colocar na grade',
      extra: (corpo) => {
        const sel = corpo.querySelector('[name="at"]');
        sel.addEventListener('change', () => { corpo.querySelector('[data-campo="nome"]').hidden = sel.value !== '__nova'; });
      },
    });
    if (!r) return false;
    const campos = { [c.ini]: iniIso, [c.dur]: dur };
    try {
      if (r.at === '__nova') {
        const a = await acoes.criar('atracoes', { evento_id: evento.id, ordem: dados.atracoes.length, nome: r.nome, ...campos });
        dados.atracoes.push(a); mostrar(`${a.nome} adicionada na grade.`);
      } else {
        const a = dados.atracoes.find((x) => x.id === Number(r.at));
        Object.assign(a, await acoes.salvar('atracoes', a.id, campos)); mostrar(`${a.nome}: horário salvo.`);
      }
    } catch (e) { erro(e, 'Não foi possível salvar o horário.'); }
    desenhar();
    return true;
  }

  /** Copia as duas colunas (horário + atração) como na planilha, para colar no Excel. */
  async function copiarLineup() {
    const sh = linhasLineup(evento, dados.atracoes, 'show', passo), ps = linhasLineup(evento, dados.atracoes, 'passagem', passo);
    const n = Math.max(sh.length, ps.length);
    const linhas = [`${evento.nome}\t\t\tPassagens de som`, 'Horário\tShow\t\tHorário\tPassagem'];
    for (let i = 0; i < n; i++) linhas.push([sh[i]?.hora ?? '', sh[i]?.nome ?? '', '', ps[i]?.hora ?? '', ps[i]?.nome ?? ''].join('\t'));
    try { await navigator.clipboard.writeText(linhas.join('\n')); mostrar('Lineup copiada: é só colar no Excel.'); }
    catch (e) { erro(e, 'Não foi possível copiar.'); }
  }

  async function novaAtracao() {
    const r = await formulario('Nova atração', camposAtracao(), { botao: 'Adicionar' });
    if (!r) return;
    if (validarAtracao(r)) return mostrar(validarAtracao(r), 'erro');
    try {
      const a = await acoes.criar('atracoes', { evento_id: evento.id, ordem: dados.atracoes.length, ...inteiros(r) });
      dados.atracoes.push(a); atSel = a.id;
      dados.custos.push(...await acoes.itensDaAtracao(a.id).catch(() => []));   // o banco cria os 6 itens na planilha
      desenhar(); mostrar(`${a.nome} adicionada. Os custos (hotel, van, ônibus, aérea, cachê e alimentação) já estão na planilha.`);
    } catch (e) { erro(e, 'Não foi possível adicionar a atração.'); }
  }

  async function editarAtracao(a) {
    const r = await formulario(`Editar ${a.nome}`, camposAtracao(a), { apagar: true });
    if (!r) return;
    if (r === 'apagar') {
      const n = [custosDe(a).length && `${custosDe(a).length} itens de custo da planilha (e as tarefas deles)`, hospDe(a).length && `${hospDe(a).length} hospedagem(ns) com a roomlist`, transpDe(a).length && `${transpDe(a).length} trecho(s)`].filter(Boolean);
      if (!confirm(`Apagar ${a.nome}?${n.length ? `\nVai junto: ${n.join(', ')}.` : ''}\nNão dá para desfazer.`)) return;
      try {
        await acoes.apagar('atracoes', a.id);
        const hs = new Set(hospDe(a).map((h) => h.id));
        dados.atracoes = dados.atracoes.filter((x) => x.id !== a.id);
        dados.custos = dados.custos.filter((x) => x.atracao_id !== a.id);
        dados.transportes = dados.transportes.filter((x) => x.atracao_id !== a.id);
        dados.hospedagens = dados.hospedagens.filter((x) => !hs.has(x.id));
        dados.roomlist = dados.roomlist.filter((x) => !hs.has(x.hospedagem_id));
        atSel = null; desenhar(); mostrar(`${a.nome} apagada.`);
      } catch (e) { erro(e, 'Não foi possível apagar a atração.'); }
      return;
    }
    if (validarAtracao(r)) return mostrar(validarAtracao(r), 'erro');
    try {
      Object.assign(a, await acoes.salvar('atracoes', a.id, { ...inteiros(r) }));
      desenhar(); mostrar(`${a.nome} salva.`);
    } catch (e) { erro(e, 'Não foi possível salvar a atração.'); }
  }

  // ---------- custos (itens da planilha) ----------
  async function salvarCusto(c, campos, ok) {
    try { Object.assign(c, await acoes.salvarItem(c.id, campos)); desenhar(); mostrar(ok); }
    catch (e) { erro(e, `Não foi possível salvar ${c.item_nome}.`); }
  }

  async function custo(c) {
    if (!pode('valores')) return;
    const fechado = FECHADO.has(c.situacao) && !usuario.admin;
    if (fechado) return mostrar(`${c.item_nome} já foi aprovado: só gestor e planejamento alteram o valor.`, 'erro');
    const sits = Object.entries(SITUACAO).filter(([k]) => k !== 'cancelado' && (usuario.admin || !FECHADO.has(k) || k === c.situacao));
    const r = await formulario(`${c.item_nome} · ${c.descritivo || ''}`, [
      { n: 'fornecedor_nome', rot: 'Fornecedor', v: c.fornecedor_nome, largo: true, ph: 'Ex.: Hotel Centro, Viação X' },
      { n: 'quantidade', rot: `Quantidade (${c.unidade || 'UND'})`, tipo: 'num', v: c.quantidade ?? 0,
        dica: { hotel: 'Nº de quartos.', van: 'Nº de vans.', onibus: 'Nº de ônibus.', aerea: 'Nº de passagens (trechos).', cache: '', alimentacao: 'Nº de pessoas.' }[c.artistico] || '' },
      { n: 'frequencia', rot: 'Diárias', tipo: 'num', v: c.frequencia ?? 1, dica: 'Total = quantidade × diárias × unitário.' },
      { n: 'valor_unitario', rot: 'Valor unitário (R$)', tipo: 'num', v: Number(c.valor_unitario) || '' },
      { n: 'situacao', rot: 'Situação', tipo: 'select', opcoes: sits.map(([k, v]) => [k, v.nome]), v: c.situacao,
        dica: usuario.admin ? '' : 'Aprovar é com gestor/planejamento (pela tarefa Aprovar).' },
    ], {
      extra: (corpo) => {
        corpo.querySelector('[name="fornecedor_nome"]').setAttribute('list', 'art-fornecedores');
        corpo.insertAdjacentHTML('beforeend', `<datalist id="art-fornecedores">${dados.fornecedores.map((f) => `<option value="${esc(f.nome)}">`).join('')}</datalist>`);
      },
    });
    if (!r) return;
    if (r.frequencia != null && !(r.frequencia > 0)) return mostrar('Diárias precisa ser maior que zero.', 'erro');
    const campos = { fornecedor_nome: r.fornecedor_nome, quantidade: r.quantidade ?? 0, frequencia: r.frequencia ?? 1, valor_unitario: r.valor_unitario ?? 0, situacao: r.situacao };
    // lançou valor num item sem valor: passa a Estimado (liberado para negociar)
    if (campos.situacao === 'sem_valor' && c.situacao === 'sem_valor' && campos.quantidade * campos.frequencia * campos.valor_unitario > 0) campos.situacao = 'estimado';
    if (campos.situacao === c.situacao) delete campos.situacao;
    await salvarCusto(c, campos, `${c.item_nome} salvo.`);
  }

  /** Necessário / Não necessário: não necessário = Cancelado na planilha (não soma, tarefa fecha). */
  async function necessario(c) {
    const nao = c.situacao !== 'cancelado';
    if (nao && FECHADO.has(c.situacao) && !usuario.admin) return mostrar(`${c.item_nome} já foi aprovado: só gestor e planejamento podem marcar como não necessário.`, 'erro');
    // sem ver o valor (freelancer), vale a quantidade: item com quantidade volta para negociar
    const volta = Number(c.quantidade) * Number(c.frequencia) * (pode('valores') ? Number(c.valor_unitario) : 1) > 0 ? 'estimado' : 'sem_valor';
    await salvarCusto(c, { situacao: nao ? 'cancelado' : volta },
      nao ? `${c.item_nome}: não necessário (Cancelado na planilha).` : `${c.item_nome}: necessário de novo.`);
  }

  // ---------- hospedagem ----------
  async function hospedagem(a, h) {
    const opcHoteis = [...dados.hoteis.filter((x) => x.ativo !== false || x.id === h?.hotel_id).map((x) => [x.id, x.cidade ? `${x.nome} · ${x.cidade}` : x.nome]), ...(usuario.admin ? [['__novo', '+ Cadastrar hotel…']] : [])];
    if (!opcHoteis.length) return mostrar('Nenhum hotel cadastrado. Peça ao gestor ou ao planejamento para cadastrar o hotel.', 'erro');
    const ev = evento.data_evento;
    const r = await formulario(h ? 'Editar hospedagem' : 'Nova hospedagem', [
      { n: 'hotel_id', rot: 'Hotel', tipo: 'select', opcoes: opcHoteis, v: h?.hotel_id, largo: true,
        dica: usuario.admin ? '' : 'Hotel novo: peça ao gestor ou ao planejamento para cadastrar.' },
      { n: 'novo_nome', rot: 'Nome do hotel', oculto: true, obrig: true },
      { n: 'novo_cidade', rot: 'Cidade', oculto: true, v: evento.cidade },
      { n: 'quem', rot: 'Quem', v: h?.quem ?? (hospDe(a).length ? 'Equipe' : 'Artista'), ph: 'Artista, equipe, técnicos…' },
      { n: 'observacao', rot: 'Observação', v: h?.observacao },
      { n: 'checkin', rot: 'Check-in', tipo: 'date', v: h ? h.checkin : ev },
      { n: 'checkout', rot: 'Check-out', tipo: 'date', v: h ? h.checkout : somarDias(ev, 1) },
    ], {
      apagar: !!h, botao: h ? 'Salvar' : 'Adicionar',
      extra: (corpo) => {
        const sel = corpo.querySelector('[name="hotel_id"]');
        const mudar = () => ['novo_nome', 'novo_cidade'].forEach((n) => { corpo.querySelector(`[data-campo="${n}"]`).hidden = sel.value !== '__novo'; });
        sel.addEventListener('change', mudar); mudar();
      },
    });
    if (!r) return;
    try {
      if (r === 'apagar') {
        const n = roomDe(h).length;
        if (n && !confirm(`Apagar esta hospedagem e os ${n} hóspedes da roomlist?`)) return;
        await acoes.apagar('hospedagens', h.id);
        dados.hospedagens = dados.hospedagens.filter((x) => x.id !== h.id);
        dados.roomlist = dados.roomlist.filter((x) => x.hospedagem_id !== h.id);
        desenhar(); mostrar('Hospedagem apagada.'); return;
      }
      if (r.checkin && r.checkout && r.checkout < r.checkin) return mostrar('O check-out não pode ser antes do check-in.', 'erro');
      const { novo_nome, novo_cidade, ...campos } = r;
      if (campos.hotel_id === '__novo') {
        const novo = await acoes.novoHotel({ nome: novo_nome, cidade: novo_cidade });
        dados.hoteis.push(novo); dados.hoteis.sort((x, y) => x.nome.localeCompare(y.nome));
        campos.hotel_id = novo.id;
      }
      campos.hotel_id = Number(campos.hotel_id);
      if (h) Object.assign(h, await acoes.salvar('hospedagens', h.id, campos));
      else { const nova = await acoes.criar('hospedagens', { atracao_id: a.id, ...campos }); dados.hospedagens.push(nova); hospSel = nova.id; }
      desenhar(); mostrar('Hospedagem salva.');
    } catch (e) { erro(e, 'Não foi possível salvar a hospedagem.'); }
  }

  // ---------- roomlist ----------
  async function importar(linhas) {
    const h = dados.hospedagens.find((x) => x.id === hospSel);
    if (!h || !linhas.length) return;
    try {
      const novas = await acoes.criarVarios('roomlist', linhas.map((l) => ({ hospedagem_id: h.id, ...l })));
      dados.roomlist.push(...novas); desenhar();
      const sem = linhas.filter((l) => !l.tipo_quarto).length;
      mostrar(`${novas.length} ${novas.length === 1 ? 'hóspede importado' : 'hóspedes importados'}.${sem ? ` ${sem} sem tipo de quarto reconhecido: confira.` : ''}`);
      main.querySelector('#roomlist tr[data-room="novo"] [data-c="hospede"]')?.focus();
    } catch (e) { erro(e, 'Não foi possível importar a roomlist.'); }
  }

  async function salvarCelula(el) {
    const tr = el.closest('tr'), campo = el.dataset.c, valor = el.value.trim() || null;
    if (tr.dataset.room === 'novo') {
      const v = (c) => tr.querySelector(`[data-c="${c}"]`).value.trim() || null;
      if (!v('hospede')) return;   // só cria quando tiver o nome
      const foco = document.activeElement?.dataset?.c;
      tr.classList.add('salvando');
      try {
        const r = await acoes.criar('roomlist', { hospedagem_id: hospSel, hospede: v('hospede'), funcao: v('funcao'), tipo_quarto: v('tipo_quarto'), numero_quarto: v('numero_quarto') });
        dados.roomlist.push(r); desenhar();
        // continua digitando na mesma coluna da linha criada
        main.querySelector(`#roomlist tr[data-room="${r.id}"] [data-c="${foco || campo}"]`)?.focus();
      } catch (e) { tr.classList.remove('salvando'); erro(e, 'Não foi possível incluir o hóspede.'); }
      return;
    }
    const r = dados.roomlist.find((x) => x.id === Number(tr.dataset.room));
    if (!r || (r[campo] ?? null) === valor) return;
    if (campo === 'hospede' && !valor) { el.value = r.hospede; return mostrar('O hóspede precisa de nome. Para tirar da lista, use o ×.', 'erro'); }
    tr.classList.add('salvando');
    try { Object.assign(r, await acoes.salvar('roomlist', r.id, { [campo]: valor })); tr.classList.remove('salvando', 'erro-linha'); desenharKpis(); }
    catch (e) { tr.classList.remove('salvando'); tr.classList.add('erro-linha'); erro(e, 'Não foi possível salvar.'); }
  }

  function exportar() {
    const h = dados.hospedagens.find((x) => x.id === hospSel);
    const ht = hotel(h.hotel_id), a = atual();
    const txt = csvRoomlist(roomDe(h), [`Roomlist · ${ht?.nome || 'Hotel'}`, `${evento.nome} · ${a.nome}${h.quem ? ` (${h.quem})` : ''}`,
      `Check-in ${h.checkin ? dataBr(h.checkin) + '/' + h.checkin.slice(0, 4) : '—'} · Check-out ${h.checkout ? dataBr(h.checkout) + '/' + h.checkout.slice(0, 4) : '—'}`]);
    const nome = `roomlist-${(ht?.nome || 'hotel')}-${a.nome}`.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w-]+/g, '-').toLowerCase();
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })), download: `${nome}.csv` });
    link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }

  // ---------- transporte ----------
  async function trecho(a, t) {
    const usados = new Set(transpDe(a).map((x) => x.trecho));
    const prox = t?.trecho || ORDEM_TRECHO.find((k) => !usados.has(k)) || 'chegada_cidade';
    const sug = (k) => (k.startsWith('ida_') ? { destino: 'Evento' } : k.startsWith('volta_') ? { origem: 'Evento' } : {});
    const s = t || sug(prox);
    const r = await formulario(t ? `Editar ${TRECHO[t.trecho].toLowerCase()}` : 'Novo trecho', [
      { n: 'trecho', rot: 'Trecho', tipo: 'select', opcoes: Object.entries(TRECHO), v: prox },
      { n: 'veiculo', rot: 'Veículo', tipo: 'select', opcoes: Object.entries(VEICULO), v: t?.veiculo || (prox.endsWith('_cidade') ? 'aviao' : 'van') },
      { n: 'saida_em', rot: 'Saída', tipo: 'datetime', v: paraLocal(t?.saida_em) },
      { n: 'chegada_em', rot: 'Chegada', tipo: 'datetime', v: paraLocal(t?.chegada_em) },
      { n: 'origem', rot: 'Origem', v: s.origem, ph: 'Ex.: Hotel, aeroporto' },
      { n: 'destino', rot: 'Destino', v: s.destino },
      { n: 'passageiros', rot: 'Passageiros (pax)', tipo: 'num', v: t?.passageiros },
      { n: 'voo_localizador', rot: 'Voo / localizador', v: t?.voo_localizador, ph: 'Ex.: LA3456' },
      { n: 'fornecedor_id', rot: 'Fornecedor', tipo: 'select', opcoes: [['', '—'], ...dados.fornecedores.map((f) => [f.id, f.nome])], v: t?.fornecedor_id ?? '' },
      { n: 'motorista', rot: 'Motorista', v: t?.motorista },
    ], {
      apagar: !!t, botao: t ? 'Salvar' : 'Adicionar',
      extra: (corpo) => {
        if (t) return;
        // trecho novo: muda as sugestões de origem/destino e veículo junto com o trecho
        const sel = corpo.querySelector('[name="trecho"]');
        sel.addEventListener('change', () => {
          const x = sug(sel.value);
          for (const n of ['origem', 'destino']) { const el = corpo.querySelector(`[name="${n}"]`); if (!el.value || el.value === 'Evento') el.value = x[n] || ''; }
          corpo.querySelector('[name="veiculo"]').value = sel.value.endsWith('_cidade') ? 'aviao' : 'van';
        });
      },
    });
    if (!r) return;
    try {
      if (r === 'apagar') {
        await acoes.apagar('transportes', t.id);
        dados.transportes = dados.transportes.filter((x) => x.id !== t.id); desenhar(); mostrar('Trecho apagado.'); return;
      }
      if (r.saida_em && r.chegada_em && r.chegada_em < r.saida_em) return mostrar('A chegada não pode ser antes da saída.', 'erro');
      const campos = { ...r, fornecedor_id: r.fornecedor_id ? Number(r.fornecedor_id) : null, passageiros: r.passageiros == null ? null : Math.round(r.passageiros) };
      if (t) Object.assign(t, await acoes.salvar('transportes', t.id, campos));
      else dados.transportes.push(await acoes.criar('transportes', { atracao_id: a.id, ...campos }));
      desenhar(); mostrar(`${TRECHO[r.trecho]} salvo.`);
    } catch (e) { erro(e, 'Não foi possível salvar o trecho.'); }
  }

  // ---------- eventos da tela ----------
  main.addEventListener('click', async (e) => {
    const a = atual();
    const b = e.target.closest('[data-ver], [data-copiar-lineup], [data-imprimir], .art-lista [data-at], [data-nova-atracao], [data-editar-atracao], [data-nec], [data-aprovar], [data-custo], [data-nova-hosp], [data-editar-hosp], [data-hosp], [data-importar], [data-exportar], [data-apagar-room], [data-novo-trecho], [data-trecho]');
    if (!b) return;
    const d = b.dataset;
    if (d.ver) { ver = d.ver; localStorage.setItem('backstage-artistico-ver', ver); desenhar(); }
    else if ('copiarLineup' in d) copiarLineup();
    else if ('imprimir' in d) window.print();
    else if (d.at) { atSel = Number(d.at); hospSel = null; desenhar(); }
    else if ('novaAtracao' in d) novaAtracao();
    else if ('editarAtracao' in d) editarAtracao(a);
    else if (d.aprovar) { const c = dados.custos.find((x) => x.id === Number(d.aprovar)); b.disabled = true; salvarCusto(c, { situacao: 'aprovado' }, `${c.item_nome} aprovado: ${brl.format(Number(c.valor_total) || 0)}.`); }
    else if (d.nec) necessario(dados.custos.find((c) => c.id === Number(d.nec)));
    else if (d.custo && b.classList.contains('clicavel')) custo(dados.custos.find((c) => c.id === Number(d.custo)));
    else if ('novaHosp' in d) hospedagem(a);
    else if (d.editarHosp) hospedagem(a, dados.hospedagens.find((h) => h.id === Number(d.editarHosp)));
    else if (d.hosp) { hospSel = Number(d.hosp); desenhar(); }
    else if ('importar' in d) {
      const r = await formulario('Importar roomlist', [{ n: 'txt', rot: 'Cole a lista', tipo: 'area', largo: true, ph: 'Hóspede ⇥ Função ⇥ Tipo de quarto ⇥ Nº quarto',
        dica: 'Copie as colunas do Excel (Hóspede, Função, Tipo de quarto, Nº quarto) e cole aqui. Tipos aceitos: single, duplo, triplo, quádruplo (ou SGL, DBL, TPL).' }], { botao: 'Importar' });
      if (r?.txt) importar(lerRoomlist(r.txt));
    } else if ('exportar' in d) exportar();
    else if (d.apagarRoom) {
      const r = dados.roomlist.find((x) => x.id === Number(d.apagarRoom));
      try { await acoes.apagar('roomlist', r.id); dados.roomlist = dados.roomlist.filter((x) => x !== r); desenhar(); mostrar(`${r.hospede} saiu da roomlist.`); }
      catch (err) { erro(err, 'Não foi possível tirar o hóspede.'); }
    } else if ('novoTrecho' in d) trecho(a);
    else if (d.trecho) trecho(a, dados.transportes.find((t) => t.id === Number(d.trecho)));
  });
  // Enter/espaço nas linhas clicáveis
  main.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('tr.clicavel')) { e.preventDefault(); e.target.click(); return; }
    const el = e.target.closest('#roomlist .cel');
    if (el && e.key === 'Enter') {
      e.preventDefault();
      const tr = el.closest('tr'), prox = tr.nextElementSibling;
      if (prox) prox.querySelector(`[data-c="${el.dataset.c}"]`)?.focus(); else el.blur();
    }
  });
  main.addEventListener('change', (e) => {
    if (e.target.matches('#roomlist .cel')) salvarCelula(e.target);
    if (e.target.id === 'lu-passo') { passo = Number(e.target.value); localStorage.setItem('backstage-lineup-passo', passo); desenhar(); }
  });
  // colar várias linhas do Excel na roomlist
  main.addEventListener('paste', (e) => {
    if (!e.target.matches('#roomlist .cel')) return;
    const txt = e.clipboardData?.getData('text') || '';
    if (!/\n|\t/.test(txt.trim())) return;
    e.preventDefault();
    importar(lerRoomlist(txt));
  });

  desenhar();
  return { mostrar };
}
