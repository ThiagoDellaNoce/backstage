// Cadastros da empresa (?aba=): Catálogo de itens, Fornecedores e Hotéis. Todos consultam; quem edita está em docs/permissoes.md.
import { Fragment, useState } from 'react';
import { fornecedoresBanco, hoteisBanco } from '../app/js/cadastros-dados.js';
import { janelaFornecedor, janelaHotel, textoErro } from '../app/js/cadastros-parceiros.js';
import { catalogoBanco, janelaItemCatalogo, ordemCatalogo, textoPrecos, textoUltimo } from '../app/js/catalogo-comum.js';
import { pode } from '../app/js/permissoes.js';
import { supabase } from '../app/js/supabase.js';
import { MEMORIAS } from '../app/js/util.js';
import { Alca, useArrastar } from './comum/arrastar.jsx';
import { novaOrdem } from './comum/ordem.js';
import { Aviso, Cabecalho, Chips, Escolha, Vazio } from './comum/pecas.jsx';
import { combina, plural } from './comum/texto.js';
import { abrirTela, ok } from './comum/tela.jsx';

const ABA = new URLSearchParams(location.search).get('aba') || 'catalogo';
const ABAS = [['catalogo', 'Catálogo de itens', 'cadastros.html'], ['fornecedores', 'Fornecedores', 'cadastros.html?aba=fornecedores'], ['hoteis', 'Hotéis', 'cadastros.html?aba=hoteis']];

const buscarCategorias = () => supabase.from('categorias').select('id, nome, ordem').order('ordem').then(ok);

// ---------- o que as três abas têm em comum ----------
/** Aviso no alto da lista: [aviso, (texto, tipo) => void]. */
function useAviso() {
  const [aviso, setAviso] = useState(null);
  return [aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>, (texto, tipo = 'info') => setAviso({ texto, tipo })];
}

/** Cabeçalho, abas, busca e filtros; `children` é a lista. filtro: { q, cat, ver }; ver: [[valor, nome]]. */
function TelaCadastro({ novo, aoCriar, aviso, busca, exemplo, ver, categorias, filtro, setFiltro, dicas, children }) {
  const mudar = (campo) => (valor) => setFiltro((f) => ({ ...f, [campo]: valor }));
  return (
    <>
      <Cabecalho titulo="Cadastros" botao={novo && <button type="button" className="btn btn-primary" onClick={aoCriar}>{novo}</button>}>
        Dados da empresa usados em todos os eventos.
      </Cabecalho>
      <nav className="abas" aria-label="Cadastros">
        {ABAS.map(([id, nome, href]) => <a key={id} href={href} className={id === ABA ? 'on' : undefined} aria-current={id === ABA ? 'page' : undefined}>{nome}</a>)}
        <span className="item-off" aria-disabled="true" title="Usuários: em breve">Usuários<span className="breve">em breve</span></span>
      </nav>
      {aviso}
      <div className="filtros">
        <input type="search" placeholder={exemplo} aria-label={busca} value={filtro.q} onChange={(e) => mudar('q')(e.target.value)} />
        <Escolha rotulo="Mostrar" valor={filtro.ver} opcoes={ver} aoMudar={mudar('ver')} />
      </div>
      {categorias && <Chips rotulo="Categoria" opcoes={[['', 'Todas'], ...categorias.map((c) => [c.id, c.nome])]} valor={filtro.cat} aoEscolher={mudar('cat')} />}
      <section className="box" style={{ padding: 8 }}>{children}</section>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.6 }}>{dicas}</div>
    </>
  );
}
const FILTRO = { q: '', cat: '', ver: 'ativos' };
const passaNoVer = (ver, x) => ver === 'todos' || x.ativo === (ver === 'ativos');
const Total = ({ children }) => <div className="muted" style={{ fontSize: 12, padding: 8 }}>{children}</div>;
const Nada = ({ children = '—' }) => <span className="muted">{children}</span>;
const NadaAqui = ({ children }) => <div style={{ padding: 12 }}><Vazio>{children}</Vazio></div>;
/** Põe o item novo ou salvo na lista. */
const comItem = (lista, item) => (lista.some((x) => x.id === item.id) ? lista.map((x) => (x.id === item.id ? { ...x, ...item } : x)) : [...lista, item]);

