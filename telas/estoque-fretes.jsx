// Estoque · aba Listas de frete: em que etapa está a lista de cada evento.
import { ETAPAS_FRETE } from '../app/js/estoque-regras.js';
import { dataCurta, numBr, quandoFoi } from '../app/js/util.js';
import { Vazio } from './comum/pecas.jsx';
import { listasDeFrete } from './estoque-regras.js';

const COR = { montando: '', separando: 'info', saiu: 'warn', voltou: 'ok' };
const nomeEtapa = (codigo) => ETAPAS_FRETE.find((e) => e.codigo === codigo).nome;

export function ListasDeFrete({ dados }) {
  const listas = listasDeFrete(dados);
  return (
    <section className="box">
      {listas.length > 0 ? <div className="tw"><table className="cartoes-movel">
        <thead><tr><th>Evento</th><th>Data</th><th>Etapa</th><th className="dir">Itens</th><th className="dir">Do estoque</th><th className="dir">Reservadas</th><th className="dir">Saíram</th><th>Última alteração</th><th /></tr></thead>
        <tbody>{listas.map(({ evento, linhas, etapa, reservadas, alterado }) => (
          <tr key={evento.id}>
            <td><a href={`frete.html?id=${evento.id}`}>{evento.nome}</a></td>
            <td>{dataCurta(evento.data_evento)}</td>
            <td><span className={`tag ${COR[etapa.codigo]}`}>{nomeEtapa(etapa.codigo)}</span></td>
            <td className="dir">{linhas}</td>
            <td className="dir">{etapa.estoque}</td>
            <td className="dir">{numBr(reservadas)}</td>
            <td className="dir">{etapa.saiu} / {etapa.estoque}</td>
            <td>{quandoFoi(alterado)}</td>
            <td className="dir"><a className="btn btn-ghost btn-sm" href={`frete.html?id=${evento.id}`}>Abrir lista</a></td>
          </tr>
        ))}</tbody>
      </table></div> : <Vazio>Nenhum evento tem lista de frete ainda.</Vazio>}
      <p className="muted" style={{ margin: '12px 0 0' }}>Para montar uma lista, entre no evento → aba <b>Lista de frete</b>. Item do estoque entra reservado; item avulso (bebida, copo…) só aparece na imagem e na folha.</p>
    </section>
  );
}
