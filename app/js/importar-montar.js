// Importação de planilha: monta o que vai para o banco (fn_importar_planilha) e o resumo da tela, com as regras de importar-plano.js.
import { chave } from './importar-ler.js';
import { converterMemoria } from './importar-memorias.js';
import { acharUsuario, faseDoDia, linhaVazia, NOME_MEMORIA, producaoDe, situacaoDe, STATUS_CONHECIDOS, valoresDe } from './importar-plano.js';
import { diasEntre } from './util.js';

/** Procura categoria, item e usuário nos cadastros pelo nome da planilha. */
function cadastros(ctx) {
  const cats = ctx.categorias.map((c) => ({ ...c, k: chave(c.nome) }));
  const catalogo = ctx.catalogo.filter((i) => i.ativo !== false && !i.artistico);
  const porTipo = {};   // tipo de memória → item do catálogo que a recebe
  for (const i of [...catalogo].sort((a, b) => (a.ordem ?? 0) - (b.ordem ?? 0))) if (i.tipo_memoria && i.tipo_memoria !== 'nenhuma') porTipo[i.tipo_memoria] ||= i;
  const usuarios = new Map();   // nome na planilha → usuário (ou null)
  return {
    porTipo, usuarios,
    extras: cats.find((c) => c.k === 'extras') || cats[cats.length - 1],
    item: (id) => ctx.catalogo.find((i) => i.id === id),
    categoriaDe(txt) {
      const k = chave(txt);
      return cats.find((x) => x.k === k) || cats.find((x) => k && (x.k.startsWith(k) || k.startsWith(x.k))) || null;
    },
    itemDe(nome, catId) {
      const k = chave(nome);
      return catalogo.find((i) => chave(i.nome) === k && i.categoria_id === catId) || catalogo.find((i) => chave(i.nome) === k) || null;
    },
    usuarioDe(nome) {
      if (!nome) return null;
      if (!usuarios.has(nome)) usuarios.set(nome, acharUsuario(nome, ctx.usuarios));
      return usuarios.get(nome);
    },
  };
}

/** Preço da planilha para as linhas de memória sem preço: por medida (coluna que a fórmula puxa) e o 1º valor unitário. */
function precosPorMemoria(leitura, cad) {
  const precos = {};
  for (const l of leitura.planilha.linhas) {
    const tipo = l.ref?.tipo || cad.itemDe(l.item, (cad.categoriaDe(l.categoria) || cad.extras).id)?.tipo_memoria;
    if (!tipo || tipo === 'nenhuma' || !(l.unit > 0)) continue;
    const campo = l.ref ? leitura.memorias[tipo]?.titulos?.[l.ref.coluna] : null;
    const p = (precos[tipo] ||= {});
    if (campo) p[campo] ??= l.unit;
    p.unitario ??= l.unit;
  }
  return precos;
}

/** Abas de memória com alguma linha que serve: tipo → { aba, linhas: [{campos, setor, fornecedor}] }. */
function lerMemorias(leitura, cad, avisos) {
  const memorias = {}, precos = precosPorMemoria(leitura, cad);
  for (const [tipo, m] of Object.entries(leitura.memorias)) {
    const ok = [], erros = [];
    for (const r of m.linhas) {
      const c = converterMemoria(tipo, r, precos[tipo]);
      if (c.erro) erros.push(`linha ${r.n}: ${c.erro}`); else ok.push(c);
    }
    // linha do molde só com o nome do item (ex.: "PISO" sem medidas) não é aviso
    const reais = erros.filter((e) => !/sem quantidade|sem mesas|sem item ou|sem dimens/.test(e));
    if (reais.length) avisos.push(`${m.aba}: ${reais.length} linha(s) ignorada(s) — ${reais.slice(0, 3).join('; ')}${reais.length > 3 ? '…' : ''}`);
    if (!ok.length) continue;
    if (cad.porTipo[tipo]) memorias[tipo] = { aba: m.aba, linhas: ok };
    else avisos.push(`${m.aba}: não há item com a memória ${NOME_MEMORIA[tipo]} no catálogo; as ${ok.length} linhas não serão importadas.`);
  }
  return memorias;
}

