// Aba Tarefas do evento: quadro com uma coluna por etapa (Negociar → Pagamento + Frete e Geral) ou lista completa.
import { useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { pode } from '../app/js/permissoes.js';
import { ehDoPlanejamento, nomeResponsavel, prazoInfo, resumoFrete, tarefasBanco, textoErro, TIPO, tituloCurto } from '../app/js/tarefas-comum.js';
import { brl, LIMITE_CONTRATO } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cabecalho, Chips, Vazio } from './comum/pecas.jsx';
import { LinhaTarefa, useTarefas } from './comum/tarefas.jsx';
import { ok } from './comum/tela.jsx';

const COLUNAS = ['negociar', 'aprovar', 'contratar', 'pagamento', 'frete', 'manual'];
const SITUACOES = [['aberta', 'Abertas'], ['fechada', 'Concluídas e canceladas'], ['todas', 'Todas']];
const primeiroNome = (nome) => nome.split(' ')[0];

async function buscar({ id }) {
  const [usuarios, equipe, tarefas] = await Promise.all([
    supabase.from('usuarios').select('id, nome, papel').eq('ativo', true).order('nome').then(ok),
    supabase.from('evento_equipe').select('usuario_id').eq('evento_id', id).then(ok),
    tarefasBanco.doEvento(id),
  ]);
  // quem pode receber tarefa do evento: a equipe e gestor/planejamento (que veem todos os eventos)
  const naEquipe = new Set(equipe.map((x) => x.usuario_id));
  return { tarefas, usuarios, equipe: usuarios.filter((x) => naEquipe.has(x.id) || ['gestor', 'planejamento'].includes(x.papel)) };
}

const daPessoa = (t, resp) => !resp || (resp === 'gestao' ? t.tipo === 'aprovar' : resp === 'planejamento' ? ehDoPlanejamento(t) : t.responsavel_id === resp);

/** Chips de responsável: quem tem tarefa aberta, mais a Gestão e o Planejamento quando for o caso. */
function responsaveis(abertas, usuario) {
  const pessoas = new Map(abertas.filter((t) => t.tipo !== 'aprovar' && t.responsavel_id).map((t) => [t.responsavel_id, t.responsavel_nome]));
  return [
    ['', 'Todos'],
    ...[...pessoas].sort((a, b) => a[1].localeCompare(b[1])).map(([id, nome]) => [id, primeiroNome(nome) + (id === usuario.id ? ' (eu)' : '')]),
    ...(abertas.some((t) => t.tipo === 'aprovar') ? [['gestao', 'Gestão']] : []),
    ...(abertas.some(ehDoPlanejamento) ? [['planejamento', 'Planejamento']] : []),
  ];
}

function Detalhe({ t, semResp }) {
  if (t.tipo === 'frete') return `${primeiroNome(nomeResponsavel(t))} · ${resumoFrete(t)}`;
  if (t.tipo === 'manual') return `${nomeResponsavel(t)}${t.criado_por !== t.responsavel_id && t.criado_por_nome ? ` · por ${primeiroNome(t.criado_por_nome)}` : ''}`;
  const valor = Number(t.item_valor) || 0;
  return (
    <>
      {primeiroNome(nomeResponsavel(t))}{semResp && ' (criou o item)'}{pode('valores') && ` · ${valor ? brl.format(valor) : 'sem valor'}`}
      {['contratar', 'aprovar'].includes(t.tipo) && valor > LIMITE_CONTRATO && <> · <span className="txt-warn">contrato</span></>}
    </>
  );
}

function Cartao({ tarefa: t, aoAbrir }) {
  const p = prazoInfo(t);
  const doItem = t.tipo !== 'manual' && t.tipo !== 'frete';
  const semResp = doItem && t.tipo !== 'aprovar' && !t.item_responsavel_id && !t.atracao_id;
  return (
    <button type="button" className={`cartao-t${p.atrasada ? ' atrasada' : ''}${semResp ? ' sem-resp' : ''}`} onClick={() => aoAbrir(t)}>
      <b>{doItem ? t.item_nome : tituloCurto(t)}{t.atracao_nome && <> <span className="muted">· {t.atracao_nome}</span></>}</b>
      <span className="muted"><Detalhe t={t} semResp={semResp} /></span>
      {semResp && <span className="txt-warn" style={{ fontSize: 12 }}>sem Resp. na planilha</span>}
      <span className={p.cls || 'muted'} style={{ fontSize: 12 }}>{p.texto}</span>
    </button>
  );
}

const porPrazo = (a, b) => a.prazo.localeCompare(b.prazo);

