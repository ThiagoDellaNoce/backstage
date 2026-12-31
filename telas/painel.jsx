// Painel: frase do dia, indicadores, Vigia, minhas tarefas, próximos eventos e pontos de atenção. O RLS já limita aos eventos da pessoa.
import { useEffect, useRef, useState } from 'react';
import { editarFrases } from '../app/js/frases.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { ehMinha, prazoInfo, tarefasBanco, textoErro } from '../app/js/tarefas-comum.js';
import { dataCurta, dataPorExtenso, faltam, hoje, horarioEvento, STATUS_EVENTO } from '../app/js/util.js';
import { Chips, Kpi, Vazio } from './comum/pecas.jsx';
import { BotaoGavetas, GavetaTarefas, useRecolhidos, useTarefas } from './comum/tarefas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';
import { ATIVOS, eventosDaSemana, fraseDoDia, pontosDeAtencao, semana } from './painel-regras.js';
import { Vigia } from './painel-vigia.jsx';

const HOJE = hoje();

// ---------- dados ----------
async function buscarPontos(ids) {
  if (!ids.length) return { documentos: [], cronogramaHoje: [], pontosLevantados: [] };
  const [documentos, cronogramaHoje, comDocumentacao, levantados] = await Promise.all([
    supabase.from('documentos').select('id, evento_id, status, prazo_dia_relativo, descricao, tipos_documento(nome)').in('evento_id', ids).neq('status', 'aprovado').then(ok),
    supabase.from('v_cronograma').select('evento_id, titulo, periodo, fase').in('evento_id', ids).eq('data', HOJE).then(ok),
    supabase.from('evento_modulos').select('evento_id').in('evento_id', ids).eq('modulo', 'documentacao').eq('ativo', true).then(ok),
    // levantados pela equipe: só os abertos de prioridade alta (70+)
    pode('painel.prioridade') ? supabase.from('pontos_atencao').select('id, evento_id, planilha_item_id, mensagem, prioridade, status')
      .in('evento_id', ids).in('status', ['aberto', 'em_andamento']).gte('prioridade', 70) : { data: [] },
  ]);
  if (levantados.error) console.warn('Pontos de atenção indisponíveis', levantados.error);
  const ligada = new Set(comDocumentacao.map((m) => m.evento_id));
  return { documentos: documentos.filter((d) => ligada.has(d.evento_id)), cronogramaHoje, pontosLevantados: levantados.data || [] };
}

async function buscar(usuario) {
  const buscarEventos = supabase.from('eventos').select('id, nome, local, cidade, data_evento, data_fim, hora_inicio, hora_fim, status').in('status', ATIVOS).order('data_evento').then(ok);
  const [eventos, pontos, frases, usuarios, tarefas] = await Promise.all([
    buscarEventos,
    buscarEventos.then((l) => buscarPontos(l.map((e) => e.id))),
    supabase.from('frases_do_dia').select('id, texto').eq('ativa', true),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome'),
    tarefasBanco.minhas(usuario).catch((e) => { console.error(e); return { erro: textoErro(e) }; }),   // sem as tarefas, o resto do Painel continua
  ]);
  return { eventos, pontos: pontosDeAtencao({ eventos, ...pontos }, HOJE), frases: frases.data || [], usuarios: usuarios.data || [], tarefas };
}

// ---------- minhas tarefas ----------
const FILTROS = {
  abertas: { nome: 'Abertas', vazio: 'Nenhuma tarefa aberta com você. 🎉', f: (t, u) => t.status === 'aberta' && ehMinha(t, u) },
  atrasadas: { nome: 'Atrasadas', vazio: 'Nada atrasado.', f: (t, u) => FILTROS.abertas.f(t, u) && prazoInfo(t).atrasada },
  hoje: { nome: 'Para hoje', vazio: 'Nada para hoje.', f: (t, u) => FILTROS.abertas.f(t, u) && t.prazo <= HOJE },
  criei: { nome: 'Que eu criei', vazio: 'Você não tem tarefas abertas que criou para outras pessoas.', f: (t, u) => t.status === 'aberta' && t.tipo === 'manual' && t.criado_por === u.id },
  concluidas: { nome: 'Concluídas', vazio: 'Nenhuma concluída nos últimos 30 dias.', f: (t) => t.status !== 'aberta' },
};
const porPrazo = (a, b) => a.prazo.localeCompare(b.prazo) || a.id - b.id;
const porConclusao = (a, b) => (b.concluida_em || '').localeCompare(a.concluida_em || '');

