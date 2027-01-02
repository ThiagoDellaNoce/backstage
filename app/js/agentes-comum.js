// Agentes: nomes, o que cada aprovação faz e para onde ela leva (usado na aba Agentes e em Sugestões dos agentes).
const ICONE = '☠';   // o mesmo de pontos-comum.js, sem importar o banco

export const AGENTES = {
  vigia: 'Vigia', briefing: 'Briefing', dimensionamento: 'Dimensionamento', cronograma: 'Cronograma reverso', documentacao: 'Documentação',
  rider: 'Rider', mudanca_data: 'Mudança de data', check: 'Check', fechamento: 'Fechamento',
};

// ---------- Medidas: a linha que o item leva para a memória de cálculo ----------
/** peça → memória, nomes e quais lados ela usa (a conta de verdade é do banco: fn_agente_medidas) */
export const PECAS = {
  tenda:           { memoria: 'gradil_tenda', um: 'tenda', varios: 'tendas', lados: ['largura', 'comprimento'] },
  fechamento_lona: { memoria: 'gradil_tenda', um: 'fechamento em lona', varios: 'fechamentos em lona', lados: ['largura'] },
  gradil:          { memoria: 'gradil_tenda', um: 'gradil', varios: 'gradis', lados: [] },
  balcao:          { memoria: 'gradil_tenda', um: 'balcão', varios: 'balcões', lados: [] },
  piso:            { memoria: 'piso_fechamento', um: 'piso', varios: 'pisos', lados: ['largura', 'comprimento'] },
  escada:          { memoria: 'piso_fechamento', um: 'escada', varios: 'escadas', lados: ['largura', 'comprimento'] },
  arquibancada:    { memoria: 'piso_fechamento', um: 'arquibancada', varios: 'arquibancadas', lados: ['largura', 'comprimento'] },
  rampa:           { memoria: 'piso_fechamento', um: 'rampa', varios: 'rampas', lados: ['largura', 'comprimento'] },
  fechamento:      { memoria: 'piso_fechamento', um: 'fechamento', varios: 'fechamentos', lados: ['comprimento'] },
  painel:          { memoria: 'painel_led', um: 'painel', varios: 'painéis', lados: ['largura', 'altura'] },
};
const MEMORIA = { gradil_tenda: 'Gradil e tendas', piso_fechamento: 'Piso e fechamentos', painel_led: 'Painel de LED' };
const num = (n) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

/** "6 tendas de 10 × 10 m" */
export function textoMedidas(m) {
  const p = PECAS[m.peca], lados = p.lados.map((l) => num(m[l]));
  const quantas = m.peca === 'fechamento' && Number(m.quantidade) === 1 ? '' : `${num(m.quantidade)} `;
  return `${quantas}${Number(m.quantidade) === 1 ? p.um : p.varios}${lados.length ? ` de ${lados.join(' × ')} m` : ''}`;
}
/** "600 m²": prévia do que o banco vai calcular */
function totalMedidas(m) {
  if (m.peca === 'balcao') return `${num(m.quantidade)} un`;
  const total = PECAS[m.peca].lados.reduce((t, l) => t * m[l], m.quantidade);
  if (m.peca === 'gradil') return `${num(total * 2)} m lineares`;
  return m.peca === 'fechamento' ? `${num(total)} m lineares` : `${num(m.peca === 'fechamento_lona' ? total * 2.7 : total)} m²`;
}
const naMemoria = (m) => (PECAS[m?.peca] ? `, com ${totalMedidas(m)} na memória ${MEMORIA[PECAS[m.peca].memoria]}` : '');

