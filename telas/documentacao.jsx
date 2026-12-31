// Aba Documentação do evento: um cartão por documento, com etapas, prazo em D-x, dependência e arquivos.
import { useState } from 'react';
import { listarAnexos } from '../app/js/anexos.js';
import { janelaDocumento, janelaNovoDocumento } from '../app/js/documento-janelas.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { diasEntre, dx, hoje } from '../app/js/util.js';
import { Anexos } from './comum/anexos.jsx';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Janela } from './comum/janela.jsx';
import { Aviso, Cabecalho, Kpi, Vazio } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';
import { dataBr, depende, ETAPAS, etapaSeguinte, indicadores, nomeDoc, porPrazo, prazoInfo, STATUS_DOC } from './documentacao-regras.js';

const COLUNAS = 'id, tipo_id, descricao, protocolo, status, data_solicitacao, prazo_dia_relativo, data_emissao, validade, vistoria_em, depende_de_id, responsavel_id, tipos_documento(nome)';

async function buscar({ id }, usuario, ativos) {
  const [documentos, tipos, usuarios, anexos] = await Promise.all([
    supabase.from('documentos').select(COLUNAS).eq('evento_id', id).then(ok),
    supabase.from('tipos_documento').select('id, nome').order('nome').then(ok),
    supabase.from('usuarios').select('id, nome').eq('ativo', true).order('nome').then(ok),
    listarAnexos(id, 'documento').catch((e) => { console.warn('Anexos indisponíveis (migration 27?)', e); return []; }),
  ]);
  const quantos = {};   // arquivos de cada documento
  for (const a of anexos) quantos[a.entidade_id] = (quantos[a.entidade_id] || 0) + 1;
  return { documentos, tipos, usuarios, quantos, ligada: ativos.includes('documentacao') };
}

/** Grava os documentos do evento. */
const banco = (eventoId, usuario) => ({
  salvar: async (id, campos) => ok(await supabase.from('documentos').update(campos).eq('id', id).eq('evento_id', eventoId).select(COLUNAS).single()),
  criar: (tipo_id) => supabase.from('documentos').insert({ evento_id: eventoId, tipo_id }).select(COLUNAS).single().then(semRepetir('Esse documento já existe neste evento.')),
  novoTipo: (nome) => supabase.from('tipos_documento').insert({ empresa_id: usuario.empresa_id, nome, padrao: false }).select('id, nome').single().then(semRepetir(`O tipo "${nome}" já existe.`)),
  async apagar(id) {
    // quem dependia dele deixa de depender (senão o banco não deixa apagar)
    ok(await supabase.from('documentos').update({ depende_de_id: null }).eq('evento_id', eventoId).eq('depende_de_id', id));
    ok(await supabase.from('documentos').delete().eq('id', id).eq('evento_id', eventoId));
  },
});
const semRepetir = (aviso) => (r) => { if (r.error?.code === '23505') throw new Error(aviso); return ok(r); };

const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function Indicadores({ docs, dataEvento }) {
  const n = indicadores(docs, dataEvento);
  return (
    <div className="kpis">
      <Kpi titulo="Aprovados" valor={`${n.aprovados} / ${docs.length}`} />
      <Kpi titulo="Atrasados" valor={n.atrasados} cor={n.atrasados ? 'var(--danger)' : undefined} />
      <Kpi titulo="Vencendo em até 5 dias" valor={n.vencendo} cor={n.vencendo ? 'var(--warn)' : undefined} />
      <Kpi titulo="Indeferidos" valor={n.indeferidos} cor={n.indeferidos ? 'var(--danger)' : undefined} />
    </div>
  );
}

const Linha = ({ rotulo, children }) => <><dt>{rotulo}</dt><dd>{children}</dd></>;

