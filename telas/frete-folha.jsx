// Folha A4 "Controle de estoque" para o depósito: ?id= traz a lista de frete do evento; sem id, sai em branco. Página própria, sem menu.
import { createRoot } from 'react-dom/client';
import { exigirLogin } from '../app/js/auth.js';
import { paginasFolha } from '../app/js/estoque-regras.js';
import { supabase } from '../app/js/supabase.js';
import { dataCurta, numBr } from '../app/js/util.js';
import { plural } from './comum/texto.js';
import { ok } from './comum/tela.jsx';

const COLUNAS = [['n', 'N.'], ['p', 'PRODUTO / MATERIAL'], ['e', 'EVENTOS / PROJETO'], ['q', 'QUANTIDADE'], ['r', 'RESPONSÁVEL'], ['d', 'DATA'], ['s', 'SAÍDA OU ENTRADA']];

async function buscar(id) {
  if (!id) return { evento: null, grupos: [], linhas: [] };
  const [evento, grupos, linhas] = await Promise.all([
    supabase.from('eventos').select('id, nome, data_evento').eq('id', id).maybeSingle().then(ok),
    supabase.from('frete_grupos').select('*').eq('evento_id', id).then(ok),
    supabase.from('v_frete_itens').select('id, grupo_id, ordem, item_nome, quantidade').eq('evento_id', id).then(ok),
  ]);
  if (!evento) throw new Error('Evento não encontrado, ou você não está na equipe dele.');
  return { evento, grupos, linhas };
}

const Folha = ({ linhas, meta, numero }) => (
  <section className="folha">
    <div className="topo"><img src="img/frete/exp-logo.png" alt="EXP Produções" /><h1>CONTROLE DE ESTOQUE</h1><img src="img/frete/exp-logo.png" alt="" /></div>
    <p className="meta">{meta}</p>
    <table>
      <colgroup>{COLUNAS.map(([c]) => <col key={c} className={`c-${c}`} />)}</colgroup>
      <thead><tr>{COLUNAS.map(([c, nome]) => <th key={c}>{nome}</th>)}</tr></thead>
      <tbody>{linhas.map((r) => (
        <tr key={r.n}><td className="n">{r.n}</td><td className="p">{r.produto}</td><td>{r.evento}</td><td className="q">{numBr(r.qtd)}</td><td /><td /><td /></tr>
      ))}</tbody>
    </table>
    <div className="rodape"><span>backstage · Do check ao evento.</span><span>{numero}</span></div>
  </section>
);

function Folhas({ evento, grupos, linhas }) {
  const paginas = paginasFolha(grupos, linhas, evento);
  const agora = new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const meta = evento && <>Evento: <b>{evento.nome}</b> · {dataCurta(evento.data_evento)} · Lista de frete: {plural(linhas.length, 'item', 'itens')} · gerada em {agora}</>;
  return (
    <>
      <div className="barra">
        <button type="button" onClick={() => window.print()}>Imprimir</button>
        <span>{evento ? `${evento.nome}: ${plural(linhas.length, 'item', 'itens')} da lista de frete, em ${plural(paginas.length, 'folha', 'folhas')}.` : 'Folha em branco (30 linhas).'}</span>
      </div>
      <main id="folhas">
        {paginas.map((p, i) => <Folha key={p[0].n} linhas={p} meta={meta} numero={paginas.length > 1 && `Folha ${i + 1} de ${paginas.length}`} />)}
      </main>
    </>
  );
}

const lugar = document.getElementById('tela');
const raiz = createRoot(lugar);
raiz.render(<div className="barra">Carregando…</div>);
await exigirLogin();
try {
  const dados = await buscar(Number(new URLSearchParams(location.search).get('id')));
  document.title = dados.evento ? `Folha de estoque · ${dados.evento.nome}` : 'Folha de controle de estoque (em branco)';
  raiz.render(<Folhas {...dados} />);
} catch (e) {
  console.error(e);
  raiz.render(<div className="barra">{e.message || 'Não foi possível montar a folha.'}</div>);
}
lugar.removeAttribute('aria-busy');
