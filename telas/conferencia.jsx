// Conferência em campo (?id=evento&fase=): o que chegou contra o que foi contratado, por fase. Sem nenhum valor em R$.
import { useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { dx, FASE, FECHADO, hoje, numBr, quandoCompleto, quandoFoi, SITUACAO } from '../app/js/util.js';
import { Anexos } from './comum/anexos.jsx';
import { Campo } from './comum/campo.jsx';
import { abrirAba } from './comum/evento.jsx';
import { Janela } from './comum/janela.jsx';
import { Cabecalho, Chips, Vazio } from './comum/pecas.jsx';
import { plural } from './comum/texto.js';
import { buscar, gravar } from './conferencia-dados.js';
import { conforme, diaDeHoje, divergente, faseDeHoje, grupos, naoFechados, progresso, recebido, visiveis } from './conferencia-regras.js';

const STATUS = { a_conferir: ['A conferir', ''], conforme: ['Conforme', 'ok'], divergente: ['Divergente', 'bad'] };
const FASE_DO_LINK = new URLSearchParams(location.search).get('fase');

function Progresso({ itens, conferencias }) {
  const { total, feitos, divergencias, porcento } = progresso(itens, conferencias);
  return (
    <div className="conf-progresso" role="status">
      <span>{feitos} de {plural(total, 'item conferido', 'itens conferidos')}</span>
      {divergencias > 0 && <b>{plural(divergencias, 'divergência', 'divergências')}</b>}
      <div className="conf-barra" aria-hidden="true"><i style={{ width: `${porcento}%` }} /></div>
    </div>
  );
}

/** Um item para conferir. c: o que já foi conferido; aoGravar(campos): grava e assina; aoAnotar(texto): só a observação. */
function Cartao({ item, c, fotos, quem, erro, salvando, aoGravar, aoAnotar, aoFotografar, aoErrar }) {
  const status = c?.status || 'a_conferir', [nome, cor] = STATUS[status];
  const contratado = c?.qtd_contratada ?? item.quantidade_final, mudou = contratado !== item.quantidade_final;
  const digitou = (texto) => { const campos = recebido(item, texto); return campos ? aoGravar(campos) : aoErrar('Digite só a quantidade que chegou, por exemplo 12 ou 8,5.'); };
  return (
    <section className={`box conf ${status}`} aria-busy={salvando || undefined}>
      <div className="conf-cab">
        <div><h3>{item.item_nome}</h3><span className="muted">{[item.descritivo, item.fornecedor_nome].filter(Boolean).join(' · ') || 'Sem fornecedor'}</span></div>
        <div className="conf-selos">{!FECHADO.has(item.situacao) && <span className="tag warn">{SITUACAO[item.situacao].nome}</span>}<span className={`tag ${cor}`}>{nome}</span></div>
      </div>
      <div className="grade-2">
        <div className="campo"><span className="conf-rotulo">Contratado</span>
          <span className="conf-qtd"><b>{numBr(contratado) || '—'}</b> {item.unidade}</span>
          {mudou && <span className="muted">Na planilha agora: {numBr(item.quantidade_final) || '—'} {item.unidade}</span>}</div>
        <label className="campo">Chegou
          <Campo valor={numBr(c?.qtd_recebida)} aoMudar={digitou} inputMode="decimal" placeholder="—" autoComplete="off" /></label>
      </div>
      {status === 'divergente' && <label className="campo">O que aconteceu?
        <Campo valor={c.observacao || ''} aoMudar={aoAnotar} placeholder="Ex.: faltou 1 tenda na Área VIP" /></label>}
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
      <div className="conf-acoes">
        <button type="button" className={`btn ${status === 'conforme' ? 'btn-ok' : 'btn-ghost'}`} aria-pressed={status === 'conforme'} disabled={salvando} onClick={() => aoGravar(conforme(item))}>✓ Conforme</button>
        <button type="button" className={`btn btn-ghost${status === 'divergente' ? ' conf-ruim' : ''}`} aria-pressed={status === 'divergente'} disabled={salvando} onClick={() => aoGravar(divergente(item))}>Divergente</button>
        <button type="button" className="btn btn-ghost" aria-label={`Fotos de ${item.item_nome}${fotos ? `: ${fotos}` : ''}`} disabled={salvando} onClick={aoFotografar}>📷{fotos ? ` ${fotos}` : ''}</button>
      </div>
      {c?.conferido_em && <div className="muted" title={quandoCompleto(c.conferido_em)}>{[quem, quandoFoi(c.conferido_em)].filter(Boolean).join(' · ')}</div>}
    </section>
  );
}

function Conferencia({ usuario, evento, dados }) {
  const [fase, setFase] = useState(FASE[FASE_DO_LINK] ? FASE_DO_LINK : faseDeHoje(evento, hoje()));
  const [todos, setTodos] = useState(false);
  const [conferencias, setConferencias] = useState(dados.conferencias);
  const [fotos, setFotos] = useState(dados.fotos);          // { id da conferência: quantas }
  const [situacao, setSituacao] = useState({});              // { id do item: { salvando } ou { erro } }
  const [fotografando, setFotografando] = useState(null);    // { item, conferenciaId }

  const daFase = new Map(conferencias.filter((c) => c.fase === fase).map((c) => [c.planilha_item_id, c]));
  const itens = visiveis(dados.itens, daFase, todos), diaHoje = diaDeHoje(evento, hoje()), fora = naoFechados(dados.itens);
  const marcar = (item, estado) => setSituacao((s) => ({ ...s, [item.id]: estado }));

  /** Grava e põe na tela. Devolve o registro, ou undefined se falhou (o erro fica no cartão). */
  async function salvar(item, campos, oque = 'salvar') {
    marcar(item, { salvando: true });
    try {
      const novo = await gravar(evento.id, item.id, fase, campos);
      setConferencias((l) => [...l.filter((c) => c.id !== novo.id), novo]);
      marcar(item, undefined);
      return novo;
    } catch (e) { console.error(e); marcar(item, { erro: `Não foi possível ${oque}. ${e?.message || ''}`.trim() }); }
  }
  const assinado = (campos) => (campos.status === 'a_conferir' ? { ...campos, conferido_por: null, conferido_em: null } : { ...campos, conferido_por: usuario.id, conferido_em: new Date().toISOString() });
  /** A foto pertence à conferência: cria o registro se o item ainda não tem. */
  async function fotografar(item) {
    const c = daFase.get(item.id) || await salvar(item, {}, 'abrir as fotos');
    if (c) setFotografando({ item, conferenciaId: c.id });
  }

  return (
    <>
      <Cabecalho acima={<><a href={`planilha.html?id=${evento.id}`}>← Planilha</a> · {evento.nome} · {dx(diaHoje)}</>} titulo="Conferência em campo" />
      <Chips rotulo="Fase" opcoes={Object.entries(FASE)} valor={fase} aoEscolher={(f) => { setFase(f); setSituacao({}); }} />
      <Progresso itens={itens} conferencias={daFase} />
      {!itens.length && <Vazio>Nenhum item fechado para conferir. Aqui entram os itens da Planilha a partir de Aprovado.</Vazio>}
      {grupos(itens, dados.dias, fase, diaHoje).map((g) => (
        <section key={`${fase}${g.dia}`} className="conf-dia" aria-label={g.titulo || undefined}>
          {g.titulo && <h2>{g.titulo}</h2>}
          <div className="conf-grade">
            {g.itens.map((item) => {
              const c = daFase.get(item.id);
              return <Cartao key={item.id} item={item} c={c} fotos={fotos[c?.id]} quem={dados.usuarios.find((u) => u.id === c?.conferido_por)?.nome} {...situacao[item.id]}
                aoGravar={(campos) => salvar(item, assinado(campos))} aoAnotar={(texto) => salvar(item, { observacao: texto.trim() || null })}
                aoFotografar={() => fotografar(item)} aoErrar={(erro) => marcar(item, { erro })} />;
            })}
          </div>
        </section>
      ))}
      {fora > 0 && <button type="button" className="chip conf-todos" aria-pressed={todos} onClick={() => setTodos(!todos)}>Mostrar também os não fechados ({fora})</button>}
      {fotografando && (
        <Janela titulo={`Fotos · ${fotografando.item.item_nome} · ${FASE[fase]}`} aoFechar={() => setFotografando(null)}>
          <Anexos dono={{ eventoId: evento.id, entidade: 'conferencia', entidadeId: fotografando.conferenciaId }} tipos={['foto']} tipoPadrao="foto" usuarios={dados.usuarios}
            podeApagar={() => pode('apagar')} aoMudar={(lista) => setFotos((f) => ({ ...f, [fotografando.conferenciaId]: lista.length }))} />
        </Janela>
      )}
    </>
  );
}

abrirAba('planilha', { titulo: 'Conferência em campo', Tela: Conferencia, buscar, erro: 'Não foi possível carregar a conferência. Recarregue a página em instantes.' });
