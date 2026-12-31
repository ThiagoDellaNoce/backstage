// Memória de cálculo: memoria.html?id=<evento>&tipo=<piso_fechamento|gradil_tenda…>[&item=<item da planilha>]
// Uma tela só para as 10: grade estilo Excel com as colunas e regras de app/js/memoria-config.js. O banco calcula; só o resultado sobe para a planilha.
import { useEffect, useRef, useState } from 'react';
import { MEMORIAS_CONFIG, semValores } from '../app/js/memoria-config.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { brl, dinBr, FECHADO, MEMORIAS, numBr, SITUACAO } from '../app/js/util.js';
import { Campo, CampoLista } from './comum/campo.jsx';
import { montarMenuDoEvento, SemEvento } from './comum/evento.jsx';
import { Abas, Cabecalho } from './comum/pecas.jsx';
import { abrirTela, ok } from './comum/tela.jsx';
import { chaveDe, comRegras, editaveis, ehNumero, lerCelula, lerColagem, linhaNova, planoDaColagem } from './memoria-regras.js';

// ---------- banco ----------
const p = new URLSearchParams(location.search);
const id = Number(p.get('id')), tipo = p.get('tipo');
const enderecoDoItem = (item) => `memoria.html?id=${id}&tipo=${tipo}&item=${item}`;

async function buscar(usuario) {
  const completa = MEMORIAS_CONFIG[tipo];
  if (!completa) return { aviso: <div className="msg msg-info">A tela da memória {MEMORIAS[tipo] || tipo} ainda não existe. <a href={`planilha.html?id=${id}`}>Voltar para a planilha</a></div> };
  const cfg = pode('valores') ? completa : semValores(completa);
  const evento = id ? ok(await supabase.from('eventos').select('id, nome, publico_estimado').eq('id', id).maybeSingle()) : null;
  if (!evento) return { aviso: <SemEvento /> };
  const [modulos, itens, setores] = (await Promise.all([
    supabase.from('evento_modulos').select('modulo, ativo').eq('evento_id', id),
    supabase.from('v_planilha').select('id, item_nome, situacao').eq('evento_id', id).eq('tipo_memoria', tipo).order('id'),
    supabase.from('setores').select('id, nome, ordem').eq('evento_id', id).order('ordem'),
  ])).map(ok);
  const itemId = Number(p.get('item')) || itens[0]?.id || null, item = itens.find((i) => i.id === itemId);
  const [linhas, fornecedores, extra, catalogo] = await Promise.all([
    itemId ? supabase.from(cfg.tabela).select('*').eq('planilha_item_id', itemId).order('ordem').then(ok) : [],
    cfg.colunas.some((c) => c.tipo === 'fornecedor') ? supabase.from('fornecedores').select('id, nome').eq('ativo', true).order('nome').then(ok) : [],
    necessarioPeloPublico(evento.publico_estimado),
    !itemId && pode('item.adicionar') ? supabase.from('catalogo_itens').select('id, nome').eq('tipo_memoria', tipo).eq('ativo', true).then(ok) : [],
  ]);
  document.title = `Backstage · ${cfg.nome} · ${evento.nome}`;
  const ativos = modulos.filter((m) => m.ativo).map((m) => m.modulo);
  const abas = montarMenuDoEvento(usuario, evento, [...ativos, tipo], `mem:${tipo}`).map((a) => ({ href: `${a.href}?id=${id}`, nome: a.nome, ativa: a.codigo === 'planilha' }));
  return {
    evento, cfg, itens, itemId, setores, fornecedores, extra, catalogo, abas: <Abas rotulo="Seções do evento" itens={abas} />,
    linhas: linhas.sort((a, b) => a.ordem - b.ordem || a.id - b.id), leitura: FECHADO.has(item?.situacao) && !usuario.admin,
  };
}

/** Banheiros: quantos o público pede (parâmetro editável). */
async function necessarioPeloPublico(publico) {
  if (tipo !== 'banheiro' || !publico) return {};
  const { data } = await supabase.from('parametros_dimensionamento').select('pessoas_por_unidade').eq('codigo', 'banheiros').maybeSingle();
  if (!data) return {};
  const pessoasPorBanheiro = Number(data.pessoas_por_unidade);
  return { publico, pessoasPorBanheiro, necessarioBanheiros: Math.ceil(publico / pessoasPorBanheiro) };
}

