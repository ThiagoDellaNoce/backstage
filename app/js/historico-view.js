// Histórico (só planejamento): log de criações, edições e remoções, com filtros e gráficos de uso. Sem acesso ao banco.
import { esc, hoje, somarDias, numBr, MEMORIAS, PAPEL, SITUACAO, STATUS_EVENTO, STATUS_ETAPA } from './util.js';
import { ABAS_EVENTO } from './layout.js';
import { QUADROS } from './mao-de-obra-calc.js';

const NOME_TELA = Object.fromEntries(ABAS_EVENTO.map((a) => [a.codigo, a.nome]));

const COR = { INSERT: '#2fa86a', UPDATE: '#9a66e0', DELETE: '#d4604f' };   // validadas para daltonismo nos dois temas
const ACAO = { INSERT: 'Criou', UPDATE: 'Editou', DELETE: 'Apagou' };
const ACOES = ['INSERT', 'UPDATE', 'DELETE'];

const TABELA = {
  eventos: 'Evento', evento_modulos: 'Telas do evento', evento_equipe: 'Equipe', setores: 'Setor',
  planilha_itens: 'Item da planilha', cronograma_linhas: 'Linha do cronograma', cronograma_marcacoes: 'Marcação do cronograma',
  mao_obra_dias: 'Mão de obra do dia', mao_obra_responsaveis: 'Responsável da mão de obra',
  documentos: 'Documento', tipos_documento: 'Tipo de documento', conferencias: 'Conferência', anexos: 'Anexo',
  atracoes: 'Atração', atracao_custos: 'Custo de atração', hospedagens: 'Hospedagem', roomlist: 'Roomlist', transportes: 'Transporte',
  usuarios: 'Usuário', frases_do_dia: 'Frase do dia', parametros_dimensionamento: 'Parâmetro de dimensionamento',
  fornecedores: 'Fornecedor', hoteis: 'Hotel', categorias: 'Categoria', catalogo_itens: 'Item do catálogo',
  pontos_atencao: 'Ponto de atenção', pontos_atencao_comentarios: 'Comentário em ponto de atenção',
  modelos_evento: 'Modelo de evento', modelo_modulos: 'Tela do modelo', estoque_itens: 'Material do estoque', estoque_movimentos: 'Movimento de estoque',
  estoque_depositos: 'Depósito', estoque_posicoes: 'Lugar do item no depósito', estoque_necessidades: 'Necessidade (compra)',
  frete_listas: 'Lista de frete', frete_grupos: 'Grupo da lista de frete', frete_itens: 'Item da lista de frete',
};
for (const [k, v] of Object.entries(MEMORIAS)) TABELA[`mem_${k}`] = `Memória · ${v}`;

export const AREAS = {
  Eventos: ['eventos', 'evento_modulos', 'evento_equipe', 'setores'],
  'Pontos de atenção': ['pontos_atencao', 'pontos_atencao_comentarios'],
  Planilha: ['planilha_itens'],
  'Memórias': Object.keys(MEMORIAS).map((k) => `mem_${k}`),
  Cronograma: ['cronograma_linhas', 'cronograma_marcacoes'],
  'Mão de obra': ['mao_obra_dias', 'mao_obra_responsaveis'],
  'Documentação': ['documentos', 'tipos_documento'],
  'Artístico': ['atracoes', 'atracao_custos', 'hospedagens', 'roomlist', 'transportes'],
  'Conferência e anexos': ['conferencias', 'anexos'],
  Estoque: ['estoque_itens', 'estoque_movimentos', 'estoque_depositos', 'estoque_posicoes', 'estoque_necessidades', 'frete_listas', 'frete_grupos', 'frete_itens'],
  Cadastros: ['usuarios', 'frases_do_dia', 'parametros_dimensionamento', 'fornecedores', 'hoteis', 'categorias', 'catalogo_itens', 'modelos_evento', 'modelo_modulos'],
};
const areaDe = (t) => Object.keys(AREAS).find((a) => AREAS[a].includes(t)) || 'Outros';

