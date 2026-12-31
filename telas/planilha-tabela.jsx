// Tabela da Planilha: itens por categoria (que recolhe), seleção para somar, ordem pela alça e o total.
import { useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { brl } from '../app/js/util.js';
import { useArrastar } from './comum/arrastar.jsx';
import { plural } from './comum/texto.js';
import { Linha } from './planilha-linha.jsx';
import { agrupar, temFiltro, totalDe } from './planilha-regras.js';

/** Caixinha com o meio-termo "alguns". */
function CaixaTodos({ marcados, total, ...resto }) {
  const caixa = useRef(null);
  useEffect(() => { caixa.current.indeterminate = marcados > 0 && marcados < total; });
  return <input ref={caixa} type="checkbox" className="sel" checked={marcados === total} {...resto} />;
}

/** Enter vai para a mesma coluna da próxima linha; sair da célula é o que grava. */
function descer(e) {
  const { campo } = e.target.dataset;
  if (e.key !== 'Enter' || e.target.tagName !== 'INPUT' || !campo) return;
  e.preventDefault();
  const celulas = [...e.currentTarget.querySelectorAll(`tr:not([hidden]) input[data-campo="${campo}"]`)];
  const proxima = celulas[celulas.indexOf(e.target) + 1];
  if (proxima) proxima.focus(); else e.target.blur();
}

/** selecao: Set de ids; estadoDe(id): { salvando, comErro, nova }; podeOrdenar() e aoOrdenar(ids da categoria). O resto vai para as linhas. */
export function Tabela({ itens, filtro, selecao, aoSelecionar, estadoDe, podeOrdenar, aoOrdenar, acoes, ...daLinha }) {
  const [recolhidas, setRecolhidas] = useState(new Set());
  const ultima = useRef(null);   // para o Shift+clique
  const grupos = agrupar(itens);
  const idsDe = (g) => g.itens.map((i) => i.id);
  const { arrasto, eventos } = useArrastar({ podeComecar: podeOrdenar, idsDoGrupo: (id) => idsDe(grupos.find((g) => String(g.id) === id)), aoSoltar: aoOrdenar });
  const naOrdem = (g) => (arrasto?.grupo === String(g.id) ? arrasto.ids.map((id) => g.itens.find((i) => i.id === id)) : g.itens);

  const marcar = (ids, sim) => aoSelecionar(new Set(sim ? [...selecao, ...ids] : [...selecao].filter((id) => !ids.includes(id))));
  function selecionar(id, comShift) {
    const naTela = grupos.filter((g) => !recolhidas.has(g.id)).flatMap(idsDe), de = naTela.indexOf(ultima.current), ate = naTela.indexOf(id);
    marcar(comShift && de >= 0 ? naTela.slice(Math.min(de, ate), Math.max(de, ate) + 1) : [id], !selecao.has(id));
    ultima.current = id;
  }
  const recolher = (id) => { const novas = new Set(recolhidas); if (!novas.delete(id)) novas.add(id); setRecolhidas(novas); };
  const antes = pode('valores') ? 7 : 6, depois = pode('alteracoes') ? 5 : 4;   // as colunas de valor e "Alterado" somem para quem não vê

  return (
    <div className="tw congela" id="tabela" onKeyDown={descer} {...eventos}><table className="planilha">
      <thead><tr><th>Item</th><th>Descritivo</th><th>Fornecedor</th><th className="num">Qtd</th><th className="num">Freq.</th><th>Und</th><th className="num" data-pode="valores">V. unit.</th><th className="num" data-pode="valores">V. total</th>
        <th>Situação</th><th>Produção</th><th>Resp.</th><th data-pode="alteracoes" title="Última alteração do item (inclui a memória de cálculo)">Alterado</th><th /></tr></thead>
      <tbody>
        {grupos.flatMap((g) => {
          const fechada = recolhidas.has(g.id), ids = idsDe(g), marcados = ids.filter((id) => selecao.has(id)).length;
          return [
            <tr key={`c${g.id}`} className={`cat${fechada ? ' recolhida' : ''}`} onClick={() => recolher(g.id)}>
              <td colSpan={antes}><CaixaTodos marcados={marcados} total={ids.length} title="Selecionar os itens desta categoria" aria-label={`Selecionar os itens de ${g.nome}`} onClick={(e) => e.stopPropagation()} onChange={(e) => marcar(ids, e.target.checked)} />
                <button type="button" className="cat-toggle" aria-expanded={!fechada} title="Recolher ou expandir a categoria"><span className="seta" aria-hidden="true">▾</span>{g.nome.toUpperCase()} <span className="cat-n">· {plural(ids.length, 'item', 'itens')}</span></button></td>
              <td className="num" data-pode="valores"><span className="sub">{brl.format(totalDe(g.itens))}</span></td><td colSpan={depois} /></tr>,
            ...naOrdem(g).map((i) => <Linha key={i.id} item={i} acoes={{ ...acoes, selecionar }} {...daLinha}
              estado={{ ...estadoDe(i.id), selecionada: selecao.has(i.id), escondida: fechada, arrastando: arrasto?.id === i.id }} />),
          ];
        })}
        {!grupos.length && <tr><td colSpan={13} className="vazio">Nenhum item com esses filtros.</td></tr>}
        <tr className="total" data-pode="valores"><td colSpan={antes}>TOTAL {temFiltro(filtro) ? '(filtrado)' : 'DO EVENTO'} <span className="muted" style={{ fontWeight: 400 }}>· cancelados não somam</span></td>
          <td className="num" id="total">{brl.format(totalDe(itens))}</td><td colSpan={depois} /></tr>
      </tbody></table></div>
  );
}

/** Soma do que está selecionado, no fim da barra de abas. */
export function SomaSelecao({ itens, aoLimpar }) {
  const cancelados = itens.filter((i) => i.situacao === 'cancelado').length;
  return (
    <div className="soma-sel" id="soma-sel" role="status" hidden={!itens.length}>
      <span>{plural(itens.length, 'selecionado', 'selecionados')}</span><b><span data-pode="valores">{brl.format(totalDe(itens))}</span></b>
      {cancelados > 0 && <span className="muted" title="Cancelados não somam">· {plural(cancelados, 'cancelado', 'cancelados')}</span>}
      <button type="button" className="btn-link" onClick={aoLimpar}>Limpar</button>
    </div>
  );
}
