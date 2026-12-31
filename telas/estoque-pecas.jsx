// O que as abas do Estoque e a tela do item têm em comum.
import { TIPO_MOV } from '../app/js/estoque-regras.js';
import { numBr, quandoCompleto, quandoFoi } from '../app/js/util.js';
import { plural } from './comum/texto.js';

/** 1 peça · 1.200 peças */
export const contar = (n, um, varios) => plural(n, um, varios).replace(/^\S+/, numBr(n));

export const TipoMovimento = ({ tipo }) => <span className={`tag ${TIPO_MOV[tipo].tag}`}>{TIPO_MOV[tipo].nome}</span>;
export const Quando = ({ data }) => <td title={quandoCompleto(data)}>{quandoFoi(data)}</td>;

/** De onde saiu ou para onde foi. */
export function lugarDoMovimento(m, nomeDeposito) {
  if (m.tipo === 'transferencia') return `${nomeDeposito(m.de_deposito_id)} → ${nomeDeposito(m.para_deposito_id)}`;
  const deposito = m.de_deposito_id || m.para_deposito_id;
  return deposito ? nomeDeposito(deposito) : m.origem === 'manutencao' ? 'manutenção' : '—';
}
