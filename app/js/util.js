// Utilidades comuns: datas (D-x), textos e status.

/** Resposta do Supabase: devolve os dados ou lança o erro. */
export const ok = (r) => { if (r.error) throw r.error; return r.data; };

/** Todas as linhas de uma busca grande: o banco devolve no máximo 1.000 por vez. `pagina(de, ate)` = a busca com ordem fixa e `.range(de, ate)`. */
export async function lerTudo(pagina, porVez = 1000) {
  const linhas = [];
  for (let de = 0; ; de += porVez) {
    const lote = ok(await pagina(de, de + porVez - 1));
    linhas.push(...lote);
    if (lote.length < porVez) return linhas;
  }
}

/** Escapa texto para colocar em HTML. */
export function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Data de hoje (ou de `d`) no fuso do navegador, como 'AAAA-MM-DD'. */
export function hoje(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const dia = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));

/** Dias de `a` até `b` (datas 'AAAA-MM-DD'). */
export function diasEntre(a, b) {
  return Math.round((dia(b) - dia(a)) / 86400000);
}

/** Soma dias a uma data 'AAAA-MM-DD'. */
export function somarDias(iso, n) {
  return new Date(dia(iso) + n * 86400000).toISOString().slice(0, 10);
}

/** Dia relativo ao evento: D-12, D0, D+3. */
export function dx(n) {
  return n === 0 ? 'D0' : n < 0 ? `D${n}` : `D+${n}`;
}

/** 'AAAA-MM-DD' → '26/11/2026'. */
export const dataBr = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');

/** Data e hora (timestamptz) → '14:20' e '26/11, 14:20'. */
export const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
export const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Data e hora local (campo datetime-local) → timestamptz, ou null se vazia. */
export const paraIso = (v) => (v ? new Date(v).toISOString() : null);
/** 'AAAA-MM-DDTHH:MM' de agora, no horário local (para <input type="datetime-local">). */
export function agoraLocal() {
  const d = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
}

/** 'AAAA-MM-DD' → '26/11' (ou '26/11/2027' se for de outro ano). */
export function dataCurta(iso, h = hoje()) {
  if (!iso) return '';
  const [a, m, d] = iso.split('-');
  return a === h.slice(0, 4) ? `${d}/${m}` : `${d}/${m}/${a}`;
}