// ---------- Catálogo de itens ----------
async function buscarCatalogo() {
  const [categorias, itens, ultimos, precos] = await Promise.all([
    buscarCategorias(),
    supabase.from('catalogo_itens').select('id, nome, unidade, tipo_memoria, categoria_id, ativo, ordem').then(ok),
    catalogoBanco.ultimosValores(),
    catalogoBanco.precosFechados(),
  ]);
  return { categorias, itens, ultimos, precos };
}

function LinhaItem({ item, ultimo, precos, arrastando, aoEditar, aoVoltar }) {
  const texto = ultimo && textoUltimo(ultimo, item), fechado = precos && textoPrecos(precos, item);
  return (
    <tr data-id={item.id} data-grupo={item.categoria_id} className={arrastando ? 'arrastando' : item.ativo ? undefined : 'fora'}>
      <td>{aoEditar && item.ativo && <Alca />}<b>{item.nome}</b>{!item.ativo && <> <span className="tag">Fora do catálogo</span></>}</td>
      <td>{item.unidade}</td>
      <td>{MEMORIAS[item.tipo_memoria] || <Nada />}</td>
      {pode('valores') && (
        <td className="w-ult">
          {texto ? <span title={texto}>{texto}</span> : <Nada>sem orçamento ainda</Nada>}
          {fechado && <div className="preco-fechado" title={fechado}>{fechado}</div>}
        </td>
      )}
      <td style={{ textAlign: 'right' }}>
        {aoEditar && (item.ativo ? <button type="button" className="btn-link" onClick={aoEditar}>✎ Editar</button>
          : <button type="button" className="btn-link" onClick={aoVoltar}>Voltar ao catálogo</button>)}
      </td>
    </tr>
  );
}

