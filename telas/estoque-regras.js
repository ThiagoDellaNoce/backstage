// Contas das telas do Estoque (sem acesso ao banco nem à tela). As do movimento e da lista de frete ficam em app/js/estoque-regras.js.
import { etapaFrete } from '../app/js/estoque-regras.js';
import { diasEntre, hoje } from '../app/js/util.js';
import { combina } from './comum/texto.js';

export const N = (v) => Number(v) || 0;
export const somar = (lista, valor) => lista.reduce((s, x) => s + N(valor(x)), 0);

/** Lugares do item: com peças ou guardados para ele, mesmo vazios. */
export const guardadoEm = (porDeposito, itemId) => porDeposito.filter((p) => p.item_id === itemId && (N(p.qtd) !== 0 || p.guardado));
export const ondeEsta = (p, nomeDeposito) => [nomeDeposito(p.deposito_id), p.prateleira ? `prat. ${p.prateleira}` : p.local, p.caixa].filter(Boolean).join(' · ');

const NA_SITUACAO = {
  disponivel: (s) => N(s.disponivel) > 0,
  reservado: (s) => N(s.reservado) > 0,
  fora: (s) => N(s.fora) > 0,
  manutencao: (s) => N(s.manutencao) > 0,
  baixado: (s, item) => item.situacao === 'baixado',
};
export const filtrarItens = ({ itens, saldo, porDeposito }, { busca, tipo, situacao, deposito }) => itens
  .filter((i) => combina(busca, [i.nome, i.grupo, i.subgrupo, i.tipo_produto, i.id]) && (!tipo || i.tipo === tipo)
    && (!deposito || guardadoEm(porDeposito, i.id).some((p) => p.deposito_id === deposito))
    && (!situacao || NA_SITUACAO[situacao](saldo.get(i.id) || {}, i)))
  .sort((a, b) => (a.situacao === 'baixado') - (b.situacao === 'baixado') || a.nome.localeCompare(b.nome, 'pt-BR'));

/** Eventos com material fora ou reservado, por data: [{ id, nome, data, acessa, fora, reservado, itens, volta }]. */
export function materialPorEvento({ eventos, movimentos, lugares, reservas }) {
  const grupos = new Map();
  const juntar = (id, itemId, campo, qtd, reserva) => {
    if (!grupos.has(id)) {
      const evento = eventos.find((e) => e.id === id), doEvento = movimentos.filter((m) => m.evento_id === id);
      const voltas = id ? doEvento.filter((m) => m.tipo === 'saida' && m.volta_prevista).map((m) => m.volta_prevista).sort() : [];
      grupos.set(id, { id, nome: evento?.nome || reserva?.evento_nome || doEvento.find((m) => m.evento_nome)?.evento_nome || 'Sem evento',
        data: evento?.data_evento || reserva?.data_evento || null, acessa: !!evento, fora: 0, reservado: 0, itens: new Set(), volta: voltas.at(-1) || null });
    }
    const g = grupos.get(id);
    g[campo] += N(qtd); g.itens.add(itemId);
  };
  for (const l of lugares) if (l.lugar === 'evento' && N(l.qtd) > 0) juntar(l.evento_id, l.item_id, 'fora', l.qtd);
  for (const r of reservas) juntar(r.evento_id, r.estoque_item_id, 'reservado', r.reservado, r);
  return [...grupos.values()].map((g) => ({ ...g, itens: g.itens.size })).sort((a, b) => (a.data || '9999').localeCompare(b.data || '9999'));
}
export const diasDeAtraso = (e, h = hoje()) => (e.fora > 0 && e.volta && e.volta < h ? diasEntre(e.volta, h) : 0);

/** Evento de um movimento, no filtro: o id ou, se o evento foi excluído, o nome guardado. */
export const chaveDoEvento = (m) => (m.evento_id ? String(m.evento_id) : `n:${m.evento_nome}`);

/** Movimentos e reservas das listas de frete, do mais novo para o mais antigo. periodo: '30' (dias), 'mes' ou 'tudo'. */
export function filtrarMovimentos({ movimentos, reservas }, { tipo, deposito, evento, periodo }, agora = new Date()) {
  const desde = { 30: () => new Date(agora - 30 * 864e5), mes: () => new Date(`${hoje(agora).slice(0, 8)}01T00:00`) }[periodo]?.();
  const comoMovimento = reservas.map((r) => ({ reserva: true, tipo: 'reserva', data: r.criado_em, estoque_item_id: r.estoque_item_id, quantidade: r.reservado,
    de_deposito_id: r.deposito_id, evento_id: r.evento_id, evento_nome: r.evento_nome, usuario_id: r.criado_por, observacao: 'Lista de frete' }));
  return [...movimentos, ...comoMovimento]
    .filter((m) => (!tipo || m.tipo === tipo) && (!deposito || [m.de_deposito_id, m.para_deposito_id].map(String).includes(deposito))
      && (!evento || chaveDoEvento(m) === evento) && !(desde && new Date(m.data) < desde))
    .sort((a, b) => String(b.data).localeCompare(String(a.data)));
}

/** Uma lista por evento que a pessoa acessa, por data. */
export function listasDeFrete({ eventos, frete }) {
  return eventos.map((evento) => ({ evento, itens: frete.filter((l) => l.evento_id === evento.id) })).filter((x) => x.itens.length)
    .map(({ evento, itens }) => ({ evento, linhas: itens.length, etapa: etapaFrete(itens), reservadas: somar(itens, (l) => l.reservado), alterado: itens.map((l) => l.alterado_em).sort().at(-1) }))
    .sort((a, b) => a.evento.data_evento.localeCompare(b.evento.data_evento));
}
