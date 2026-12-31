// Planilha de trabalho do evento (?id=): tabela por categoria, editada como no Excel.
import { cloneElement, useEffect, useRef, useState } from 'react';
import { pode } from '../app/js/permissoes.js';
import { ICONE, janelaPonto, pontosBanco } from '../app/js/pontos-comum.js';
import { brl, quandoCompleto, quandoFoi } from '../app/js/util.js';
import { abrirAba, CaminhoEvento } from './comum/evento.jsx';
import { Cancelar, Janela } from './comum/janela.jsx';
import { novaOrdem } from './comum/ordem.js';
import { Aviso, Cabecalho, Vazio } from './comum/pecas.jsx';
import { gravarItem } from './item-dados.js';
import { buscarPlanilha, criarCopia, gravarOrdem, salvarItem } from './planilha-dados.js';
import { Filtros } from './planilha-filtros.jsx';
import { eNumero } from './planilha-linha.jsx';
import { copiaDoItem, filtrar, lerCampo, SEM_FILTRO, temMemoria } from './planilha-regras.js';
import { SomaSelecao, Tabela } from './planilha-tabela.jsx';

const PROBLEMAS = { texto: 'Use só números (ex.: 1.234,50).', negativo: 'O valor não pode ser negativo.', zero: 'A frequência precisa ser maior que zero.' };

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

  const acoes = {
    async mudar(item, campos) {
      const [[campo, valor]] = Object.entries(campos);
      if (!eNumero(campo)) { if (valor !== (item[campo] ?? null)) await gravar(item, campos, `Não foi possível salvar ${item.item_nome}.`); return; }
      const { numero, problema } = lerCampo(campo, valor);
      if (problema) { marcarLinha(item.id, 'comErro'); setAviso({ tipo: 'erro', texto: PROBLEMAS[problema] }); return; }
      if (numero !== Number(item[campo])) await gravar(item, { [campo]: numero }, `Não foi possível salvar ${item.item_nome}.`);
    },
    async aprovar(item) {
      const novo = await gravar(item, { situacao: 'aprovado' }, 'Não foi possível aprovar.');
      if (novo) setAviso({ texto: `"${item.item_nome}" aprovado: ${brl.format(Number(novo.valor_total) || 0)}.` });
    },
    async levantarPonto(item, abertos) {
      const r = await janelaPonto(null, { itemNome: item.item_nome, abertos, linkAba: `pontos.html?id=${evento.id}&item=${item.id}` });
      if (!r) return;
      try {
        const ponto = await pontosBanco.criar({ evento_id: evento.id, planilha_item_id: item.id, ...r });
        setPontos((l) => [...l, ponto]);
        setAviso({ texto: `${ICONE} Ponto de atenção levantado em "${item.item_nome}" (prioridade ${ponto.prioridade}).` });
      } catch (e) { falha('Não foi possível levantar o ponto.', e); }
    },
    duplicar: setDuplicando,
    async tirar(item) {
      if (!confirm(`Tirar "${item.item_nome}" da planilha?\n\nO item é arquivado (não é apagado): se for adicionado de novo pelo catálogo, volta com os dados que tinha.`)) return;
      try {
        await gravarItem(item.id, evento.id, { arquivado: true });
        marcarAlterado(item.id);
        setItens((l) => l.filter((i) => i.id !== item.id));
        setAviso({ texto: `"${item.item_nome}" saiu da planilha.` });
      } catch (e) { falha('Não foi possível tirar o item da planilha.', e); }
    },
  };
  async function duplicar(item, { atual, nova, copiar }) {
    try {
      if (atual !== (item.descritivo ?? null)) trocar(await salvarItem(item, evento.id, { descritivo: atual }));
      const copia = await criarCopia(item, evento.id, copiaDoItem(item, { descritivo: nova, copiar }));
      setItens((l) => [...l, copia]);
      marcarAlterado(copia.id);
      marcarLinha(copia.id, 'nova');
      setAviso({ tipo: 'ok', texto: `Nova linha de "${item.item_nome}"${nova ? ` (${nova})` : ''} criada logo abaixo.` });
    } catch (e) { falha('Não foi possível duplicar.', e); }
  }
  function podeOrdenar() {
    if (!filtro.situacoes.size && !filtro.busca.trim()) return true;
    setAviso({ tipo: 'erro', texto: 'Para mudar a ordem, tire o filtro de situação e a busca por nome (a ordem vale para a categoria inteira).' });
    return false;
  }
  async function ordenar(ids) {
    const ordens = novaOrdem(ids, itens);
    setItens((l) => l.map((i) => ({ ...i, ...ordens.find((o) => o.id === i.id) })));
    try { await gravarOrdem(ordens, evento.id); } catch (e) { falha('Não foi possível salvar a nova ordem.', e); }
  }

  const adicionar = `adicionar-itens.html?id=${evento.id}`;
  const emBreve = (chave, texto, title) => pode(chave) && <a className="btn btn-ghost" aria-disabled="true" title={title}>{texto}</a>;
  return (
    <>
      <Cabecalho titulo={evento.nome} acima={<CaminhoEvento evento={evento} />} lado={<>
        {emBreve('conferencia', 'Conferência', 'Conferência em campo: em breve')}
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
