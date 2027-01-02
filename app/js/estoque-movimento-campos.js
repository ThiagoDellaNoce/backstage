// Janela "Registrar movimento": o saldo do item, os campos de cada tipo de movimento e a leitura do que foi preenchido.
import { agoraLocal, esc, lerNumero, numBr, paraIso } from './util.js';

/** Onde está o item: por depósito (qtd e disponível), fora nos eventos e em manutenção. */
export function saldoDoItem(base, itemId) {
  const linha = (depId) => base.porDeposito.find((p) => p.item_id === itemId && p.deposito_id === depId);
  return {
    no: (depId) => Number(linha(depId)?.qtd) || 0,
    disponivel: (depId) => Number(linha(depId)?.disponivel) || 0,
    fora: base.lugares.filter((l) => l.item_id === itemId && l.lugar === 'evento' && Number(l.qtd) > 0),
    emManut: Number(base.lugares.find((l) => l.item_id === itemId && l.lugar === 'manutencao')?.qtd) || 0,
  };
}

/** "Disponível agora: Galpão 5 (2 reservadas) · 3 fora". */
export function textoDoSaldo(base, saldo) {
  const disp = base.depositos.filter((x) => saldo.no(x.id) > 0).map((x) => {
    const livre = saldo.disponivel(x.id), reservada = saldo.no(x.id) - livre;
    return `${x.nome} ${numBr(livre)}${reservada !== 0 ? ` (${numBr(reservada)} reservada${reservada === 1 ? '' : 's'})` : ''}`;
  });
  const fora = saldo.fora.reduce((s, l) => s + Number(l.qtd), 0);
  return `Disponível agora: ${disp.join(' · ') || 'nada nos depósitos'}${fora ? ` · ${numBr(fora)} fora` : ''}${saldo.emManut ? ` · ${numBr(saldo.emManut)} em manutenção` : ''}`;
}

// ---------- campos ----------
const opt = (v, txt, sel) => `<option value="${v}"${sel ? ' selected' : ''}>${esc(txt)}</option>`;
const campo = (id, rotulo, html) => `<div class="campo"><label for="${id}">${rotulo}</label>${html}</div>`;
const select = (id, opcoesHtml) => `<select id="${id}">${opcoesHtml || '<option value="">(nada)</option>'}</select>`;
const qtd = (rotulo = 'Quantidade', dica = '') => campo('m-qtd', rotulo, `<input id="m-qtd" inputmode="decimal" value="1">${dica ? `<span class="dica">${dica}</span>` : ''}`);
const quem = (rotulo) => campo('m-resp', rotulo, '<input id="m-resp" placeholder="Nome de quem pegou ou entregou">');
const quando = () => campo('m-data', 'Data e hora', `<input id="m-data" type="datetime-local" value="${agoraLocal()}">`);

/** Opções de onde o item sai: depósitos que têm o item (mais disponível primeiro) e eventos em que está fora. */
function lugaresDeSaida(base, saldo) {
  const evento = (id) => (id == null ? 'Sem evento (ou evento excluído)' : base.eventos.find((e) => e.id === id)?.nome || 'Evento');
  const texto = (x) => {
    const livre = saldo.disponivel(x.id), total = saldo.no(x.id);
    return `${x.nome} · ${numBr(livre)} ${livre === 1 ? 'disponível' : 'disponíveis'}${livre !== total ? ` (${numBr(total)} no depósito)` : ''}`;
  };
  const comItem = base.depositos.filter((x) => saldo.no(x.id) > 0).sort((a, b) => saldo.disponivel(b.id) - saldo.disponivel(a.id));
  return {
    deposito: comItem.map((x) => opt(`d:${x.id}`, texto(x))).join('') || '<option value="">(nenhum)</option>',
    evento: saldo.fora.map((l) => opt(`e:${l.evento_id ?? 0}`, `${evento(l.evento_id)} · ${numBr(l.qtd)} fora`)).join(''),
  };
}

