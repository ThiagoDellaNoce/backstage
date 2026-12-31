// Filtros da Planilha: busca, categoria e situação (menu com caixinhas).
import { useEffect, useRef, useState } from 'react';
import { SITUACAO } from '../app/js/util.js';
import { Escolha } from './comum/pecas.jsx';
import { SEM_FILTRO, temFiltro } from './planilha-regras.js';

const NOMES = { estimado: 'Para negociar', orcado: 'Esperando aprovação', aprovado: 'Aprovados', contratado: 'Contratados', concluido: 'Concluídos', cancelado: 'Cancelados' };
const SITUACOES = Object.entries(SITUACAO).map(([k, { nome }]) => [k, NOMES[k] || nome]);

function MenuSituacao({ itens, marcadas, aoMudar }) {
  const [aberto, setAberto] = useState(false);
  const caixa = useRef(null);
  useEffect(() => {
    if (!aberto) return undefined;
    const clicarFora = (e) => { if (!caixa.current.contains(e.target)) setAberto(false); };
    const esc = (e) => { if (e.key === 'Escape') setAberto(false); };
    document.addEventListener('click', clicarFora);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('click', clicarFora); document.removeEventListener('keydown', esc); };
  }, [aberto]);
  const alternar = (k) => { const novas = new Set(marcadas); if (!novas.delete(k)) novas.add(k); aoMudar(novas); };
  const nomes = SITUACOES.filter(([k]) => marcadas.has(k)).map(([, nome]) => nome);
  return (
    <div className="f-sit" ref={caixa}>
      <button type="button" className={`f-sit-btn${marcadas.size ? ' on' : ''}`} aria-haspopup="true" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>
        Situação: <b>{nomes.length ? nomes[0] + (nomes.length > 1 ? ` +${nomes.length - 1}` : '') : 'todas'}</b> <span aria-hidden="true">▾</span></button>
      <div className="f-sit-menu" role="group" aria-label="Situação" hidden={!aberto}>
        {SITUACOES.map(([k, nome]) => {
          const n = itens.filter((i) => i.situacao === k).length;
          return <label key={k} className={`sit-${k}${n ? '' : ' vazio'}`}><input type="checkbox" checked={marcadas.has(k)} onChange={() => alternar(k)} /><i className="pt" />{nome}<span className="muted">{n}</span></label>;
        })}
        {marcadas.size > 0 && <button type="button" className="btn-link" onClick={() => aoMudar(new Set())}>Todas as situações</button>}
      </div>
    </div>
  );
}

export function Filtros({ itens, visiveis, categorias, filtro, aoMudar }) {
  const mudar = (campos) => aoMudar({ ...filtro, ...campos });
  const doItens = (c) => itens.filter((i) => i.categoria_id === c.id).length;
  return (
    <div className="filtros-pl">
      <input id="busca-pl" type="search" placeholder="Buscar item, descritivo ou fornecedor…" aria-label="Filtrar itens por nome" title="Procura no nome do item, no descritivo e no fornecedor"
        value={filtro.busca} onChange={(e) => mudar({ busca: e.target.value })} />
      <div id="filtros">
        <Escolha rotulo="Categoria" className={filtro.categoria && 'on'} valor={filtro.categoria} vazio="Todas as categorias" opcoes={categorias.filter(doItens).map((c) => [c.id, `${c.nome} (${doItens(c)})`])} aoMudar={(categoria) => mudar({ categoria })} />
        <MenuSituacao itens={itens} marcadas={filtro.situacoes} aoMudar={(situacoes) => mudar({ situacoes })} />
        {temFiltro(filtro) && <><span className="muted f-conta">{visiveis.length} de {itens.length} itens</span><button type="button" className="btn-link" onClick={() => aoMudar(SEM_FILTRO)}>Limpar filtros</button></>}
      </div>
    </div>
  );
}
