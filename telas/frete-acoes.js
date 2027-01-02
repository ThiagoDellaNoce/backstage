// Lista de frete: o que as linhas e os grupos fazem.
import { melhorDeposito, ordemDoGrupo } from './frete-regras.js';

/** O que as linhas e os grupos da lista fazem. */
export function acoesDaLista({ avisarErro, gravar, lista, lerQuantidade, ativos, avulso, base, linhas, setDados, dados, setJanela }) {
  return {
    avisarErro,
    mudar(linha, campos) {
      if (!('quantidade' in campos)) return gravar(() => lista.atualizar(linha.id, campos));
      const quantidade = lerQuantidade(campos.quantidade);
      return quantidade && gravar(() => lista.atualizar(linha.id, { quantidade }));
    },
    apagar: (linha) => gravar(() => lista.apagar(linha.id), `${linha.item_nome} saiu da lista.`),
    adicionar(texto, qtd, grupoId) {
      const quantidade = lerQuantidade(qtd);
      if (!quantidade) return false;
      const item = ativos.find((i) => i.nome.toLowerCase() === texto.toLowerCase());
      if (!item) return avulso(texto, quantidade, grupoId);
      return gravar(() => lista.adicionar({ grupo_id: grupoId, quantidade, estoque_item_id: item.id, deposito_id: melhorDeposito(base, item.id) }, linhas), `${item.nome} reservado.`);
    },
    ordenar(ids, grupoId) {
      const mudancas = ordemDoGrupo(ids, grupoId, linhas);
      setDados({ ...dados, linhas: linhas.map((l) => ({ ...l, ...mudancas.find((m) => m.id === l.id) })) });   // já mostra no lugar novo
      return gravar(() => lista.reordenar(mudancas));
    },
    moverGrupo: (grupo, vizinho, passo) => gravar(() => lista.trocarGrupos(grupo, vizinho, passo)),
    renomearGrupo: (grupo) => setJanela({ qual: 'renomear', grupo }),
    apagarGrupo: (grupo) => setJanela({ qual: 'apagarGrupo', grupo }),
  };
}
