// Aba Agentes do evento ?id=: uma caixa por agente, na ordem da vida do evento, com o que ele achou e as sugestões esperando aprovação.
// Só gestão e planejamento (docs/agentes.md). Quem calcula, confere e grava é o banco; aqui só se mostra e se pede.
import { useRef, useState } from 'react';
import { AGENTES, camposDaCorrecao, oQueFaz, PECAS, textoCorrigido, textoPerguntas } from '../app/js/agentes-comum.js';
import { janelaCorrecao } from '../app/js/agentes-correcao.js';
import { copiarTexto, janelaLeitura } from '../app/js/agentes-leitura.js';
import { lerResposta, marca, montarSugestoes } from '../app/js/agentes-leitor.js';
import { abrirAnexo } from '../app/js/anexos.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { brl, numBr, quandoCompleto, quandoFoi } from '../app/js/util.js';
import { resumoDecisao, resumoRodada } from './agentes-regras.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cabecalho } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';

/** ia = lê arquivo com o Claude da assinatura (copiar e colar) · sozinho = roda no banco quando a data muda · senão, regra fixa */
const CAIXAS = [
  { id: 'briefing', ia: true, faz: 'Lê o briefing do cliente e monta um rascunho: telas do evento e itens da planilha.', botao: 'Ler briefing' },
  { id: 'dimensionamento', faz: 'Pelo público estimado, calcula banheiros e seguranças e avisa quando o lançado é menos.', botao: 'Calcular' },
  { id: 'cronograma', faz: 'Põe no cronograma as estruturas que faltam, contando os dias de trás para a frente a partir do dia 0.', botao: 'Montar cronograma' },
  { id: 'rider', ia: true, faz: 'Lê o rider da atração: itens técnicos para a planilha, hotel, transporte e alimentação para os custos do artista.', botao: 'Ler rider' },
  { id: 'documentacao', ia: true, faz: 'Lê validade, emissão e protocolo dos arquivos e avisa quando um documento vence antes do fim do evento.', botao: 'Ler documento', regra: 'Conferir validades' },
  { id: 'mudanca_data', sozinho: true, faz: 'Trabalha sozinho: quando a data do evento muda, sugere as novas datas de hotel, transporte, show e passagem de som.' },
  { id: 'check', ia: true, faz: 'Compara a foto da montagem com o que está na planilha e diz se bate.', botao: 'Conferir foto' },
  { id: 'fechamento', faz: 'Depois do evento: compara estimado e fechado, mostra o que ficou aberto e guarda os preços no catálogo.', botao: 'Fechar evento' },
];

// ---------- banco ----------
const id = Number(new URLSearchParams(location.search).get('id'));

/** Pendentes do evento e a última vez que cada agente rodou nele. */
async function situacao() {
  const [sug, exe] = await Promise.all([
    supabase.from('agente_sugestoes').select('id, evento_id, agente, chave, acao, titulo, motivo, dados, status, criado_em')
      .eq('evento_id', id).eq('status', 'pendente').order('id').then(ok),
    supabase.from('agente_execucoes').select('id, agente, criado_em, saida').eq('evento_id', id).eq('ok', true)
      .order('criado_em', { ascending: false }).limit(100).then(ok),
  ]);
  const ultimas = {};
  for (const e of exe) ultimas[e.agente] ??= e;
  return { sugestoes: sug, ultimas };
}

async function buscar() {
  const [atual, documentos, atracoes, itens, anexos] = await Promise.all([
    situacao(),
    supabase.from('documentos').select('id, descricao, tipos_documento(nome)').eq('evento_id', id).then(ok),
    supabase.from('atracoes').select('id, nome').eq('evento_id', id).order('ordem').then(ok),
    supabase.from('v_planilha').select('id, item_nome, descritivo').eq('evento_id', id).eq('arquivado', false).is('atracao_id', null).then(ok),
    supabase.from('anexos').select('id, entidade, entidade_id, nome_arquivo, storage_path, tipo').eq('evento_id', id).order('id').then(ok),
  ]);
  return { atual, documentos: documentos.map((d) => ({ id: d.id, nome: d.tipos_documento?.nome || d.descricao || 'Documento' })), atracoes, itens, anexos };
}

