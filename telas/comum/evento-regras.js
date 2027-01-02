// Contas do formulário de evento (Novo, Editar e Importar), sem tela nem banco.
import { horarioEvento } from '../../app/js/util.js';

export const EVENTO_VAZIO = { nome: '', contratante: '', local: '', cidade: '', data_evento: '', data_fim: '', hora_inicio: '', hora_fim: '', publico_estimado: '', exige_contratos: false };

const PRIMEIRO_ANO = 2025;   // os eventos do sistema começam aqui

/** Ano do evento: o do dia 0, mesmo que ele termine no ano seguinte. */
export const anoDe = (evento) => Number(evento.data_evento.slice(0, 4));

/** Anos para escolher: de 2025 ao atual, mais os que tiverem evento. */
export function anosDe(eventos, anoAtual) {
  const todos = new Set(eventos.map(anoDe));
  for (let a = PRIMEIRO_ANO; a <= anoAtual; a++) todos.add(a);
  return [...todos].sort((a, b) => a - b);
}

const semPontos = (v) => String(v ?? '').replace(/\./g, '');

/** Público digitado ("8.000") como número; vazio = 0. */
export const publicoDe = (evento) => Number(semPontos(evento.publico_estimado));

/** Dimensionamento pelo público: sempre arredonda para cima. */
export function dimensionar(publico, parametros) {
  if (!(publico > 0)) return [];
  return [...parametros].sort((a, b) => a.ordem - b.ordem)
    .map((p) => ({ nome: p.nome, unidade: p.unidade, valor: Math.ceil(publico / Number(p.pessoas_por_unidade)) }));
}

/** Valida os dados do evento. Devolve { campo: mensagem }. */
export function validarDados(d) {
  const e = {};
  if (!d.nome.trim()) e.nome = 'Dê um nome ao evento.';
  if (!d.data_evento) e.data_evento = 'Informe a data do evento (dia 0).';
  else {
    const ano = anoDe(d), agora = new Date().getFullYear();
    if (ano < PRIMEIRO_ANO || ano > agora + 5) e.data_evento = `Confira o ano (${ano}).`;
  }
  if (d.hora_fim && !d.hora_inicio) e.hora_inicio = 'Informe também o horário de início.';
  if (d.data_fim && d.data_evento && d.data_fim < d.data_evento) e.data_fim = 'O término não pode ser antes do início.';
  if (!/^\d*$/.test(semPontos(d.publico_estimado))) e.publico_estimado = 'Use só números.';
  return e;
}

/** Dados para alterar um evento: texto aparado, público sem pontos, vazios como null. */
export function limparDados(d) {
  const t = (v) => String(v ?? '').trim() || null;
  return {
    nome: d.nome.trim(), contratante: t(d.contratante), local: t(d.local), cidade: t(d.cidade),
    data_evento: d.data_evento, data_fim: d.data_fim || null,
    hora_inicio: d.hora_inicio || null, hora_fim: d.hora_fim || null,
    publico_estimado: semPontos(d.publico_estimado) === '' ? null : publicoDe(d),
    exige_contratos: !!d.exige_contratos,
  };
}

/** Dados para criar um evento: as funções do banco tratam os vazios. */
export const paraCriar = (d) => ({ ...d, nome: d.nome.trim(), publico_estimado: semPontos(d.publico_estimado) });

/** '06/03/2027 a 07/03/2027 · 22:00 às 08:00'. */
export function datasDoEvento(e) {
  const f = (iso) => iso.split('-').reverse().join('/');
  const datas = e.data_fim && e.data_fim !== e.data_evento ? `${f(e.data_evento)} a ${f(e.data_fim)}` : f(e.data_evento);
  return [datas, horarioEvento(e)].filter(Boolean).join(' · ');
}