/** Uma gaveta por evento, na ordem da data; tarefas gerais no fim. */
function porEvento(tarefas) {
  const grupos = new Map();
  for (const t of tarefas) {
    const id = t.evento_id || 0;
    if (!grupos.has(id)) grupos.set(id, { id, nome: t.evento_nome || 'Tarefas gerais', data: t.data_evento || '', itens: [] });
    grupos.get(id).itens.push(t);
  }
  return [...grupos.values()].sort((a, b) => (a.id === 0) - (b.id === 0) || a.data.localeCompare(b.data));
}

function MinhasTarefas({ usuario, eventos, usuarios, inicial }) {
  const { tarefas, abrir, concluir, criar } = useTarefas({ usuario, usuarios, inicial, buscar: () => tarefasBanco.minhas(usuario) });
  const [filtro, setFiltro] = useState('abertas');
  const [recolhidos, recolher] = useRecolhidos('backstage-tarefas-recolhidas');
  const secao = useRef(null);
  useEffect(() => { if (location.hash === '#tarefas') secao.current.scrollIntoView(); }, []);   // "Minhas tarefas" do menu

  const da = (f) => tarefas.filter((t) => FILTROS[f].f(t, usuario));
  const grupos = porEvento(da(filtro).sort(filtro === 'concluidas' ? porConclusao : porPrazo));
  const quando = (g) => {
    const evento = eventos.find((e) => e.id === g.id);
    return [g.data && dataCurta(g.data), evento && faltam(evento, HOJE).texto];
  };
  return (
    <section className="box" id="tarefas" ref={secao}>
      <div className="cabecalho" style={{ alignItems: 'center' }}>
        <h2 style={{ margin: 0 }}>Minhas tarefas</h2>
        <div className="lado">
          <Chips rotulo="Mostrar" valor={filtro} opcoes={Object.entries(FILTROS).map(([k, f]) => [k, `${f.nome} (${da(k).length})`])} aoEscolher={setFiltro} />
          <BotaoGavetas chaves={grupos.map((g) => g.id)} recolhidos={recolhidos} recolher={recolher} />
          {pode('tarefa.criar') && <button type="button" className="btn btn-primary btn-sm" onClick={() => criar({ eventos })}>+ Nova tarefa</button>}
        </div>
      </div>
      {grupos.length > 0
        ? <div className="tarefas-lista">{grupos.map((g) => (
          <GavetaTarefas key={g.id} chave={g.id} nome={g.nome} resumo={quando(g)} eventoId={g.id || null} tarefas={g.itens}
            recolhidos={recolhidos} recolher={recolher} usuario={usuario} aoAbrir={abrir} aoConcluir={concluir} />
        ))}</div>
        : <Vazio>{FILTROS[filtro].vazio}</Vazio>}
      <div className="muted" style={{ fontSize: 13, marginTop: 10 }}>Clique na tarefa para abrir. O círculo conclui na hora as tarefas gerais; as automáticas (da planilha) pedem a resposta.</div>
    </section>
  );
}

// ---------- alto da tela ----------
function Saudacao({ usuario, inicial }) {
  const [frases, setFrases] = useState(inicial);
  const nome = usuario.nome.split(' ')[0];
  const editar = async () => {
    try { setFrases(await editarFrases(usuario)); } catch (e) { console.error(e); alert('Não foi possível abrir as frases do dia.'); }
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
      <div>
        <div className="muted">{nome} · {dataPorExtenso()}</div>
        <h1>{fraseDoDia(frases, HOJE) || `Olá, ${nome}!`}</h1>
        {usuario.admin && <button type="button" className="btn-link" onClick={editar}>✎ Frases do dia</button>}
      </div>
      {usuario.admin && <a className="btn btn-primary" href="novo-evento.html">+ Novo evento</a>}
    </div>
  );
}