const IGNORAR = new Set(['atualizado_em', 'alterado_em', 'alterado_por', 'criado_em', 'edicoes']);
const ROTULO = { situacao: 'Situação', valor_unitario: 'V. unit.', quantidade: 'Qtd', frequencia: 'Freq.', fornecedor_nome: 'Fornecedor',
  responsavel_id: 'Responsável', status_producao: 'Produção', data_evento: 'Data do evento', data_fim: 'Término', hora_inicio: 'Início (hora)', hora_fim: 'Término (hora)', publico_estimado: 'Público',
  prazo_dia_relativo: 'Prazo (D-x)', depende_de_id: 'Depende de', setor_id: 'Setor', arquivado: 'Tirado da planilha', ativo: 'Ligada/ativo',
  mensagem: 'Mensagem', prioridade: 'Prioridade', resolvido_por: 'Resolvido por', resolvido_em: 'Resolvido em' };
const rotulo = (k) => ROTULO[k] || k.replace(/_id$/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const ROT_VALOR = { situacao: SITUACAO, status: { ...STATUS_ETAPA, ...STATUS_EVENTO } };
const curto = (v, campo) => {
  if (v == null || v === '') return '—';
  if (ROT_VALOR[campo]?.[v]) return ROT_VALOR[campo][v].nome;
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
  return s.length > 60 ? `${s.slice(0, 57)}…` : s;
};

/** Campos que mudaram numa edição: [{ campo, de, para }] */
export function mudancas(r) {
  if (r.acao !== 'UPDATE' || !r.antes || !r.depois) return [];
  return Object.keys(r.depois).filter((k) => !IGNORAR.has(k) && JSON.stringify(r.antes[k]) !== JSON.stringify(r.depois[k]))
    .map((k) => ({ campo: k, de: r.antes[k], para: r.depois[k] }));
}

/**
 * @param dados { registros, usuarios, eventos, catalogo, tipos, periodo, limite }
 * @param acoes { mudarPeriodo(dias|null) }
 */
export function desenharHistorico(main, usuario, dados, acoes) {
  const usuarioNome = (id) => (id ? dados.usuarios.find((u) => u.id === id)?.nome || 'Usuário removido' : 'Sistema / SQL');
  const nomesEvento = new Map(dados.eventos.map((e) => [e.id, e.nome]));
  for (const r of dados.registros) if (r.tabela === 'eventos') { const n = (r.depois || r.antes)?.nome; if (n && !nomesEvento.has(Number(r.registro_id))) nomesEvento.set(Number(r.registro_id), `${n} (excluído)`); }
  const eventoNome = (id) => (id ? nomesEvento.get(Number(id)) || `Evento ${id} (excluído)` : '—');
  const catalogo = new Map(dados.catalogo.map((c) => [c.id, c.nome]));
  const tipos = new Map(dados.tipos.map((t) => [t.id, t.nome]));

  function descricao(r) {
    const l = r.depois || r.antes || {};
    switch (r.tabela) {
      case 'planilha_itens': return catalogo.get(l.catalogo_item_id) || `Item ${r.registro_id}`;
      case 'documentos': return tipos.get(l.tipo_id) || l.descricao || 'Documento';
      case 'cronograma_marcacoes': return `${l.dia_relativo === 0 ? 'D0' : l.dia_relativo < 0 ? `D${l.dia_relativo}` : `D+${l.dia_relativo}`} · ${l.periodo} · ${l.fase}`;
      case 'mao_obra_dias': return `${l.dia_relativo === 0 ? 'D0' : l.dia_relativo < 0 ? `D${l.dia_relativo}` : `D+${l.dia_relativo}`} · ${l.quantidade} ${l.quantidade === 1 ? 'pessoa' : 'pessoas'}`;
      case 'mao_obra_responsaveis': return `${QUADROS.find((q) => q.id === l.quadro)?.nome || l.quadro} · ${usuarioNome(l.usuario_id)}`;
      case 'evento_modulos': return `${NOME_TELA[l.modulo] || MEMORIAS[l.modulo] || l.modulo} ${l.ativo ? '(ligada)' : '(desligada)'}`;
      case 'evento_equipe': return `${usuarioNome(l.usuario_id)} · ${PAPEL[l.papel] || l.papel}`;
      case 'modelo_modulos': return l.modulo;
      default:
        return l.nome || l.titulo || l.item || l.texto || l.mensagem || l.local || l.referencial || l.tipo_peca || l.descricao || l.posicionamento || `#${r.registro_id}`;
    }
  }

  // Criar/excluir evento leva junto muitas linhas automáticas (telas, equipe, itens…), todas na mesma transação (mesmo "em").
  // Elas ficam agrupadas na linha do evento, para não inflar a lista e os gráficos.
  const lote = new Map();
  for (const r of dados.registros) if (r.tabela === 'eventos' && r.acao !== 'UPDATE') { r.juntos = []; lote.set(`${r.evento_id}|${r.em}|${r.acao}`, r); }
  dados.registros = dados.registros.filter((r) => {
    const pai = r.tabela !== 'eventos' && lote.get(`${r.evento_id}|${r.em}|${r.acao}`);
    if (pai) pai.juntos.push(r);
    return !pai;
  });

  const f = { usuario: '', acao: '', area: '', evento: '', q: '' };
  const usuariosNoLog = [...new Set(dados.registros.map((r) => r.usuario_id || ''))];
  const eventosNoLog = [...new Set(dados.registros.map((r) => r.evento_id).filter(Boolean))]
    .sort((a, b) => eventoNome(a).includes('(excluído)') - eventoNome(b).includes('(excluído)') || eventoNome(a).localeCompare(eventoNome(b), 'pt-BR'));
  let mostrando = 50;
  const abertos = new Set();

  main.innerHTML = `
    <div class="cabecalho">
      <div><h1>Histórico</h1><div class="muted">Quem criou, editou ou apagou o quê. Visível só para o planejamento.</div></div>
    </div>
    ${dados.registros.length >= dados.limite ? `<div class="msg msg-info">Mostrando os ${numBr(dados.limite)} registros mais recentes do período. Diminua o período para ver tudo.</div>` : ''}
    <div class="filtros hist-filtros">
      <select id="h-periodo" aria-label="Período">
        ${[[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [0, 'Tudo']].map(([v, n]) => `<option value="${v}"${(dados.periodo ?? 0) === v ? ' selected' : ''}>${n}</option>`).join('')}
      </select>
      <select id="h-usuario" aria-label="Usuário"><option value="">Todos os usuários</option>${usuariosNoLog.map((id) => `<option value="${id}">${esc(usuarioNome(id || null))}</option>`).join('')}</select>
      <select id="h-acao" aria-label="Ação"><option value="">Todas as ações</option>${ACOES.map((a) => `<option value="${a}">${ACAO[a]}</option>`).join('')}</select>
      <select id="h-area" aria-label="Área"><option value="">Todas as áreas</option>${Object.keys(AREAS).map((a) => `<option>${a}</option>`).join('')}</select>
      <select id="h-evento" aria-label="Evento"><option value="">Todos os eventos</option>${eventosNoLog.map((id) => `<option value="${id}">${esc(eventoNome(id))}</option>`).join('')}</select>
      <input id="h-q" type="search" placeholder="Buscar no registro…" aria-label="Buscar">
    </div>
    <div class="kpis" id="h-kpis"></div>
    <div class="linha2">
      <section class="box hist-graf" id="g-usuarios"></section>
      <section class="box hist-graf" id="g-dias"></section>
    </div>
    <section class="box"><div class="cab-box"><h2>Registros</h2><span class="muted" id="h-cont"></span></div><div class="tw" id="h-lista"></div></section>
    <div class="tip-graf" id="h-tip" hidden></div>`;

  const $ = (s) => main.querySelector(s);
  const tip = $('#h-tip');

  function filtrados() {
    const termo = f.q.trim().toLowerCase();
    return dados.registros.filter((r) =>
      (!f.usuario || (r.usuario_id || '') === f.usuario) && (!f.acao || r.acao === f.acao)
      && (!f.area || areaDe(r.tabela) === f.area) && (!f.evento || String(r.evento_id) === f.evento)
      && (!termo || `${descricao(r)} ${TABELA[r.tabela] || r.tabela} ${eventoNome(r.evento_id)} ${usuarioNome(r.usuario_id)}`.toLowerCase().includes(termo)));
  }

  function legenda() { return `<div class="legenda-graf">${ACOES.map((a) => `<span><i style="background:${COR[a]}"></i>${ACAO[a]}</span>`).join('')}</div>`; }

  function grafUsuarios(rs) {
    const m = new Map();
    for (const r of rs) {
      const k = r.usuario_id || '';
      if (!m.has(k)) m.set(k, { id: k, INSERT: 0, UPDATE: 0, DELETE: 0, total: 0 });
      const x = m.get(k); x[r.acao]++; x.total++;
    }
    const lista = [...m.values()].sort((a, b) => b.total - a.total);
    const max = Math.max(1, ...lista.map((x) => x.total));
    $('#g-usuarios').innerHTML = `<div class="cab-box"><h2>Uso por usuário</h2>${legenda()}</div>
      ${lista.length ? `<div class="resp-linhas">${lista.map((x) => {
        const u = dados.usuarios.find((y) => y.id === x.id);
        return `<div class="resp-linha hist-linha">
          <div class="resp-nome"><b>${esc(usuarioNome(x.id || null))}</b>${u ? `<span class="muted">${PAPEL[u.papel] || ''}</span>` : ''}</div>
          <div class="resp-barra" role="img" aria-label="${esc(usuarioNome(x.id || null))}: ${ACOES.map((a) => `${ACAO[a]} ${x[a]}`).join(', ')}">
            ${ACOES.filter((a) => x[a]).map((a) => `<span class="seg" style="width:${(x[a] / max) * 100}%;background:${COR[a]}" data-tip="${esc(usuarioNome(x.id || null))} · ${ACAO[a]}: ${x[a]}"></span>`).join('')}</div>
          <div class="resp-num"><b>${numBr(x.total)}</b><span class="muted">${x.INSERT} criou · ${x.UPDATE} editou · ${x.DELETE} apagou</span></div></div>`;
      }).join('')}</div>` : '<div class="vazio">Nada no período.</div>'}`;
  }

  function grafDias(rs) {
    const fim = hoje();
    const nDias = dados.periodo || Math.min(90, Math.max(7, rs.length ? Math.ceil((Date.parse(fim) - Date.parse(rs.at(-1).em.slice(0, 10))) / 864e5) + 1 : 7));
    const dias = Array.from({ length: nDias }, (_, i) => somarDias(fim, i - nDias + 1));
    const por = new Map(dias.map((d) => [d, { INSERT: 0, UPDATE: 0, DELETE: 0, total: 0 }]));
    for (const r of rs) {
      const d = new Date(r.em); const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const x = por.get(k); if (x) { x[r.acao]++; x.total++; }
    }
    const max = Math.max(1, ...[...por.values()].map((x) => x.total));
    const passo = Math.ceil(nDias / 10);
    $('#g-dias').innerHTML = `<div class="cab-box"><h2>Atividade por dia</h2>${legenda()}</div>
      <div class="colunas" style="--n:${nDias}">${dias.map((d, i) => {
        const x = por.get(d);
        const dt = d.split('-').reverse().slice(0, 2).join('/');
        return `<div class="col" data-tip="${dt} · ${x.total} ${x.total === 1 ? 'ação' : 'ações'} (${ACOES.map((a) => `${ACAO[a].toLowerCase()} ${x[a]}`).join(', ')})">
          <div class="pilha">${[...ACOES].reverse().filter((a) => x[a]).map((a) => `<span style="height:${(x[a] / max) * 100}%;background:${COR[a]}"></span>`).join('')}</div>
          <small>${i % passo === 0 || i === nDias - 1 ? dt : ''}</small></div>`;
      }).join('')}</div>
      <div class="muted" style="font-size:12px;margin-top:6px">Maior dia: ${numBr(max === 1 && !rs.length ? 0 : max)} ${max === 1 ? 'ação' : 'ações'}</div>`;
  }

  function juntos(r) {
    const c = new Map();
    for (const j of r.juntos) c.set(TABELA[j.tabela] || j.tabela, (c.get(TABELA[j.tabela] || j.tabela) || 0) + 1);
    return [...c].map(([n, q]) => `<li>${esc(n)}: ${q}</li>`).join('');
  }

  function linhaDet(r) {
    const ms = mudancas(r);
    const quem = usuarioNome(r.usuario_id);
    const d = new Date(r.em);
    const aberto = abertos.has(r.id);
    return `<tr class="hist-${r.acao}">
      <td class="w-data">${d.toLocaleDateString('pt-BR')} <span class="muted">${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span></td>
      <td>${esc(quem)}</td>
      <td><span class="tag-acao" style="--c:${COR[r.acao]}">${ACAO[r.acao]}</span></td>
      <td>${esc(TABELA[r.tabela] || r.tabela)}</td>
      <td class="w-reg">${esc(descricao(r))}</td>
      <td>${esc(eventoNome(r.evento_id))}</td>
      <td>${r.juntos?.length ? `<button type="button" class="btn-link" data-abrir="${r.id}">${aberto ? '▾' : '▸'} + ${r.juntos.length} junto</button>` : ms.length ? `<button type="button" class="btn-link" data-abrir="${r.id}">${aberto ? '▾' : '▸'} ${ms.length} ${ms.length === 1 ? 'campo' : 'campos'}</button>` : ''}</td>
    </tr>${aberto && r.juntos?.length ? `<tr class="hist-det"><td></td><td colspan="6"><ul>${juntos(r)}</ul></td></tr>` : ''}${aberto && !r.juntos?.length ? `<tr class="hist-det"><td></td><td colspan="6"><ul>${ms.map((m) => `<li><b>${esc(rotulo(m.campo))}:</b> ${esc(curto(m.de, m.campo))} → ${esc(curto(m.para, m.campo))}</li>`).join('')}</ul></td></tr>` : ''}`;
  }

  function desenharLista(rs) {
    $('#h-cont').textContent = `${numBr(rs.length)} ${rs.length === 1 ? 'registro' : 'registros'}`;
    $('#h-lista').innerHTML = rs.length ? `<table class="hist-tabela">
        <thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O quê</th><th>Registro</th><th>Evento</th><th>Mudou</th></tr></thead>
        <tbody>${rs.slice(0, mostrando).map(linhaDet).join('')}</tbody></table>
        ${rs.length > mostrando ? `<div style="text-align:center;margin-top:10px"><button type="button" class="btn btn-ghost btn-sm" id="h-mais">Mostrar mais ${Math.min(50, rs.length - mostrando)}</button></div>` : ''}`
      : '<div class="vazio">Nenhum registro com esses filtros.</div>';
  }

  function desenhar() {
    const rs = filtrados();
    const usuariosAtivos = new Set(rs.map((r) => r.usuario_id).filter(Boolean)).size;
    const eventosMexidos = new Set(rs.map((r) => r.evento_id).filter(Boolean)).size;
    const remocoes = rs.filter((r) => r.acao === 'DELETE').length;
    $('#h-kpis').innerHTML = `
      <div class="box kpi"><span class="muted">Ações</span><b>${numBr(rs.length)}</b></div>
      <div class="box kpi"><span class="muted">Usuários ativos</span><b>${usuariosAtivos}</b></div>
      <div class="box kpi"><span class="muted">Eventos mexidos</span><b>${eventosMexidos}</b></div>
      <div class="box kpi"><span class="muted">Remoções</span><b${remocoes ? ` style="color:${COR.DELETE}"` : ''}>${numBr(remocoes)}</b></div>`;
    grafUsuarios(rs);
    grafDias(rs);
    desenharLista(rs);
  }

  for (const [id, campo] of [['#h-usuario', 'usuario'], ['#h-acao', 'acao'], ['#h-area', 'area'], ['#h-evento', 'evento']]) {
    $(id).addEventListener('change', (e) => { f[campo] = e.target.value; mostrando = 50; desenhar(); });
  }
  $('#h-q').addEventListener('input', (e) => { f.q = e.target.value; mostrando = 50; desenhar(); });
  $('#h-periodo').addEventListener('change', (e) => acoes.mudarPeriodo(Number(e.target.value) || null));
  $('#h-lista').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'h-mais') { mostrando += 50; desenharLista(filtrados()); return; }
    const id = Number(b.dataset.abrir);
    if (abertos.has(id)) abertos.delete(id); else abertos.add(id);
    desenharLista(filtrados());
  });
  // Dica ao passar o mouse nos gráficos
  main.addEventListener('mousemove', (e) => {
    const s = e.target.closest('[data-tip]');
    if (!s || !s.closest('.hist-graf')) { tip.hidden = true; return; }
    tip.textContent = s.dataset.tip; tip.hidden = false;
    tip.style.left = `${e.clientX + 12}px`; tip.style.top = `${e.clientY + 12}px`;
  });

  desenhar();
}
