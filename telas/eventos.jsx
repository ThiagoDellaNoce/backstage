// Eventos: busca, filtros (guardados no endereço) e um cartão por evento. O banco já devolve só os da equipe da pessoa.
import { useEffect, useState } from 'react';
import { excluirEvento } from '../app/js/excluir-evento.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { diasEntre, faltam, hoje, lerAviso, STATUS_EVENTO } from '../app/js/util.js';
import { anoDe, anosDe, datasDoEvento } from './comum/evento-regras.js';
import { Aviso, Cabecalho, Escolha, EscolhaAno, Vazio } from './comum/pecas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';
import { FECHADOS, filtrar, fimDe, PERIODOS, selosDocumentos } from './eventos-regras.js';

const HOJE = hoje();
const PADRAO = { q: '', status: '', periodo: 'todos', ano: Number(HOJE.slice(0, 4)) };

async function buscar() {
  const eventos = ok(await supabase.from('eventos').select('id, nome, contratante, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, status'));
  const ids = eventos.map((e) => e.id);
  const [documentos, ligados] = ids.length ? await Promise.all([
    supabase.from('documentos').select('evento_id, status, prazo_dia_relativo').in('evento_id', ids).then(ok),
    supabase.from('evento_modulos').select('evento_id').in('evento_id', ids).eq('modulo', 'documentacao').eq('ativo', true).then(ok),
  ]) : [[], []];
  const comDocumentacao = new Set(ligados.map((m) => m.evento_id));
  return { eventos, documentos: documentos.filter((d) => comDocumentacao.has(d.evento_id)), aviso: lerAviso() };
}

// ---------- filtros no endereço, para continuarem ao voltar da página ----------
function filtrosDaUrl(eventos) {
  const { q = '', status, periodo, ano } = Object.fromEntries(new URLSearchParams(location.search));
  return { q, status: STATUS_EVENTO[status] ? status : PADRAO.status, periodo: PERIODOS[periodo] ? periodo : PADRAO.periodo,
    ano: anosDe(eventos, PADRAO.ano).find((a) => a === Number(ano)) ?? PADRAO.ano };
}
function guardarNaUrl(filtros) {
  const p = new URLSearchParams(Object.entries(filtros).filter(([k, v]) => v !== PADRAO[k]));
  history.replaceState(null, '', location.pathname + (p.size ? `?${p}` : ''));
}

function Quando({ evento }) {
  const passou = diasEntre(fimDe(evento), HOJE);
  if (passou > 0) return <span className="tag">Concluído há {passou} {passou === 1 ? 'dia' : 'dias'}</span>;
  const { texto, tag } = faltam(evento, HOJE);
  return tag ? <span className={`tag ${tag}`}>{texto}</span> : texto;
}

function Cartao({ evento: e, documentos, aoExcluir }) {
  const status = STATUS_EVENTO[e.status];
  const onde = [e.local, e.cidade].filter(Boolean).join(', ');
  const selos = selosDocumentos(e, documentos, HOJE);
  return (
    <div className={`box card${FECHADOS.includes(e.status) || fimDe(e) < HOJE ? ' apagado' : ''}`}>
      <a className="card-link" href={`evento.html?id=${e.id}`} aria-label={`Abrir ${e.nome}`} />
      <div className="topo"><b>{e.nome}</b><span className={`tag ${status.tag}`}>{status.nome}</span></div>
      <div className="muted">{datasDoEvento(e)}{onde && ` · ${onde}`} · <Quando evento={e} /></div>
      {e.contratante && <div className="muted">Contratante: {e.contratante}</div>}
      {selos.length > 0 && <div className="selos">{selos.map((s) => <span key={s.texto} className={`tag ${s.tag}`}>{s.texto}</span>)}</div>}
      <div className="acao-card">
        {pode('evento.editar') && <a className="btn-lixo btn-editar" href={`editar-evento.html?id=${e.id}`} title="Editar evento">✎ Editar</a>}
        {aoExcluir && <button type="button" className="btn-lixo" title="Excluir evento" onClick={aoExcluir}>🗑 Excluir</button>}
      </div>
    </div>
  );
}

function Eventos({ usuario, dados }) {
  const [eventos, setEventos] = useState(dados.eventos);
  const [aviso, setAviso] = useState(dados.aviso);
  const [filtros, setFiltros] = useState(() => filtrosDaUrl(dados.eventos));
  const filtro = (campo) => (valor) => setFiltros((f) => ({ ...f, [campo]: valor }));
  useEffect(() => guardarNaUrl(filtros), [filtros]);

  async function excluir(evento) {
    if (!await excluirEvento(evento)) return;
    setEventos((l) => l.filter((e) => e !== evento));
    setAviso(lerAviso());
  }
  const lista = filtrar(eventos, filtros, HOJE);
  const { ano } = filtros;
  const vazio = eventos.length ? (eventos.some((e) => anoDe(e) === ano) ? `Nenhum evento de ${ano} com esses filtros.` : `Nenhum evento em ${ano}. Escolha outro ano acima.`)
    : usuario.admin ? 'Nenhum evento cadastrado ainda.'
      : 'Você ainda não está na equipe de nenhum evento. Peça ao gestor ou ao planejamento para te incluir.';
  return (
    <>
      <Cabecalho titulo="Eventos" lado={usuario.admin && (
        <>
          <a className="btn btn-ghost" href="importar.html" title="Cria um evento novo a partir da planilha de planejamento (.xlsx)">Importar planilha</a>
          <a className="btn btn-primary" href="novo-evento.html">+ Novo evento</a>
        </>
      )} />
      {aviso && <Aviso>{aviso}</Aviso>}
      <EscolhaAno anos={anosDe(eventos, PADRAO.ano)} valor={ano} aoEscolher={(v) => setFiltros((f) => ({ ...f, ano: v, periodo: PADRAO.periodo }))} />
      <div className="filtros">
        <input type="search" aria-label="Buscar evento" placeholder="Buscar por nome, local, cidade ou contratante" value={filtros.q} onChange={(e) => filtro('q')(e.target.value)} />
        <Escolha rotulo="Status" vazio="Todos os status" valor={filtros.status} opcoes={Object.entries(STATUS_EVENTO).map(([k, v]) => [k, v.nome])} aoMudar={filtro('status')} />
        <Escolha rotulo="Período" valor={filtros.periodo} opcoes={Object.entries(PERIODOS)} aoMudar={filtro('periodo')} />
      </div>
      <div className="muted">{lista.length} evento{lista.length !== 1 && 's'} em {ano}</div>
      <div className="cards">
        {lista.map((e) => <Cartao key={e.id} evento={e} documentos={dados.documentos.filter((d) => d.evento_id === e.id)} aoExcluir={usuario.admin && (() => excluir(e))} />)}
        {!lista.length && <Vazio>{vazio}</Vazio>}
      </div>
    </>
  );
}

abrirTela('eventos', { Tela: Eventos, buscar, erro: 'Não foi possível carregar os eventos. Recarregue a página em instantes.' });