/** esperado: o documento de que este depende. */
function Documento({ doc: d, esperado, dataEvento, responsavel, arquivos, acoes }) {
  const st = STATUS_DOC[d.status], indeferido = d.status === 'indeferido', seguinte = etapaSeguinte(d.status);
  const prazo = prazoInfo(d, dataEvento);
  const botao = (texto, agir, resto) => <button type="button" className="btn btn-ghost btn-sm" onClick={() => agir(d)} {...resto}>{texto}</button>;
  return (
    <section className={`box doc st-doc-${d.status}`}>
      <div className="cab-box"><h2>{nomeDoc(d)}</h2><span className={`tag ${st.tag}`}>{st.nome}</span></div>
      {d.tipos_documento && d.descricao && <div className="muted" style={{ marginTop: -4 }}>{d.descricao}</div>}
      <div className={`etapas${indeferido ? ' indeferido' : ''}`} title={st.nome}>
        {ETAPAS.map((e, i) => <i key={e} className={indeferido || i <= ETAPAS.indexOf(d.status) ? 'f' : ''} />)}
      </div>
      <dl className="ficha">
        <Linha rotulo="Protocolo">{d.protocolo || '—'}</Linha>
        <Linha rotulo="Prazo">{prazo ? <span className={prazo.tag && `txt-${prazo.tag}`}>{prazo.texto}</span> : '—'}</Linha>
        {d.data_solicitacao && <Linha rotulo="Solicitado em">{dataBr(d.data_solicitacao)}</Linha>}
        <Linha rotulo="Emitido">{dataBr(d.data_emissao)}</Linha>
        {d.validade && <Linha rotulo="Validade">{dataBr(d.validade)}</Linha>}
        {d.vistoria_em && <Linha rotulo="Vistoria">{dataHora(d.vistoria_em)} · {dx(diasEntre(dataEvento, d.vistoria_em.slice(0, 10)))}</Linha>}
        {esperado && <Linha rotulo="Depende de">{nomeDoc(esperado)} {esperado.status === 'aprovado'
          ? <span className="txt-ok">✓ aprovado</span> : <span className="txt-warn">({STATUS_DOC[esperado.status].nome.toLowerCase()})</span>}</Linha>}
        <Linha rotulo="Responsável">{responsavel}</Linha>
      </dl>
      {esperado && esperado.status !== 'aprovado' && d.status !== 'aprovado' && <div className="aguardando">⏳ Aguardando {nomeDoc(esperado)} aprovado</div>}
      <div className="acoes-doc">
        {d.status === 'pendente' && botao('Protocolar', acoes.protocolar, { className: 'btn btn-primary btn-sm' })}
        {seguinte && botao(`→ ${STATUS_DOC[seguinte].nome}`, acoes.avancar)}
        {botao('✎ Editar', acoes.editar)}
        {botao(arquivos ? `📎 ${arquivos}` : 'Anexar', acoes.anexar, { title: 'Arquivos do documento (protocolo, laudo, alvará…)' })}
      </div>
    </section>
  );
}

