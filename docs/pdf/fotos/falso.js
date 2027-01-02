// Cliente falso do supabase-js para fotografar as telas com os dados do banco (lidos antes, só leitura).
// Aplica os filtros mais usados e resolve as tabelas ligadas no select (ex.: "usuarios(nome)").
const DADOS = await (await fetch('/__dados.json')).json();
const RPC = await (await fetch('/__rpc.json')).json();
const P = new URLSearchParams(location.search);
const U = localStorage.getItem('__usuario') || '10ac05ac-7334-4798-9199-c2c192841b56';
const usuario = (DADOS.usuarios || []).find((x) => x.id === U) || {};
window.__falso = { consultas: [] };
// O que foi gravado, guardado na aba: continua lá quando a tela salva e leva para outra.
const SO_LEEM = ['fn_registrar_acesso', 'fn_ultimo_valor_orcado', 'fn_vigia_fatos'];   // funções que não contam como gravação
const anotar = (c) => {
  window.__falso.consultas.push(c);
  if (c.escrita || (c.rpc && !SO_LEEM.includes(c.rpc))) sessionStorage.setItem('__gravacoes', JSON.stringify([...JSON.parse(sessionStorage.getItem('__gravacoes') || '[]'), c]));
};

const SING = { eventos: 'evento', usuarios: 'usuario', atracoes: 'atracao', tipos_documento: 'tipo_documento', hoteis: 'hotel',
  categorias: 'categoria', fornecedores: 'fornecedor', setores: 'setor', planilha_itens: 'planilha_item', catalogo_itens: 'catalogo_item',
  cronograma_linhas: 'cronograma_linha', cronograma_marcacoes: 'cronograma_marcacao', hospedagens: 'hospedagem', transportes: 'transporte',
  roomlist: 'roomlist', modelos_evento: 'modelo', modelo_modulos: 'modelo_modulo', fornecedor_categorias: 'fornecedor_categoria',
  estoque_itens: 'item', estoque_depositos: 'deposito', frete_listas: 'lista', frete_grupos: 'grupo', frete_itens: 'frete_item',
  tarefas: 'tarefa', documentos: 'documento', pontos_atencao: 'ponto', atracao_custos: 'atracao_custo' };
const sing = (t) => SING[t] || t.replace(/oes$/, 'ao').replace(/s$/, '');

