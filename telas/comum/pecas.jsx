// Peças usadas por várias telas. As classes são as de app/css/.
import { useState } from 'react';

/** Título da tela, com o subtítulo em `children`. */
export const Cabecalho = ({ titulo, children }) => (
  <div className="cabecalho"><div><h1>{titulo}</h1><div className="muted">{children}</div></div></div>
);

export const Kpi = ({ titulo, valor, sub, cor }) => (
  <div className="box kpi"><span className="muted">{titulo}</span><b style={cor && { color: cor }}>{valor}</b>{sub && <span className="muted">{sub}</span>}</div>
);

/** tipo: 'info', 'ok' ou 'erro'. */
export const Aviso = ({ tipo = 'info', children }) => <div className={`msg msg-${tipo}`} role="status">{children}</div>;

/** Botões-filtro. opcoes: [[valor, nome]]. */
export const Chips = ({ rotulo, opcoes, valor, aoEscolher, className = '' }) => (
  <div className={`chips ${className}`} role="group" aria-label={rotulo}>
    {opcoes.map(([v, nome]) => (
      <button key={v} type="button" className="chip" aria-pressed={valor === v} onClick={() => aoEscolher(v)}>{nome}</button>
    ))}
  </div>
);

/** Lista de escolha. opcoes: [[valor, nome]]; vazio: texto da opção sem valor. */
export const Escolha = ({ rotulo, valor, vazio, opcoes, aoMudar, ...resto }) => (
  <select aria-label={rotulo} value={valor} onChange={(e) => aoMudar(e.target.value)} {...resto}>
    {vazio && <option value="">{vazio}</option>}
    {opcoes.map(([v, nome]) => <option key={v} value={v}>{nome}</option>)}
  </select>
);

/** Área de gráficos: mostra o texto de `data-tip` do que estiver sob o mouse. */
export function ComDica({ children, ...resto }) {
  const [dica, setDica] = useState(null);
  const mover = (e) => {
    const texto = e.target.closest('[data-tip]')?.dataset.tip;
    setDica(texto ? { texto, left: e.clientX + 12, top: e.clientY + 12 } : null);
  };
  return (
    <>
      <div {...resto} onMouseMove={mover} onMouseLeave={() => setDica(null)}>{children}</div>
      {dica && <div className="tip-graf" style={{ position: 'fixed', left: dica.left, top: dica.top }}>{dica.texto}</div>}
    </>
  );
}
