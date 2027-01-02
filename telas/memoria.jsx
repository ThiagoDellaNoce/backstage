// Memória de cálculo: memoria.html?id=<evento>&tipo=<piso_fechamento|gradil_tenda…>[&item=<item da planilha>]
// Uma tela só para as 10: grade estilo Excel com as colunas e regras de app/js/memoria-config.js. O banco calcula; só o resultado sobe para a planilha.
import { useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { Cabecalho } from './comum/pecas.jsx';
import { abrirTela } from './comum/tela.jsx';
import { chaveDe, comRegras, editaveis, ehNumero, lerCelula, lerColagem, planoDaColagem, linhaNova } from './memoria-regras.js';
import { id, enderecoDoItem, buscar, bancoDe } from './memoria-dados.jsx';
import { Celula, LinhaDeIncluir, Totais, Resultado, descer } from './memoria-celulas.jsx';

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