const bancoDe = (tabela, itemId) => ({
  atualizar: async (linhaId, campos) => ok(await supabase.from(tabela).update(campos).eq('id', linhaId).eq('planilha_item_id', itemId).select().single()),
  inserir: async (campos) => ok(await supabase.from(tabela).insert({ ...campos, evento_id: id, planilha_item_id: itemId }).select().single()),
  apagar: async (linhaId) => ok(await supabase.from(tabela).delete().eq('id', linhaId).eq('planilha_item_id', itemId)),
  async novoSetor(nome) {
    const r = await supabase.from('setores').insert({ evento_id: id, nome }).select('id, nome, ordem').single();
    if (r.error?.code === '23505') throw new Error(`Já existe um setor "${nome}".`);
    return ok(r);
  },
  estimar: async () => ok(await supabase.from('planilha_itens').update({ situacao: 'estimado' }).eq('id', itemId).eq('situacao', 'sem_valor')),
});

// ---------- células ----------
const Opcoes = ({ lista }) => lista.map((o) => <option key={o.v} value={o.v}>{o.n}</option>);
const deCadastro = (lista) => lista.map((x) => ({ v: x.id, n: x.nome }));
const Bloqueada = () => <td className="bloq" title="Em branco para este item" />;

function Celula({ coluna: c, linha: l, cfg, setores, fornecedores, leitura, aoMudar }) {
  const v = l[c.campo], vale = !c.ativo || c.ativo(l);
  const campo = { className: 'cel', 'data-campo': c.campo, 'aria-label': c.titulo, disabled: leitura, aoMudar: (txt) => aoMudar(l.id, c, txt), valor: v == null ? '' : String(v) };
  switch (c.tipo) {
    case 'item': return <td><CampoLista {...campo}><Opcoes lista={cfg.itens} /></CampoLista></td>;
    case 'lista': return <td><CampoLista {...campo}><option value="">—</option><Opcoes lista={c.opcoes} /></CampoLista></td>;
    case 'fornecedor': return <td className="w-setor"><CampoLista {...campo}><option value="">—</option><Opcoes lista={deCadastro(fornecedores)} /></CampoLista></td>;
    case 'setor': return <td className="w-setor"><CampoLista {...campo}><option value="">—</option><Opcoes lista={deCadastro(setores)} />{!leitura && <option value="__novo">+ Novo setor…</option>}</CampoLista></td>;
    case 'texto': return <td className="w-texto"><Campo {...campo} placeholder="—" /></td>;
    case 'num': case 'int': case 'din': {
      if (!vale) return c.senao ? <td className="calc num"><b>{brl.format(Number(l[c.senao]) || 0)}</b></td> : <Bloqueada />;   // não editável: mostra o calculado
      const valor = c.tipo !== 'din' ? numBr(v) : c.calculado || v ? dinBr(v) : '';
      return (
        <td className={`num${c.calculado && v != null ? ' manual' : ''}`}><Campo {...campo} className="cel num" inputMode={c.tipo === 'int' ? 'numeric' : 'decimal'} valor={valor}
          placeholder={c.calculado && v == null ? dinBr(l[c.calculado] || 0) : undefined} title={c.dica} /></td>
      );
    }
    case 'calc': return vale ? <td className="calc num">{v == null ? '' : numBr(v)}</td> : <Bloqueada />;
    case 'calc_din': return <td className="calc num"><b>{brl.format(Number(v) || 0)}</b></td>;
    case 'calc_flag':
      if (!vale) return <td />;
      return <td className="calc">{v ? <span className="selo-sit" style={{ background: 'rgba(255,154,133,.16)', color: 'var(--danger)' }}>{c.sim || 'Sim'}</span> : c.nao && <span className="muted">{c.nao}</span>}</td>;
    default: return <td />;
  }
}

/** Última linha da grade: preencher a coluna que cria a linha já inclui. */
function LinhaDeIncluir({ cfg, aoIncluir }) {
  const campo = (c) => {
    const comum = { className: 'cel', id: 'nova-item', valor: '', aoMudar: aoIncluir };
    if (c.tipo === 'texto') return <Campo {...comum} aria-label={`Nova linha: ${c.titulo}`} placeholder={`+ ${c.novo || `Novo ${c.titulo.toLowerCase()}`}…`} />;
    const item = c.tipo === 'item';
    return <CampoLista {...comum} aria-label={`Nova linha: ${item ? 'escolha o item' : c.titulo}`}><option value="">{`+ ${item ? 'Escolha o item' : c.titulo}…`}</option><Opcoes lista={item ? cfg.itens : c.opcoes} /></CampoLista>;
  };
  return <tr className="nova">{cfg.colunas.map((c) => (c.campo === chaveDe(cfg) ? <td key={c.campo} className={c.tipo === 'texto' ? 'w-texto' : ''}>{campo(c)}</td> : <td key={c.campo} />))}<td /></tr>;
}

