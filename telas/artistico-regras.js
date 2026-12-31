// Regras do Artístico: nomes, datas, ordem das listas, custos do artista e a roomlist que vai e volta do Excel.
import { diasEntre, dx, FECHADO, SITUACAO } from '../app/js/util.js';
import { semAcento } from './comum/texto.js';

export const TIPO_ATRACAO = { artistico: 'Artístico', staff: 'Staff', fornecedor: 'Fornecedor', esportivo: 'Esportivo' };
export const TIPO_QUARTO = { single: 'Single', duplo: 'Duplo', triplo: 'Triplo', quadruplo: 'Quádruplo' };
export const VEICULO = { carro: 'Carro', van: 'Van', onibus: 'Ônibus', aviao: 'Avião' };
export const TRECHO = {
  chegada_cidade: 'Chegada na cidade', ida_passagem_som: 'Ida passagem de som', volta_passagem_som: 'Volta passagem de som',
  ida_show: 'Ida show', volta_show: 'Volta show', saida_cidade: 'Saída da cidade',
};
const ORDEM_TRECHO = Object.keys(TRECHO);

// ---------- datas (o banco guarda em UTC; a tela mostra e recebe na hora do navegador) ----------
/** Data e hora no formato do campo do navegador: 2026-12-13T22:00. */
export const paraLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
export const deLocal = (v) => (v ? new Date(v).toISOString() : null);
export const horaBr = (iso) => paraLocal(iso).slice(11, 16);
export const diaMes = (data) => (data ? data.slice(0, 10).split('-').reverse().slice(0, 2).join('/') : '');
export const dataHoraBr = (iso) => (iso ? `${diaMes(paraLocal(iso))} ${horaBr(iso)}` : '—');
/** 13/12 22:00 · D0 */
export const quando = (iso, dataEvento) => (iso ? `${dataHoraBr(iso)} · ${dx(diasEntre(dataEvento, paraLocal(iso).slice(0, 10)))}` : '—');
/** Hora da chegada; com o dia só se for outro dia. */
export const chegada = ({ saida_em: s, chegada_em: c }) => (c && s && paraLocal(s).slice(0, 10) === paraLocal(c).slice(0, 10) ? horaBr(c) : dataHoraBr(c));
export const noites = ({ checkin, checkout }) => (checkin && checkout ? diasEntre(checkin, checkout) : null);

// ---------- ordem das listas (sem data vai para o fim) ----------
const porData = (campo) => (x, y) => (x[campo] || '9').localeCompare(y[campo] || '9');
export const atracoesEmOrdem = (lista) => [...lista].sort((a, b) => porData('show_em')(a, b) || a.ordem - b.ordem || a.nome.localeCompare(b.nome));
/** O que é de uma atração, já em ordem. */
export const daAtracao = (dados, id) => {
  const dela = (lista) => lista.filter((x) => x.atracao_id === id);
  return {
    custos: dela(dados.custos).sort((x, y) => (x.ordem ?? 0) - (y.ordem ?? 0) || x.id - y.id),
    hospedagens: dela(dados.hospedagens).sort((x, y) => porData('checkin')(x, y) || x.id - y.id),
    transportes: dela(dados.transportes).sort((x, y) => porData('saida_em')(x, y) || ORDEM_TRECHO.indexOf(x.trecho) - ORDEM_TRECHO.indexOf(y.trecho)),
  };
};
/** O que some junto com a atração, para avisar antes de apagar. */
export const vaiJunto = ({ custos, hospedagens, transportes }) => [
  custos.length && `${custos.length} itens de custo da planilha (e as tarefas deles)`,
  hospedagens.length && `${hospedagens.length} hospedagem(ns) com a roomlist`,
  transportes.length && `${transportes.length} trecho(s)`,
].filter(Boolean).join(', ');

// ---------- atração ----------
/** O que está errado no formulário da atração, ou nada. */
export const erroNaAtracao = (r) => ([r.duracao_min, r.passagem_som_min].some((v) => v != null && !(v > 0)) ? 'A duração precisa ser maior que zero.' : null);
const inteiro = (n) => (n ? Math.round(n) : null);
export const camposDaAtracao = (r) => ({ ...r, duracao_min: inteiro(r.duracao_min), passagem_som_min: inteiro(r.passagem_som_min) });

// ---------- custos do artista (itens da planilha) ----------
export const naoNecessario = (c) => c.situacao === 'cancelado';
/** Não necessário não soma. */
export const totalDo = (c) => (naoNecessario(c) ? 0 : Number(c.valor_total) || 0);
export const soma = (custos) => custos.reduce((s, c) => s + totalDo(c), 0);
/** Aprovado ou adiante: só gestor e planejamento mexem. */
export const travado = (c, admin) => FECHADO.has(c.situacao) && !admin;
/** Situações que a pessoa pode escolher para o item: [[código, nome]]. */
export const situacoesPara = (c, admin) => Object.entries(SITUACAO).filter(([k]) => k !== 'cancelado' && (admin || !FECHADO.has(k) || k === c.situacao)).map(([k, s]) => [k, s.nome]);

