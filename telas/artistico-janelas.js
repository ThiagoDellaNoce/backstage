// Janelas do Artístico: atração, valores de um item, hospedagem, roomlist, trecho e a da grade. Não gravam: devolvem os campos, 'apagar' ou nada.
import { abrirJanela } from '../app/js/janela.js';
import { pode } from '../app/js/permissoes.js';
import { esc, paraIso, somarDias } from '../app/js/util.js';
import { dataHoraBr, horaBr, paraLocal, proximoTrecho, situacoesPara, sugestaoDoTrecho, TIPO_ATRACAO, TRECHO, VEICULO } from './artistico-regras.js';
import { COLUNAS, MIN } from './lineup-regras.js';

const TIPO_INPUT = { num: 'number', date: 'date', datetime: 'datetime-local' };
const ler = { num: (v) => (v === '' ? null : Number(v)), datetime: paraIso };

function entrada({ n, tipo, v, opcoes, ph = '', lista }) {
  const nome = `id="f-${n}" name="${n}"`, valor = v ?? '';
  if (tipo === 'select') return `<select ${nome}>${opcoes.map(([k, t]) => `<option value="${esc(k)}"${String(k) === String(valor) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  if (tipo === 'area') return `<textarea ${nome} rows="8" placeholder="${esc(ph)}">${esc(valor)}</textarea>`;
  return `<input ${nome} type="${TIPO_INPUT[tipo] || 'text'}"${tipo === 'num' ? ' step="any" min="0"' : ''} value="${esc(valor)}" placeholder="${esc(ph)}"${lista ? ` list="l-${n}"` : ''}>
    ${lista ? `<datalist id="l-${n}">${lista.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`;
}

/**
 * campos: [{ n: nome, rot: rótulo, tipo: num|select|date|datetime|area, v: valor, opcoes: [[valor, nome]], lista: sugestões, ph, dica, largo, obrig, so: (valor) => boolean }]
 * so: só aparece (e só é obrigatório) quando devolve verdadeiro. aoMudar: { [campo]: (valor) => { [outro campo]: novo valor } }.
 */
function formulario(titulo, campos, { apagar = false, botao = apagar ? 'Salvar' : 'Adicionar', aoMudar = {} } = {}) {
  return abrirJanela({
    titulo,
    rodape: `${apagar && pode('apagar') ? '<button type="button" class="btn btn-ghost" data-apagar style="margin-right:auto;color:var(--danger)">Apagar</button>' : ''}<button type="button" class="btn btn-ghost" data-nao>Cancelar</button><button type="button" class="btn btn-primary" data-sim>${botao}</button>`,
  }, (corpo, fechar, janela) => {
    corpo.innerHTML = `<div class="form-grid">${campos.map((c) => `<div class="campo${c.largo ? ' largo' : ''}" data-campo="${c.n}">
      <label for="f-${c.n}">${esc(c.rot)}${c.obrig ? ' *' : ''}</label>${entrada(c)}${c.dica ? `<span class="dica">${c.dica}</span>` : ''}</div>`).join('')}</div>
      <div class="msg msg-erro" role="alert" hidden></div>`;
    const el = (n) => corpo.querySelector(`[name="${n}"]`), valor = (n) => el(n).value.trim();
    const mostrarCampos = () => campos.forEach((c) => { if (c.so) corpo.querySelector(`[data-campo="${c.n}"]`).hidden = !c.so(valor); });
    mostrarCampos();
    corpo.addEventListener('change', (e) => {
      for (const [n, v] of Object.entries(aoMudar[e.target.name]?.(valor) ?? {})) el(n).value = v;
      mostrarCampos();
    });
    corpo.querySelector('input, select, textarea').focus();
    janela.querySelector('[data-nao]').addEventListener('click', () => fechar());
    janela.querySelector('[data-apagar]')?.addEventListener('click', () => fechar('apagar'));
    janela.querySelector('[data-sim]').addEventListener('click', () => {
      const falta = campos.find((c) => c.obrig && !valor(c.n) && (!c.so || c.so(valor)));
      if (falta) {
        const erro = corpo.querySelector('.msg-erro');
        erro.textContent = `Preencha ${falta.rot.toLowerCase()}.`; erro.hidden = false;
        el(falta.n).focus();
        return;
      }
      fechar(Object.fromEntries(campos.map((c) => [c.n, (ler[c.tipo] ?? ((v) => v || null))(valor(c.n))])));
    });
  });
}

/** a: a atração a editar; sem ela, uma nova. */
export const janelaAtracao = (a) => formulario(a ? `Editar ${a.nome}` : 'Nova atração', [
  { n: 'nome', rot: 'Nome', v: a?.nome, obrig: true, largo: true, ph: 'Ex.: Banda X' },
  { n: 'tipo', rot: 'Tipo', tipo: 'select', opcoes: Object.entries(TIPO_ATRACAO), v: a?.tipo || 'artistico' },
  { n: 'passagem_som_em', rot: 'Passagem de som', tipo: 'datetime', v: paraLocal(a?.passagem_som_em) },
  { n: 'passagem_som_min', rot: 'Duração da passagem (min)', tipo: 'num', v: a?.passagem_som_min },
  { n: 'show_em', rot: 'Show', tipo: 'datetime', v: paraLocal(a?.show_em) },
  { n: 'duracao_min', rot: 'Duração do show (min)', tipo: 'num', v: a?.duracao_min },
  { n: 'contato_producao', rot: 'Contato da produção', v: a?.contato_producao },
  { n: 'telefone_producao', rot: 'Telefone da produção', v: a?.telefone_producao },
], { apagar: !!a });

const DICA_QUANTIDADE = { hotel: 'Nº de quartos.', van: 'Nº de vans.', onibus: 'Nº de ônibus.', aerea: 'Nº de passagens (trechos).', alimentacao: 'Nº de pessoas.' };

/** Valores de um item da planilha. fornecedores: nomes para sugerir. */
export const janelaCusto = (c, { admin, fornecedores }) => formulario(`${c.item_nome} · ${c.descritivo || ''}`, [
  { n: 'fornecedor_nome', rot: 'Fornecedor', v: c.fornecedor_nome, largo: true, ph: 'Ex.: Hotel Centro, Viação X', lista: fornecedores },
  { n: 'quantidade', rot: `Quantidade (${c.unidade || 'UND'})`, tipo: 'num', v: c.quantidade ?? 0, dica: DICA_QUANTIDADE[c.artistico] },
  { n: 'frequencia', rot: 'Diárias', tipo: 'num', v: c.frequencia ?? 1, dica: 'Total = quantidade × diárias × unitário.' },
  { n: 'valor_unitario', rot: 'Valor unitário (R$)', tipo: 'num', v: Number(c.valor_unitario) || '' },
  { n: 'situacao', rot: 'Situação', tipo: 'select', opcoes: situacoesPara(c, admin), v: c.situacao, dica: admin ? '' : 'Aprovar é com gestor/planejamento (pela tarefa Aprovar).' },
], { botao: 'Salvar' });

/** h: a hospedagem a editar. hoteis: os que dá para escolher; quem: sugestão para uma nova. Hotel '__novo' vem com novo_nome e novo_cidade. */
export const janelaHospedagem = (h, { evento, hoteis, criaHotel, quem }) => {
  const hotelNovo = (valor) => valor('hotel_id') === '__novo';
  return formulario(h ? 'Editar hospedagem' : 'Nova hospedagem', [
    { n: 'hotel_id', rot: 'Hotel', tipo: 'select', v: h?.hotel_id, largo: true, dica: criaHotel ? '' : 'Hotel novo: peça ao gestor ou ao planejamento para cadastrar.',
      opcoes: [...hoteis.map((x) => [x.id, x.cidade ? `${x.nome} · ${x.cidade}` : x.nome]), ...(criaHotel ? [['__novo', '+ Cadastrar hotel…']] : [])] },
    { n: 'novo_nome', rot: 'Nome do hotel', obrig: true, so: hotelNovo },
    { n: 'novo_cidade', rot: 'Cidade', v: evento.cidade, so: hotelNovo },
    { n: 'quem', rot: 'Quem', v: h?.quem ?? quem, ph: 'Artista, equipe, técnicos…' },
    { n: 'observacao', rot: 'Observação', v: h?.observacao },
    { n: 'checkin', rot: 'Check-in', tipo: 'date', v: h ? h.checkin : evento.data_evento },
    { n: 'checkout', rot: 'Check-out', tipo: 'date', v: h ? h.checkout : somarDias(evento.data_evento, 1) },
  ], { apagar: !!h });
};

/** Devolve o texto colado. */
export const janelaImportarRoomlist = async () => (await formulario('Importar roomlist', [{
  n: 'texto', rot: 'Cole a lista', tipo: 'area', largo: true, ph: 'Hóspede ⇥ Função ⇥ Tipo de quarto ⇥ Nº quarto',
  dica: 'Copie as colunas do Excel (Hóspede, Função, Tipo de quarto, Nº quarto) e cole aqui. Tipos aceitos: single, duplo, triplo, quádruplo (ou SGL, DBL, TPL).',
}], { botao: 'Importar' }))?.texto;

/** t: o trecho a editar. transportes: os que a atração já tem; fornecedores: [[id, nome]]. */
export function janelaTrecho(t, { transportes, fornecedores }) {
  const trecho = t?.trecho ?? proximoTrecho(transportes), v = t ?? sugestaoDoTrecho(trecho);
  return formulario(t ? `Editar ${TRECHO[trecho].toLowerCase()}` : 'Novo trecho', [
    { n: 'trecho', rot: 'Trecho', tipo: 'select', opcoes: Object.entries(TRECHO), v: trecho },
    { n: 'veiculo', rot: 'Veículo', tipo: 'select', opcoes: Object.entries(VEICULO), v: v.veiculo },
    { n: 'saida_em', rot: 'Saída', tipo: 'datetime', v: paraLocal(v.saida_em) },
    { n: 'chegada_em', rot: 'Chegada', tipo: 'datetime', v: paraLocal(v.chegada_em) },
    { n: 'origem', rot: 'Origem', v: v.origem, ph: 'Ex.: Hotel, aeroporto' },
    { n: 'destino', rot: 'Destino', v: v.destino },
    { n: 'passageiros', rot: 'Passageiros (pax)', tipo: 'num', v: v.passageiros },
    { n: 'voo_localizador', rot: 'Voo / localizador', v: v.voo_localizador, ph: 'Ex.: LA3456' },
    { n: 'fornecedor_id', rot: 'Fornecedor', tipo: 'select', opcoes: [['', '—'], ...fornecedores], v: v.fornecedor_id },
    { n: 'motorista', rot: 'Motorista', v: v.motorista },
  ], {
    apagar: !!t,
    // trecho novo: as sugestões acompanham o trecho, sem mexer no que já foi digitado
    aoMudar: t ? {} : { trecho: (valor) => {
      const { veiculo, ...lugares } = sugestaoDoTrecho(valor('trecho'));
      return { veiculo, ...Object.fromEntries(Object.entries(lugares).filter(([n]) => !valor(n) || valor(n) === 'Evento')) };
    } },
  });
}

/** Marcou um horário na grade: quem toca (ou passa o som)? atracoes: em ordem. Devolve { at: id ou '__nova', nome }. */
export function janelaNaGrade(col, { ini, dur }, atracoes) {
  const campo = COLUNAS[col].ini, iso = (ms) => new Date(ms).toISOString();
  return formulario(`${col === 'show' ? 'Show' : 'Passagem de som'} · ${dataHoraBr(iso(ini))} às ${horaBr(iso(ini + dur * MIN))} (${dur} min)`, [
    { n: 'at', rot: 'Atração', tipo: 'select', largo: true, v: atracoes.find((a) => !a[campo])?.id ?? '__nova',
      opcoes: [...atracoes.map((a) => [a.id, a[campo] ? `${a.nome} (muda de ${dataHoraBr(a[campo])})` : a.nome]), ['__nova', '+ Nova atração…']] },
    { n: 'nome', rot: 'Nome da nova atração', obrig: true, largo: true, ph: 'Ex.: DJ X', so: (valor) => valor('at') === '__nova' },
  ], { botao: 'Colocar na grade' });
}
