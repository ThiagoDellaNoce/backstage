// O que a aba Relatório do evento e a tela Relatórios têm em comum.
import { Chips } from './pecas.jsx';

/** Fechado | Estimado: que itens entram na conta (telas/relatorio-regras.js, `entra`). */
export const EscolhaModo = ({ valor, aoEscolher, className }) => (
  <Chips className={className} rotulo="Valor considerado" valor={valor} opcoes={[['fechado', 'Fechado'], ['estimado', 'Estimado']]} aoEscolher={aoEscolher} />
);

export const Imprimir = () => <button type="button" className="btn btn-ghost" onClick={() => window.print()}>Imprimir</button>;
export const Beta = () => <span className="tag info">beta</span>;