// ---------- Corrigir antes de aprovar ----------
const LADO = { largura: 'Largura (m)', comprimento: 'Comprimento (m)', altura: 'Altura (m)' };
/** Campos que a pessoa pode corrigir (os mesmos que fn_sugestao_corrigir aceita). [] = nada para corrigir. */
export function camposDaCorrecao({ acao, dados: d = {} }) {
  const n = (campo, rotulo, valor) => ({ campo, rotulo, tipo: 'num', valor: valor ?? '' });
  const t = (campo, rotulo, valor) => ({ campo, rotulo, tipo: 'texto', valor: valor ?? '' });
  if (acao === 'item_criar') {
    const m = d.medidas;
    return [...(m ? [n('quantidade', 'Quantidade', m.quantidade), ...PECAS[m.peca].lados.map((l) => n(l, LADO[l], m[l]))]
      : [n('quantidade', `Quantidade${d.unidade ? ` (${d.unidade})` : ''}`, d.quantidade)]), t('descritivo', 'Descritivo', d.descritivo)];
  }
  if (acao === 'item_atualizar') return [n('quantidade', 'Quantidade', d.depois?.quantidade), t('observacao', 'Observação', d.depois?.observacao)];
  return acao === 'banheiro_linha' ? [n('quantidade', 'Quantidade', d.quantidade)] : [];
}
/** O que vai entrar no lugar do que o agente leu ("48 · Entrada"); vazio se ninguém corrigiu. */
export function textoCorrigido({ acao, dados: d }) {
  if (!d?.corrigido) return '';
  const x = acao === 'item_atualizar' ? d.depois : d;
  return [x.medidas ? textoMedidas(x.medidas) : x.quantidade != null ? num(x.quantidade) : '', x.descritivo ?? x.observacao].filter(Boolean).join(' · ') || 'sem quantidade';
}

/** Perguntas da leitura, prontas para colar no WhatsApp. */
export const textoPerguntas = (evento, duvidas) => `Oi! Para seguir com o planejamento do evento ${evento}, preciso confirmar:\n\n${
  duvidas.length > 1 ? duvidas.map((x, i) => `${i + 1}. ${x}`).join('\n') : duvidas[0]}`;

/** acao → { faz(dados): texto depois de "Ao aprovar:", tela: nome da tela, href(sugestão) } */
export const ACOES = {
  ponto_atencao: { faz: (d) => `vira ponto de atenção do evento (${ICONE} ${Number(d.prioridade) || 70})`, tela: 'Pontos de atenção', href: (s) => `pontos.html?id=${s.evento_id}` },
  mover_datas: { faz: () => 'muda as datas no Artístico', tela: 'Artístico', href: (s) => `artistico.html?id=${s.evento_id}` },
  documento_dados: { faz: () => 'grava no documento', tela: 'Documentação', href: (s) => `documentacao.html?id=${s.evento_id}` },
  ligar_modulo: { faz: (d) => `a tela aparece no evento${d.modulo === 'frete' ? ' e nasce a tarefa da lista de frete' : ''}`, tela: 'Editar evento', href: (s) => `editar-evento.html?id=${s.evento_id}` },
  item_criar: { faz: (d) => `entra na planilha, sem valor${naMemoria(d.medidas)}, e cria a tarefa Negociar`, tela: 'Planilha de trabalho', href: (s) => `planilha.html?id=${s.evento_id}` },
  item_atualizar: { faz: () => 'atualiza o item da planilha', tela: 'Planilha de trabalho', href: (s) => `planilha.html?id=${s.evento_id}` },
  banheiro_linha: { faz: () => 'entra na memória Banheiros químicos', tela: 'Banheiros químicos', href: (s) => `memoria.html?id=${s.evento_id}&tipo=banheiro` },
  cronograma_linha: { faz: () => 'entra no cronograma', tela: 'Cronograma', href: (s) => `cronograma.html?id=${s.evento_id}` },
  conferencia: { faz: (d) => `registra a conferência como ${d.status === 'divergente' ? 'divergente' : 'conforme'}`, tela: 'Conferência em campo', href: (s) => `conferencia.html?id=${s.evento_id}&fase=${encodeURIComponent(s.dados?.fase ?? '')}` },
  preco_catalogo: { faz: () => 'guarda o preço fechado no catálogo', tela: 'Catálogo de itens', href: () => 'cadastros.html' },
};
export const oQueFaz = (s) => ACOES[s.acao]?.faz(s.dados || {}) ?? s.acao;
