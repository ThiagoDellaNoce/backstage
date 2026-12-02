// Lineup do Artístico: grade de horários (shows e passagens de som) com clica e arrasta. Sem acesso ao banco.
import { esc, periodoEvento } from './util.js';

const MIN = 60000;
export const PASSOS = [5, 10, 15, 30];

// ---------- horas locais ----------
const deStr = (s) => new Date(s).getTime();                                  // 'AAAA-MM-DDTHH:MM' local → ms
const hora = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const dia = (ms) => { const d = new Date(ms); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; };
const arred = (ms, passo, f = Math.floor) => f(ms / (passo * MIN)) * passo * MIN;

/** As duas colunas da grade: shows (início → término do evento) e passagens de som (antes do início). */
export const COLUNAS = {
  show: { titulo: 'Shows', ini: 'show_em', dur: 'duracao_min', durPadrao: 60, troca: true },
  passagem: { titulo: 'Passagens de som', ini: 'passagem_som_em', dur: 'passagem_som_min', durPadrao: 30, troca: false },
};

/** Blocos de uma coluna, em ordem, com conflito (horário encavalado) marcado. */
export function blocosDe(atracoes, col) {
  const c = COLUNAS[col];
  const bs = atracoes.filter((a) => a[c.ini]).map((a) => {
    const ini = Date.parse(a[c.ini]);
    return { a, ini, fim: ini + (a[c.dur] || c.durPadrao) * MIN, semDuracao: !a[c.dur] };
  }).sort((x, y) => x.ini - y.ini || x.fim - y.fim);
  let maxFim = -Infinity, ant = null;
  for (const b of bs) {
    if (b.ini < maxFim) { b.conflito = true; if (ant) ant.conflito = true; }
    if (b.fim > maxFim) { maxFim = b.fim; ant = b; }
  }
  return bs;
}

/** Intervalos vazios entre shows seguidos = troca de palco. */
export function trocasDe(blocos) {
  const t = [];
  for (let i = 1; i < blocos.length; i++) {
    const fimAnt = Math.max(...blocos.slice(0, i).map((b) => b.fim));
    if (blocos[i].ini > fimAnt) t.push({ ini: fimAnt, fim: blocos[i].ini });
  }
  return t;
}

/** Faixa de horário de cada coluna (ms). */
export function faixas(evento, atracoes, passo) {
  const p = periodoEvento(evento);
  const show = blocosDe(atracoes, 'show'), pass = blocosDe(atracoes, 'passagem');
  let ini = p ? deStr(p.ini) : show.length ? show[0].ini : deStr(`${evento.data_evento}T20:00`);
  let fim = p?.fim ? deStr(p.fim) : ini + 8 * 60 * MIN;
  for (const b of show) { ini = Math.min(ini, b.ini); fim = Math.max(fim, b.fim); }
  const pIni0 = p ? deStr(p.ini) : ini;
  let pIni = pIni0 - 10 * 60 * MIN, pFim = pIni0;
  for (const b of pass) { pIni = Math.min(pIni, b.ini); pFim = Math.max(pFim, b.fim); }
  return {
    show: { ini: arred(ini, passo), fim: arred(fim, passo, Math.ceil), real: p },
    passagem: { ini: arred(pIni, passo), fim: arred(pFim, passo, Math.ceil) },
  };
}

/**
 * @param ctx { evento, atracoes: () => [], passo, salvar(a, campos), escolher(col, iniIso, durMin) , abrir(a) }
 */
