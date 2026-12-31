// Adicionar itens do catálogo à planilha do evento (?id=): marcar de uma vez o que o evento vai contratar.
import { useState } from 'react';
import { catalogoBanco, janelaItemCatalogo, ordemCatalogo, textoUltimo } from '../app/js/catalogo-comum.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { avisar, MEMORIAS } from '../app/js/util.js';
import { abrirAba } from './comum/evento.jsx';
import { Chips, Escolha, Vazio } from './comum/pecas.jsx';
import { combina, plural } from './comum/texto.js';
import { ok } from './comum/tela.jsx';

// ---------- dados ----------
async function buscar({ id }, usuario, ativos) {
  const [categorias, catalogo, planilha, outrosEventos, ultimos] = await Promise.all([
    supabase.from('categorias').select('id, nome, ordem').order('ordem').then(ok),
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ordem').eq('ativo', true).is('artistico', null).then(ok),   // custo de artista: só no Artístico
    supabase.from('planilha_itens').select('id, catalogo_item_id, arquivado').eq('evento_id', id).then(ok),
    supabase.from('eventos').select('id, nome, data_evento').neq('id', id).order('data_evento', { ascending: false }).then(ok),
    catalogoBanco.ultimosValores(),
  ]);
  return {
    categorias, catalogo, outrosEventos, ultimos,
    memoriasDoEvento: Object.keys(MEMORIAS).filter((k) => ativos.includes(k)),
    naPlanilha: new Set(planilha.filter((p) => !p.arquivado).map((p) => p.catalogo_item_id)),
    arquivados: new Map(planilha.filter((p) => p.arquivado).map((p) => [p.catalogo_item_id, p.id])),   // item tirado da planilha volta em vez de duplicar
  };
}

const itensDoEvento = async (id) => ok(await supabase.from('planilha_itens').select('catalogo_item_id').eq('evento_id', id).eq('arquivado', false)).map((x) => x.catalogo_item_id);

/** Sem memória entra com quantidade 1 (a maioria é 1 unidade); com memória, a quantidade vem dela. */
async function adicionar(eventoId, itens, arquivados) {
  const novos = itens.filter((i) => !arquivados.has(i.id)).map((i) => ({ evento_id: eventoId, catalogo_item_id: i.id, quantidade: i.tipo_memoria === 'nenhuma' ? 1 : 0 }));
  const voltar = itens.filter((i) => arquivados.has(i.id)).map((i) => arquivados.get(i.id));
  if (novos.length) ok(await supabase.from('planilha_itens').insert(novos));
  if (voltar.length) ok(await supabase.from('planilha_itens').update({ arquivado: false }).in('id', voltar));
}

// ---------- lista ----------
function LinhaItem({ item, ultimo, naPlanilha, marcado, aoMarcar }) {
  const calcula = item.tipo_memoria !== 'nenhuma';
  return (
    <label className={`row${naPlanilha ? ' dis' : marcado ? ' sel' : ''}`}>
      <input type="checkbox" checked={naPlanilha || marcado} disabled={naPlanilha} onChange={(e) => aoMarcar(e.target.checked)} />
      <span className="nome"><span>{item.nome}</span><small>{item.unidade}{calcula && ` · memória: ${MEMORIAS[item.tipo_memoria]}`}</small></span>
      {ultimo && <span className="ultimo-valor" title={textoUltimo(ultimo, item)}>{textoUltimo(ultimo, item, true)}</span>}
      {naPlanilha ? <span className="tag" title="Para ter mais de uma linha deste item (ex.: parcelas), use ⧉ Duplicar na planilha">Já na planilha · ⧉ duplica lá</span>
        : calcula && <span className="tag info" title="Quantidade calculada pela memória de cálculo">Calcula</span>}
    </label>
  );
}

function Grupo({ nome, itens, marcados, naPlanilha, ultimos, marcar }) {
  const n = itens.filter((i) => marcados.has(i.id)).length;
  return (
    <>
      <div className="grp"><span>{nome}</span><span>{n > 0 && plural(n, 'selecionado', 'selecionados')}</span></div>
      {itens.map((i) => (
        <LinhaItem key={i.id} item={i} ultimo={ultimos?.get(i.id)} naPlanilha={naPlanilha.has(i.id)} marcado={marcados.has(i.id)} aoMarcar={(sim) => marcar([i.id], sim)} />
      ))}
    </>
  );
}

/** "+ Usar itens de outro evento…": marca os do catálogo que ainda não estão neste. */
function OutroEvento({ eventos, aoEscolher }) {
  const [texto, setTexto] = useState('');
  const usar = async (id) => {
    try {
      const n = aoEscolher(await itensDoEvento(Number(id)));
      setTexto(n ? `${plural(n, 'item marcado', 'itens marcados')} a partir desse evento.` : 'Esse evento não tem itens novos para este.');
    } catch (e) { console.error(e); setTexto('Não foi possível ler os itens desse evento.'); }
  };
  return (
    <div className="linha-add">
      <Escolha rotulo="Usar itens de outro evento" vazio="+ Usar itens de outro evento…" valor="" opcoes={eventos.map((e) => [e.id, e.nome])} aoMudar={usar} />
      <span className="muted" style={{ alignSelf: 'center' }}>{texto}</span>
    </div>
  );
}