function Catalogo({ usuario, dados: { categorias, ultimos, precos, ...dados } }) {
  const { admin } = usuario;
  const [itens, setItens] = useState(dados.itens);
  const [filtro, setFiltro] = useState(FILTRO);
  const [aviso, avisar] = useAviso();
  const guardar = (item) => setItens((l) => comItem(l, item));

  async function criar() {
    const r = await janelaItemCatalogo(null, { usuario, categorias, categoriaPadrao: filtro.cat, nomePadrao: filtro.q.trim() });
    if (!r) return;
    guardar(r.item);
    avisar(`"${r.item.nome}" cadastrado no catálogo.`);
  }
  async function editar(item) {
    const r = await janelaItemCatalogo(item, { usuario, categorias, ultimo: ultimos.get(item.id) });
    if (!r) return;
    guardar(r.tirado ? { ...item, ativo: false } : r.item);
    avisar(r.tirado ? `"${item.nome}" saiu do catálogo (continua nas planilhas que já o usam).` : `"${r.item.nome}" salvo.`);
  }
  async function voltar(item) {
    try {
      guardar(await catalogoBanco.editar(item.id, { ativo: true }));
      avisar(`"${item.nome}" voltou ao catálogo.`);
    } catch (e) { console.error(e); avisar(e.message || 'Não foi possível voltar o item.', 'erro'); }
  }

  const daCategoria = (id) => itens.filter((i) => i.categoria_id === id && passaNoVer(filtro.ver, i) && combina(filtro.q, [i.nome])).sort(ordemCatalogo);
  const { arrasto, eventos } = useArrastar({
    podeComecar() {
      if (!filtro.q.trim() && filtro.ver === 'ativos') return true;
      avisar('Para mudar a ordem, limpe a busca e mostre "No catálogo".', 'erro');
      return false;
    },
    idsDoGrupo: (grupo) => daCategoria(Number(grupo)).map((i) => i.id),
    async aoSoltar(ids) {
      const mudou = novaOrdem(ids, itens);
      mudou.forEach(guardar);
      try { await catalogoBanco.ordenar(mudou); } catch (e) {
        console.error(e);
        avisar(`Não foi possível salvar a nova ordem. ${e?.message || ''}`.trim(), 'erro');
      }
    },
  });
  const grupos = categorias.filter((c) => !filtro.cat || c.id === filtro.cat).map((c) => {
    const lista = daCategoria(c.id);
    return { ...c, itens: arrasto?.grupo === String(c.id) ? arrasto.ids.map((id) => lista.find((i) => i.id === id)) : lista };
  }).filter((g) => g.itens.length);

  return (
    <TelaCadastro novo={admin && '+ Novo item'} aoCriar={criar} aviso={aviso} busca="Buscar item" exemplo="Buscar item: ambulância, tenda, gerador…"
      ver={[['ativos', 'No catálogo'], ['fora', 'Fora do catálogo'], ['todos', 'Todos']]} categorias={categorias} filtro={filtro} setFiltro={setFiltro}
      dicas={(
        <>
          {pode('valores') && (
            <div><b>Último valor</b>: o orçamento mais recente do item em qualquer evento da empresa (Orçado ou Aprovado), só como referência.
              Itens sem memória mostram o valor unitário; com memória, a média por unidade (Gradil e tendas e Piso e fechamentos: só o total).</div>
          )}
          {admin ? <div><b>Ordem</b>: arraste pela alça ⋮⋮ (dentro da categoria). É a ordem da lista de Adicionar itens.</div>
            : <div>Só gestor e planejamento cadastram e editam itens.</div>}
        </>
      )}>
      {grupos.length ? (
        <div className="tw" {...(admin && eventos)}>
          <table className="planilha cat-tabela">
            <thead><tr><th>Item</th><th>Unidade</th><th>Memória de cálculo</th>{pode('valores') && <th>Último valor</th>}<th /></tr></thead>
            <tbody>{grupos.map((g) => (
              <Fragment key={g.id}>
                <tr className="cat"><td colSpan={pode('valores') ? 5 : 4}>{g.nome.toUpperCase()} <span className="muted" style={{ fontWeight: 400 }}>· {g.itens.length}</span></td></tr>
                {g.itens.map((i) => (
                  <LinhaItem key={i.id} item={i} ultimo={ultimos.get(i.id)} precos={precos.get(i.id)} arrastando={arrasto?.id === i.id}
                    aoEditar={admin && (() => editar(i))} aoVoltar={() => voltar(i)} />
                ))}
              </Fragment>
            ))}</tbody>
          </table>
          <Total>{plural(grupos.reduce((s, g) => s + g.itens.length, 0), 'item', 'itens')}</Total>
        </div>
      ) : <NadaAqui>Nenhum item encontrado.</NadaAqui>}
    </TelaCadastro>
  );
}

// ---------- Fornecedores e Hotéis: a mesma lista, com colunas diferentes ----------
const Contato = ({ de: { contato, telefone, email } }) => (contato || telefone || email ? (
  <>
    {contato && <div>{contato}</div>}
    {telefone && <div><a href={`tel:${telefone.replace(/[^\d+]/g, '')}`}>{telefone}</a></div>}
    {email && <div><a href={`mailto:${email}`}>{email}</a></div>}
  </>
) : <Nada />);

/**
 * @param {Array} t.colunas  [título, (x, uso) => conteúdo, classe]
 * @param {Function} t.campos  (x) => textos em que a busca procura
 * @param {Function} t.janela  (x | null, nomePadrao, podeEditar) => { salvo } | { desativado } | nada
 */