/** Destino de cada linha da planilha: um grupo de memória, um item solto, um item pendente de escolha ou nenhum. */
function separarLinhas(linhas, { cad, memorias, decisoes, pularVazias, avisos }) {
  const grupos = {};            // tipo → [linhas]
  const soltas = [];            // { l, catalogo_item_id | catalogo_chave }
  const pendentes = new Map();  // chave → { chave, nome, categoria_id, categoria, linhas, unidade }
  const catsDesconhecidas = new Set(), statusDesconhecidos = new Set();
  let ignoradas = 0, vazias = 0;
  const noGrupo = (tipo, l) => { (grupos[tipo] ||= []).push(l); };

  for (const l of linhas) {
    const tipoRef = l.ref?.tipo && memorias[l.ref.tipo] ? l.ref.tipo : null;
    if (linhaVazia(l) && tipoRef) { noGrupo(tipoRef, l); continue; }
    // linha do molde que ninguém preencheu: não vira item (mas, se puxa uma memória com linhas, o item da memória nasce igual)
    if (linhaVazia(l) && pularVazias) { vazias++; continue; }
    const cat = cad.categoriaDe(l.categoria) || cad.extras;
    if (l.categoria && !cad.categoriaDe(l.categoria)) catsDesconhecidas.add(l.categoria);
    if (!STATUS_CONHECIDOS.has(chave(l.status))) statusDesconhecidos.add(l.status);
    const noCat = cad.itemDe(l.item, cat.id);
    const tipo = tipoRef || (memorias[noCat?.tipo_memoria] && noCat.tipo_memoria);
    if (tipo) { noGrupo(tipo, l); continue; }
    if (noCat) { soltas.push({ l, catalogo_item_id: noCat.id }); continue; }

    const k = `${cat.id}|${chave(l.item)}`;
    if (!pendentes.has(k)) pendentes.set(k, { chave: k, nome: l.item, categoria_id: cat.id, categoria: cat.nome, linhas: 0, unidade: l.und || null });
    pendentes.get(k).linhas++;
    const d = decisoes[k] || { acao: 'criar' };
    if (d.acao === 'ignorar') ignoradas++;
    else if (d.acao === 'ligar' && d.catalogo_item_id) {
      const alvo = cad.item(Number(d.catalogo_item_id));
      if (memorias[alvo?.tipo_memoria]) noGrupo(alvo.tipo_memoria, l);
      else soltas.push({ l, catalogo_item_id: Number(d.catalogo_item_id) });
    } else soltas.push({ l, catalogo_chave: `C:${k}` });
  }
  if (catsDesconhecidas.size) avisos.push(`Categoria não reconhecida (${[...catsDesconhecidas].join(', ')}): os itens vão para ${cad.extras.nome}.`);
  if (statusDesconhecidos.size) avisos.push(`Status não reconhecido (${[...statusDesconhecidos].join(', ')}): tratado como Pendente.`);
  return { grupos, soltas, pendentes: [...pendentes.values()], ignoradas, vazias };
}

/** Linha da planilha → item. Os campos com _ são só para o resumo da tela. */
function itemDe(l, chaveItem, noCatalogo, { cad, respSemCadastro }) {
  const v = valoresDe(l), u = cad.usuarioDe(l.responsavel);
  if (l.responsavel && !u) respSemCadastro.add(l.responsavel);
  // Contrato e Nota fiscal vão para a observação; os valores padrão do molde (Contrato PENDENTE, NF NÃO) não, para não poluir
  const observacao = [l.observacao, l.contrato && chave(l.contrato) !== 'pendente' && `Contrato: ${l.contrato}`,
    chave(l.nf) === 'sim' && 'Nota fiscal: SIM',
    l.responsavel && !u && `Responsável na planilha: ${l.responsavel}`].filter(Boolean).join(' · ') || null;
  return {
    chave: chaveItem, ...noCatalogo, descritivo: l.descritivo || null, observacao,
    fornecedor_nome: l.fornecedor || null, responsavel_id: u?.id || null, unidade: l.und || null,
    quantidade: v.quantidade, frequencia: v.frequencia, valor_unitario: v.valor_unitario,
    situacao: situacaoDe(l), status_producao: producaoDe(l.producao), _linha: l.n, _nome: l.item, _total: l.total,
  };
}

const ORDEM_SITUACAO = ['sem_valor', 'estimado', 'orcado', 'aprovado', 'contratado', 'pagamento_solicitado', 'concluido'];

