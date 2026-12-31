// Histórico: log de tudo que os usuários criam, editam e apagam. Só gestor e planejamento acessam (o banco também só entrega a eles).
// Regras e contas em historico-regras.js.
import { useMemo, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { pode } from '../app/js/permissoes.js';
import { numBr, PAPEL } from '../app/js/util.js';
import { abrirTela, ok } from './comum/tela.jsx';
import { Cabecalho, ComDica, Escolha, Kpi } from './comum/pecas.jsx';
import { ACAO, ACOES, agrupar, AREAS, contarTabelas, COR, curto, filtrar, mudancas, nomes, nomeTabela, porDia, porUsuario, rotulo } from './historico-regras.js';

const LIMITE = 5000, PAGINA = 50;
const PERIODOS = [[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [0, 'Tudo']];
const url = new URL(location.href);
const periodo = url.searchParams.has('dias') ? Number(url.searchParams.get('dias')) || 0 : 30;   // 0 = tudo

function mudarPeriodo(dias) {
  url.searchParams.set('dias', dias);
  location.href = url.toString();
}

async function buscar() {
  let q = supabase.from('historico').select('id, tabela, registro_id, acao, antes, depois, usuario_id, evento_id, em')
    .order('em', { ascending: false }).limit(LIMITE);
  if (periodo) {
    const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - periodo + 1);
    q = q.gte('em', d.toISOString());
  }
  const [registros, usuarios, eventos, catalogo, tipos] = await Promise.all([
    q,
    supabase.from('usuarios').select('id, nome, papel').order('nome'),
    supabase.from('eventos').select('id, nome'),
    supabase.from('catalogo_itens').select('id, nome'),
    supabase.from('tipos_documento').select('id, nome'),
  ].map((c) => c.then(ok)));
  return { registros, usuarios, eventos, catalogo, tipos };
}

const acoes = (n) => (n === 1 ? 'ação' : 'ações');
const Legenda = () => <div className="legenda-graf">{ACOES.map((a) => <span key={a}><i style={{ background: COR[a] }} />{ACAO[a]}</span>)}</div>;

function GraficoUsuarios({ registros, usuarios, n }) {
  const lista = porUsuario(registros);
  const max = Math.max(1, ...lista.map((x) => x.total));
  return (
    <section className="box hist-graf" id="g-usuarios">
      <div className="cab-box"><h2>Uso por usuário</h2><Legenda /></div>
      {!lista.length && <div className="vazio">Nada no período.</div>}
      {lista.length > 0 && <div className="resp-linhas">{lista.map((x) => {
        const nome = n.usuario(x.id), cadastro = usuarios.find((u) => u.id === x.id);
        return (
          <div key={x.id} className="resp-linha hist-linha">
            <div className="resp-nome"><b>{nome}</b>{cadastro && <span className="muted">{PAPEL[cadastro.papel] || ''}</span>}</div>
            <div className="resp-barra" role="img" aria-label={`${nome}: ${ACOES.map((a) => `${ACAO[a]} ${x[a]}`).join(', ')}`}>
              {ACOES.filter((a) => x[a]).map((a) => <span key={a} className="seg" style={{ width: `${(x[a] / max) * 100}%`, background: COR[a] }} data-tip={`${nome} · ${ACAO[a]}: ${x[a]}`} />)}
            </div>
            <div className="resp-num"><b>{numBr(x.total)}</b><span className="muted">{x.INSERT} criou · {x.UPDATE} editou · {x.DELETE} apagou</span></div>
          </div>
        );
      })}</div>}
    </section>
  );
}

function GraficoDias({ registros }) {
  const dias = porDia(registros, periodo);
  const maior = Math.max(0, ...dias.map((x) => x.total)), max = Math.max(1, maior);
  const passo = Math.ceil(dias.length / 10);
  return (
    <section className="box hist-graf" id="g-dias">
      <div className="cab-box"><h2>Atividade por dia</h2><Legenda /></div>
      <div className="colunas" style={{ '--n': dias.length }}>{dias.map((x, i) => {
        const data = x.dia.split('-').reverse().slice(0, 2).join('/');
        return (
          <div key={x.dia} className="col" data-tip={`${data} · ${x.total} ${acoes(x.total)} (${ACOES.map((a) => `${ACAO[a].toLowerCase()} ${x[a]}`).join(', ')})`}>
            <div className="pilha">{[...ACOES].reverse().filter((a) => x[a]).map((a) => <span key={a} style={{ height: `${(x[a] / max) * 100}%`, background: COR[a] }} />)}</div>
            <small>{i % passo === 0 || i === dias.length - 1 ? data : ''}</small>
          </div>
        );
      })}</div>
      <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Maior dia: {numBr(registros.length ? max : maior)} {acoes(max)}</div>
    </section>
  );
}

function Linha({ registro: r, n }) {
  const [aberto, setAberto] = useState(false);
  const campos = mudancas(r), quando = new Date(r.em);
  const texto = r.juntos.length ? `+ ${r.juntos.length} junto` : campos.length ? `${campos.length} ${campos.length === 1 ? 'campo' : 'campos'}` : '';
  return (
    <>
      <tr className={`hist-${r.acao}`}>
        <td className="w-data">{quando.toLocaleDateString('pt-BR')} <span className="muted">{quando.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></td>
        <td>{n.usuario(r.usuario_id)}</td>
        <td><span className="tag-acao" style={{ '--c': COR[r.acao] }}>{ACAO[r.acao]}</span></td>
        <td>{nomeTabela(r.tabela)}</td>
        <td className="w-reg">{n.descricao(r)}</td>
        <td>{n.evento(r.evento_id)}</td>
        <td>{texto && <button type="button" className="btn-link" aria-expanded={aberto} onClick={() => setAberto(!aberto)}>{aberto ? '▾' : '▸'} {texto}</button>}</td>
      </tr>
      {aberto && (
        <tr className="hist-det"><td /><td colSpan="6"><ul>
          {r.juntos.length
            ? contarTabelas(r.juntos).map(([nome, q]) => <li key={nome}>{nome}: {q}</li>)
            : campos.map((m) => <li key={m.campo}><b>{rotulo(m.campo)}:</b> {curto(m.de, m.campo)} → {curto(m.para, m.campo)}</li>)}
        </ul></td></tr>
      )}
    </>
  );
}

function Lista({ registros, n }) {
  const [mostrando, setMostrando] = useState(PAGINA);
  const faltam = registros.length - mostrando;
  return (
    <section className="box">
      <div className="cab-box"><h2>Registros</h2><span className="muted">{numBr(registros.length)} {registros.length === 1 ? 'registro' : 'registros'}</span></div>
      <div className="tw">
        {!registros.length && <div className="vazio">Nenhum registro com esses filtros.</div>}
        {registros.length > 0 && (
          <table className="hist-tabela">
            <thead><tr>{['Quando', 'Quem', 'Ação', 'O quê', 'Registro', 'Evento', 'Mudou'].map((t) => <th key={t}>{t}</th>)}</tr></thead>
            <tbody>{registros.slice(0, mostrando).map((r) => <Linha key={r.id} registro={r} n={n} />)}</tbody>
          </table>
        )}
        {faltam > 0 && <div style={{ textAlign: 'center', marginTop: 10 }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => setMostrando(mostrando + PAGINA)}>Mostrar mais {Math.min(PAGINA, faltam)}</button></div>}
      </div>
    </section>
  );
}

/** Pessoas e eventos que aparecem no log, para os filtros. Eventos excluídos vão para o fim. */
function opcoesDe(registros, n) {
  const ids = (campo) => [...new Set(registros.map((r) => r[campo]).filter(Boolean))];
  const excluido = (nome) => nome.includes('(excluído)');
  return {
    usuarios: [...new Set(registros.map((r) => r.usuario_id || ''))].map((id) => [id, n.usuario(id)]),
    eventos: ids('evento_id').map((id) => [id, n.evento(id)]).sort(([, a], [, b]) => excluido(a) - excluido(b) || a.localeCompare(b, 'pt-BR')),
  };
}

function Historico({ dados }) {
  const { n, registros, opcoes } = useMemo(() => {
    const n = nomes(dados), registros = agrupar(dados.registros);
    return { n, registros, opcoes: opcoesDe(registros, n) };
  }, [dados]);
  const [filtro, setFiltro] = useState({ usuario: '', acao: '', area: '', evento: '', busca: '' });
  const mudar = (campo) => (v) => setFiltro((f) => ({ ...f, [campo]: v }));
  const visiveis = useMemo(() => filtrar(registros, filtro, n), [registros, filtro, n]);
  const diferentes = (campo) => new Set(visiveis.map((r) => r[campo]).filter(Boolean)).size;
  const remocoes = visiveis.filter((r) => r.acao === 'DELETE').length;

  return (
    <>
      <Cabecalho titulo="Histórico">Quem criou, editou ou apagou o quê. Visível só para o planejamento.</Cabecalho>
      {registros.length >= LIMITE && <div className="msg msg-info">Mostrando os {numBr(LIMITE)} registros mais recentes do período. Diminua o período para ver tudo.</div>}
      <div className="filtros hist-filtros">
        <Escolha rotulo="Período" valor={periodo} opcoes={PERIODOS} aoMudar={mudarPeriodo} />
        <Escolha rotulo="Usuário" vazio="Todos os usuários" valor={filtro.usuario} opcoes={opcoes.usuarios} aoMudar={mudar('usuario')} />
        <Escolha rotulo="Ação" vazio="Todas as ações" valor={filtro.acao} opcoes={Object.entries(ACAO)} aoMudar={mudar('acao')} />
        <Escolha rotulo="Área" vazio="Todas as áreas" valor={filtro.area} opcoes={Object.keys(AREAS).map((a) => [a, a])} aoMudar={mudar('area')} />
        <Escolha rotulo="Evento" vazio="Todos os eventos" valor={filtro.evento} opcoes={opcoes.eventos} aoMudar={mudar('evento')} />
        <input type="search" placeholder="Buscar no registro…" aria-label="Buscar" value={filtro.busca} onChange={(e) => mudar('busca')(e.target.value)} />
      </div>
      <div className="kpis">
        <Kpi titulo="Ações" valor={numBr(visiveis.length)} />
        <Kpi titulo="Usuários ativos" valor={diferentes('usuario_id')} />
        <Kpi titulo="Eventos mexidos" valor={diferentes('evento_id')} />
        <Kpi titulo="Remoções" valor={numBr(remocoes)} cor={remocoes ? COR.DELETE : undefined} />
      </div>
      <ComDica className="linha2">
        <GraficoUsuarios registros={visiveis} usuarios={dados.usuarios} n={n} />
        <GraficoDias registros={visiveis} />
      </ComDica>
      <Lista key={JSON.stringify(filtro)} registros={visiveis} n={n} />
    </>
  );
}

abrirTela('historico', {
  Tela: Historico,
  buscar,
  podeVer: () => pode('historico'),
  semAcesso: 'O Histórico é só para gestores e planejamento.',
  erro: 'Não foi possível carregar o histórico. Recarregue a página em instantes.',
});
