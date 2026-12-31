// Contas da Lineup: blocos, conflitos, trocas de palco, faixas de horário e o que o arrastar muda.
import { periodoEvento } from '../app/js/util.js';

export const MIN = 60000;
export const PASSOS = [5, 10, 15, 30];

/** As duas colunas da grade: shows (início → término do evento) e passagens de som (antes do início). */
export const COLUNAS = {
  show: { titulo: 'Shows', ini: 'show_em', dur: 'duracao_min', durPadrao: 60, troca: true },
  passagem: { titulo: 'Passagens de som', ini: 'passagem_som_em', dur: 'passagem_som_min', durPadrao: 30, troca: false },
};

// ---------- horas locais (ms) ----------
const dois = (n) => String(n).padStart(2, '0');
const deTexto = (s) => new Date(s).getTime();   // 'AAAA-MM-DDTHH:MM' local → ms
export const hora = (ms) => { const d = new Date(ms); return `${dois(d.getHours())}:${dois(d.getMinutes())}`; };
export const dia = (ms) => { const d = new Date(ms); return `${dois(d.getDate())}/${dois(d.getMonth() + 1)}`; };
const naFaixa = (ms, passo, arredondar) => arredondar(ms / (passo * MIN)) * passo * MIN;

/** Blocos de uma coluna, em ordem, com conflito (horário encavalado) marcado. */
export function blocosDe(atracoes, col) {
  const c = COLUNAS[col];
  const blocos = atracoes.filter((a) => a[c.ini]).map((a) => {
    const ini = Date.parse(a[c.ini]), dur = a[c.dur] || c.durPadrao;
    return { a, ini, dur, fim: ini + dur * MIN, semDuracao: !a[c.dur] };
  }).sort((x, y) => x.ini - y.ini || x.fim - y.fim);
  let anterior = null;   // o que termina mais tarde até aqui
  for (const b of blocos) {
    if (anterior && b.ini < anterior.fim) { b.conflito = true; anterior.conflito = true; }
    if (!anterior || b.fim > anterior.fim) anterior = b;
  }
  return blocos;
}

/** Intervalos vazios entre shows seguidos = troca de palco. */
export function trocasDe(blocos) {
  const trocas = [];
  let fim = blocos[0]?.fim;
  for (const b of blocos.slice(1)) {
    if (b.ini > fim) trocas.push({ ini: fim, fim: b.ini, min: Math.round((b.ini - fim) / MIN) });
    fim = Math.max(fim, b.fim);
  }
  return trocas;
}

/** Faixa de horário de cada coluna e o período do evento (nulo sem horário marcado), em ms. */
export function faixas(evento, atracoes, passo) {
  const p = periodoEvento(evento);
  const periodo = p && { ini: deTexto(p.ini), fim: p.fim ? deTexto(p.fim) : null };
  const shows = blocosDe(atracoes, 'show'), passagens = blocosDe(atracoes, 'passagem');
  const abrir = (ini, fim, blocos) => ({
    ini: naFaixa(Math.min(ini, ...blocos.map((b) => b.ini)), passo, Math.floor), fim: naFaixa(Math.max(fim, ...blocos.map((b) => b.fim)), passo, Math.ceil),
  });
  const inicio = periodo?.ini ?? shows[0]?.ini ?? deTexto(`${evento.data_evento}T20:00`);
  return { periodo, show: abrir(inicio, periodo?.fim ?? inicio + 8 * 60 * MIN, shows), passagem: abrir(inicio - 10 * 60 * MIN, inicio, passagens) };
}

/**
 * Horário que o arrastar está marcando: { ini, dur }.
 * modo: 'novo' (ini é o começo da grade), 'mover' ou 'duracao' (ini e dur são os do bloco); de, ate: faixas onde o dedo começou e está.
 */
export function arrastado({ modo, ini, dur, de, ate }, passo) {
  if (modo === 'novo') return { ini: ini + Math.min(de, ate) * passo * MIN, dur: (Math.abs(ate - de) + 1) * passo };
  if (modo === 'mover') return { ini: ini + (ate - de) * passo * MIN, dur };
  return { ini, dur: Math.max(passo, (Math.round(dur / passo) + ate - de) * passo) };
}

/** Linhas da lineup, em faixas iguais como na planilha: [{ hora, nome }]. */
export function linhasLineup(evento, atracoes, col, passo) {
  const { periodo, [col]: f } = faixas(evento, atracoes, passo);
  const blocos = blocosDe(atracoes, col), trocas = COLUNAS[col].troca ? trocasDe(blocos) : [];
  const linhas = [];
  for (let t = f.ini; t < f.fim; t += passo * MIN) {
    const agora = (x) => x.ini <= t && t < x.fim;
    linhas.push({ hora: hora(t), nome: blocos.filter(agora).map((b) => b.a.nome).join(' + ') || (trocas.some(agora) ? 'Troca de palco' : '') });
  }
  if (col === 'show' && periodo?.fim) linhas.push({ hora: hora(periodo.fim), nome: 'FIM' });
  return linhas;
}

/** As duas colunas lado a lado, para colar no Excel. */
export function lineupParaExcel(evento, atracoes, passo) {
  const shows = linhasLineup(evento, atracoes, 'show', passo), passagens = linhasLineup(evento, atracoes, 'passagem', passo);
  const linhas = Array.from({ length: Math.max(shows.length, passagens.length) }, (_, i) => [shows[i]?.hora, shows[i]?.nome, '', passagens[i]?.hora, passagens[i]?.nome]);
  return [[evento.nome, '', '', 'Passagens de som'], ['Horário', 'Show', '', 'Horário', 'Passagem'], ...linhas].map((l) => l.map((c) => c ?? '').join('\t')).join('\n');
}