export function montarLineup(box, ctx) {
  const passo = ctx.passo;
  const H = passo <= 5 ? 14 : 22;                     // altura de uma faixa (px)
  const fx = faixas(ctx.evento, ctx.atracoes(), passo);
  const p = fx.show.real;

  const coluna = (col) => {
    const f = fx[col], n = Math.max(1, Math.round((f.fim - f.ini) / (passo * MIN)));
    const bs = blocosDe(ctx.atracoes(), col);
    const y = (ms) => ((ms - f.ini) / (passo * MIN)) * H;
    const linhas = Array.from({ length: n }, (_, i) => {
      const t = f.ini + i * passo * MIN;
      const cheia = new Date(t).getMinutes() === 0;
      const fora = col === 'show' && p && (t < deStr(p.ini) || (p.fim && t >= deStr(p.fim)));
      return `<div class="lu-faixa${cheia ? ' cheia' : ''}${fora ? ' fora' : ''}" style="height:${H}px"><span>${hora(t)}</span></div>`;
    }).join('');
    const bloco = (b) => {
      const c = COLUNAS[col], min = Math.round((b.fim - b.ini) / MIN);
      return `<div class="lu-bloco lu-${col}${b.conflito ? ' conflito' : ''}" data-at="${b.a.id}" data-col="${col}" tabindex="0" role="button"
        style="top:${y(b.ini)}px;height:${Math.max(H, y(b.fim) - y(b.ini))}px"
        title="${esc(b.a.nome)} · ${hora(b.ini)}–${hora(b.fim)} (${min} min)${b.semDuracao ? ' · duração não informada' : ''}${b.conflito ? ' · horário encavalado com outra atração' : ''}&#10;Arraste para mudar o horário; puxe a borda de baixo para mudar a duração; clique para editar.">
        <b>${b.conflito ? '⚠ ' : ''}${esc(b.a.nome)}</b><span>${hora(b.ini)}–${hora(b.fim)} · ${min} min${b.semDuracao ? '?' : ''}</span>
        <i class="lu-alca" data-alca aria-hidden="true"></i></div>`;
    };
    const trocas = COLUNAS[col].troca ? trocasDe(bs).map((t) => `<div class="lu-troca" style="top:${y(t.ini)}px;height:${y(t.fim) - y(t.ini)}px"
      title="Troca de palco · ${hora(t.ini)}–${hora(t.fim)} (${Math.round((t.fim - t.ini) / MIN)} min)"><span>Troca de palco · ${Math.round((t.fim - t.ini) / MIN)} min</span></div>`).join('') : '';
    const fimEv = col === 'show' && p?.fim ? `<div class="lu-fim" style="top:${y(deStr(p.fim))}px">FIM · ${hora(deStr(p.fim))}</div>` : '';
    const iniEv = col === 'show' && p ? `<div class="lu-inicio" style="top:${y(deStr(p.ini))}px"></div>` : '';
    return `<section class="box lu-col">
      <div class="cab-box"><h3>${COLUNAS[col].titulo}</h3><span class="muted" style="font-size:12px">${dia(f.ini)} ${hora(f.ini)} → ${dia(f.fim) !== dia(f.ini) ? `${dia(f.fim)} ` : ''}${hora(f.fim)}</span></div>
      <div class="lu-grade" data-col="${col}" data-ini="${f.ini}" data-n="${n}" style="height:${n * H}px">
        <div class="lu-faixas">${linhas}</div>
        <div class="lu-trilha" data-trilha="${col}">${iniEv}${trocas}${bs.map(bloco).join('')}${fimEv}</div>
      </div></section>`;
  };

  box.innerHTML = `${p ? '' : `<div class="msg msg-info">Defina o horário de início e de término do evento em <a href="editar-evento.html?id=${ctx.evento.id}">Editar evento</a>: a grade de shows segue esse horário.</div>`}
    <div class="lu-colunas">${coluna('show')}${coluna('passagem')}</div>`;

  // ---------- clica e arrasta ----------
  let arr = null;
  const slotDe = (grade, clientY) => {
    const r = grade.getBoundingClientRect();
    return Math.max(0, Math.min(Number(grade.dataset.n), Math.floor((clientY - r.top) / H)));
  };
  box.querySelectorAll('.lu-trilha').forEach((tr) => tr.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const grade = tr.closest('.lu-grade'), col = grade.dataset.col, ini = Number(grade.dataset.ini);
    const blocoEl = e.target.closest('.lu-bloco');
    const s0 = slotDe(grade, e.clientY);
    e.preventDefault();
    tr.setPointerCapture(e.pointerId);
    if (blocoEl) {
      const a = ctx.atracoes().find((x) => x.id === Number(blocoEl.dataset.at));
      const c = COLUNAS[col], bIni = Date.parse(a[c.ini]);
      arr = { modo: e.target.closest('[data-alca]') ? 'duracao' : 'mover', el: blocoEl, a, col, s0, top0: blocoEl.offsetTop, h0: blocoEl.offsetHeight,
        bIni, dur: a[c.dur] || c.durPadrao, moveu: false };
    } else {
      const sel = Object.assign(document.createElement('div'), { className: `lu-sel lu-${col}` });
      tr.appendChild(sel);
      arr = { modo: 'novo', el: sel, col, s0, s1: s0, ini };
      desenharSel();
    }
    arr.grade = grade;
  }));
  function desenharSel() {
    const a = Math.min(arr.s0, arr.s1), b = Math.max(arr.s0, arr.s1) + 1;
    Object.assign(arr.el.style, { top: `${a * H}px`, height: `${(b - a) * H}px` });
    arr.el.textContent = `${hora(arr.ini + a * passo * MIN)}–${hora(arr.ini + b * passo * MIN)} · ${(b - a) * passo} min`;
  }
  function mover(e) {
    if (!arr) return;
    const s = slotDe(arr.grade, e.clientY), d = s - arr.s0;
    if (arr.modo === 'novo') { arr.s1 = Math.min(s, Number(arr.grade.dataset.n) - 1); desenharSel(); return; }
    if (d) arr.moveu = true;
    if (arr.modo === 'mover') {
      arr.el.style.top = `${arr.top0 + d * H}px`;
      arr.novoIni = arr.bIni + d * passo * MIN;
      arr.el.querySelector('span').textContent = `${hora(arr.novoIni)}–${hora(arr.novoIni + arr.dur * MIN)} · ${arr.dur} min`;
    } else {
      const nd = Math.max(passo, Math.round(arr.dur / passo) * passo + d * passo);
      arr.novaDur = nd;
      arr.el.style.height = `${(nd / passo) * H}px`;
      arr.el.querySelector('span').textContent = `${hora(arr.bIni)}–${hora(arr.bIni + nd * MIN)} · ${nd} min`;
    }
    if (arr.moveu) arr.el.classList.add('arrastando');
  }
  box.addEventListener('pointermove', mover);
  const soltar = async (e) => {
    if (!arr) return;
    mover(e);   // o último ponto conta mesmo sem pointermove no caminho
    const x = arr; arr = null;
    const c = COLUNAS[x.col] || {};
    if (x.modo === 'novo') {
      const a = Math.min(x.s0, x.s1), b = Math.max(x.s0, x.s1) + 1;
      const ok = await ctx.escolher(x.col, new Date(x.ini + a * passo * MIN).toISOString(), (b - a) * passo);
      if (!ok) x.el.remove();
      return;
    }
    if (!x.moveu) return ctx.abrir(x.a);
    if (x.modo === 'mover') await ctx.salvar(x.a, { [c.ini]: new Date(x.novoIni).toISOString() });
    else await ctx.salvar(x.a, { [c.dur]: x.novaDur });
  };
  box.addEventListener('pointerup', soltar);
  box.addEventListener('pointercancel', () => { if (arr) { arr = null; ctx.redesenhar(); } });
  box.addEventListener('keydown', (e) => {
    const b = e.target.closest('.lu-bloco');
    if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ctx.abrir(ctx.atracoes().find((x) => x.id === Number(b.dataset.at))); }
  });
}

/** Linhas da lineup para copiar/imprimir: [{ hora, nome }] em faixas iguais, como a planilha. */
export function linhasLineup(evento, atracoes, col, passo) {
  const f = faixas(evento, atracoes, passo)[col];
  const bs = blocosDe(atracoes, col), trocas = COLUNAS[col].troca ? trocasDe(bs) : [];
  const out = [];
  for (let t = f.ini; t < f.fim; t += passo * MIN) {
    const b = bs.filter((x) => x.ini <= t && t < x.fim);
    out.push({ hora: hora(t), nome: b.length ? b.map((x) => x.a.nome).join(' + ') : trocas.some((x) => x.ini <= t && t < x.fim) ? 'Troca de palco' : '' });
  }
  if (col === 'show' && f.real?.fim) out.push({ hora: hora(deStr(f.real.fim)), nome: 'FIM' });
  return out;
}