function Parceiros({ usuario, inicial, uso, nomes: [um, varios], colunas, campos, janela, ativar, aoSalvar, busca, vazio, categorias, dica }) {
  const editor = pode('parceiro.editar');   // produtores também; ver e reativar os desativados: só gestão e planejamento
  const podeMexer = (x) => editor && (usuario.admin || x.ativo);
  const [lista, setLista] = useState(inicial);
  const [filtro, setFiltro] = useState(FILTRO);
  const [aviso, avisar] = useAviso();
  const guardar = (x) => setLista((l) => comItem(l, x));

  async function abrir(x) {
    const r = await janela(x, filtro.q.trim(), !x || podeMexer(x));
    if (!r) return;
    if (r.desativado) { guardar({ ...x, ativo: false }); avisar(`"${x.nome}" desativado.`); return; }
    const mais = await aoSalvar?.(r.salvo, !x);
    guardar(r.salvo);
    avisar(`"${r.salvo.nome}" ${x ? 'salvo' : 'cadastrado'}.${mais || ''}`);
  }
  async function reativar(x) {
    try { await ativar(x.id, true); guardar({ ...x, ativo: true }); avisar(`"${x.nome}" reativado.`); } catch (e) {
      console.error(e);
      avisar(textoErro(e, `um ${um}`), 'erro');
    }
  }
  const visiveis = lista
    .filter((x) => passaNoVer(filtro.ver, x) && (!filtro.cat || x.categorias.includes(filtro.cat)) && combina(filtro.q, campos(x)))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  const botao = (texto, aoClicar) => <button type="button" className="btn-link" onClick={aoClicar}>{texto}</button>;
  return (
    <TelaCadastro novo={editor && `+ Novo ${um}`} aoCriar={() => abrir(null)} aviso={aviso} busca={busca} exemplo="Buscar: nome, cidade, contato…"
      ver={[['ativos', 'Ativos'], ['inativos', 'Desativados'], ['todos', 'Todos']]} categorias={categorias} filtro={filtro} setFiltro={setFiltro}
      dicas={<>{dica}{!editor && <div>Só produtores e gestão cadastram e editam.</div>}</>}>
      {visiveis.length ? (
        <div className="tw">
          <table className="cartoes-movel tab-cad">
            <thead><tr>{colunas.map(([titulo]) => <th key={titulo}>{titulo}</th>)}<th /></tr></thead>
            <tbody>{visiveis.map((x) => (
              <tr key={x.id} className={x.ativo ? undefined : 'fora'}>
                {colunas.map(([titulo, conteudo, classe]) => <td key={titulo} className={classe}>{conteudo(x, uso.get(x.id))}</td>)}
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {botao(podeMexer(x) && x.ativo ? '✎ Editar' : 'Ver', () => abrir(x))}
                  {podeMexer(x) && !x.ativo && <> · {botao('Reativar', () => reativar(x))}</>}
                </td>
              </tr>
            ))}</tbody>
          </table>
          <Total>{plural(visiveis.length, um, varios)}</Total>
        </div>
      ) : <NadaAqui>{lista.length ? `Nenhum ${um} com esses filtros.` : vazio}</NadaAqui>}
    </TelaCadastro>
  );
}
const colunaNome = (titulo) => [titulo, (x) => <><b>{x.nome}</b>{!x.ativo && <> <span className="tag">Desativado</span></>}{x.cidade && <div className="muted">{x.cidade}</div>}</>];
const COLUNA_CONTATO = ['Contato', (x) => <Contato de={x} />, 'cad-contato'];
const colunaUso = (um, varios) => ['Usado em', (x, u) => (u ? `${plural(u.itens ?? u.hospedagens, um, varios)} · ${plural(u.eventos, 'evento', 'eventos')}` : <Nada>nenhum</Nada>)];

