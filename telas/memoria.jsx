// Memória de cálculo: memoria.html?id=<evento>&tipo=<piso_fechamento|gradil_tenda…>[&item=<item da planilha>]
// Uma tela só para as 10: grade estilo Excel com as colunas e regras de app/js/memoria-config.js. O banco calcula; só o resultado sobe para a planilha.
import { useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { Cabecalho } from './comum/pecas.jsx';
import { abrirTela } from './comum/tela.jsx';
import { chaveDe } from './memoria-regras.js';
import { id, enderecoDoItem, buscar, bancoDe } from './memoria-dados.jsx';
import { Resultado, descer } from './memoria-celulas.jsx';
import { acoesDasLinhas, acaoDeColar } from './memoria-acoes.js';
import { GradeDaMemoria } from './memoria-grade.jsx';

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

  const { gravar, incluir, mudarCelula, incluirPelaUltima, apagar } = acoesDasLinhas({ atual, cfg, banco, trocar, setSetores, setAviso, erro, listas, setSalvando, chave, colChave, focar });

  const { colar } = acaoDeColar({ leitura, chave, listas, atual, gravar, incluir, setColagens, setAviso });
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
        <GradeDaMemoria colagens={colagens} cfg={cfg} linhas={linhas} salvando={salvando} listas={listas} leitura={leitura} mudarCelula={mudarCelula} apagar={apagar} incluirPelaUltima={incluirPelaUltima} />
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
