// Peças usadas por várias telas. As classes são as de app/css/.

export const Kpi = ({ titulo, valor, sub }) => (
  <div className="box kpi"><span className="muted">{titulo}</span><b>{valor}</b><span className="muted">{sub}</span></div>
);

/** tipo: 'info' ou 'erro'. */
export const Aviso = ({ tipo = 'info', children }) => <div className={`msg msg-${tipo}`} role="status">{children}</div>;

/** Botões-filtro. opcoes: [[valor, nome]]. */
export const Chips = ({ rotulo, opcoes, valor, aoEscolher, className = '' }) => (
  <div className={`chips ${className}`} role="group" aria-label={rotulo}>
    {opcoes.map(([v, nome]) => (
      <button key={v} type="button" className="chip" aria-pressed={valor === v} onClick={() => aoEscolher(v)}>{nome}</button>
    ))}
  </div>
);
