// Cronograma: a tabela, com os setores e as linhas da memória abertas.
import { Fragment } from 'react';
import { resumoMemoria, rotuloDoDia } from './cronograma-regras.js';
import { porOrdem } from './cronograma-dados.js';
import { porPeriodo, CelulasDaLinha, LinhaMarcos, LinhaTexto, Linha, CabecalhoSetor } from './cronograma-grade.jsx';

/** As linhas da memória de um item, as do setor ou sem setor. A que já está no cronograma usa a linha dela. */
function LinhasDaMemoria({ linha: l, itens, memorias, linhas, colunas, dias, faseEm }) {
  const item = itens.get(l.planilha_item_id), memoria = memorias.get(item.id), filhas = linhas.filter((f) => f.linha_pai_id === l.id);
  if (!memoria) return <LinhaTexto colunas={colunas}>Carregando…</LinhaTexto>;
  const daqui = memoria.map((m) => ({ m, filha: filhas.find((f) => f.memoria_id === m.id) })).filter(({ m, filha }) => filha || m.setor_id == null || m.setor_id === l.setor_id);
  if (!daqui.length) return <LinhaTexto colunas={colunas}>A memória não tem linhas para este setor.</LinhaTexto>;
  return daqui.map(({ m, filha }) => {
    const chave = filha?.id ?? `${l.id}:${m.id}`;
    return (
      <tr key={m.id} className="it l2" data-linha={chave}><td className="n"><div className="nn"><div><b>{resumoMemoria(item.tipo_memoria, m)}</b></div></div></td>
        <CelulasDaLinha linha={chave} dias={dias} faseEm={faseEm} /></tr>
    );
  });
}

/** A tabela: dias no alto, marcos e, em cada setor, as linhas dele. */
export function Grade({ eventos, dias, duracao, dataDe, dados, visiveis, colunas, linhas, setores, acoes, itens, temMemoria, abertas, tarefaDe, evento, nomeDe, faseEm, memorias }) {
  return (
    <table className="crono" {...eventos}><tbody>
      <tr className="h1"><th className="n" rowSpan="2">Setor / estrutura</th>{dias.map(({ d, classe }) => <th key={d} colSpan="3" className={classe.trim()}>{rotuloDoDia(d, duracao)}<small>{dataDe(d)}</small></th>)}</tr>
      <tr className="h2">{porPeriodo(dias, ({ key, classe, curto }) => <th key={key} className={classe.trim()}>{curto}</th>)}</tr>
      <LinhaMarcos marcos={dados.marcos} dias={dias} />
      {!visiveis.length && <tr><td className="n vazio" colSpan={colunas + 1}>Ainda não há setores. Comece por “+ Setor” (ex.: Portaria, Palco, VIP) e depois “+ Estrutura”.</td></tr>}
      {visiveis.map((s) => {
        const doSetor = linhas.filter((l) => l.setor_id === s.id && !l.linha_pai_id).sort(porOrdem);
        return [
          <CabecalhoSetor key={s.id} setor={s} quantas={doSetor.length} primeiro={s === setores[0]} ultimo={s === setores.at(-1)} colunas={colunas} acoes={acoes} />,
          ...doSetor.flatMap((l) => [
            <Linha key={`l${l.id}`} linha={l} item={itens.get(l.planilha_item_id)} aberta={temMemoria(l) ? abertas.has(l.id) : undefined} tarefa={tarefaDe(l)} eventoId={evento.id} nomeDe={nomeDe} acoes={acoes}>
              <CelulasDaLinha linha={l.id} dias={dias} faseEm={faseEm} />
            </Linha>,
            abertas.has(l.id) && temMemoria(l) && <Fragment key={`m${l.id}`}><LinhasDaMemoria linha={l} itens={itens} memorias={memorias} linhas={linhas} dias={dias} colunas={colunas} faseEm={faseEm} /></Fragment>,
          ]),
        ];
      })}
    </tbody></table>
  );
}