function Totais({ cfg, linhas }) {
  return (
    <tr className="total">
      {cfg.colunas.map((c, i) => {
        if (!i) return <td key={c.campo}><b>Total</b></td>;
        const t = cfg.totais[c.campo];
        if (!t) return <td key={c.campo} />;
        const unidade = t.u || t, campo = t.campo || c.campo;   // { campo, u } = soma outra coluna (ex.: valor final)
        const soma = linhas.reduce((s, l) => s + (Number(l[campo]) || 0), 0);
        return <td key={c.campo} className="num"><b>{unidade === 'R$' ? brl.format(soma) : `${numBr(soma)} ${unidade}`}</b></td>;
      })}
      <td />
    </tr>
  );
}

function Resultado({ resultado: r, indicadores, item, situacao }) {
  const quantidade = `${numBr(r.quantidade)} ${r.unidade}`;
  return (
    <section className="box res">
      <div className="destaque"><span className="muted">Vai para a planilha de trabalho</span>
        <b>{r.comValor ? brl.format(r.valor) : quantidade}</b>
        <span className="muted">{r.comValor && `quantidade: ${quantidade}`}{item && ` · ${item.item_nome} (${SITUACAO[situacao]?.nome || ''})`}</span></div>
      {indicadores.map((i) => (
        <div key={i.t}><span className="muted">{i.t}</span>
          <b style={i.cor && { color: i.cor }}>{i.din ? brl.format(Number(i.v) || 0) : typeof i.v === 'number' ? numBr(i.v) : i.v}{i.u && !i.din && ` ${i.u}`}</b>
          {i.sub && <span className="muted" style={{ fontSize: 12 }}>{i.sub}</span>}</div>
      ))}
    </section>
  );
}

/** Enter desce na mesma coluna, pulando célula bloqueada; no fim, vai para a linha de incluir. */
function descer(e) {
  if (e.key !== 'Enter' || !e.target.matches('input.cel')) return;
  e.preventDefault();
  if (e.target.id === 'nova-item') { e.target.blur(); return; }
  const alvo = `input[data-campo="${e.target.dataset.campo}"]`;
  let tr = e.target.closest('tr').nextElementSibling;
  while (tr?.dataset.id && !tr.querySelector(alvo)) tr = tr.nextElementSibling;
  const proximo = tr?.dataset.id ? tr.querySelector(alvo) : e.currentTarget.querySelector('#nova-item');
  if (proximo) proximo.focus(); else e.target.blur();
}