/** Item que recebe uma memória: um só, com os dados da linha principal; as outras preenchidas ficam anotadas na observação. */
function itemDaMemoria(tipo, ls, junto) {
  const alvo = junto.cad.porTipo[tipo], chaveItem = `M:${tipo}`;
  if (!ls.length) return { chave: chaveItem, catalogo_item_id: alvo.id, descritivo: null, observacao: 'Criado pela importação para receber a memória.',
    fornecedor_nome: null, responsavel_id: null, unidade: null, quantidade: 0, frequencia: 1, valor_unitario: 0,
    situacao: 'sem_valor', status_producao: 'pendente', _linha: null, _nome: alvo.nome, _total: 0 };
  // a principal é a 1ª com valor ou fornecedor
  const cheias = ls.filter((x) => !linhaVazia(x));
  const principal = cheias.find((x) => x.unit > 0 || x.total > 0 || x.fornecedor) || cheias[0] || ls[0];
  const it = { ...itemDe(principal, chaveItem, { catalogo_item_id: alvo.id }, junto), quantidade: 0, unidade: null };
  const outras = cheias.filter((x) => x !== principal)
    .map((x) => [x.item, x.status && x.status.toLowerCase(), x.fornecedor, x.unit > 0 && `unit. ${x.unit}`].filter(Boolean).join(', '));
  if (outras.length) it.observacao = [it.observacao, `Também na planilha: ${outras.join(' | ')}`].filter(Boolean).join(' · ');
  // situação: a mais atrasada entre as linhas preenchidas (não marca como contratado o que ainda está pendente)
  const sits = (cheias.length ? cheias : [principal]).map(situacaoDe).filter((s) => s !== 'cancelado');
  if (sits.length) it.situacao = sits.sort((a, b) => ORDEM_SITUACAO.indexOf(a) - ORDEM_SITUACAO.indexOf(b))[0];
  it._nome = [...new Set(ls.map((x) => x.item))].join(' + ');
  it._total = ls.reduce((s, x) => s + (x.total || 0), 0);
  return it;
}

/** Lista de setores sem repetir: usar(nome) devolve o nome que ficou (a primeira grafia que apareceu). */
function listaDeSetores() {
  const porChave = new Map();
  const usar = (nome) => {
    const nm = (nome || '').trim() || 'Geral', k = chave(nm) || 'geral';
    if (!porChave.has(k)) porChave.set(k, nm);
    return porChave.get(k);
  };
  return { usar, nomes: () => [...porChave.values()] };
}

/** Linhas do cronograma, ligadas ao item da planilha pelo nome. categoriaDoItem(chave do item) → id da categoria. */
function montarCronograma({ dias, linhas }, { evento, porNome, foraDoCronograma, categoriaDoItem, setor, avisos }) {
  const duracao = evento.data_evento && evento.data_fim ? Math.max(0, diasEntre(evento.data_evento, evento.data_fim)) : 0;
  let diasFora = 0;
  const cron = linhas.map((r) => {
    const alvo = porNome.get(chave(r.item)) || porNome.get(chave(r.servico));
    const marcados = [];
    for (const i of r.marcados) {
      const d = dias[i];
      const dia = d.dia != null ? d.dia : (d.data && evento.data_evento ? diasEntre(evento.data_evento, d.data) : null);
      if (dia == null || dia < -120 || dia > 60) { diasFora++; continue; }
      if (!marcados.some((x) => x.dia === dia)) marcados.push({ dia, fase: faseDoDia(dia, duracao) });
    }
    return {
      setor: setor(r.setor),
      titulo: [r.servico, r.item].filter(Boolean).join(' · ') + (r.fornecedor ? ` (${r.fornecedor})` : ''),
      item_chave: alvo && !foraDoCronograma.has(categoriaDoItem(alvo)) ? alvo : null, dias: marcados,
    };
  });
  if (diasFora) avisos.push(`Cronograma: ${diasFora} dia(s) marcado(s) fora do intervalo D-120 a D+60 ficaram de fora.`);
  return cron;
}

/** Linhas de memória como o banco recebe. Na mobília, o fornecedor vira o do cadastro. */
function linhasDeMemoria(memorias, { fornecedores, setor, avisos }) {
  const semCadastro = new Set();
  const linhas = Object.entries(memorias).flatMap(([tipo, m]) => m.linhas.map((r) => {
    const campos = { ...r.campos };
    if (tipo === 'mobilia' && r.fornecedor) {
      const f = fornecedores.find((x) => chave(x.nome) === chave(r.fornecedor));
      if (f) campos.fornecedor_id = f.id; else semCadastro.add(r.fornecedor);
    }
    return { tipo, item_chave: `M:${tipo}`, setor: r.setor ? setor(r.setor) : null, campos };
  }));
  if (semCadastro.size) avisos.push(`Mobília: fornecedor sem cadastro (${[...semCadastro].join(', ')}) — a linha entra sem fornecedor.`);
  return linhas;
}

/** Usuários achados na planilha, menos quem está importando. */
function montarEquipe(usuarios, eu) {
  const papeis = new Map();
  for (const u of usuarios) if (u && u.id !== eu && !papeis.has(u.id)) papeis.set(u.id, u.papel);
  return [...papeis].map(([usuario_id, papel]) => ({ usuario_id, papel }));
}

