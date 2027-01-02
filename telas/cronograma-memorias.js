// Cronograma: abrir e fechar a memória de cálculo dentro das linhas.
import { useState } from 'react';

/** As linhas que mostram a memória de cálculo. Cada memória é lida na primeira vez que se abre. */
export function useMemorias({ itens, gravar, erro, linhas, temMemoria }) {
  const [memorias, setMemorias] = useState(new Map());   // id do item → linhas da memória
  const [abertas, setAbertas] = useState(new Set());     // linhas com a memória aberta
  async function lerMemoria(l) {
    const item = itens.get(l.planilha_item_id);
    if (memorias.has(item.id)) return;
    try { const lidas = await gravar.linhasDaMemoria(item); setMemorias((m) => new Map(m).set(item.id, lidas)); }
    catch (e) { erro(e, 'Não foi possível ler a memória.'); }
  }
  const comMemoria = linhas.filter((l) => !l.linha_pai_id && temMemoria(l));
  const [tudoAberto, setTudoAberto] = useState(false);
  function abrirTudo() {
    const fechar = comMemoria.length > 0 && comMemoria.every((l) => abertas.has(l.id));
    setTudoAberto(!fechar);
    setAbertas(fechar ? new Set() : new Set(comMemoria.map((l) => l.id)));
    if (!fechar) comMemoria.forEach(lerMemoria);
  }

  return { memorias, abertas, setAbertas, lerMemoria, tudoAberto, abrirTudo };
}