// Memórias: só medidas e quantidades vão no pedido, nunca valores
const SEM_VALOR = /valor|preco|teto|total|_id$|^id$|ordem|tipo_memoria/;

/** O que o agente precisa saber: paraIA vai no pedido; o resto fica aqui para montar as sugestões. */
async function contexto(agente, alvoId, fase) {
  const e = ok(await supabase.from('eventos').select('nome, data_evento, data_fim, publico_estimado, local, cidade').eq('id', id).single());
  const evento = { nome: e.nome, data: e.data_evento, data_fim: e.data_fim, publico: e.publico_estimado, local: e.local, cidade: e.cidade };
  const base = { eventoId: id, alvoId };

  if (agente === 'documentacao') {
    const d = ok(await supabase.from('documentos').select('id, descricao, protocolo, data_emissao, validade, tipos_documento(nome)').eq('id', alvoId).eq('evento_id', id).single());
    const documento = { ...d, nome: d.tipos_documento?.nome || d.descricao || 'Documento' };
    return { ...base, documento, paraIA: { evento, documento: { nome: documento.nome, descricao: d.descricao } } };
  }
  if (agente === 'check') {
    const i = ok(await supabase.from('v_planilha').select('id, item_nome, descritivo, unidade, quantidade_final, tipo_memoria').eq('id', alvoId).eq('evento_id', id).single());
    const memoria = i.tipo_memoria === 'nenhuma' ? [] : ok(await supabase.from(`mem_${i.tipo_memoria}`).select('*').eq('planilha_item_id', i.id).limit(40));
    return { ...base, fase, item: { id: i.id, nome: i.item_nome }, paraIA: { fase, item: { nome: i.item_nome, descritivo: i.descritivo, quantidade: i.quantidade_final, unidade: i.unidade,
      medidas: memoria.map((m) => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== null && !SEM_VALOR.test(k)))) } } };
  }

  const [catalogo, planilha] = await Promise.all([
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categorias(nome)').eq('ativo', true).is('artistico', null).order('id').then(ok),
    supabase.from('v_planilha').select('id, item_nome, descritivo, quantidade, observacao, situacao, atracao_id, artistico').eq('evento_id', id).then(ok),
  ]);
  const vivos = planilha.filter((p) => p.situacao !== 'cancelado');
  const pecas = (memoria) => { const l = Object.keys(PECAS).filter((k) => PECAS[k].memoria === memoria); return l.length ? l : undefined; };   // as que o item aceita em "medidas"
  const comum = { evento, catalogo: catalogo.map((c) => ({ id: c.id, nome: c.nome, unidade: c.unidade, categoria: c.categorias?.nome, pecas: pecas(c.tipo_memoria) })),
    na_planilha: vivos.filter((p) => !p.atracao_id).map((p) => [p.item_nome, p.descritivo].filter(Boolean).join(' · ')) };
  if (agente === 'rider') {
    const atracao = ok(await supabase.from('atracoes').select('id, nome').eq('id', alvoId).eq('evento_id', id).single());
    return { ...base, atracao, catalogo, custos: vivos.filter((p) => p.atracao_id === atracao.id), paraIA: { ...comum, atracao: atracao.nome } };
  }
  const [modulos, ligados] = await Promise.all([
    supabase.from('modulos').select('codigo, nome, pergunta').eq('disponivel', true).eq('sempre_ativo', false).then(ok),
    supabase.from('evento_modulos').select('modulo').eq('evento_id', id).eq('ativo', true).then(ok),
  ]);
  const telas = modulos.filter((m) => !ligados.some((l) => l.modulo === m.codigo));
  return { ...base, catalogo, telas, paraIA: { ...comum, telas_desligadas: telas } };
}

