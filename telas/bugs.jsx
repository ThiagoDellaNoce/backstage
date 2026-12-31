// Administração → Bugs: erros que aconteceram no sistema, agrupados (migration 33).
// Vêm do app (js/captura-bugs.js) e do servidor (agente "Vigia de bugs", que lê os logs do Supabase e avisa o Della no Claude).
// Só o planejamento vê. Resolver / Ignorar / Reabrir passam por fn_bug_status().
import { useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { marcarConta } from '../app/js/movel.js';
import { quandoFoi, quandoCompleto } from '../app/js/util.js';
import { abrirTela } from './comum/tela.jsx';
import { Aviso, Chips, Kpi } from './comum/pecas.jsx';

const ORIGEM = { app: 'App', banco: 'Banco', funcao: 'Função', login: 'Login' };
const SITUACAO = { aberto: 'Abertos', resolvido: 'Resolvidos', ignorado: 'Ignorados', todos: 'Todos' };
const DECISAO = { aberto: 'Reaberto', resolvido: 'Resolvido', ignorado: 'Ignorado' };
const MUDANCA = {
  resolvido: { pergunta: 'O que foi feito? (opcional)', feito: 'Bug marcado como resolvido. Se acontecer de novo, ele volta como "Reapareceu".' },
  ignorado: { pergunta: 'Por que ignorar? (opcional; o erro continua sendo contado, sem aviso)', feito: 'Bug ignorado.' },
  aberto: { pergunta: 'Por que reabrir? (opcional)', feito: 'Bug reaberto.' },
};

const ok = (r) => { if (r.error) throw r.error; return r.data; };
const diasAtras = (n) => Date.now() - n * 864e5;
const desde = (data, limite) => new Date(data) >= limite;

async function buscar() {
  const [bugs, usuarios] = await Promise.all([
    supabase.from('bugs').select('*').order('ultimo_em', { ascending: false }).limit(500).then(ok),
    supabase.from('usuarios').select('id, nome').then(ok),
  ]);
  return { bugs, nomes: new Map(usuarios.map((u) => [u.id, u.nome])) };
}

function Indicadores({ bugs }) {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  const abertos = bugs.filter((b) => b.status === 'aberto');
  const voltaram = abertos.filter((b) => b.reapareceu).length;
  const reapareceram = voltaram === 0 ? 'nenhum reapareceu' : voltaram === 1 ? '1 reapareceu' : `${voltaram} reapareceram`;
  return (
    <div className="kpis">
      <Kpi titulo="Abertos" valor={abertos.length} sub={abertos.length ? reapareceram : 'nenhum erro pendente'} />
      <Kpi titulo="Novos hoje" valor={bugs.filter((b) => desde(b.primeiro_em, hoje)).length} sub="erros que apareceram hoje" />
      <Kpi titulo="Ocorrências" valor={bugs.filter((b) => desde(b.ultimo_em, diasAtras(7))).reduce((s, b) => s + b.ocorrencias, 0)} sub="nos últimos 7 dias" />
      <Kpi titulo="Resolvidos" valor={bugs.filter((b) => b.status === 'resolvido' && b.decidido_em && desde(b.decidido_em, diasAtras(30))).length} sub="nos últimos 30 dias" />
    </div>
  );
}

function detalheBonito(txt) {
  try { return JSON.stringify(JSON.parse(txt), null, 2); } catch { return txt; }
}

const Quando = ({ rotulo, em }) => <span title={quandoCompleto(em)}>{rotulo}: {quandoFoi(em)}</span>;

function Cartao({ bug: b, nomes, detalhesAbertos, aoAbrirDetalhes, aoMudar }) {
  const [ocupado, setOcupado] = useState(false);
  const pessoas = b.pessoas.map((id) => nomes.get(id) || 'alguém').join(', ');
  const contexto = Object.entries(b.contexto || {}).filter(([, v]) => v != null && v !== '');
  const mudar = async (status) => { setOcupado(true); await aoMudar(b, status); setOcupado(false); };
  const botao = (status, nome, classe = 'btn-ghost') => (
    <button type="button" disabled={ocupado} className={`btn btn-sm ${classe}`} onClick={() => mudar(status)}>{nome}</button>
  );
  return (
    <article className={`box bug${b.status === 'aberto' ? ' bug-aberto' : ''}`} data-id={b.id}>
      <div className="bug-topo">
        <span className="tag info">{ORIGEM[b.origem] || b.origem}</span>
        {b.status === 'resolvido' ? <span className="tag ok">Resolvido</span> : b.status === 'ignorado' ? <span className="tag">Ignorado</span> : <span className="tag bad">Aberto</span>}
        {b.status === 'aberto' && desde(b.primeiro_em, diasAtras(1)) && <span className="tag warn">Novo</span>}
        {b.reapareceu && <span className="tag warn" title="Já tinha sido resolvido e voltou a acontecer">Reapareceu</span>}
        <span className="bug-vezes" title="Ocorrências">{b.ocorrencias}×</span>
      </div>
      <div className="bug-msg">{b.mensagem}</div>
      <div className="muted bug-meta">
        {b.pagina && <span>Tela: <code>{b.pagina}</code></span>}
        <Quando rotulo="Último" em={b.ultimo_em} />
        <Quando rotulo="Primeiro" em={b.primeiro_em} />
        {pessoas && <span>Com: {pessoas}</span>}
      </div>
      {(b.nota || b.decidido_em) && (
        <div className="muted bug-nota">
          {b.decidido_em && `${DECISAO[b.status]} por ${nomes.get(b.decidido_por) || '—'} em ${quandoCompleto(b.decidido_em)}`}
          {b.nota && ` · ${b.nota}`}
        </div>
      )}
      <details open={detalhesAbertos} onToggle={(e) => aoAbrirDetalhes(b.id, e.currentTarget.open)}>
        <summary>Detalhes técnicos</summary>
        {b.detalhe ? <pre className="bug-pre">{detalheBonito(b.detalhe)}</pre> : <div className="muted">Sem detalhes.</div>}
        {contexto.length > 0 && (
          <div className="muted bug-ctx">
            {contexto.map(([k, v]) => <span key={k}><b>{k}:</b> {typeof v === 'object' ? JSON.stringify(v) : String(v)}</span>)}
          </div>
        )}
      </details>
      <div className="bug-acoes">
        {b.status === 'aberto'
          ? <>{botao('resolvido', 'Resolvido', 'btn-primary')} {botao('ignorado', 'Ignorar')}</>
          : botao('aberto', 'Reabrir')}
      </div>
    </article>
  );
}

function Bugs({ dados }) {
  const [{ bugs, nomes }, setDados] = useState(dados);
  const [situacao, setSituacao] = useState('aberto');
  const [origem, setOrigem] = useState('');
  const [busca, setBusca] = useState('');
  const [aviso, setAviso] = useState(null);
  const [expandidos, setExpandidos] = useState(new Set());

  const q = busca.toLowerCase();
  const visiveis = bugs.filter((b) => (situacao === 'todos' || b.status === situacao)
    && (!origem || b.origem === origem)
    && (!q || `${b.mensagem} ${b.pagina || ''} ${b.detalhe || ''}`.toLowerCase().includes(q)));
  const conta = (s) => (s === 'todos' ? bugs.length : bugs.filter((b) => b.status === s).length);

  async function mudar(bug, status) {
    const nota = prompt(MUDANCA[status].pergunta, '');
    if (nota === null) return;
    try {
      ok(await supabase.rpc('fn_bug_status', { p_id: bug.id, p_status: status, p_nota: nota || null }));
      const novos = await buscar();
      setDados(novos);
      setAviso({ texto: MUDANCA[status].feito });
      const n = novos.bugs.filter((b) => b.status === 'aberto').length;
      marcarConta('bugs.html', n, `${n} bug(s) aberto(s)`);
    } catch (e) {
      setAviso({ tipo: 'erro', texto: `Não foi possível: ${e.message || e}` });
    }
  }

  const abrirDetalhes = (id, aberto) => setExpandidos((antes) => {
    const novo = new Set(antes);
    if (aberto) novo.add(id); else novo.delete(id);
    return novo;
  });

  return (
    <>
      <div className="cabecalho">
        <div><h1>Bugs</h1><div className="muted">Erros que aconteceram no Backstage, no app e no servidor. O mesmo erro na mesma tela aparece uma vez só, com o número de vezes. O agente Vigia de bugs avisa no Claude quando surge um novo. Só o planejamento vê esta tela.</div></div>
      </div>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <Indicadores bugs={bugs} />
      <Chips className="bug-chips" rotulo="Situação" valor={situacao} opcoes={Object.entries(SITUACAO).map(([v, n]) => [v, `${n} (${conta(v)})`])}
        aoEscolher={(v) => { setSituacao(v); setAviso(null); }} />
      <div className="filtros bug-filtros">
        <input type="search" placeholder="Buscar na mensagem, tela ou detalhes" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <select aria-label="Origem" value={origem} onChange={(e) => setOrigem(e.target.value)}>
          <option value="">Todas as origens</option>
          {Object.entries(ORIGEM).map(([v, n]) => <option key={v} value={v}>{n}</option>)}
        </select>
      </div>
      <div className="bug-lista">
        {visiveis.map((b) => <Cartao key={b.id} bug={b} nomes={nomes} detalhesAbertos={expandidos.has(b.id)} aoAbrirDetalhes={abrirDetalhes} aoMudar={mudar} />)}
        {!visiveis.length && <div className="box muted">{situacao === 'aberto' && !q && !origem ? 'Nenhum bug aberto. 🎉' : 'Nada com esses filtros.'}</div>}
      </div>
    </>
  );
}

abrirTela('bugs', {
  Tela: Bugs,
  buscar,
  podeVer: (usuario) => usuario.papel === 'planejamento',
  semAcesso: 'Bugs é só para o planejamento.',
  erro: 'Não foi possível carregar os bugs. Se a migration 33 ainda não foi rodada no Supabase, rode e recarregue.',
});