/** Os campos do tipo de movimento t. eventoId = evento que já vem escolhido na saída. */
export function camposDoMovimento(t, base, saldo, eventoId) {
  const de = lugaresDeSaida(base, saldo);
  const para = base.depositos.filter((x) => x.ativo).map((x) => opt(`d:${x.id}`, x.nome)).join('');
  const eventosAbertos = base.eventos.filter((e) => !['encerrado', 'cancelado'].includes(e.status));
  if (t === 'saida') return campo('m-de', 'Sai do depósito', select('m-de', de.deposito)) + qtd()
    + campo('m-ev', 'Evento (opcional)', select('m-ev', opt('', 'Sem evento') + eventosAbertos.map((e) => opt(`e:${e.id}`, e.nome, e.id === eventoId)).join('')))
    + campo('m-volta', 'Volta prevista', '<input id="m-volta" type="date">') + quem('Responsável (quem levou)') + quando();
  if (t === 'retorno') return campo('m-de', 'Volta de', select('m-de', de.evento)) + campo('m-para', 'Volta para o depósito', select('m-para', para))
    + qtd() + quem('Responsável (quem devolveu)') + quando();
  if (t === 'manutencao') return campo('m-de', 'Sai de', select('m-de', de.deposito + de.evento)) + qtd() + quem('Responsável') + quando();
  if (t === 'retorno_manutencao') return campo('m-para', 'Volta para o depósito', select('m-para', para))
    + qtd('Quantidade', `${numBr(saldo.emManut)} em manutenção`) + quem('Responsável') + quando();
  if (t === 'perda') return campo('m-de', 'Sai de', select('m-de', de.deposito + de.evento + (saldo.emManut > 0 ? opt('m', `Em manutenção · ${numBr(saldo.emManut)}`) : '')))
    + qtd() + quem('Responsável') + quando();
  if (t === 'entrada') return campo('m-para', 'Para o depósito', select('m-para', para)) + qtd() + quem('Quem recebeu') + quando();
  if (t === 'transferencia') return campo('m-de', 'Do depósito', select('m-de', de.deposito)) + campo('m-para', 'Para o depósito', select('m-para', para))
    + qtd() + quem('Quem levou') + quando();
  return campo('m-para', 'Depósito', select('m-para', para)) + qtd('Quantidade (+ ou −)', 'Use − para tirar: −2 = sumiram 2 na contagem') + quando();
}

// ---------- leitura ----------
const DE_ONDE = new Set(['saida', 'retorno', 'manutencao', 'perda', 'transferencia']);
const PARA_ONDE = new Set(['retorno', 'retorno_manutencao', 'entrada', 'transferencia', 'ajuste']);
const lugar = (v) => (v.startsWith('d:') ? { deposito: Number(v.slice(2)) } : v.startsWith('e:') ? { evento: Number(v.slice(2)) || null } : v === 'm' ? { manutencao: true } : null);

/** Lê o que foi preenchido. val(seletor) = valor do campo. Devolve { movimento } ou { erro }. */
export function lerMovimento(tipo, itemId, val) {
  if (!itemId) return { erro: 'Escolha o item.' };
  const q = lerNumero(val('#m-qtd'));
  if (q == null || Number.isNaN(q) || (tipo === 'ajuste' ? q === 0 : q <= 0)) return { erro: tipo === 'ajuste' ? 'Quantidade diferente de zero.' : 'Quantidade maior que zero.' };
  const m = { tipo, estoque_item_id: itemId, quantidade: q, responsavel: val('#m-resp').trim() || null,
    data: paraIso(val('#m-data')), observacao: val('#m-obs').trim() || null };
  const de = lugar(val('#m-de')), para = lugar(val('#m-para'));
  if (DE_ONDE.has(tipo) && !de) return { erro: 'Não há de onde tirar: confira o item.' };
  if (PARA_ONDE.has(tipo) && !para) return { erro: 'Escolha o depósito.' };
  if (de?.deposito) { m.de_deposito_id = de.deposito; m.origem = 'deposito'; }
  if (de && 'evento' in de) { m.evento_id = de.evento; m.origem = 'evento'; }
  if (de?.manutencao) m.origem = 'manutencao';
  if (para?.deposito) m.para_deposito_id = para.deposito;
  if (tipo === 'saida') { m.evento_id = lugar(val('#m-ev'))?.evento ?? null; m.volta_prevista = val('#m-volta') || null; }
  if (tipo === 'transferencia' && m.de_deposito_id === m.para_deposito_id) return { erro: 'Escolha depósitos diferentes.' };
  return { movimento: m };
}