const rodar = async (agente) => ok(await supabase.rpc('fn_agente_rodar', { p_agente: agente, p_evento: id }));
/** Resposta colada → sugestões. O banco confere tudo de novo ao gravar e ao aprovar. */
async function ler(agente, contextoLido, colado) {
  const { sugestoes, saida } = montarSugestoes(agente, lerResposta(agente, contextoLido, colado), { ...contextoLido, idFoto: marca(colado) });
  return ok(await supabase.rpc('fn_agente_registrar', { p_agente: agente, p_evento: id, p_sugestoes: sugestoes, p_saida: saida, p_modelo: 'Claude da assinatura' }));
}

// ---------- o que o agente achou, além das sugestões ----------
const Extra = ({ titulo, linhas }) => (linhas?.length ? <div className="ag-extra"><b>{titulo}</b><ul>{linhas.map((x, i) => <li key={i}>{x}</li>)}</ul></div> : null);

function Medidas({ medidas }) {
  return (
    <div className="ag-medidas">{medidas.map((m) => (
      <span key={m.nome} className="ag-medida"><span className="muted">{m.nome}</span><b>{numBr(m.necessario)}{m.unidade === 'm' && ' m'}</b>
        {m.lancado != null && <span className={`tag ${m.lancado >= m.necessario ? 'ok' : 'warn'}`}>{numBr(m.lancado)} na planilha</span>}</span>
    ))}</div>
  );
}

function Diferenca({ estimado, fechado }) {
  const d = Math.round((fechado - estimado) * 100) / 100;
  if (!d) return <span className="muted">igual</span>;
  return <span style={{ color: `var(--${d > 0 ? 'danger' : 'ok'})` }}>{d > 0 ? '+' : '−'}{brl.format(Math.abs(d))}</span>;
}

function Fechamento({ saida: s }) {
  const linha = (nome, l) => <tr key={l.nome || 'total'}><td>{nome}</td><td className="dir">{brl.format(l.estimado)}</td><td className="dir">{brl.format(l.fechado)}</td><td className="dir"><Diferenca {...l} /></td></tr>;
  return (
    <>
      <p style={{ margin: 0 }}>Total fechado do evento: <b>{brl.format(s.fechado_total)}</b></p>
      {s.categorias.length > 0
        ? <div className="tw"><table><thead><tr><th>Itens que tinham estimativa</th><th className="dir">Estimado</th><th className="dir">Fechado</th><th className="dir">Diferença</th></tr></thead>
          <tbody>{s.categorias.map((c) => linha(c.nome, c))}{linha(<b>Total</b>, { estimado: s.estimado, fechado: s.fechado })}</tbody></table></div>
        : <p className="muted" style={{ margin: 0 }}>Nenhum item fechado tinha estimativa para comparar.</p>}
      <Extra titulo="Passaram mais de 10% do estimado" linhas={s.estouros?.map((x) => `${x.item}: de ${brl.format(x.estimado)} para ${brl.format(x.fechado)}`)} />
    </>
  );
}

/** Copia as perguntas prontas para o cliente; se o navegador não deixar, mostra o texto para copiar à mão. */
function CopiarPerguntas({ evento, perguntas }) {
  const campo = useRef(null);
  return (
    <div className="ag-copiar">
      <button type="button" className="btn btn-ghost btn-sm" onClick={(e) => copiarTexto(textoPerguntas(evento.nome, perguntas), e.currentTarget, campo.current)}>Copiar perguntas</button>
      <textarea ref={campo} rows="6" readOnly hidden aria-label="Perguntas para copiar" />
    </div>
  );
}