/** Data e hora (timestamptz) → 'hoje 14:20', 'ontem 09:10' ou '26/11' (completa com hora em quandoCompleto). */
export function quandoFoi(ts) {
  if (!ts) return '';
  const d = new Date(ts), h = new Date(); h.setHours(0, 0, 0, 0);
  const dias = Math.round((h - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
  const as = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  if (dias <= 0) return `hoje ${as}`;
  if (dias === 1) return `ontem ${as}`;
  return d.toLocaleDateString('pt-BR', d.getFullYear() === h.getFullYear() ? { day: '2-digit', month: '2-digit' } : { day: '2-digit', month: '2-digit', year: '2-digit' });
}
export const quandoCompleto = (ts) => (ts ? new Date(ts).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/** Ex.: 'quarta-feira, 26 de novembro'. */
export function dataPorExtenso(d = new Date()) {
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Quanto falta para o evento: D-12, Hoje, Em andamento (vários dias) ou D+3 (já passou). */
export function faltam(ev, h = hoje()) {
  const n = diasEntre(h, ev.data_evento);
  if (n > 0) return { texto: `D-${n}` };
  if (n === 0) return { texto: 'Hoje', tag: 'info' };
  if ((ev.data_fim || ev.data_evento) >= h) return { texto: 'Em andamento', tag: 'ok' };
  return { texto: `D+${-n}` };
}

/** Hora 'HH:MM:SS' → 'HH:MM'. */
export const hhmm = (t) => (t ? String(t).slice(0, 5) : '');

/** Início e fim do evento como 'AAAA-MM-DDTHH:MM' (hora local). Término: data_fim (ou dia 0) às hora_fim; se não passar do início, dia seguinte. */
export function periodoEvento(e) {
  if (!e?.hora_inicio) return null;
  const ini = `${e.data_evento}T${hhmm(e.hora_inicio)}`;
  if (!e.hora_fim) return { ini, fim: null };
  const base = e.data_fim || e.data_evento;
  let fim = `${base}T${hhmm(e.hora_fim)}`;
  if (fim <= ini) fim = `${somarDias(base, 1)}T${hhmm(e.hora_fim)}`;
  return { ini, fim };
}

/** Ex.: '22:00 às 08:00 (dia seguinte)'. Vazio se não tiver horário. */
export function horarioEvento(e) {
  if (!e?.hora_inicio && !e?.hora_fim) return '';
  const p = periodoEvento(e);
  const vira = p?.fim && p.fim.slice(0, 10) !== (e.data_fim || e.data_evento);
  return `${hhmm(e.hora_inicio) || '?'} às ${hhmm(e.hora_fim) || '?'}${vira ? ' (dia seguinte)' : ''}`;
}

export const STATUS_EVENTO = {
  planejamento: { nome: 'Planejamento', tag: '' },
  montagem: { nome: 'Montagem', tag: 'info' },
  operacao: { nome: 'Operação', tag: 'ok' },
  desmontagem: { nome: 'Desmontagem', tag: 'warn' },
  encerrado: { nome: 'Encerrado', tag: '' },
  cancelado: { nome: 'Cancelado', tag: 'bad' },
};

export const FASE = { montagem: 'Montagem', operacao: 'Operação', desmontagem: 'Desmontagem' };
export const PERIODO = { manha: 'manhã', tarde: 'tarde', noite: 'noite' };

export const PAPEL = {
  gestor: 'Gestor', planejamento: 'Planejamento', arquiteto: 'Arquiteto',
  produtor_bar: 'Produtor de bar', produtor_palco: 'Produtor de palco',
  produtor_geral: 'Produtor geral', produtor_logistica: 'Produtor de logística',
  produtor_mao_obra: 'Produtor de mão de obra', produtor_estrutural: 'Produtor estrutural', freelance: 'Freelancer',
};

/** Aviso de uma tela para a próxima (ex.: "Evento criado"). */
export function avisar(texto) { try { sessionStorage.setItem('backstage-aviso', texto); } catch {} }
export function lerAviso() {
  try { const t = sessionStorage.getItem('backstage-aviso'); sessionStorage.removeItem('backstage-aviso'); return t; } catch { return null; }
}

// ---------- Planilha ----------
/** Nome de cada memória de cálculo (código = tipo_memoria = módulo do checklist). */
export const MEMORIAS = {
  piso_fechamento: 'Piso e fechamentos', gradil_tenda: 'Gradil e tendas', barricada: 'Barricadas',
  banheiro: 'Banheiros químicos', painel_led: 'Painel de LED', com_visual: 'Comunicação visual',
  forracao: 'Forração', cenografia: 'Cenografia geral', mesas_cadeiras: 'Mesas e cadeiras', mobilia: 'Mobília',
};
/** Memórias que calculam o valor em R$ (as demais só dão a quantidade). */
export const MEMORIA_COM_VALOR = new Set(['com_visual', 'forracao', 'cenografia', 'piso_fechamento', 'gradil_tenda', 'banheiro']);

export const STATUS_ETAPA = {
  pendente: { nome: 'Pendente', tag: '' },
  em_andamento: { nome: 'Em andamento', tag: 'info' },
  concluido: { nome: 'Concluído', tag: 'ok' },
  cancelado: { nome: 'Cancelado', tag: 'bad' },
};

export const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const numFmt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 });
/** Número, ou zero se vazio ou inválido. */
export const numero = (v) => Number(v) || 0;
/** 1234.5 → "1.234,5" */
export const numBr = (n) => (n == null || n === '' ? '' : numFmt.format(Number(n)));
const dinFmt = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1234.5 → "1.234,50" (valor em reais, sem o R$) */
export const dinBr = (n) => (n == null || n === '' ? '' : dinFmt.format(Number(n)));
/**
 * Lê número no jeito brasileiro: "1.234,50" → 1234.5 · "20.000" → 20000 · "1.500.000" → 1500000 ·
 * "12,5" → 12.5 · "1234.5" → 1234.5 (ponto como decimal só quando não parece milhar) ; vazio → null ; inválido → NaN
 */
export function lerNumero(txt) {
  let s = String(txt ?? '').trim().replace(/^R\$\s*/, '').replace(/\s/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); // ponto de milhar
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Situação do valor do item da planilha (migration 5). */
export const SITUACAO = {
  sem_valor: { nome: 'Sem valor' },
  estimado: { nome: 'Estimado' },
  orcado: { nome: 'Orçado' },
  aprovado: { nome: 'Aprovado' },
  contratado: { nome: 'Contratado' },
  pagamento_solicitado: { nome: 'Pagamento solicitado' },
  concluido: { nome: 'Concluído' },
  cancelado: { nome: 'Cancelado' },
};
/** Aprovado, contratado ou com pagamento solicitado: valor fechado (só gestor/planejamento mexem no valor). */
export const FECHADO = new Set(['aprovado', 'contratado', 'pagamento_solicitado', 'concluido']);
/** Acima deste valor (R$) o item precisa de contrato formalizado. */
export const LIMITE_CONTRATO = 2000;