function Quadro({ tarefas, aoAbrir }) {
  const abertas = tarefas.filter((t) => t.status === 'aberta').sort(porPrazo);
  return (
    <div className="kanban">{COLUNAS.map((tipo) => {
      const coluna = abertas.filter((t) => t.tipo === tipo), feitas = tarefas.filter((t) => t.tipo === tipo && t.status === 'concluida').length;
      return (
        <div key={tipo} className="col">
          <div className="col-cab"><span className={`tt-${tipo}`}>{TIPO[tipo].nome}</span>
            <span className="muted">{coluna.length}{feitas > 0 && <> <span className="feitas txt-ok" title={`${feitas} concluída(s)`}>· ✓ {feitas}</span></>}</span></div>
          {coluna.map((t) => <Cartao key={t.id} tarefa={t} aoAbrir={aoAbrir} />)}
          {!coluna.length && <Vazio>Nada aqui.</Vazio>}
        </div>
      );
    })}</div>
  );
}

function Lista({ tarefas, situacao, aoMudarSituacao, ...linha }) {
  const fechada = (t) => t.status !== 'aberta';
  const lista = tarefas.filter((t) => situacao === 'todas' || fechada(t) === (situacao === 'fechada')).sort((a, b) => fechada(a) - fechada(b) || porPrazo(a, b));
  return (
    <section className="box">
      <Chips rotulo="Situação" style={{ marginBottom: 6 }} opcoes={SITUACOES} valor={situacao} aoEscolher={aoMudarSituacao} />
      {lista.length ? <div className="tarefas-lista">{lista.map((t) => <LinhaTarefa key={t.id} tarefa={t} {...linha} />)}</div> : <Vazio>Nenhuma tarefa aqui.</Vazio>}
    </section>
  );
}

function Tarefas({ usuario, evento, abas, dados }) {
  const { tarefas, abrir, concluir, criar } = useTarefas({ usuario, usuarios: dados.usuarios, inicial: dados.tarefas, buscar: () => tarefasBanco.doEvento(evento.id) });
  const [resp, setResp] = useState('');
  const [emLista, setEmLista] = useState(false);
  const [situacao, setSituacao] = useState('aberta');

  const abertas = tarefas.filter((t) => t.status === 'aberta');
  const atrasadas = abertas.filter((t) => prazoInfo(t).atrasada).length;
  const visiveis = tarefas.filter((t) => daPessoa(t, resp));

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo="Tarefas"
        botao={pode('tarefa.criar') && <button type="button" className="btn btn-primary" onClick={() => criar({ evento, usuarios: dados.equipe })}>+ Nova tarefa</button>} />
      {abas}
      <Chips rotulo="Responsável" valor={resp} opcoes={responsaveis(abertas, usuario)} aoEscolher={setResp} antes={<span className="muted">Responsável:</span>}>
        <span className="espaco" />
        <span className="muted">{abertas.length} abertas · <span className={atrasadas ? 'txt-bad' : undefined}>{atrasadas} atrasadas</span> · {tarefas.filter((t) => t.status === 'concluida').length} concluídas</span>
        <button type="button" className="chip" aria-pressed={emLista} onClick={() => setEmLista(!emLista)}>{emLista ? 'Ver quadro' : 'Ver lista'}</button>
      </Chips>
      <div>
        {emLista
          ? <Lista tarefas={visiveis} situacao={situacao} aoMudarSituacao={setSituacao} usuario={usuario} aoAbrir={abrir} aoConcluir={concluir} />
          : <Quadro tarefas={visiveis} aoAbrir={abrir} />}
      </div>
      <div className="box" style={{ fontSize: 14, color: 'var(--muted-2)', lineHeight: 1.6 }}>
        <b style={{ color: 'var(--text)' }}>Como funciona:</b> as tarefas Negociar, Aprovar, Contratar e Pagamento nascem da Planilha de trabalho e andam junto com a
        situação do item. Mudou a situação na planilha, a tarefa fecha e abre a próxima; responder a tarefa muda a planilha.
        Item sem Resp. gera a tarefa para quem criou o item. Aprovações ficam com a Gestão (todos os gestores e planejamento). Custos do artista vão para o produtor de logística do evento; sem ele, para o Planejamento.
        A tarefa <b style={{ color: 'var(--text)' }}>Frete</b> nasce com a tela Lista de frete ligada, vira “fazer o frete” quando a lista ganha itens do estoque
        e fecha sozinha quando todos eles saírem; ela fica com o produtor geral do evento.</div>
    </>
  );
}

abrirAba('tarefas', { titulo: 'Tarefas', Tela: Tarefas, buscar, erro: (e) => `Não foi possível carregar as tarefas. ${textoErro(e)}` });