/** Campos do item a partir da janela de valores: lançar valor num item Sem valor passa a Estimado (liberado para negociar). */
export function camposDoCusto(c, r) {
  const campos = { fornecedor_nome: r.fornecedor_nome, quantidade: r.quantidade ?? 0, frequencia: r.frequencia ?? 1, valor_unitario: r.valor_unitario ?? 0 };
  const temValor = campos.quantidade * campos.frequencia * campos.valor_unitario > 0;
  const situacao = r.situacao === 'sem_valor' && c.situacao === 'sem_valor' && temValor ? 'estimado' : r.situacao;
  return situacao === c.situacao ? campos : { ...campos, situacao };
}
/** Situação depois de tocar em Necessário / Não necessário. Quem não vê valores (freelancer) decide pela quantidade. */
export function trocarNecessario(c, veValores) {
  if (!naoNecessario(c)) return 'cancelado';
  return Number(c.quantidade) * Number(c.frequencia) * (veValores ? Number(c.valor_unitario) : 1) > 0 ? 'estimado' : 'sem_valor';
}

// ---------- transporte ----------
/** Primeiro trecho que a atração ainda não tem. */
export const proximoTrecho = (transportes) => ORDEM_TRECHO.find((k) => !transportes.some((t) => t.trecho === k)) || ORDEM_TRECHO[0];
/** Sugestão de veículo, origem e destino de um trecho novo. */
export const sugestaoDoTrecho = (trecho) => ({
  veiculo: trecho.endsWith('_cidade') ? 'aviao' : 'van', origem: trecho.startsWith('volta_') ? 'Evento' : '', destino: trecho.startsWith('ida_') ? 'Evento' : '',
});
export const camposDoTrecho = (r) => ({ ...r, fornecedor_id: r.fornecedor_id ? Number(r.fornecedor_id) : null, passageiros: r.passageiros == null ? null : Math.round(r.passageiros) });

// ---------- roomlist ----------
const QUARTOS = [[/^(single|sgl|solteiro|individual|1)/, 'single'], [/^(duplo|dbl|double|casal|twin|2)/, 'duplo'], [/^(triplo|tpl|triple|3)/, 'triplo'], [/^(quadruplo|quad|4)/, 'quadruplo']];
const quarto = (v) => QUARTOS.find(([escrito]) => escrito.test(semAcento(v).trim()))?.[1] ?? null;

/** Texto copiado do Excel (várias colunas ou linhas), e não um nome só. */
export const ehTabela = (texto) => /\n|\t/.test(texto.trim());

/** Lê a roomlist colada do Excel (ou texto com ; ou tab): Hóspede · Função · Tipo de quarto · Nº quarto. */
export const lerRoomlist = (texto) => String(texto || '').split(/\r?\n/).map((l) => l.split(l.includes('\t') ? '\t' : ';').map((c) => c.trim()))
  .filter(([nome]) => nome && !/^(hospede|nome)$/.test(semAcento(nome)))
  .map(([hospede, funcao, tipo, numero]) => ({ hospede, funcao: funcao || null, tipo_quarto: quarto(tipo), numero_quarto: numero || null }));

/** 2 single · 1 duplo */
export const quartosPorTipo = (hospedes) => Object.entries(TIPO_QUARTO).map(([k, nome]) => [hospedes.filter((r) => r.tipo_quarto === k).length, nome.toLowerCase()])
  .filter(([n]) => n).map((x) => x.join(' ')).join(' · ');

const comAno = (data) => (data ? data.slice(0, 10).split('-').reverse().join('/') : '—');
/** Arquivo para o hotel: { nome, texto } de um CSV com ; que abre direto no Excel. */
export function arquivoRoomlist({ evento, atracao, hotel = 'Hotel', hospedagem: h, hospedes }) {
  const celula = (v) => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const linhas = [
    [`Roomlist · ${hotel}`, `${evento} · ${atracao}${h.quem ? ` (${h.quem})` : ''}`, `Check-in ${comAno(h.checkin)} · Check-out ${comAno(h.checkout)}`], [],
    ['Hóspede', 'Função', 'Tipo de quarto', 'Nº quarto'], ...hospedes.map((r) => [r.hospede, r.funcao, TIPO_QUARTO[r.tipo_quarto], r.numero_quarto]),
  ];
  return { nome: `roomlist-${semAcento(`${hotel}-${atracao}`).replace(/[^\w-]+/g, '-')}.csv`, texto: `\ufeff${linhas.map((l) => `${l.map(celula).join(';')}\r\n`).join('')}` };
}
