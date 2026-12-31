// Aba Pontos de atenção do evento: indicadores, gráficos, filtros, lista e conversa de cada ponto (&item= filtra um item da planilha).
import { useRef, useState } from 'react';
import { supabase } from '../app/js/supabase.js';
import { ABERTOS, faixa, FAIXAS, ICONE, janelaPonto, pontosBanco, STATUS_PONTO } from '../app/js/pontos-comum.js';
import { hoje, numBr } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Aviso, Cabecalho, Chips, comoBotao, Kpi, Legenda, SeloPrioridade, Vazio } from './comum/pecas.jsx';
import { ok } from './comum/tela.jsx';

const STATUS = Object.keys(STATUS_PONTO);   // na ordem da lista
const itemDaUrl = Number(new URLSearchParams(location.search).get('item')) || null;

async function buscar({ id }) {
  const [itens, usuarios, pontos, comentarios] = await Promise.all([
    supabase.from('v_planilha').select('id, item_nome, categoria_nome').eq('evento_id', id).then(ok),
    supabase.from('usuarios').select('id, nome').then(ok),
    pontosBanco.doEvento(id),
    pontosBanco.comentarios(id),
  ]);
  return { itens, usuarios, pontos, comentarios };
}

// ---------- textos de tempo ----------
const dataHora = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function haQuanto(iso) {
  const min = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (min < 60) return min <= 1 ? 'agora' : `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
}
function duracao(ms) {
  const h = ms / 36e5;
  return h < 1 ? 'menos de 1 h' : h < 24 ? `${numBr(Math.round(h))} h` : `${numBr(Math.round((h / 24) * 10) / 10)} dias`;
}

// ---------- indicadores e gráficos (sempre do evento inteiro) ----------
const pequeno = (texto) => <span style={{ fontSize: 12 }}>{texto}</span>;

function Indicadores({ pontos }) {
  const abertos = pontos.filter((p) => ABERTOS.has(p.status));
  const altas = abertos.filter((p) => faixa(p.prioridade).id === 'alta').length;
  const resolvidos = pontos.filter((p) => p.status === 'resolvido' && p.resolvido_em);
  const tempo = resolvidos.reduce((s, p) => s + Date.parse(p.resolvido_em) - Date.parse(p.criado_em), 0);
  return (
    <div className="kpis">
      <Kpi titulo="Abertos" valor={abertos.length} cor="var(--warn)" sub={pequeno(`${abertos.filter((p) => p.status === 'em_andamento').length} em andamento`)} />
      <Kpi titulo="Prioridade alta abertos" valor={altas} cor={altas ? 'var(--danger)' : 'var(--text)'} sub={pequeno('prioridade 70 ou mais')} />
      <Kpi titulo="Resolvidos" valor={resolvidos.length} cor="var(--ok)" sub={pequeno(`de ${pontos.length} levantados`)} />
      <Kpi titulo="Tempo médio até resolver" valor={resolvidos.length ? duracao(tempo / resolvidos.length) : '—'} />
    </div>
  );
}

/** Conta quantas linhas há em cada grupo. */
function contar(lista, chave) {
  const m = new Map();
  for (const x of lista) m.set(chave(x), (m.get(chave(x)) || 0) + 1);
  return m;
}

/** linhas: [{ nome, cor, n }]; total: mostra também a porcentagem. */
function Barras({ titulo, linhas, total }) {
  const max = Math.max(1, ...linhas.map((l) => l.n));
  return (
    <section className="box"><h2>{titulo}</h2>
      {!linhas.length && <Vazio>Nenhum ponto aberto.</Vazio>}
      {linhas.length > 0 && <div className="barras">{linhas.map((l) => (
        <div key={l.nome} className="barra-linha" title={`${l.nome}: ${l.n}`}>
          <span className="b-nome">{l.nome}</span><span className="b-trilho"><span style={{ width: `${(l.n / max) * 100}%`, background: l.cor }} /></span>
          <b>{l.n}</b>{total && <span className="muted">{Math.round((l.n / total) * 100)}%</span>}
        </div>
      ))}</div>}
    </section>
  );
}

/** Levantados × resolvidos em cada um dos últimos 30 dias. */
function PorDia({ pontos }) {
  const dia = (iso) => hoje(new Date(iso));
  const levantados = contar(pontos, (p) => dia(p.criado_em)), resolvidos = contar(pontos.filter((p) => p.resolvido_em), (p) => dia(p.resolvido_em));
  const dias = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(); d.setDate(d.getDate() - 29 + i);
    return { data: d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), a: levantados.get(hoje(d)) || 0, b: resolvidos.get(hoje(d)) || 0 };
  });
  const max = Math.max(1, ...dias.flatMap((d) => [d.a, d.b]));
  const barra = (n, cor) => <span style={{ height: `${(n / max) * 100}%`, background: cor }} />;
  return (
    <section className="box">
      <div className="cab-box"><h2>Levantados × resolvidos (30 dias)</h2><Legenda itens={[{ nome: 'Levantados', cor: 'var(--warn)' }, { nome: 'Resolvidos', cor: 'var(--ok)' }]} /></div>
      <div className="colunas duplas" style={{ '--n': 30 }}>{dias.map((d, i) => (
        <div key={d.data} className="col" title={`${d.data}: ${d.a} levantados, ${d.b} resolvidos`}>
          <div className="par">{barra(d.a, 'var(--warn)')}{barra(d.b, 'var(--ok)')}</div>
          <small>{i % 5 === 0 || i === 29 ? d.data : ''}</small>
        </div>
      ))}</div>
    </section>
  );
}

function Graficos({ pontos, itemDe }) {
  const abertos = pontos.filter((p) => ABERTOS.has(p.status));
  const porStatus = contar(pontos, (p) => p.status), porFaixa = contar(abertos, (p) => faixa(p.prioridade).id);
  const porCategoria = [...contar(abertos, (p) => itemDe(p)?.categoria_nome || 'Geral do evento')].map(([nome, n]) => ({ nome, n, cor: 'var(--link)' })).sort((a, b) => b.n - a.n);
  const corDaFaixa = { alta: faixa(100).cor, media: faixa(50).cor, baixa: faixa(0).cor };
  return (
    <div className="graf-grade">
      <Barras titulo="Por status" total={pontos.length} linhas={STATUS.map((k) => ({ ...STATUS_PONTO[k], n: porStatus.get(k) || 0 }))} />
      <Barras titulo="Abertos por prioridade" total={abertos.length} linhas={abertos.length ? FAIXAS.map((f) => ({ nome: f.nome, cor: corDaFaixa[f.id], n: porFaixa.get(f.id) || 0 })) : []} />
      <Barras titulo="Abertos por categoria" linhas={porCategoria.slice(0, 8)} />
      <PorDia pontos={pontos} />
    </div>
  );
}

// ---------- um ponto ----------
function Versoes({ edicoes, nome }) {
  return (
    <details className="versoes"><summary>Ver texto anterior ({edicoes.length} {edicoes.length === 1 ? 'edição' : 'edições'})</summary>
      {[...edicoes].reverse().map((v, i) => <div key={i}><span className="muted">{dataHora(v.em)} · {nome(v.por)} mudou de:</span> “{v.texto}”</div>)}
    </details>
  );
}

function Conversa({ comentarios, nome, podeApagar, aoComentar, aoApagar }) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const campo = useRef(null);
  async function enviar(e) {
    e.preventDefault();
    if (!texto.trim()) return;
    setEnviando(true);
    if (await aoComentar(texto.trim())) setTexto('');
    setEnviando(false);
    campo.current?.focus();
  }
  return (
    <div className="comentarios">
      {!comentarios.length && <div className="muted" style={{ fontSize: 13 }}>Nenhum comentário ainda.</div>}
      {comentarios.map((c) => (
        <div key={c.id} className="coment">
          <div><b>{nome(c.usuario_id)}</b> <span className="muted">{dataHora(c.criado_em)}</span>{' '}
            {podeApagar(c) && <button type="button" className="btn-x" title="Apagar comentário" aria-label="Apagar comentário" onClick={() => aoApagar(c)}>×</button>}</div>
          <div className="coment-txt">{c.texto}</div>
        </div>
      ))}
      <form className="coment-novo" onSubmit={enviar}>
        <textarea ref={campo} rows="2" placeholder="Comentar: resposta, observação, andamento…" aria-label="Comentário" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={enviando}>Comentar</button>
      </form>
    </div>
  );
}

function Ponto({ ponto: p, item, eventoId, usuario, nome, comentarios, aberto, aoAlternar, acoes }) {
  const { admin } = usuario;
  const alternar = (e) => { if (!e.target.closest('a')) aoAlternar(); };
  return (
    <article className={`pt-card box st-borda-${p.status}`}>
      <div className="ponto-cab" aria-expanded={aberto} {...comoBotao(alternar)}>
        <SeloPrioridade valor={p.prioridade} />
        <div className="ponto-txt">
          <div className="ponto-msg">{p.mensagem}{p.edicoes?.length > 0 && <> <span className="editada" title={`Mensagem editada ${p.edicoes.length}×`}>(editada)</span></>}</div>
          <div className="muted ponto-meta">
            {item ? <><a href={`item.html?id=${eventoId}&item=${item.id}`}>{item.item_nome}</a> · {item.categoria_nome}</> : 'Geral do evento'}
            {' '}· levantado por {nome(p.criado_por)} {haQuanto(p.criado_em)}
            {p.resolvido_em && ` · ${STATUS_PONTO[p.status].nome.toLowerCase()} por ${nome(p.resolvido_por)} ${haQuanto(p.resolvido_em)}`}
          </div>
        </div>
        <span className={`selo-status st-ponto-${p.status}`}>{STATUS_PONTO[p.status].nome}</span>
        <span className="muted ponto-n" title="Comentários">💬 {comentarios.length}</span>
        <span className="muted">{aberto ? '▾' : '▸'}</span>
      </div>
      {aberto && (
        <div className="ponto-corpo">
          {p.edicoes?.length > 0 && <Versoes edicoes={p.edicoes} nome={nome} />}
          <div className="ponto-acoes">
            {admin
              ? <label className="muted">Status <select value={p.status} onChange={(e) => acoes.mudarStatus(p, e.target.value)}>{STATUS.map((k) => <option key={k} value={k}>{STATUS_PONTO[k].nome}</option>)}</select></label>
              : <span className="muted" title="Só gestor e planejamento mudam o status">Status: {STATUS_PONTO[p.status].nome}</span>}
            {(admin || p.criado_por === usuario.id) && <button type="button" className="btn btn-ghost btn-sm" onClick={() => acoes.editar(p, item)}>✎ Editar mensagem / prioridade</button>}
            {admin && <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--danger)' }} onClick={() => acoes.apagar(p)}>Apagar</button>}
          </div>
          <Conversa comentarios={comentarios} nome={nome} podeApagar={(c) => admin || c.usuario_id === usuario.id} aoComentar={(texto) => acoes.comentar(p, texto)} aoApagar={acoes.apagarComentario} />
        </div>
      )}
    </article>
  );
}

// ---------- a tela ----------
const alternar = (conjunto, v) => { const novo = new Set(conjunto); if (!novo.delete(v)) novo.add(v); return novo; };

function Pontos({ usuario, evento, abas, dados }) {
  const [pontos, setPontos] = useState(dados.pontos);
  const [comentarios, setComentarios] = useState(dados.comentarios);
  const [aviso, setAviso] = useState(null);
  const [abertos, setAbertos] = useState(new Set());   // cartões abertos
  const [status, setStatus] = useState(itemDaUrl ? new Set(STATUS) : ABERTOS);
  const [faixas, setFaixas] = useState(new Set());
  const [item, setItem] = useState(itemDaUrl);
  const [busca, setBusca] = useState('');

  const nome = (id) => dados.usuarios.find((u) => u.id === id)?.nome || '—';
  const itemDe = (p) => dados.itens.find((i) => i.id === p.planilha_item_id);
  const comentariosDe = (p) => comentarios.filter((c) => c.ponto_id === p.id);

  const q = busca.trim().toLowerCase();
  const visiveis = pontos.filter((p) => (!status.size || status.has(p.status))
    && (!faixas.size || faixas.has(faixa(p.prioridade).id))
    && (!item || p.planilha_item_id === item)
    && (!q || `${p.mensagem} ${itemDe(p)?.item_nome || ''} ${comentariosDe(p).map((c) => c.texto).join(' ')}`.toLowerCase().includes(q)))
    .sort((a, b) => STATUS.indexOf(a.status) - STATUS.indexOf(b.status) || b.prioridade - a.prioridade || Date.parse(b.criado_em) - Date.parse(a.criado_em));

  /** Faz a ação e mostra o resultado (ou o erro) no aviso do topo. */
  async function tentar(agir, feito, falhou) {
    try { await agir(); if (feito) setAviso({ tipo: 'info', texto: feito }); return true; }
    catch (e) { console.error(e); setAviso({ tipo: 'erro', texto: e.message || falhou }); return false; }
  }
  async function gravar(p, campos) {
    const novo = await pontosBanco.editar(p.id, campos);
    setPontos((l) => l.map((x) => (x.id === p.id ? { ...x, ...novo } : x)));
  }
  const acoes = {
    async levantar() {
      const campos = await janelaPonto(null, {});
      if (campos) await tentar(async () => {
        const p = await pontosBanco.criar({ evento_id: evento.id, ...campos });
        setPontos((l) => [...l, p]);
        setAbertos((a) => new Set(a).add(p.id));
      }, `${ICONE} Ponto de atenção levantado.`, 'Não foi possível levantar o ponto.');
    },
    async editar(p, doItem) {
      const campos = await janelaPonto(p, { itemNome: doItem?.item_nome });
      if (campos) await tentar(() => gravar(p, campos), 'Ponto de atenção atualizado.', 'Não foi possível salvar.');
    },
    mudarStatus: (p, novo) => tentar(() => gravar(p, { status: novo }), `Status: ${STATUS_PONTO[novo].nome}.`, 'Não foi possível mudar o status.'),
    async apagar(p) {
      if (!confirm('Apagar este ponto de atenção e os comentários dele? Não dá para desfazer.')) return;
      await tentar(async () => { await pontosBanco.apagar(p.id); setPontos((l) => l.filter((x) => x.id !== p.id)); }, 'Ponto de atenção apagado.', 'Não foi possível apagar.');
    },
    comentar: (p, texto) => tentar(async () => { const c = await pontosBanco.comentar(p.id, texto); setComentarios((l) => [...l, c]); }, null, 'Não foi possível comentar.'),
    async apagarComentario(c) {
      if (!confirm('Apagar este comentário?')) return;
      await tentar(async () => { await pontosBanco.apagarComentario(c.id); setComentarios((l) => l.filter((x) => x.id !== c.id)); }, null, 'Não foi possível apagar.');
    },
  };
  const limparItem = () => { setItem(null); history.replaceState(null, '', `pontos.html?id=${evento.id}`); };
  const rotulo = (texto) => <span className="muted" style={{ alignSelf: 'center', fontSize: 12 }}>{texto}</span>;
  const todos = status.size === STATUS.length;

  return (
    <>
      <Cabecalho acima={<CaminhoEvento evento={evento} />} titulo={`${ICONE} Pontos de atenção`} botao={<button type="button" className="btn btn-primary" onClick={acoes.levantar}>+ Ponto de atenção</button>} />
      {abas}
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <Indicadores pontos={pontos} />
      {pontos.length > 0 && <Graficos pontos={pontos} itemDe={itemDe} />}
      <div className="filtros"><input type="search" placeholder="Buscar na mensagem, item ou comentário…" aria-label="Buscar" value={busca} onChange={(e) => setBusca(e.target.value)} /></div>
      <Chips rotulo="Filtrar por status" antes={rotulo('Status:')} valor={status} aoEscolher={(k) => setStatus(alternar(status, k))}
        opcoes={STATUS.map((k) => [k, `${STATUS_PONTO[k].nome} (${pontos.filter((p) => p.status === k).length})`])}>
        <button type="button" className="btn-link" onClick={() => setStatus(todos ? ABERTOS : new Set(STATUS))}>{todos ? 'Só abertos' : 'Todos'}</button>
      </Chips>
      <Chips rotulo="Filtrar por prioridade" antes={rotulo('Prioridade:')} valor={faixas} opcoes={FAIXAS.map((f) => [f.id, f.nome])} aoEscolher={(k) => setFaixas(alternar(faixas, k))}>
        {item && <button type="button" className="chip" aria-pressed="true" title="Tirar o filtro do item" onClick={limparItem}>Item: {dados.itens.find((i) => i.id === item)?.item_nome || '—'} ×</button>}
      </Chips>
      <section className="pontos-lista">
        {!visiveis.length && <div className="box vazio" style={{ padding: 16 }}>{pontos.length ? 'Nenhum ponto com esses filtros.' : `Nenhum ponto de atenção levantado ainda. Use o ${ICONE} na planilha de trabalho ou “+ Ponto de atenção”.`}</div>}
        {visiveis.map((p) => <Ponto key={p.id} ponto={p} item={itemDe(p)} eventoId={evento.id} usuario={usuario} nome={nome} comentarios={comentariosDe(p)}
          aberto={abertos.has(p.id)} aoAlternar={() => setAbertos(alternar(abertos, p.id))} acoes={acoes} />)}
      </section>
    </>
  );
}

abrirAba('pontos', {
  titulo: 'Pontos de atenção',
  Tela: Pontos,
  buscar,
  erro: (e) => (e.code === '42P01' || /pontos_atencao/.test(e.message || '')
    ? <>Falta rodar a migration 13 (<code>20261130060000_pontos_atencao.sql</code>) no Supabase.</>
    : 'Não foi possível carregar os pontos de atenção. Recarregue a página em instantes.'),
});
