// Roomlist de uma hospedagem: tabela que se usa como o Excel e grava sozinha.
import { useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { ehTabela, quartosPorTipo, TIPO_QUARTO } from './artistico-regras.js';
import { Campo, CampoLista } from './comum/campo.jsx';
import { plural } from './comum/texto.js';

const COLUNAS = [['hospede', 'Hóspede', 'w-desc'], ['funcao', 'Função', 'w-desc'], ['tipo_quarto', 'Tipo de quarto', 'w-st'], ['numero_quarto', 'Nº quarto', 'w-num']];
const NOVO = { hospede: '', funcao: '', tipo_quarto: '', numero_quarto: '' };

function Linha({ hospede: r, valores, aoMudar, aoTirar }) {
  const [estado, setEstado] = useState('');
  async function mudar(coluna, texto) {
    setEstado('salvando');
    setEstado(await aoMudar(coluna, texto.trim() || null) === false ? 'erro-linha' : '');
  }
  const cel = (coluna, rotulo) => ({ className: 'cel', 'data-c': coluna, 'aria-label': rotulo, valor: valores[coluna] ?? '', aoMudar: (t) => mudar(coluna, t) });
  return (
    <tr className={estado || undefined} data-room={r?.id ?? 'novo'}>
      {COLUNAS.map(([coluna, rotulo, largura]) => (
        <td key={coluna} className={largura}>{coluna === 'tipo_quarto'
          ? <CampoLista {...cel(coluna, rotulo)}><option value="" />{Object.entries(TIPO_QUARTO).map(([k, nome]) => <option key={k} value={k}>{nome}</option>)}</CampoLista>
          : <Campo {...cel(coluna, rotulo)} onFocus={undefined} placeholder={!r && coluna === 'hospede' ? 'Novo hóspede (ou cole do Excel)' : undefined} />}</td>
      ))}
      <td className="dir">{r && pode('apagar') && <button type="button" className="btn-x" title="Tirar da roomlist" aria-label={`Tirar ${r.hospede} da roomlist`} onClick={() => aoTirar(r)}>×</button>}</td>
    </tr>
  );
}

/**
 * hotel: nome; acoes: { criar(campos) => id criado ou nada; salvar(hospede, campos) => false se deu erro; tirar(hospede); importar(texto) => true se entrou; pedirLista(); exportar() }.
 */
export function Roomlist({ hotel, quem, hospedes, acoes }) {
  const [novo, setNovo] = useState(NOVO);
  const [cursor, setCursor] = useState(null);   // { linha, coluna } para onde o cursor vai depois de gravar
  const tabela = useRef(null);
  const celula = ({ linha, coluna }) => tabela.current.querySelector(`tr[data-room="${linha}"] [data-c="${coluna}"]`);
  useEffect(() => { if (cursor) celula(cursor)?.focus(); }, [cursor]);

  /** A linha de baixo só vira hóspede quando tem o nome; o cursor continua na linha criada. */
  async function mudarNovo(coluna, texto) {
    const campos = { ...novo, [coluna]: texto };
    setNovo(campos);
    if (!campos.hospede) return true;
    const linha = tabela.current.querySelector('tr[data-room="novo"]');
    const id = await acoes.criar(campos);
    if (!id) return false;
    setNovo(NOVO);
    setCursor({ linha: id, coluna: (linha.contains(document.activeElement) && document.activeElement.dataset.c) || coluna });
    return true;
  }
  async function importar(texto) { if (texto && await acoes.importar(texto)) celula({ linha: 'novo', coluna: 'hospede' }).focus(); }
  function aoTeclar(e) {
    if (e.key !== 'Enter' || !e.target.matches('.cel')) return;
    e.preventDefault();
    const abaixo = e.target.closest('tr').nextElementSibling;
    if (abaixo) abaixo.querySelector(`[data-c="${e.target.dataset.c}"]`).focus(); else e.target.blur();
  }
  function aoColar(e) {
    const texto = e.clipboardData.getData('text');
    if (e.target.matches('.cel') && ehTabela(texto)) { e.preventDefault(); importar(texto); }
  }

  const tipos = quartosPorTipo(hospedes);
  return (
    <section className="box" id="roomlist">
      <div className="cab-box"><h3>Roomlist · {hotel}{quem && <> <span className="muted">({quem})</span></>}</h3>
        <div className="lado"><button type="button" className="btn btn-ghost btn-sm" onClick={async () => importar(await acoes.pedirLista())}>Importar lista</button>{' '}
          <button type="button" className="btn btn-ghost btn-sm" disabled={!hospedes.length} onClick={acoes.exportar}>Exportar p/ hotel</button></div></div>
      <div className="tw"><table className="planilha art-room" ref={tabela} onKeyDown={aoTeclar} onPaste={aoColar}>
        <thead><tr>{COLUNAS.map(([c, nome]) => <th key={c}>{nome}</th>)}<th /></tr></thead>
        <tbody>
          {hospedes.map((r) => <Linha key={r.id} hospede={r} valores={r} aoMudar={(c, v) => acoes.salvar(r, { [c]: v })} aoTirar={acoes.tirar} />)}
          <Linha key="novo" valores={novo} aoMudar={mudarNovo} />
        </tbody></table></div>
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{plural(hospedes.length, 'hóspede', 'hóspedes')}{tipos && ` · ${tipos}`}
        {' '}· Enter vai para a próxima linha; dá para colar várias linhas do Excel (Hóspede, Função, Tipo de quarto, Nº).</div>
    </section>
  );
}