function Saida({ agente, saida: s, evento }) {
  if (!s) return null;
  if (s.aviso) return <div className="msg msg-info">{s.aviso}</div>;
  if (agente === 'dimensionamento' && s.medidas) return <Medidas medidas={s.medidas} />;
  if (agente === 'fechamento' && s.categorias) return <Fechamento saida={s} />;
  return (
    <>
      {s.resumo && <p style={{ margin: 0 }}>{s.resumo}</p>}
      <Extra titulo="Sem item no catálogo" linhas={s.sem_catalogo} />
      <Extra titulo="Perguntas para responder" linhas={s.duvidas} />
      {s.duvidas?.length > 0 && <CopiarPerguntas evento={evento} perguntas={s.duvidas} />}
    </>
  );
}

// ---------- uma sugestão e uma caixa ----------
function Sugestao({ sugestao: s, parado, aoDecidir, aoCorrigir }) {
  const corrigido = textoCorrigido(s);
  return (
    <li className="ag-sug" data-id={s.id}>
      <div className="ag-texto"><b>{s.titulo}</b>{s.motivo && <span className="muted">{s.motivo}</span>}
        {corrigido && <span><span className="tag ok">Corrigido: {corrigido}</span></span>}
        <span className="muted">Ao aprovar: {oQueFaz(s)}.</span></div>
      <div className="ag-botoes">
        <button type="button" className="btn btn-primary btn-sm" disabled={parado} onClick={() => aoDecidir([s], true)}>✓ Aprovar</button>
        {camposDaCorrecao(s).length > 0 && <button type="button" className="btn btn-ghost btn-sm" disabled={parado} onClick={() => aoCorrigir(s)}>Corrigir</button>}
        <button type="button" className="btn btn-ghost btn-sm" disabled={parado} onClick={() => aoDecidir([s], false)}>Recusar</button>
      </div>
    </li>
  );
}

/** rodando: este agente está rodando; ocupado: algum está; decidindo: gravando a decisão desta caixa. */
function Caixa({ caixa: c, evento, sugestoes, ultima, mensagem: m, rodando, ocupado, decidindo, aoRodar, aoLer, aoDecidir, aoCorrigir }) {
  const parado = decidindo;
  function recusarTodas() {
    if (confirm(`Recusar as ${sugestoes.length} sugestões? O agente não sugere as mesmas de novo.`)) aoDecidir(sugestoes, false);
  }
  return (
    <section className="box ag-caixa" data-agente={c.id} aria-label={AGENTES[c.id]} aria-busy={rodando ? '' : undefined}>
      <div className="ag-topo">
        <div><h2>{AGENTES[c.id]}{sugestoes.length > 0 && <> <span className="tag warn">{sugestoes.length} para aprovar</span></>}</h2><div className="muted">{c.faz}</div></div>
        <div className="ag-rodar">
          {c.regra && <button type="button" className="btn btn-ghost btn-sm" disabled={ocupado || parado} onClick={aoRodar}>{c.regra}</button>}
          {c.botao && <button type="button" className="btn btn-ghost btn-sm" disabled={ocupado || parado} onClick={c.ia ? aoLer : aoRodar}>{rodando ? 'Rodando…' : c.botao}</button>}
          {ultima && <span className="muted" title={quandoCompleto(ultima.criado_em)}>Rodou {quandoFoi(ultima.criado_em)}</span>}
        </div>
      </div>
      {m && <div className={`msg msg-${m.tipo}`} role={m.tipo === 'erro' ? 'alert' : 'status'}>{m.texto}</div>}
      {ultima && !rodando && <Saida agente={c.id} saida={ultima.saida} evento={evento} />}
      {sugestoes.length > 1 && (
        <div className="ag-todas"><button type="button" className="btn btn-ghost btn-sm" disabled={parado} onClick={() => aoDecidir(sugestoes, true)}>✓ Aprovar todas ({sugestoes.length})</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={parado} onClick={recusarTodas}>Recusar todas</button></div>
      )}
      {sugestoes.length > 0 && <ul className="ag-lista">{sugestoes.map((s) => <Sugestao key={s.id} sugestao={s} parado={parado} aoDecidir={aoDecidir} aoCorrigir={aoCorrigir} />)}</ul>}
    </section>
  );
}