function Indicadores({ eventos, pontos }) {
  const daSemana = eventosDaSemana(eventos, HOJE), { inicio, fim } = semana(HOJE);
  const nomes = daSemana.slice(0, 2).map((e) => e.nome).join(', ') + (daSemana.length > 2 ? '…' : '');
  const levantados = pontos.filter((p) => p.href).length;                      // ☠ prioridade alta, da equipe
  const urgentes = pontos.filter((p) => p.tag === 'bad' && !p.href).length;    // documentos atrasados ou indeferidos
  const detalhe = [levantados > 0 && `${levantados} ☠ prioridade alta`, urgentes > 0 && `${urgentes} atrasado(s) ou indeferido(s)`].filter(Boolean).join(' · ');
  return (
    <div className="kpis">
      <Kpi titulo="Eventos ativos" valor={eventos.length} />
      <Kpi titulo="Eventos esta semana" valor={daSemana.length} sub={`${dataCurta(inicio)} a ${dataCurta(fim)}${nomes && ` · ${nomes}`}`} />
      <Kpi href="#pontos" titulo="Pontos de atenção" valor={pontos.length} cor={urgentes ? 'var(--danger)' : undefined} sub={detalhe || (pontos.length ? 'nenhum atrasado' : 'tudo em dia')} />
    </div>
  );
}

// ---------- próximos eventos e pontos de atenção ----------
function LinhaEvento({ evento: e }) {
  const status = STATUS_EVENTO[e.status], falta = faltam(e, HOJE), horario = horarioEvento(e);
  const onde = [e.local, e.cidade].filter(Boolean).join(', ');
  return (
    <tr>
      <td><b>{e.nome}</b>{onde && <div className="muted">{onde}</div>}</td>
      <td>{dataCurta(e.data_evento)}{e.data_fim && e.data_fim !== e.data_evento && ` a ${dataCurta(e.data_fim)}`}{horario && <div className="muted">{horario}</div>}</td>
      <td>{falta.tag ? <span className={`tag ${falta.tag}`}>{falta.texto}</span> : falta.texto}</td>
      <td><span className={`tag ${status.tag}`}>{status.nome}</span></td>
      <td className="dir">{pode('evento.editar') && <a className="btn btn-ghost btn-sm" href={`editar-evento.html?id=${e.id}`} title="Editar evento">✎ Editar</a>}{' '}
        <a className="btn btn-primary btn-sm" href={`evento.html?id=${e.id}`}>Entrar no evento →</a></td>
    </tr>
  );
}

function ProximosEventos({ eventos, admin }) {
  const proximos = eventos.filter((e) => (e.data_fim || e.data_evento) >= HOJE);   // já vêm por data
  return (
    <section className="box">
      <h2>Próximos eventos</h2>
      {proximos.length > 0
        ? <div className="tw"><table className="cartoes-movel">
          <thead><tr><th>Evento</th><th>Data</th><th>Faltam</th><th>Status</th><th /></tr></thead>
          <tbody>{proximos.map((e) => <LinhaEvento key={e.id} evento={e} />)}</tbody></table></div>
        : <Vazio>{admin ? 'Nenhum evento por vir. Crie um em “+ Novo evento”.' : 'Você ainda não está na equipe de nenhum evento por vir.'}</Vazio>}
    </section>
  );
}

function Pontos({ pontos }) {
  return (
    <section className="box" id="pontos">
      <h2>Pontos de atenção</h2>
      {pontos.length > 0
        ? <div className="atencao">{pontos.map((p, i) => {
          const linha = <><span className={`tag ${p.tag}`}>{p.selo}</span><span>{p.texto}</span></>;
          return p.href ? <a key={i} href={p.href} className="atencao-link">{linha}</a> : <div key={i}>{linha}</div>;
        })}</div>
        : <Vazio>Nada pedindo atenção agora.</Vazio>}
    </section>
  );
}

const Painel = ({ usuario, dados: { eventos, pontos, frases, usuarios, tarefas } }) => (
  <>
    <Saudacao usuario={usuario} inicial={frases} />
    {pode('painel.indicadores') && <Indicadores eventos={eventos} pontos={pontos} />}
    {pode('sugestoes') && <Vigia usuario={usuario} />}
    {tarefas.erro
      ? <section className="box" id="tarefas"><h2>Minhas tarefas</h2><div className="msg msg-erro">{tarefas.erro}</div></section>
      : <MinhasTarefas usuario={usuario} eventos={eventos} usuarios={usuarios} inicial={tarefas} />}
    <ProximosEventos eventos={eventos} admin={usuario.admin} />
    <Pontos pontos={pontos} />
  </>
);

abrirTela('painel', { Tela: Painel, buscar, erro: 'Não foi possível carregar o painel. Recarregue a página em instantes.' });
