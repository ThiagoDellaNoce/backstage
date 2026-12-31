// Valores da Visão geral: cartões do topo, barras por responsável e orçamento por categoria.
import { useState } from 'react';
import { brl, PAPEL } from '../app/js/util.js';
import { Vazio } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { contratacao, porCategoria, porResponsavel, somar } from './evento-regras.js';

const Cartao = ({ titulo, valor, className, children, ...resto }) => <a className={`box kpi ${className}`} {...resto}><span className="muted">{titulo}</span><b>{valor}</b>{children && <span className="muted">{children}</span>}</a>;
const Bolinha = ({ cor }) => <i className="pt" style={{ background: cor }} />;

function Comparativo({ somas: s }) {
  if (!s.estimativa) return plural(s.nFechado, 'item aprovado', 'itens aprovados');
  const menos = s.diferenca <= 0;
  return <>estimado era {brl.format(s.estimativa)} · <b style={{ display: 'inline', fontSize: 'inherit', color: menos ? 'var(--ok)' : 'var(--danger)' }}>{menos ? '−' : '+'}{brl.format(Math.abs(s.diferenca))}</b></>;
}

/** Contratados × a contratar. Cada arco mede o número de itens (pathLength = total). */
function Rosca({ contagem: { contratados, aContratar, total, pct } }) {
  const folga = contratados && aContratar ? total / 126 : 0;   // 2 px entre os arcos
  const arco = (n, inicio, cor, titulo) => n > 0 && (
    <circle cx="48" cy="48" r="40" fill="none" stroke={cor} strokeWidth="12" pathLength={total} strokeDasharray={`${n - folga} ${total - n + folga}`} strokeDashoffset={-inicio} transform="rotate(-90 48 48)"><title>{titulo}</title></circle>
  );
  return (
    <svg className="rosca" viewBox="0 0 96 96" width="96" height="96" role="img" aria-label={`${contratados} de ${total} itens contratados`}>
      {!total && <circle cx="48" cy="48" r="40" fill="none" stroke="var(--border)" strokeWidth="12" />}
      {arco(contratados, 0, 'var(--ok)', `Contratados: ${contratados} (${pct}%)`)}
      {arco(aContratar, contratados, 'var(--border-strong)', `A contratar: ${aContratar} (${100 - pct}%)`)}
      <text x="48" y="46" textAnchor="middle" className="rosca-n">{contratados}</text>
      <text x="48" y="62" textAnchor="middle" className="rosca-de">de {total}</text>
    </svg>
  );
}

/** meus: itens da própria pessoa (produtor), ou null; todos: pode ver os valores do evento; documentos: null se a tela está desligada. */
export function Indicadores({ evento, planilha, todos, meus, documentos }) {
  const s = somar(planilha), contagem = contratacao(planilha), minhas = meus && somar(meus), href = `planilha.html?id=${evento.id}`;
  return (
    <div className="kpis kpis-evento">
      {todos && <>
        <Cartao className="kpi-sit sit-estimado" href={href} titulo="Valor estimado" valor={brl.format(s.total)}>{plural(s.itens, 'item', 'itens')} (sem cancelados) · {s.nEstimado} para negociar</Cartao>
        <Cartao className="kpi-sit sit-orcado" href={href} titulo="Valor orçado" valor={brl.format(s.orcado)}>{plural(s.nOrcado, 'item esperando', 'itens esperando')} aprovação</Cartao>
        <Cartao className="kpi-sit sit-aprovado" href={href} titulo="Valor fechado" valor={brl.format(s.fechado)}><Comparativo somas={s} /></Cartao>
      </>}
      {minhas && <Cartao className="kpi-sit sit-aprovado" href={href} titulo="Fechado por você" valor={brl.format(minhas.fechado)} title="Itens seus aprovados, contratados, com pagamento solicitado ou concluídos">
        {plural(minhas.nFechado, 'item seu fechado', 'itens seus fechados')}</Cartao>}
      <a className="box kpi kpi-rosca" href={href} title="Itens da planilha sem os cancelados">
        <Rosca contagem={contagem} />
        <span className="rosca-leg"><span className="muted">Contratação dos itens</span>
          <span><Bolinha cor="var(--ok)" />Contratados <b>{contagem.contratados}</b> <span className="muted">({contagem.pct}%)</span></span>
          <span><Bolinha cor="var(--border-strong)" />A contratar <b>{contagem.aContratar}</b></span></span></a>
      {documentos && <Cartao className="kpi-mini" href={`documentacao.html?id=${evento.id}`} titulo="Documentos aprovados" valor={`${documentos.filter((d) => d.status === 'aprovado').length} / ${documentos.length}`} />}
    </div>
  );
}

