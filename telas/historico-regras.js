// Regras do Histórico: nomes das tabelas e campos, o que mudou, agrupamento e contas dos gráficos. Sem tela nem banco.
import { hoje, somarDias, dx, MEMORIAS, PAPEL, SITUACAO, STATUS_EVENTO, STATUS_ETAPA } from '../app/js/util.js';
import { ABAS_EVENTO } from '../app/js/abas-evento.js';
import { QUADROS } from '../app/js/mao-de-obra-calc.js';

const NOME_TELA = Object.fromEntries(ABAS_EVENTO.map((a) => [a.codigo, a.nome]));

export const COR = { INSERT: '#2fa86a', UPDATE: '#9a66e0', DELETE: '#d4604f' };   // validadas para daltonismo nos dois temas
export const ACAO = { INSERT: 'Criou', UPDATE: 'Editou', DELETE: 'Apagou' };
export const ACOES = ['INSERT', 'UPDATE', 'DELETE'];

export const TABELA = {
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
export const areaDe = (t) => Object.keys(AREAS).find((a) => AREAS[a].includes(t)) || 'Outros';

const IGNORAR = new Set(['atualizado_em', 'alterado_em', 'alterado_por', 'criado_em', 'edicoes']);
const ROTULO = { situacao: 'Situação', valor_unitario: 'V. unit.', quantidade: 'Qtd', frequencia: 'Freq.', fornecedor_nome: 'Fornecedor',
  responsavel_id: 'Responsável', status_producao: 'Produção', data_evento: 'Data do evento', data_fim: 'Término', hora_inicio: 'Início (hora)', hora_fim: 'Término (hora)', publico_estimado: 'Público',
  prazo_dia_relativo: 'Prazo (D-x)', depende_de_id: 'Depende de', setor_id: 'Setor', arquivado: 'Tirado da planilha', ativo: 'Ligada/ativo',
  mensagem: 'Mensagem', prioridade: 'Prioridade', resolvido_por: 'Resolvido por', resolvido_em: 'Resolvido em' };
export const rotulo = (k) => ROTULO[k] || k.replace(/_id$/, '').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
const ROT_VALOR = { situacao: SITUACAO, status: { ...STATUS_ETAPA, ...STATUS_EVENTO } };
export const curto = (v, campo) => {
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

/** Nome da tabela para a pessoa ler. */
export const nomeTabela = (t) => TABELA[t] || t;

/** Funções que trocam id por nome. Evento apagado continua com o nome que está no próprio histórico. */
export function nomes({ registros, usuarios, eventos, catalogo, tipos }) {
  const porId = (lista) => new Map(lista.map((x) => [x.id, x.nome]));
  const doUsuario = porId(usuarios), doEvento = porId(eventos), doCatalogo = porId(catalogo), doTipo = porId(tipos);
  for (const r of registros) {
    const nome = r.tabela === 'eventos' && (r.depois || r.antes)?.nome, id = Number(r.registro_id);
    if (nome && !doEvento.has(id)) doEvento.set(id, `${nome} (excluído)`);
  }
  const usuario = (id) => (id ? doUsuario.get(id) || 'Usuário removido' : 'Sistema / SQL');
  const evento = (id) => (id ? doEvento.get(Number(id)) || `Evento ${id} (excluído)` : '—');

  /** O que foi mexido, em poucas palavras. */
  function descricao(r) {
    const l = r.depois || r.antes || {};
    switch (r.tabela) {
      case 'planilha_itens': return doCatalogo.get(l.catalogo_item_id) || `Item ${r.registro_id}`;
      case 'documentos': return doTipo.get(l.tipo_id) || l.descricao || 'Documento';
      case 'cronograma_marcacoes': return `${dx(l.dia_relativo)} · ${l.periodo} · ${l.fase}`;
      case 'mao_obra_dias': return `${dx(l.dia_relativo)} · ${l.quantidade} ${l.quantidade === 1 ? 'pessoa' : 'pessoas'}`;
      case 'mao_obra_responsaveis': return `${QUADROS.find((q) => q.id === l.quadro)?.nome || l.quadro} · ${usuario(l.usuario_id)}`;
      case 'evento_modulos': return `${NOME_TELA[l.modulo] || MEMORIAS[l.modulo] || l.modulo} ${l.ativo ? '(ligada)' : '(desligada)'}`;
      case 'evento_equipe': return `${usuario(l.usuario_id)} · ${PAPEL[l.papel] || l.papel}`;
      case 'modelo_modulos': return l.modulo;
      default:
        return l.nome || l.titulo || l.item || l.texto || l.mensagem || l.local || l.referencial || l.tipo_peca || l.descricao || l.posicionamento || `#${r.registro_id}`;
    }
  }
  return { usuario, evento, descricao };
}

/**
 * Criar ou excluir um evento leva junto muitas linhas automáticas (telas, equipe, itens…), todas na mesma transação (mesmo "em").
 * Elas viram `juntos` na linha do evento, para não inflar a lista e os gráficos.
 */
export function agrupar(registros) {
  const chave = (r) => `${r.evento_id}|${r.em}|${r.acao}`;
  const deEvento = (r) => r.tabela === 'eventos' && r.acao !== 'UPDATE';
  const juntos = new Map(registros.filter(deEvento).map((r) => [chave(r), []]));
  const lista = registros.filter((r) => {
    const lote = r.tabela !== 'eventos' && juntos.get(chave(r));
    if (lote) lote.push(r);
    return !lote;
  });
  return lista.map((r) => ({ ...r, juntos: deEvento(r) ? juntos.get(chave(r)) : [] }));
}

/** Quantas linhas de cada tabela: [[nome, quantidade]]. */
export function contarTabelas(registros) {
  const c = new Map();
  for (const r of registros) c.set(nomeTabela(r.tabela), (c.get(nomeTabela(r.tabela)) || 0) + 1);
  return [...c];
}

export function filtrar(registros, f, n) {
  const termo = f.busca.trim().toLowerCase();
  return registros.filter((r) =>
    (!f.usuario || (r.usuario_id || '') === f.usuario) && (!f.acao || r.acao === f.acao)
    && (!f.area || areaDe(r.tabela) === f.area) && (!f.evento || String(r.evento_id) === f.evento)
    && (!termo || `${n.descricao(r)} ${nomeTabela(r.tabela)} ${n.evento(r.evento_id)} ${n.usuario(r.usuario_id)}`.toLowerCase().includes(termo)));
}

const zerado = () => ({ INSERT: 0, UPDATE: 0, DELETE: 0, total: 0 });

/** Ações por pessoa, de quem fez mais para quem fez menos. */
export function porUsuario(registros) {
  const m = new Map();
  for (const r of registros) {
    const id = r.usuario_id || '';
    if (!m.has(id)) m.set(id, { id, ...zerado() });
    const x = m.get(id); x[r.acao]++; x.total++;
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** Ações por dia até hoje. Sem período: do registro mais velho até hoje, entre 7 e 90 dias. `registros` do mais novo para o mais velho. */
export function porDia(registros, periodo, fim = hoje()) {
  const total = periodo || Math.min(90, Math.max(7, registros.length ? Math.ceil((Date.parse(fim) - Date.parse(registros.at(-1).em.slice(0, 10))) / 864e5) + 1 : 7));
  const dias = new Map(Array.from({ length: total }, (_, i) => [somarDias(fim, i - total + 1), zerado()]));
  for (const r of registros) { const x = dias.get(hoje(new Date(r.em))); if (x) { x[r.acao]++; x.total++; } }
  return [...dias].map(([dia, x]) => ({ dia, ...x }));
}