// ---------- tela ----------
function AdicionarItens({ usuario, evento, dados }) {
  const { categorias, naPlanilha, arquivados, ultimos, outrosEventos, memoriasDoEvento } = dados;
  const [catalogo, setCatalogo] = useState(dados.catalogo);
  const [marcados, setMarcados] = useState(() => new Set());
  const [busca, setBusca] = useState('');
  const [categoria, setCategoria] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const planilha = `planilha.html?id=${evento.id}`;

  const marcar = (ids, sim = true) => setMarcados((antes) => {
    const novo = new Set(antes);
    for (const id of ids) if (sim) novo.add(id); else novo.delete(id);
    return novo;
  });
  const usarDeOutro = (ids) => {
    const novos = new Set(ids.filter((id) => catalogo.some((i) => i.id === id) && !naPlanilha.has(id) && !marcados.has(id)));
    marcar(novos);
    return novos.size;
  };
  async function cadastrar() {
    const r = await janelaItemCatalogo(null, { usuario, categorias, categoriaPadrao: categoria, nomePadrao: busca.trim(), marcar: true, memoriasDoEvento });
    if (!r) return;
    setCatalogo((l) => (l.some((i) => i.id === r.item.id) ? l : [...l, r.item]));
    if (r.marcar && !naPlanilha.has(r.item.id)) marcar([r.item.id]);
    setBusca(r.item.nome); setCategoria('');
  }
  async function salvar() {
    setSalvando(true); setErro('');
    try {
      await adicionar(evento.id, [...marcados].map((id) => catalogo.find((i) => i.id === id)), arquivados);
      avisar(`${plural(marcados.size, 'item adicionado', 'itens adicionados')} à planilha.`);
      location.href = planilha;
    } catch (e) {
      console.error(e);
      setErro(`Não foi possível adicionar os itens. ${e?.message || ''}`.trim());
      setSalvando(false);
    }
  }

  const grupos = categorias.filter((c) => !categoria || c.id === categoria)
    .map((c) => ({ ...c, itens: catalogo.filter((i) => i.categoria_id === c.id && combina(busca, [i.nome])).sort(ordemCatalogo) }))
    .filter((g) => g.itens.length);
  const n = marcados.size;
  return (
    <>
      <div>
        <div className="muted"><a href={planilha}>← Planilha</a> · {evento.nome}</div>
        <h1>Adicionar itens do catálogo</h1>
        <div className="muted">Marque os itens que este evento vai contratar. Fornecedor e valores você preenche depois, na planilha.</div>
      </div>
      <input id="busca" type="search" placeholder="Buscar: tenda, gerador, segurança…" aria-label="Buscar item" value={busca} onChange={(e) => setBusca(e.target.value)} />
      <Chips rotulo="Categoria" opcoes={[['', 'Todas'], ...categorias.map((c) => [c.id, c.nome])]} valor={categoria} aoEscolher={setCategoria} />
      {outrosEventos.length > 0 && <OutroEvento eventos={outrosEventos} aoEscolher={usarDeOutro} />}
      <section className="box cat-lista">
        {grupos.length ? grupos.map((g) => <Grupo key={g.id} nome={g.nome} itens={g.itens} {...{ marcados, naPlanilha, ultimos, marcar }} />) : <Vazio>Nenhum item encontrado.</Vazio>}
      </section>
      <div className="muted">Não achou? {usuario.admin
        ? <><button type="button" className="btn-link" onClick={cadastrar}>+ Cadastrar novo item no catálogo</button> · <a href="cadastros.html">editar itens em Cadastros</a></>
        : 'Peça ao gestor ou ao planejamento para cadastrar no catálogo.'}</div>
      {erro && <div className="msg msg-erro" role="alert">{erro}</div>}
      <div className="rodape-fixo">
        <span className="muted"><b style={{ color: 'var(--text)' }}>{plural(n, 'item', 'itens')}</b> selecionados</span>
        <div style={{ display: 'flex', gap: 8 }}>
          <a className="btn btn-ghost" href={planilha}>Cancelar</a>
          <button type="button" className="btn btn-primary" disabled={!n || salvando} onClick={salvar}>{salvando ? 'Adicionando…' : n ? `Adicionar ${n}` : 'Adicionar'}</button>
        </div>
      </div>
    </>
  );
}

abrirAba('planilha', {
  titulo: 'Adicionar itens',
  colunas: 'id, nome',
  Tela: AdicionarItens,
  buscar,
  bloqueio: { podeVer: () => pode('item.adicionar'), semAcesso: 'Adicionar itens é só para produtores e gestão.' },
  erro: 'Não foi possível carregar o catálogo. Recarregue a página em instantes.',
});
