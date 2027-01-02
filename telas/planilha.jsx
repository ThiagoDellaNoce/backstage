// Planilha de trabalho do evento (?id=): tabela por categoria, editada como no Excel.
import { cloneElement, useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { quandoCompleto, quandoFoi } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cancelar, Janela } from './comum/janela.jsx';
import { Aviso, Cabecalho, Vazio } from './comum/pecas.jsx';
import { buscarPlanilha, salvarItem } from './planilha-dados.js';
import { Filtros } from './planilha-filtros.jsx';
import { filtrar, SEM_FILTRO, temMemoria } from './planilha-regras.js';
import { SomaSelecao, Tabela } from './planilha-tabela.jsx';
import { acoesDosItens, acoesDaTabela } from './planilha-acoes.js';

// ---------- partes ----------
function UltimaAtualizacao({ alteracoes, nomes, itens }) {
  const [id, ultima] = [...alteracoes].reduce((a, b) => (a && a[1].em >= b[1].em ? a : b), null) || [];
  if (!ultima) return null;
  const quem = nomes.get(ultima.por), item = itens.find((i) => i.id === id);
  return <div className="ultima-geral">Última atualização: <b title={quandoCompleto(ultima.em)}>{quandoFoi(ultima.em)}</b>{quem && ` por ${quem}`} · {item ? item.item_nome : 'item tirado da planilha'}</div>;
}

/** Outra linha do mesmo item do catálogo (ex.: parcelas). aoDuplicar({ atual, nova, copiar }) */
function JanelaDuplicar({ item, aoFechar, aoDuplicar }) {
  const [v, setV] = useState({ atual: item.descritivo ?? '', nova: '', copiar: true });
  const campoNovo = useRef(null), comMemoria = temMemoria(item);
  useEffect(() => { campoNovo.current.focus(); }, []);
  const duplicar = () => { aoFechar(); aoDuplicar({ atual: v.atual.trim() || null, nova: v.nova.trim() || null, copiar: v.copiar }); };
  const texto = (nome) => ({ value: v[nome], onChange: (e) => setV({ ...v, [nome]: e.target.value }), onKeyDown: (e) => { if (e.key === 'Enter') { e.preventDefault(); duplicar(); } } });
  return (
    <Janela titulo={`Duplicar ${item.item_nome}`} aoFechar={aoFechar} rodape={<><Cancelar aoFechar={aoFechar} /><button type="button" className="btn btn-primary" onClick={duplicar}>Duplicar</button></>}>
      <p className="muted" style={{ marginTop: 0 }}>Cria outra linha de <b>{item.item_nome}</b> logo abaixo desta, com situação e tarefas próprias. Use o descritivo para diferenciar as duas.</p>
      <div className="form-grid">
        <div className="campo largo"><label htmlFor="d-atual">Descritivo desta linha</label><input id="d-atual" placeholder="ex.: 1ª parcela" {...texto('atual')} /></div>
        <div className="campo largo"><label htmlFor="d-nova">Descritivo da nova linha</label><input id="d-nova" ref={campoNovo} placeholder="ex.: 2ª parcela" {...texto('nova')} /></div>
        <label className="campo largo" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={v.copiar} onChange={(e) => setV({ ...v, copiar: e.target.checked })} />
          {' '}Copiar fornecedor, responsável, unidade{!comMemoria && ', quantidade'} e valores{comMemoria && <span className="muted">(as linhas da memória não são copiadas)</span>}</label>
      </div>
    </Janela>
  );
}

const Legenda = () => {
  const selo = (situacao, texto) => <span className={`leg sit-${situacao}`}>{texto}</span>;
  return (
    <div className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>
      Clique numa célula para editar; Enter desce para a linha de baixo. Itens com memória de cálculo recebem a quantidade{pode('valores') && ' (e, nas memórias com R$, o valor)'} da própria memória.<br />
      Situação: {selo('estimado', 'Estimado · liberado para negociar')} {selo('orcado', 'Orçado · esperando aprovação')} {selo('aprovado', 'Aprovado · fechado (só gestor/planejamento aprovam e alteram)')} {selo('cancelado', 'Cancelado · não soma')}
    </div>
  );
};