// ---------- a tela ----------
function Memoria({ dados }) {
  const { evento, abas, cfg, itens, itemId, fornecedores, extra, leitura } = dados;
  const item = itens.find((i) => i.id === itemId), chave = chaveDe(cfg), colChave = cfg.colunas.find((c) => c.campo === chave);
  const [linhas, setLinhas] = useState(dados.linhas);
  const [setores, setSetores] = useState(dados.setores);
  const [situacao, setSituacao] = useState(item?.situacao);
  const [aviso, setAviso] = useState(null);
  const [salvando, setSalvando] = useState(null);
  const [colagens, setColagens] = useState(0);
  const grade = useRef(null), atual = useRef(linhas), focar = useRef(null);
  const [banco] = useState(() => bancoDe(cfg.tabela, itemId));
  const listas = { cfg, setores, fornecedores }, resultado = cfg.resultado(linhas);

  // `atual` acompanha o que já mudou, para as gravações que terminam depois de outra mudança
  const trocar = (novas) => { atual.current = novas; setLinhas(novas); };
  const erro = (e, texto) => { console.error(e); setAviso({ tipo: 'erro', texto: `${texto} ${e?.message || ''}`.trim() }); };

  // Item "Sem valor" que passou a ter valor pela memória vira "Estimado" (liberado para negociar), como na planilha
  // (só memórias com R$; nas de quantidade o valor vem do unitário da planilha, que já faz isso)
  const virouEstimado = situacao === 'sem_valor' && resultado.comValor && resultado.valor > 0;
  useEffect(() => {
    if (!virouEstimado) return;
    setSituacao('estimado');
    banco.estimar().catch((e) => { console.error(e); setSituacao('sem_valor'); });
  }, [linhas]);
  useEffect(() => {
    if (!focar.current) return;
    grade.current.querySelector(focar.current)?.focus();
    focar.current = null;
  }, [linhas]);

  async function gravar(linhaId, campos) {
    const tudo = comRegras(atual.current.find((l) => l.id === linhaId), campos, cfg.aoMudar);
    if (!tudo) return;
    const nova = await banco.atualizar(linhaId, tudo);
    trocar(atual.current.map((l) => (l.id === linhaId ? { ...l, ...nova } : l)));
  }
  async function incluir(campos) {
    const ordem = atual.current.reduce((m, l) => Math.max(m, l.ordem || 0), 0) + 1;
    const l = await banco.inserir({ ...linhaNova(cfg, campos), ordem });
    trocar([...atual.current, l]);
    return l;
  }

  async function novoSetor(linhaId) {
    const nome = prompt('Nome do novo setor (ex.: Palco, Portaria, VIP):')?.trim();
    if (!nome) return;
    try {
      const s = await banco.novoSetor(nome);
      setSetores((l) => [...l, s].sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome)));
      await gravar(linhaId, { setor_id: s.id });
      setAviso({ tipo: 'info', texto: `Setor "${s.nome}" criado.` });
    } catch (e) { erro(e, 'Não foi possível criar o setor.'); }
  }
  async function mudarCelula(linhaId, c, txt) {
    if (txt === '__novo') { await novoSetor(linhaId); return; }
    const r = lerCelula(c, txt, listas);
    if (r.erro) { setAviso({ tipo: 'erro', texto: r.erro }); return; }
    setSalvando(linhaId);
    try { await gravar(linhaId, { [c.campo]: r.v }); setAviso(null); }
    catch (e) { erro(e, 'Não foi possível salvar.'); }
    setSalvando(null);
  }
  async function incluirPelaUltima(txt) {
    if (!txt.trim()) return;
    const cols = editaveis(cfg), proxima = cols[cols.findIndex((c) => c.campo === chave) + 1] || cols[0];
    try {
      const l = await incluir({ [chave]: lerCelula(colChave, txt, listas).v });
      focar.current = `tr[data-id="${l.id}"] [data-campo="${proxima.campo}"]`;
      setAviso(null);
    } catch (e) { erro(e, 'Não foi possível incluir a linha.'); }
  }
  async function apagar(linhaId) {
    if (!confirm('Apagar esta linha da memória?')) return;
    try { await banco.apagar(linhaId); trocar(atual.current.filter((l) => l.id !== linhaId)); }
    catch (e) { erro(e, 'Não foi possível apagar.'); }
  }

  /** Colar várias linhas e colunas do Excel, a partir da célula em que se está. */
  async function colar(e) {
    const matriz = leitura ? null : lerColagem(e.clipboardData?.getData('text') ?? '');
    if (!matriz) return;
    e.preventDefault();
    const linhaId = Number(e.target.closest('tr')?.dataset.id) || null, campo = e.target.dataset.campo || (e.target.id === 'nova-item' ? chave : null);
    let entraram = 0;
    const erros = [];
    for (const [i, x] of planoDaColagem(matriz, { ...listas, linhas: atual.current, campo, linhaId }).entries()) {
      try {
        if (x.campos) { await (x.id != null ? gravar(x.id, x.campos) : incluir(x.campos)); entraram += 1; }
      } catch (err) { x.erros.push(err?.message || 'erro ao salvar'); }
      erros.push(...x.erros.map((t) => `linha ${i + 1}: ${t}`));
    }
    setColagens((n) => n + 1);   // refaz a grade: some o que estava só digitado
    setAviso({
      tipo: erros.length ? 'erro' : 'info',
      texto: `${entraram} ${entraram === 1 ? 'linha colada' : 'linhas coladas'}.${erros.length ? ` Não entraram: ${erros.slice(0, 3).join(' · ')}${erros.length > 3 ? '…' : ''}` : ''}`,
    });
  }
  function irParaNova() {
    const campo = grade.current.querySelector('#nova-item');
    campo.scrollIntoView({ block: 'center' });
    campo.focus();
  }

  return (
    <>
      <Cabecalho titulo={<>{cfg.nome} <span className="muted" style={{ fontSize: 14, fontWeight: 400 }}>· memória de cálculo</span></>}
        acima={<><a href="eventos.html">Eventos</a> / <a href={`evento.html?id=${evento.id}`}>{evento.nome}</a> / <a href={`planilha.html?id=${evento.id}`}>Planilha de trabalho</a></>}
        lado={<>
          {itens.length > 1 && <select aria-label="Item da planilha" value={itemId} onChange={(e) => { location.href = enderecoDoItem(e.target.value); }}>{itens.map((i) => <option key={i.id} value={i.id}>{i.item_nome}</option>)}</select>}
          <a className="btn btn-ghost" href={`item.html?id=${evento.id}&item=${itemId}`}>Detalhe do item</a>
          {!leitura && <button type="button" className="btn btn-primary" onClick={irParaNova}>+ Nova linha</button>}
        </>} />
      {aviso && <div className={`msg msg-${aviso.tipo}`} role="status">{aviso.texto}</div>}
      {leitura && <div className="msg msg-info">Item aprovado: só gestor e planejamento alteram a memória. Você pode consultar.</div>}
      {abas}
      <Resultado resultado={resultado} indicadores={cfg.indicadores(linhas, extra)} item={item} situacao={situacao} />
      <section className="box" style={{ padding: 8 }}><div className="tw" ref={grade} onKeyDown={descer} onPaste={colar}>
        <table className="planilha memoria" key={colagens}>
          <thead><tr>{cfg.colunas.map((c) => <th key={c.campo} className={ehNumero(c.tipo) || c.tipo === 'calc' || c.tipo === 'calc_din' ? 'num' : ''}>{c.titulo}</th>)}<th /></tr></thead>
          <tbody>
            {linhas.map((l) => (
              <tr key={l.id} data-id={l.id} className={salvando === l.id ? 'salvando' : undefined}>
                {cfg.colunas.map((c) => <Celula key={c.campo} coluna={c} linha={l} {...listas} leitura={leitura} aoMudar={mudarCelula} />)}
                <td>{!leitura && pode('apagar') && <button type="button" className="btn-x" title="Apagar linha" aria-label="Apagar linha" onClick={() => apagar(l.id)}>×</button>}</td>
              </tr>
            ))}
            {!leitura && <LinhaDeIncluir cfg={cfg} aoIncluir={incluirPelaUltima} />}
            <Totais cfg={cfg} linhas={linhas} />
          </tbody>
        </table>
        {!linhas.length && <div className="vazio" style={{ padding: 8 }}>{leitura ? 'Nenhuma linha.' : `Nenhuma linha ainda: comece pela linha de baixo (${colChave.titulo}).`}</div>}
      </div></section>
      <div className="regras">{cfg.regras.map((r) => <div key={r} dangerouslySetInnerHTML={{ __html: r }} />)}</div>{/* textos fixos de memoria-config.js */}
      <div className="legenda"><span><i className="calc" />Calculado pelo sistema</span><span><i className="bloq" />Em branco para este item</span>
        <span>Enter desce · Tab avança · cole várias linhas do Excel de uma vez · a última linha é para incluir</span></div>
    </>
  );
}