// Cores validadas para daltonismo no fundo escuro dos temas. [campo do valor, nome, cor, quantos]
const PARTES = [
  ['fechado', 'Fechado', '#2fa86a', (r) => `${r.nFechado} aprovado(s)`],
  ['orcado', 'Orçado', '#9a66e0', (r) => `${r.nOrcado} item(ns)`],
  ['aberto', 'Estimado', '#c4862a', (r) => `${r.itens - r.nFechado - r.nOrcado} item(ns)`],
];

function BarraDaPessoa({ pessoa: r, maior, aoApontar }) {
  return (
    <div className={`resp-linha${r.id ? '' : ' sem-resp'}`}>
      <div className="resp-nome"><b>{r.nome}</b>{r.papel && <span className="muted">{PAPEL[r.papel]}</span>}</div>
      <div className="resp-barra" role="img" aria-label={`${r.nome}: ${PARTES.map(([k, nome]) => `${nome} ${brl.format(r[k])}`).join(', ')}`}>
        {r.total > 0 ? PARTES.filter(([k]) => r[k] > 0).map(([k, nome, cor, quantos]) => <span key={k} className="seg" style={{ width: `${(r[k] / maior) * 100}%`, background: cor }}
          onMouseMove={(e) => aoApontar(e, `${r.nome} · ${nome}: ${brl.format(r[k])} (${quantos(r)})`)} onMouseLeave={() => aoApontar(null)} />)
          : <span className="muted" style={{ fontSize: 12 }}>sem valor ainda</span>}
      </div>
      <div className="resp-num"><b>{brl.format(r.total)}</b>
        <span className="muted">{plural(r.itens, 'item', 'itens')}{r.nEstimado > 0 && ` · ${r.nEstimado} p/ negociar`}{r.nOrcado > 0 && ` · ${r.nOrcado} p/ aprovar`}</span></div>
    </div>
  );
}

export function PorResponsavel({ titulo = 'Por responsável', itens, usuarios }) {
  const [dica, setDica] = useState(null);   // { texto, left, top }
  const pessoas = porResponsavel(itens, usuarios);
  if (!pessoas.length) return null;
  const maior = Math.max(...pessoas.map((r) => r.total), 1);
  const apontar = (e, texto) => {
    const caixa = e?.currentTarget.closest('.resp-graf').getBoundingClientRect();
    setDica(e && { texto, left: e.clientX - caixa.left + 12, top: e.clientY - caixa.top + 12 });
  };
  return (
    <section className="box resp-graf">
      <div className="cab-box"><h2>{titulo}</h2>
        <div className="legenda-graf">{PARTES.map(([k, nome, cor]) => <span key={k}><i style={{ background: cor }} />{nome}</span>)}</div></div>
      <div className="resp-linhas">{pessoas.map((r) => <BarraDaPessoa key={r.id} pessoa={r} maior={maior} aoApontar={apontar} />)}</div>
      <details className="resp-tabela"><summary className="muted">Ver em tabela</summary>
        <div className="tw"><table><thead><tr><th>Responsável</th><th>Itens</th><th className="num">Fechado</th><th className="num">Orçado</th><th className="num">Estimado</th><th className="num">Total</th></tr></thead>
          <tbody>{pessoas.map((r) => <tr key={r.id}><td>{r.nome}</td><td>{r.itens}</td>{PARTES.map(([k]) => <td key={k} className="dir">{brl.format(r[k])}</td>)}<td className="dir"><b>{brl.format(r.total)}</b></td></tr>)}</tbody></table></div>
      </details>
      {dica && <div className="tip-graf" style={{ left: dica.left, top: dica.top }}>{dica.texto}</div>}
    </section>
  );
}

export function PorCategoria({ planilha }) {
  const s = somar(planilha), valores = (c) => [c.total, c.orcado, c.fechado].map((v) => brl.format(v));
  const direita = { textAlign: 'right' };
  return (
    <section className="box" style={{ flexGrow: 2 }}>
      <h2>Orçamento por categoria</h2>
      {planilha.length ? <div className="tw"><table>
        <thead><tr><th>Categoria</th><th>Itens</th><th style={direita}>Estimado</th><th style={direita}>Orçado</th><th style={direita}>Fechado</th></tr></thead>
        <tbody>{porCategoria(planilha).map((c) => <tr key={c.nome}><td>{c.nome}</td><td>{c.itens}</td>{valores(c).map((v, i) => <td key={i} className="dir">{v}</td>)}</tr>)}
          <tr><td><b>Total</b></td><td><b>{s.itens}</b></td>{valores(s).map((v, i) => <td key={i} className="dir"><b>{v}</b></td>)}</tr></tbody>
      </table></div> : <Vazio>A planilha ainda não tem itens.</Vazio>}
    </section>
  );
}