// ---------- tela ----------
function Planilha({ usuario, evento, abas, dados }) {
  const [itens, setItens] = useState(dados.itens);
  const [pontos, setPontos] = useState(dados.pontos);
  const [alteracoes, setAlteracoes] = useState(dados.alteracoes);
  const [filtro, setFiltro] = useState(SEM_FILTRO);
  const [selecao, setSelecao] = useState(new Set());
  const [aviso, setAviso] = useState(dados.aviso && { texto: dados.aviso });
  const [linhas, setLinhas] = useState({});   // { id: 'salvando' | 'comErro' | 'nova' }
  const [duplicando, setDuplicando] = useState(null);
  const visiveis = filtrar(itens, filtro);

  const marcarLinha = (id, estado) => setLinhas((l) => ({ ...l, [id]: estado }));
  const marcarAlterado = (id) => setAlteracoes((m) => new Map(m).set(id, { em: new Date().toISOString(), por: usuario.id }));
  const trocar = (novo) => { setItens((l) => l.map((i) => (i.id === novo.id ? novo : i))); marcarAlterado(novo.id); };
  const falha = (oque, e) => { console.error(e); setAviso({ tipo: 'erro', texto: `${oque} ${e?.message || ''}`.trim() }); };
  /** Grava campos de um item, com a linha marcada enquanto isso. Devolve o item gravado, ou undefined se falhou. */
  async function gravar(item, campos, oqueFalhou) {
    marcarLinha(item.id, 'salvando');
    try { const novo = await salvarItem(item, evento.id, campos); trocar(novo); setAviso(null); return novo; } catch (e) { return falha(oqueFalhou, e); } finally { marcarLinha(item.id); }
  }

  const acoes = acoesDosItens({ gravar, marcarLinha, setAviso, evento, setPontos, falha, setDuplicando, marcarAlterado, setItens });
  const { duplicar, podeOrdenar, ordenar } = acoesDaTabela({ trocar, evento, setItens, marcarAlterado, marcarLinha, setAviso, falha, filtro, itens });

  const adicionar = `adicionar-itens.html?id=${evento.id}`;
  const emBreve = (chave, texto, title) => pode(chave) && <a className="btn btn-ghost" aria-disabled="true" title={title}>{texto}</a>;
  return (
    <>
      <Cabecalho titulo={evento.nome} acima={<CaminhoEvento evento={evento} />} lado={<>
        {pode('conferencia') && <a className="btn btn-ghost" href={`conferencia.html?id=${evento.id}`}>Conferência</a>}
        {emBreve('exportar', 'Exportar p/ Sheets', 'Exportar para Google Sheets: em breve')}
        {pode('item.adicionar') && <a className="btn btn-primary" href={adicionar}>+ Item do catálogo</a>}
      </>}>{pode('alteracoes') && <UltimaAtualizacao alteracoes={alteracoes} nomes={dados.nomes} itens={itens} />}</Cabecalho>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      {cloneElement(abas, null, <SomaSelecao itens={itens.filter((i) => selecao.has(i.id))} aoLimpar={() => setSelecao(new Set())} />)}
      <Filtros itens={itens} visiveis={visiveis} categorias={dados.categorias} filtro={filtro} aoMudar={setFiltro} />
      <section className="box" style={{ padding: itens.length ? 8 : '16px 24px' }}>
        {itens.length ? <Tabela itens={visiveis} filtro={filtro} selecao={selecao} aoSelecionar={setSelecao} estadoDe={(id) => ({ [linhas[id]]: true })} podeOrdenar={podeOrdenar} aoOrdenar={ordenar}
          acoes={acoes} evento={evento} admin={usuario.admin} dados={{ ...dados, pontos, alteracoes }} />
          : <Vazio>A planilha ainda não tem itens. {pode('item.adicionar') && <a href={adicionar}>+ Adicionar itens do catálogo</a>}</Vazio>}
      </section>
      <datalist id="lista-fornecedores">{dados.fornecedores.map((f) => <option key={f.id} value={f.nome} />)}</datalist>
      <Legenda />
      {duplicando && <JanelaDuplicar item={duplicando} aoFechar={() => setDuplicando(null)} aoDuplicar={(r) => duplicar(duplicando, r)} />}
    </>
  );
}

abrirAba('planilha', { titulo: 'Planilha', colunas: 'id, nome, exige_contratos', Tela: Planilha, buscar: buscarPlanilha, erro: 'Não foi possível carregar a planilha. Recarregue a página em instantes.' });