const contarPor = (lista, valor) => lista.reduce((r, x) => ({ ...r, [valor(x)]: (r[valor(x)] || 0) + 1 }), {});
const paraOBanco = (it) => Object.fromEntries(Object.entries(it).filter(([k]) => !k.startsWith('_')));

/**
 * Monta o plano da importação.
 * @param leitura   resultado de lerImportacao
 * @param ctx       { categorias:[{id,nome}], catalogo:[{id,nome,categoria_id,tipo_memoria,ativo,artistico,unidade,ordem}],
 *                    usuarios:[{id,nome,papel}], fornecedores:[{id,nome}], eu: uuid }
 * @param evento    { data_evento, data_fim } (para os dias do cronograma)
 * @param decisoes  { [chavePendente]: { acao: 'criar'|'ligar'|'ignorar', catalogo_item_id } }
 * @param opc       { pularVazias: true } — linhas do molde sem nada preenchido não viram item
 */
export function montarPlano(leitura, ctx, evento = {}, decisoes = {}, opc = {}) {
  const avisos = [...leitura.avisos], cad = cadastros(ctx), linhas = leitura.planilha.linhas;
  const memorias = lerMemorias(leitura, cad, avisos);   // antes, para saber quais têm linhas
  const { grupos, soltas, pendentes, ignoradas, vazias } = separarLinhas(linhas, { cad, memorias, decisoes, pularVazias: opc.pularVazias !== false, avisos });

  const junto = { cad, respSemCadastro: new Set() };
  const tipos = Object.keys(memorias);
  const itens = [
    ...soltas.map(({ l, ...noCatalogo }) => itemDe(l, `L${l.n}`, noCatalogo, junto)),
    ...tipos.map((tipo) => itemDaMemoria(tipo, grupos[tipo] || [], junto)),
  ];
  const juntados = tipos.map((tipo) => ({ tipo, item: cad.porTipo[tipo].nome, linhasPlanilha: [...new Set((grupos[tipo] || []).map((x) => x.item))],
    linhasMemoria: memorias[tipo].linhas.length, aba: memorias[tipo].aba }));
  const catalogo = pendentes.filter((p) => (decisoes[p.chave] || { acao: 'criar' }).acao === 'criar')
    .map((p) => ({ chave: `C:${p.chave}`, categoria_id: p.categoria_id, nome: p.nome, unidade: p.unidade || 'UND' }));

  const setores = listaDeSetores();
  const itemDaLinha = new Map([...soltas.map(({ l }) => [l.n, `L${l.n}`]), ...tipos.flatMap((tipo) => (grupos[tipo] || []).map((l) => [l.n, `M:${tipo}`]))]);
  const cronograma = leitura.cronograma ? montarCronograma(leitura.cronograma, {
    evento, avisos, setor: setores.usar,
    porNome: new Map(linhas.filter((l) => itemDaLinha.has(l.n)).map((l) => [chave(l.item), itemDaLinha.get(l.n)])),
    foraDoCronograma: new Set(ctx.categorias.filter((c) => c.entra_no_cronograma === false).map((c) => c.id)),
    categoriaDoItem(chaveItem) {
      const it = itens.find((i) => i.chave === chaveItem);
      return (cad.item(it?.catalogo_item_id) || catalogo.find((c) => c.chave === it?.catalogo_chave))?.categoria_id;
    },
  }) : [];
  const daMemoria = linhasDeMemoria(memorias, { fornecedores: ctx.fornecedores, setor: setores.usar, avisos });

  const modulos = new Set(itens.map((it) => cad.item(it.catalogo_item_id)?.tipo_memoria).filter((tipo) => tipo && tipo !== 'nenhuma'));
  if (cronograma.length) modulos.add('cronograma');
  return {
    payload: { catalogo, itens: itens.map(paraOBanco), setores: setores.nomes(), memorias: daMemoria, cronograma },
    resumo: {
      linhasLidas: linhas.length, itens: itens.length, ignoradas, vazias,
      valorPlanilha: linhas.reduce((s, l) => s + (chave(l.status) === 'nao contratado' ? 0 : l.total || 0), 0),
      pendentes, juntados, respSemCadastro: [...junto.respSemCadastro], situacoes: contarPor(itens, (it) => it.situacao),
      memoriaLinhas: daMemoria.length, cronogramaLinhas: cronograma.length,
      cronogramaDias: cronograma.reduce((s, c) => s + c.dias.length, 0), setores: setores.nomes().length, itensDetalhe: itens,
    },
    modulos, equipe: montarEquipe(cad.usuarios.values(), ctx.eu), avisos,
  };
}