// "a, b, rel(x, y), alias:rel2(z)" → lista de campos de 1º nível
function partes(sel) {
  const out = []; let d = 0, cur = '';
  for (const ch of sel || '*') {
    if (ch === '(') d++; if (ch === ')') d--;
    if (ch === ',' && d === 0) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}
function ligar(tab, linha, campo) {
  const m = campo.match(/^(?:([a-z_]+):)?([a-z_]+)(?:![a-z_]+)?\((.*)\)$/s);
  if (!m) return;
  const [, alias, alvo, sub] = m;
  const lista = DADOS[alvo] || [];
  const nome = alias || alvo;
  // para um: coluna <alvo_singular>_id na linha
  const s = sing(alvo);
  const col = Object.keys(linha).find((c) => c === s + '_id') || Object.keys(linha).find((c) => c.endsWith('_id') && (s.startsWith(c.slice(0, -3)) || c.slice(0, -3).startsWith(s)));
  if (col) {
    const r = lista.find((x) => x.id === linha[col]) || null;
    linha[nome] = r ? montar(alvo, { ...r }, sub) : null;
    return;
  }
  // para muitos: coluna <tab_singular>_id no alvo
  const st = sing(tab);
  const amostra = lista[0] || {};
  const colm = Object.keys(amostra).find((c) => c === st + '_id') || Object.keys(amostra).find((c) => c.endsWith('_id') && (st.startsWith(c.slice(0, -3)) || c.slice(0, -3).startsWith(st) || st.endsWith('_' + c.slice(0, -3))));
  linha[nome] = colm ? lista.filter((x) => x[colm] === linha.id).map((x) => montar(alvo, { ...x }, sub)) : [];
}
function montar(tab, linha, sel) {
  const pedidas = partes(sel).map((c) => c.trim());
  for (const c of pedidas) {
    if (c.includes('(')) ligar(tab, linha, c);
    else if (c.includes(':')) { const [a, o] = c.split(':').map((s) => s.trim()); linha[a] = linha[o.replace(/::.*$/, '')]; }
  }
  if (pedidas.includes('*')) return linha;   // como no banco: coluna que a tela não pediu não vem
  return Object.fromEntries(pedidas.map((c) => c.split(/[:!(]/)[0].trim()).map((c) => [c, linha[c]]));
}

const num = (v) => (v !== null && v !== '' && !isNaN(v) && typeof v !== 'boolean' ? Number(v) : v);
const cmp = (a, b) => { a = num(a); b = num(b); return a < b ? -1 : a > b ? 1 : 0; };
const val = (r, col) => col.split('->').reduce((o, k) => (o == null ? o : o[k.replace(/>/g, '')]), r);
function teste(op, a, v) {
  switch (op) {
    case 'eq': return v === null ? a == null : String(a) === String(v);
    case 'neq': return String(a) !== String(v);
    case 'gt': return a != null && cmp(a, v) > 0;
    case 'gte': return a != null && cmp(a, v) >= 0;
    case 'lt': return a != null && cmp(a, v) < 0;
    case 'lte': return a != null && cmp(a, v) <= 0;
    case 'in': { const l = Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, '').split(','); return l.map(String).includes(String(a)); }
    case 'is': return v === null || v === 'null' ? a == null : v === true || v === 'true' ? a === true : v === false || v === 'false' ? a === false : a == v;
    case 'like': case 'ilike': { const re = new RegExp('^' + String(v).replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*') + '$', op === 'ilike' ? 'i' : ''); return re.test(String(a ?? '')); }
    case 'cs': case 'contains': return Array.isArray(a) ? [].concat(v).every((x) => a.includes(x)) : true;
    default: return true;
  }
}
function orStr(s) { // "a.eq.1,b.is.null"
  return partes(s).map((p) => { const [c, op, ...r] = p.split('.'); return (row) => teste(op, val(row, c), r.join('.')); });
}

// O que a tela grava vale até recarregar a página (também na visão que a tela lê de volta).
const VISOES = { planilha_itens: ['v_planilha', 'r_planilha_itens', 'r_v_planilha'], tarefas: ['v_tarefas', 'r_v_tarefas'],
  frete_itens: ['v_frete_itens'] };
// O que o banco preenche sozinho numa linha nova.
const agora = () => new Date().toISOString();
const nomeDe = (tab, id) => (DADOS[tab] || []).find((r) => r.id === id)?.nome ?? null;
const PADRAO = {
  tarefas: (x) => ({ status: 'aberta', criado_por: U, criado_em: agora(), comentarios: 0, titulo_final: x.titulo, criado_por_nome: usuario.nome,
    evento_nome: nomeDe('eventos', x.evento_id), responsavel_nome: nomeDe('usuarios', x.responsavel_id) }),
  pontos_atencao: () => ({ status: 'aberto', edicoes: [], criado_por: U, criado_em: agora(), planilha_item_id: null, resolvido_em: null }),
  pontos_atencao_comentarios: () => ({ usuario_id: U, criado_em: agora() }),
  catalogo_itens: () => ({ ativo: true, ordem: 0 }),
  fornecedores: () => ({ ativo: true }),
  hoteis: () => ({ ativo: true }),
  frete_itens: (x) => ({ separado: false, saiu: 0, voltou: 0, manutencao: 0, perda: 0, fora: 0, reservado: x.estoque_item_id ? x.quantidade : 0,
    item_nome: x.nome ?? nomeDe('estoque_itens', x.estoque_item_id), alterado_por: U, alterado_em: agora() }),
  frases_do_dia: () => ({ ativa: true }),
  documentos: () => ({ status: 'pendente', descricao: null, protocolo: null, prazo_dia_relativo: null, depende_de_id: null, responsavel_id: null }),
  atracoes: () => ({ tipo: 'artistico', ordem: 0, passagem_som_em: null, passagem_som_min: null, show_em: null, duracao_min: null, contato_producao: null, telefone_producao: null }),
  anexos: () => ({ enviado_por: U, enviado_em: agora() }),
  estoque_itens: () => ({ criado_em: agora() }),
  estoque_necessidades: () => ({ situacao: 'a_comprar', criado_por: U, criado_em: agora() }),
  estoque_movimentos: (x) => ({ data: agora(), usuario_id: U, evento_nome: nomeDe('eventos', x.evento_id) }),
  anexos: () => ({ enviado_por: U, enviado_em: agora() }),
  conferencias: () => ({ status: 'a_conferir', qtd_contratada: null, qtd_recebida: null, observacao: null, conferido_por: null, conferido_em: null }),
  tarefas_atividade: () => ({ usuario_id: U, sistema: false, criado_em: agora() }),
};
// Item sem memória: a visão v_planilha calcula o total.
const contaDoItem = (i) => (i.tipo_memoria === 'nenhuma' && 'quantidade_final' in i
  ? { quantidade_final: i.quantidade, valor_total: i.valor_unitario == null ? null : i.quantidade * i.frequencia * i.valor_unitario } : null);
let proximoId = 900000;
function gravar(tab, escrita, payload, passa, chaves) {
  const lugares = [tab, ...(VISOES[tab] || [])].filter((t) => DADOS[t]);
  if (escrita === 'insert') {
    return [].concat(payload || []).map((x) => {
      const igual = (r) => chaves.every((c) => r[c] === x[c]);   // upsert: a linha que já existe só muda
      if (chaves && DADOS[tab]?.some(igual)) return gravar(tab, 'update', x, igual)[0];
      const nova = { id: proximoId++, ...PADRAO[tab]?.(x), ...x };
      for (const t of lugares) {   // na visão, nome e categoria vêm de uma linha do mesmo item do catálogo
        const modelo = t === tab ? {} : DADOS[t].find((r) => x.catalogo_item_id && r.catalogo_item_id === x.catalogo_item_id) || {};
        DADOS[t].push({ ...modelo, ...nova });
      }
      return nova;
    });
  }
  const linhas = (DADOS[tab] || []).filter(passa), ids = new Set(linhas.map((r) => r.id));
  if (escrita === 'update') {
    for (const t of lugares) DADOS[t].filter((r) => ids.has(r.id)).forEach((r) => Object.assign(r, payload, t.includes('v_planilha') && contaDoItem({ ...r, ...payload })));
  } else if (escrita === 'delete') {
    for (const t of lugares) DADOS[t] = DADOS[t].filter((r) => (t === tab ? !linhas.includes(r) : !ids.has(r.id)));
  }
  return linhas.map((r) => ({ ...r }));
}

function consulta(tab) {
  let filtros = [], ordem = [], lim = null, ini = 0, um = null, sel = '*', opc = {}, escrita = null, payload = null, chaves = null;
  const q = {
    select(s, o) { sel = s || '*'; opc = o || {}; return q; },
    eq(c, v) { filtros.push((r) => teste('eq', val(r, c), v)); return q; },
    neq(c, v) { filtros.push((r) => teste('neq', val(r, c), v)); return q; },
    gt(c, v) { filtros.push((r) => teste('gt', val(r, c), v)); return q; },
    gte(c, v) { filtros.push((r) => teste('gte', val(r, c), v)); return q; },
    lt(c, v) { filtros.push((r) => teste('lt', val(r, c), v)); return q; },
    lte(c, v) { filtros.push((r) => teste('lte', val(r, c), v)); return q; },
    in(c, v) { filtros.push((r) => teste('in', val(r, c), v)); return q; },
    is(c, v) { filtros.push((r) => teste('is', val(r, c), v)); return q; },
    like(c, v) { filtros.push((r) => teste('like', val(r, c), v)); return q; },
    ilike(c, v) { filtros.push((r) => teste('ilike', val(r, c), v)); return q; },
    contains(c, v) { filtros.push((r) => teste('cs', val(r, c), v)); return q; },
    match(o) { for (const [c, v] of Object.entries(o)) q.eq(c, v); return q; },
    not(c, op, v) { filtros.push((r) => !teste(op, val(r, c), v)); return q; },
    filter(c, op, v) { filtros.push((r) => teste(op, val(r, c), v)); return q; },
    or(s) { const fs = orStr(s); filtros.push((r) => fs.some((f) => f(r))); return q; },
    order(c, o = {}) { if (!o.foreignTable && !o.referencedTable) ordem.push([c, o.ascending !== false, o.nullsFirst]); return q; },
    limit(n) { lim = n; return q; },
    range(a, b) { ini = a; lim = b - a + 1; return q; },
    single() { um = 'single'; return q; },
    maybeSingle() { um = 'maybe'; return q; },
    abortSignal() { return q; }, throwOnError() { return q; }, returns() { return q; },
    insert(p) { escrita = 'insert'; payload = p; return q; },
    upsert(p, { onConflict } = {}) { escrita = 'insert'; payload = p; chaves = onConflict?.split(','); return q; },
    update(p) { escrita = 'update'; payload = p; return q; },
    delete() { escrita = 'delete'; return q; },
    then(res, rej) { return Promise.resolve(executar()).then(res, rej); },
  };
  function executar() {
    anotar({ tab, escrita, payload });
    if (localStorage.getItem('__quebrar') === tab) return { data: null, count: null, error: { message: 'falha de teste' } };
    if (escrita) {
      const linhas = gravar(tab, escrita, payload, (r) => filtros.every((f) => f(r)), chaves).map((r) => montar(tab, { ...r }, sel));
      const data = um ? linhas[0] ?? null : linhas;
      return { data, error: null, count: linhas.length };
    }
    let l = (DADOS[tab] || []).filter((r) => filtros.every((f) => f(r)));
    for (const [c, asc, nf] of [...ordem].reverse()) {
      l = [...l].sort((a, b) => {
        const x = val(a, c), y = val(b, c);
        if (x == null && y == null) return 0;
        if (x == null) return nf ? -1 : 1; if (y == null) return nf ? 1 : -1;
        return asc ? cmp(x, y) : -cmp(x, y);
      });
    }
    const total = l.length;
    if (lim != null) l = l.slice(ini, ini + lim); else if (ini) l = l.slice(ini);
    if (opc.head) return { data: null, count: total, error: null };
    const linhas = l.map((r) => montar(tab, { ...r }, sel));
    if (um === 'single') return linhas.length ? { data: linhas[0], error: null, count: total } : { data: null, error: { message: 'no rows', code: 'PGRST116' } };
    if (um === 'maybe') return { data: linhas[0] ?? null, error: null, count: total };
    return { data: linhas, error: null, count: opc.count ? total : null };
  }
  return q;
}

// Funções do banco que a tela chama e cujo efeito ela lê de volta.
const EFEITOS = {
  fn_bug_status: ({ p_id, p_status, p_nota }) => gravar('bugs', 'update', { status: p_status, nota: p_nota, reapareceu: false, decidido_por: U, decidido_em: new Date().toISOString() }, (r) => r.id === p_id),
  fn_aceitar_acesso({ p_usuario, p_papel, p_nome }) {
    const pedido = DADOS.acesso_pedidos.find((p) => p.id === p_usuario);
    const novo = { papel: p_papel, ativo: true, ...(p_nome && { nome: p_nome }) };
    if (!gravar('usuarios', 'update', novo, (r) => r.id === p_usuario).length) {
      gravar('usuarios', 'insert', { id: p_usuario, empresa_id: 1, nome: pedido.nome, email: pedido.email, criado_em: new Date().toISOString(), ...novo });
    }
    decidirPedido(p_usuario, 'aceito');
  },
  /** Sugestão com `dados.erro` é a que o banco recusa. */
  fn_sugestoes_decidir: ({ p_ids, p_aprovar }) => p_ids.map((id) => {
    const erro = DADOS.agente_sugestoes.find((s) => s.id === id)?.dados?.erro;
    return erro ? { id, erro } : { id, ...EFEITOS.fn_sugestao_decidir({ p_id: id, p_aprovar }) };
  }),
  fn_sugestao_decidir({ p_id, p_aprovar }) {
    const mudou = { status: p_aprovar ? 'aprovada' : 'recusada', resultado_id: p_aprovar ? 1 : null };
    gravar('agente_sugestoes', 'update', mudou, (r) => r.id === p_id);
    return mudou;
  },
  fn_tarefa_responder: ({ p_tarefa, p_acao }) => gravar('tarefas', 'update', { status: p_acao === 'cancelar_item' ? 'cancelada' : 'concluida', concluida_por: U, concluida_em: agora() }, (r) => r.id === p_tarefa),
  fn_atividade_tarefa: ({ p_linha, p_responsavel }) => gravar('tarefas', 'insert', { evento_id: DADOS.cronograma_linhas.find((l) => l.id === p_linha).evento_id, cronograma_linha_id: p_linha, responsavel_id: p_responsavel, prazo: daquiA(2) })[0].id,
  fn_atividade_responsavel: ({ p_linha, p_responsavel }) => gravar('tarefas', 'update', { responsavel_id: p_responsavel }, (r) => r.cronograma_linha_id === p_linha && r.status === 'aberta'),
  fn_pedir_acesso: () => localStorage.getItem('__pedido'),   // situação do pedido de quem entra sem cadastro
  fn_recusar_acesso: ({ p_usuario }) => decidirPedido(p_usuario, 'recusado'),
  fn_revogar_acesso: ({ p_usuario }) => gravar('usuarios', 'update', { ativo: false }, (r) => r.id === p_usuario),
};
const daquiA = (dias) => new Date(Date.now() + dias * 864e5).toISOString().slice(0, 10);
const decidirPedido = (id, status) => gravar('acesso_pedidos', 'update', { status, decidido_por: U, decidido_em: new Date().toISOString() }, (r) => r.id === id);

export function createClient() {
  const sessao = { user: { id: U, email: localStorage.getItem('__email') || usuario.email || 'della@exp.rec.br', user_metadata: { full_name: 'Pessoa Nova' } }, access_token: 'x' };
  return {
    auth: {
      getSession: async () => ({ data: { session: localStorage.getItem('__semsessao') ? null : sessao }, error: null }),
      getUser: async () => ({ data: { user: sessao.user }, error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      signOut: async () => { anotar({ auth: 'signOut' }); localStorage.setItem('__semsessao', '1'); return { error: null }; },
      signInWithOAuth: async (args) => { anotar({ auth: 'signInWithOAuth', args }); return { error: localStorage.getItem('__quebrar') === 'google' ? { message: 'falha de teste' } : null }; },
    },
    from: consulta,
    rpc: async (n, a) => {
      anotar({ rpc: n, args: a });
      if (localStorage.getItem('__quebrar') === n) return { data: null, error: { message: 'falha de teste' } };
      const efeito = EFEITOS[n]?.(a);
      return { data: n in RPC ? RPC[n] : efeito ?? null, error: null };
    },
    functions: { invoke: async () => ({ data: null, error: { message: 'sem função no teste' } }) },
    storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }), createSignedUrl: async () => ({ data: { signedUrl: '' }, error: null }) }) },
    channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel() {},
  };
}