async function buscarFornecedores() {
  const [categorias, inicial, uso] = await Promise.all([buscarCategorias(), fornecedoresBanco.listar(), fornecedoresBanco.uso()]);
  return { categorias, inicial, uso };
}
function Fornecedores({ usuario, dados }) {
  const { categorias, uso } = dados;
  const dePagamento = pode('parceiro.dados') ? [['CNPJ / CPF', (f) => f.cnpj || '—'], ['PIX', (f) => f.pix || '—']] : [];
  return (
    <Parceiros {...dados} usuario={usuario} nomes={['fornecedor', 'fornecedores']} busca="Buscar fornecedor" vazio="Nenhum fornecedor cadastrado ainda."
      campos={(f) => [f.nome, f.cidade, f.contato, f.cnpj, f.email, f.telefone]}
      colunas={[
        colunaNome('Fornecedor'),
        ['Categorias', (f) => (f.categorias.length ? f.categorias.map((id) => <span key={id}><span className="tag">{categorias.find((c) => c.id === id)?.nome || '?'}</span> </span>) : <Nada />)],
        COLUNA_CONTATO, ...dePagamento, colunaUso('item', 'itens'),
      ]}
      janela={async (f, nomePadrao, admin) => {
        const r = await janelaFornecedor(f, { admin, categorias, nomePadrao,
          salvar: (campos, cats, id) => fornecedoresBanco.salvar(campos, cats, id, usuario.empresa_id), desativar: (id) => fornecedoresBanco.ativo(id, false) });
        return r && { ...r, salvo: r.fornecedor };
      }}
      ativar={fornecedoresBanco.ativo}
      aoSalvar={async (f, novo) => {   // o banco liga sozinho os itens com o mesmo nome
        const n = await fornecedoresBanco.ligados(f.id).catch(() => 0);
        if (n) uso.set(f.id, { eventos: 1, ...uso.get(f.id), itens: n });
        return n && novo && ` ${plural(n, 'item da planilha foi ligado', 'itens da planilha foram ligados')} a ele.`;
      }}
      dica={(
        <>
          Nome igual ao digitado na planilha (sem diferenciar maiúsculas) liga o item ao cadastro sozinho; sem cadastro, a planilha mostra ⚠.
          Desativar tira das sugestões, mas o fornecedor continua ligado aos itens onde já está.
        </>
      )} />
  );
}

async function buscarHoteis() {
  const [inicial, uso] = await Promise.all([hoteisBanco.listar(), hoteisBanco.uso()]);
  return { inicial, uso };
}
const Hoteis = ({ usuario, dados }) => (
  <Parceiros {...dados} usuario={usuario} nomes={['hotel', 'hotéis']} busca="Buscar hotel" vazio="Nenhum hotel cadastrado ainda."
    campos={(h) => [h.nome, h.cidade, h.contato, h.endereco, h.email]}
    colunas={[colunaNome('Hotel'), ['Endereço', (h) => h.endereco || '—'], COLUNA_CONTATO, ['Observações', (h) => h.observacao || '—', 'cad-obs'], colunaUso('hospedagem', 'hospedagens')]}
    janela={async (h, _, admin) => {
      const r = await janelaHotel(h, { admin, salvar: (campos, id) => hoteisBanco.salvar(campos, id, usuario.empresa_id), desativar: (id) => hoteisBanco.ativo(id, false) });
      return r && { ...r, salvo: r.hotel };
    }}
    ativar={hoteisBanco.ativo}
    dica="Os hotéis aparecem na hospedagem do Artístico. Desativar tira da escolha, mas as hospedagens que já usam continuam." />
);

const TELAS = {
  fornecedores: { Tela: Fornecedores, buscar: buscarFornecedores, titulo: 'Fornecedores' },
  hoteis: { Tela: Hoteis, buscar: buscarHoteis, titulo: 'Hotéis' },
};
const { Tela, buscar, titulo } = TELAS[ABA] || { Tela: Catalogo, buscar: buscarCatalogo };
if (titulo) document.title = `Backstage · ${titulo}`;
abrirTela('cadastros', { Tela, buscar, erro: 'Não foi possível carregar os cadastros. Recarregue a página em instantes.' });