function Documentacao({ usuario, evento, abas, dados }) {
  const [docs, setDocs] = useState(dados.documentos);
  const [tipos, setTipos] = useState(dados.tipos);
  const [quantos, setQuantos] = useState(dados.quantos);
  const [aviso, setAviso] = useState(null);
  const [anexando, setAnexando] = useState(null);   // documento com a janela de anexos aberta
  const gravar = banco(evento.id, usuario), dataEvento = evento.data_evento;
  const doc = (id) => docs.find((d) => d.id === id);
  const nomes = (lista) => lista.map((x) => [x.id, x.nome]);

  /** Faz a ação e mostra o texto que ela devolve (ou o erro) no aviso do topo. */
  async function tentar(agir, falhou) {
    try { setAviso({ texto: await agir() }); }
    catch (e) { console.error(e); setAviso({ tipo: 'erro', texto: `${falhou} ${e?.message || ''}`.trim() }); }
  }
  /** Aprovar sem dizer a data de emissão: vale hoje. */
  const salvar = (d, campos, feito) => tentar(async () => {
    const emissao = 'data_emissao' in campos ? campos.data_emissao : d.data_emissao;
    const salvo = await gravar.salvar(d.id, campos.status === 'aprovado' && d.status !== 'aprovado' && !emissao ? { ...campos, data_emissao: hoje() } : campos);
    setDocs((l) => l.map((x) => (x.id === d.id ? { ...x, ...salvo } : x)));
    return feito;
  }, `Não foi possível salvar ${nomeDoc(d)}.`);

  const acoes = {
    async protocolar(d) {
      const esperado = doc(d.depende_de_id);
      if (esperado && esperado.status !== 'aprovado' && !confirm(`${nomeDoc(esperado)} ainda não foi aprovado. Protocolar ${nomeDoc(d)} mesmo assim?`)) return;
      const numero = prompt(`Número do protocolo de ${nomeDoc(d)}:`)?.trim();
      if (numero == null) return;
      await salvar(d, { status: 'protocolado', protocolo: numero || null, data_solicitacao: d.data_solicitacao || hoje() }, `${nomeDoc(d)} protocolado.`);
    },
    avancar(d) {
      const status = etapaSeguinte(d.status);
      return salvar(d, { status }, `${nomeDoc(d)}: ${STATUS_DOC[status].nome}.`);
    },
    async editar(d) {
      const r = await janelaDocumento(d, {
        nome: nomeDoc(d), dataEvento, status: Object.entries(STATUS_DOC).map(([k, s]) => [k, s.nome]), usuarios: nomes(dados.usuarios),
        outros: docs.filter((x) => x.id !== d.id).map((x) => [x.id, nomeDoc(x)]), formaCiclo: (outroId) => depende(docs, outroId, d.id),
      });
      if (r === 'apagar') await tentar(async () => {
        await gravar.apagar(d.id);
        setDocs((l) => l.filter((x) => x.id !== d.id).map((x) => (x.depende_de_id === d.id ? { ...x, depende_de_id: null } : x)));
        return `${nomeDoc(d)} apagado.`;
      }, 'Não foi possível apagar.');
      else if (r) await salvar(d, r, `${nomeDoc(d)} salvo.`);
    },
    anexar: setAnexando,
    async adicionar() {
      const usados = new Set(docs.map((d) => d.tipo_id));
      const r = await janelaNovoDocumento({ tipos: nomes(tipos.filter((t) => !usados.has(t.id))), criaTipo: usuario.admin });
      if (r) await tentar(async () => {
        let tipoId = r.tipo;
        if (r.novo) { const t = await gravar.novoTipo(r.novo); setTipos((l) => [...l, t]); tipoId = t.id; }
        const d = await gravar.criar(tipoId);
        setDocs((l) => [...l, d]);
        return `${nomeDoc(d)} adicionado.`;
      }, 'Não foi possível adicionar o documento.');
    },
  };

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={evento.nome} lado={<button type="button" className="btn btn-primary" onClick={acoes.adicionar}>+ Documento</button>} />
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {!dados.ligada && <div className="msg msg-info">A tela Documentação está desligada neste evento: os documentos ficam guardados, mas não aparecem nos alertas. Para ligar, use “Editar evento”.</div>}
      {abas}
      <Indicadores docs={docs} dataEvento={dataEvento} />
      <div className="muted">Etapas: Pendente → Protocolado → Em análise → Aprovado (ou Indeferido)</div>
      <div className="docs">
        {!docs.length && <Vazio>Nenhum documento neste evento. Use “+ Documento” (CEMIG, AVCB, CODAU, Alvará…).</Vazio>}
        {porPrazo(docs).map((d) => <Documento key={d.id} doc={d} esperado={doc(d.depende_de_id)} dataEvento={dataEvento} arquivos={quantos[d.id]}
          responsavel={dados.usuarios.find((u) => u.id === d.responsavel_id)?.nome || '—'} acoes={acoes} />)}
      </div>
      {anexando && (
        <Janela titulo={`Anexos · ${nomeDoc(anexando)}`} aoFechar={() => setAnexando(null)}>
          <Anexos dono={{ eventoId: evento.id, entidade: 'documento', entidadeId: anexando.id }} usuarios={dados.usuarios} podeApagar={() => pode('apagar')}
            aoMudar={(lista) => setQuantos((q) => ({ ...q, [anexando.id]: lista.length }))} />
        </Janela>
      )}
    </>
  );
}

abrirAba('documentacao', { titulo: 'Documentação', Tela: Documentacao, buscar, erro: 'Não foi possível carregar a documentação. Recarregue a página em instantes.' });
