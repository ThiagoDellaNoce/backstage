// Planilha de trabalho: o que as células e os botões fazem.
import { ICONE, janelaPonto, pontosBanco } from '../app/js/pontos-comum.js';
import { brl } from '../app/js/util.js';
import { novaOrdem } from './comum/ordem.js';
import { gravarItem } from './item-dados.js';
import { criarCopia, gravarOrdem, salvarItem } from './planilha-dados.js';
import { eNumero } from './planilha-linha.jsx';
import { copiaDoItem, lerCampo } from './planilha-regras.js';

export const PROBLEMAS = { texto: 'Use só números (ex.: 1.234,50).', negativo: 'O valor não pode ser negativo.', zero: 'A frequência precisa ser maior que zero.' };

/** O que as células e o menu de cada item fazem. */
export function acoesDosItens({ gravar, marcarLinha, setAviso, evento, setPontos, falha, setDuplicando, marcarAlterado, setItens }) {
  return {
    async mudar(item, campos) {
      const [[campo, valor]] = Object.entries(campos);
      if (!eNumero(campo)) { if (valor !== (item[campo] ?? null)) await gravar(item, campos, `Não foi possível salvar ${item.item_nome}.`); return; }
      const { numero, problema } = lerCampo(campo, valor);
      if (problema) { marcarLinha(item.id, 'comErro'); setAviso({ tipo: 'erro', texto: PROBLEMAS[problema] }); return; }
      if (numero !== Number(item[campo])) await gravar(item, { [campo]: numero }, `Não foi possível salvar ${item.item_nome}.`);
    },
    async aprovar(item) {
      const novo = await gravar(item, { situacao: 'aprovado' }, 'Não foi possível aprovar.');
      if (novo) setAviso({ texto: `"${item.item_nome}" aprovado: ${brl.format(Number(novo.valor_total) || 0)}.` });
    },
    async levantarPonto(item, abertos) {
      const r = await janelaPonto(null, { itemNome: item.item_nome, abertos, linkAba: `pontos.html?id=${evento.id}&item=${item.id}` });
      if (!r) return;
      try {
        const ponto = await pontosBanco.criar({ evento_id: evento.id, planilha_item_id: item.id, ...r });
        setPontos((l) => [...l, ponto]);
        setAviso({ texto: `${ICONE} Ponto de atenção levantado em "${item.item_nome}" (prioridade ${ponto.prioridade}).` });
      } catch (e) { falha('Não foi possível levantar o ponto.', e); }
    },
    duplicar: setDuplicando,
    async tirar(item) {
      if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
      try {
        await gravarItem(item.id, evento.id, { arquivado: true });
        marcarAlterado(item.id);
        setItens((l) => l.filter((i) => i.id !== item.id));
        setAviso({ texto: `"${item.item_nome}" saiu da planilha.` });
      } catch (e) { falha('Não foi possível tirar o item da planilha.', e); }
    },
  };
}

/** Duplicar um item e mudar a ordem deles. */
export function acoesDaTabela({ trocar, evento, setItens, marcarAlterado, marcarLinha, setAviso, falha, filtro, itens }) {
  async function duplicar(item, { atual, nova, copiar }) {
    try {
      if (atual !== (item.descritivo ?? null)) trocar(await salvarItem(item, evento.id, { descritivo: atual }));
      const copia = await criarCopia(item, evento.id, copiaDoItem(item, { descritivo: nova, copiar }));
      setItens((l) => [...l, copia]);
      marcarAlterado(copia.id);
      marcarLinha(copia.id, 'nova');
      setAviso({ tipo: 'ok', texto: `Nova linha de "${item.item_nome}"${nova ? ` (${nova})` : ''} criada logo abaixo.` });
    } catch (e) { falha('Não foi possível duplicar.', e); }
  }
  function podeOrdenar() {
    if (!filtro.situacoes.size && !filtro.busca.trim()) return true;
    setAviso({ tipo: 'erro', texto: 'Para mudar a ordem, tire o filtro de situação e a busca por nome (a ordem vale para a categoria inteira).' });
    return false;
  }
  async function ordenar(ids) {
    const ordens = novaOrdem(ids, itens);
    setItens((l) => l.map((i) => ({ ...i, ...ordens.find((o) => o.id === i.id) })));
    try { await gravarOrdem(ordens, evento.id); } catch (e) { falha('Não foi possível salvar a nova ordem.', e); }
  }

  return { duplicar, podeOrdenar, ordenar };
}
