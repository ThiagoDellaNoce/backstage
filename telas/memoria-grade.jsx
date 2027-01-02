// Memória de cálculo: a tabela.
import { pode } from '../app/js/permissoes.js';
import { ehNumero } from './memoria-regras.js';
import { Celula, LinhaDeIncluir, Totais } from './memoria-celulas.jsx';

/** A tabela: títulos, linhas, a linha de incluir e os totais. */
export function GradeDaMemoria({ colagens, cfg, linhas, salvando, listas, leitura, mudarCelula, apagar, incluirPelaUltima }) {
  return (
    <table className="planilha memoria" key={colagens}>
      <thead><tr>{cfg.colunas.map((c) => <th key={c.campo} className={ehNumero(c.tipo) || c.tipo === 'calc' || c.tipo === 'calc_din' ? 'num' : ''}>{c.titulo}</th>)}<th /></tr></thead>
      <tbody>
        {linhas.map((l) => (
          <tr key={l.id} data-id={l.id} className={salvando === l.id ? 'salvando' : undefined}>
            {cfg.colunas.map((c) => <Celula key={c.campo} coluna={c} linha={l} {...listas} leitura={leitura} aoMudar={mudarCelula} />)}
            <td>{!leitura && pode('apagar') && <button type="button" className="btn-x" title="Apagar linha" aria-label="Apagar linha" onClick={() => apagar(l.id)}>×</button>}</td>
          </tr>
        ))}
        {!leitura && <LinhaDeIncluir cfg={cfg} aoIncluir={incluirPelaUltima} />}
        <Totais cfg={cfg} linhas={linhas} />
      </tbody>
    </table>
  );
}