// ---------- a tela ----------
function Agentes({ evento, abas, dados }) {
  const [atual, setAtual] = useState(dados.atual);   // { sugestoes, ultimas }
  const [mensagens, setMensagens] = useState({});     // agente → { tipo, texto }
  const [rodando, setRodando] = useState(null);
  const [decidindo, setDecidindo] = useState(null);
  const dizer = (agente, mensagem) => setMensagens((m) => ({ ...m, [agente]: mensagem }));

  async function executar(agente, fazer) {
    setRodando(agente); dizer(agente, null);
    try {
      const r = await fazer();
      setAtual(await situacao());
      const texto = resumoRodada(r);
      if (texto) dizer(agente, { tipo: 'info', texto });
    } catch (e) {
      console.error(e);
      dizer(agente, { tipo: 'erro', texto: e?.message || 'Não foi possível rodar o agente.' });
    }
    setRodando(null);
  }
  async function abrirLeitura(agente) {
    const pedido = await janelaLeitura(agente, { evento, ...dados }, { contexto, abrirAnexo });
    if (pedido) await executar(agente, () => ler(agente, pedido.ctx, pedido.colado));
  }

  async function decidir(agente, lista, aprovar) {
    setDecidindo(agente);
    try {
      const resposta = ok(await supabase.rpc('fn_sugestoes_decidir', { p_ids: lista.map((s) => s.id), p_aprovar: aprovar }));
      const feitas = new Set(resposta.filter((x) => !x.erro).map((x) => x.id));
      setAtual((a) => ({ ...a, sugestoes: a.sugestoes.filter((s) => !feitas.has(s.id)) }));
      // o lançado mudou: refaz a conta · validade nova: o banco já confere se ela cobre o evento
      if (aprovar && feitas.size && (agente === 'dimensionamento' || lista.some((s) => feitas.has(s.id) && s.acao === 'documento_dados'))) {
        await rodar(agente).then(situacao).then(setAtual).catch((e) => console.warn('Conferência depois de aprovar falhou', e));
      }
      const r = resumoDecisao(lista, resposta, aprovar);
      dizer(agente, { tipo: r.erros ? 'erro' : 'info', texto: <>{r.feitas} {r.telas.map(([tela, href]) => <a key={href} href={href}>Abrir {tela} →</a>)} {r.erros}</> });
    } catch (e) {
      console.error(e);
      dizer(agente, { tipo: 'erro', texto: 'Não foi possível salvar a decisão. Tente de novo.' });
    }
    setDecidindo(null);
  }
  async function corrigir(s) {
    const nova = await janelaCorrecao(s, async (mudancas) => ok(await supabase.rpc('fn_sugestao_corrigir', { p_id: s.id, p_mudancas: mudancas })));
    if (nova) setAtual((a) => ({ ...a, sugestoes: a.sugestoes.map((x) => (x.id === s.id ? { ...x, dados: nova.dados } : x)) }));
  }

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo="Agentes">Eles leem, calculam e sugerem. Nada muda no evento até alguém aprovar.</Cabecalho>
      {abas}
      {CAIXAS.map((c) => (
        <Caixa key={c.id} caixa={c} evento={evento} sugestoes={atual.sugestoes.filter((s) => s.agente === c.id)} ultima={atual.ultimas[c.id]} mensagem={mensagens[c.id]}
          rodando={rodando === c.id} ocupado={!!rodando} decidindo={decidindo === c.id} aoRodar={() => executar(c.id, () => rodar(c.id))} aoLer={() => abrirLeitura(c.id)}
          aoDecidir={(lista, aprovar) => decidir(c.id, lista, aprovar)} aoCorrigir={corrigir} />
      ))}
    </>
  );
}

abrirAba('agentes', {
  titulo: 'Agentes',
  Tela: Agentes,
  buscar,
  bloqueio: { podeVer: () => pode('sugestoes'), semAcesso: 'A aba Agentes é só para gestores e planejamento.' },
  erro: 'Não foi possível carregar os agentes. Recarregue a página em instantes.',
});