/** O evento ainda não tem o item desta memória na planilha. */
function SemItem({ dados: { cfg, catalogo } }) {
  const [salvando, setSalvando] = useState(false), [erro, setErro] = useState(null);
  async function adicionar(itemDoCatalogo) {
    setSalvando(true);
    const r = await supabase.from('planilha_itens').insert({ evento_id: id, catalogo_item_id: itemDoCatalogo }).select('id').single();
    if (r.error) { setErro(r.error.message); setSalvando(false); return; }
    location.href = enderecoDoItem(r.data.id);
  }
  return (
    <>
      <div className="muted"><a href={`planilha.html?id=${id}`}>← Planilha de trabalho</a></div>
      <h1>{cfg.nome}</h1>
      <section className="box"><p style={{ marginTop: 0 }}>A planilha deste evento ainda não tem um item que use a memória <b>{cfg.nome}</b>.{!pode('item.adicionar') && ' Peça a um produtor ou à gestão para adicionar.'}</p>
        {catalogo.map((c) => <button key={c.id} type="button" className="btn btn-primary" disabled={salvando} onClick={() => adicionar(c.id)}>+ Adicionar “{c.nome}” à planilha</button>)}
        {erro && <div className="msg msg-erro" style={{ marginTop: 12 }}>{erro}</div>}</section>
    </>
  );
}

abrirTela('eventos', {
  buscar,
  Tela: ({ dados }) => dados.aviso ?? (dados.itemId ? <Memoria dados={dados} /> : <SemItem dados={dados} />),
  erro: 'Não foi possível carregar a memória. Recarregue a página em instantes.',
});
