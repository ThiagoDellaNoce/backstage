// Importação de planilha · 2/2: transforma o que foi lido (importar-ler.js) no que vai para o banco
// (fn_importar_planilha) e no resumo da tela. Puro: recebe os cadastros e as escolhas do Della e devolve tudo pronto.
//
// Regras combinadas (19/12/2026):
// - Sempre cria um evento NOVO.
// - Situação: CONTRATADO = Contratado (Pagamento SOLICITADO = Pagamento solicitado; CONCLUIDO = Concluído) ·
//   CONTRATAR = Aprovado · ORÇADO e CONFIRMAR = Orçado · EM NEGOCIAÇÃO e PENDENTE = Estimado (Sem valor se não tem valor) ·
//   NÃO CONTRATADO = Cancelado. Produção → status de produção. Contrato e Nota fiscal vão para a observação.
// - Responsável: liga pelo nome a um usuário; sem par, fica em branco e o nome vai para a observação.
// - Item fora do catálogo: a tela pergunta (ligar a um item, criar no catálogo ou ignorar a linha).
// - Memórias: as linhas da aba vão para o item do catálogo daquela memória (ex.: Piso e fechamentos). As linhas da
//   planilha que puxam o total da aba (ex.: Pisos e Fechamentos) viram esse item só, para não somar duas vezes.
// - Cronograma: célula com número ou pintada = dia marcado, manhã/tarde/noite; antes do dia 0 = Montagem,
//   do dia 0 ao término = Operação, depois = Desmontagem. Setores como estão na planilha.
import { chave } from './importar-ler.js';

export const NOME_MEMORIA = {
  piso_fechamento: 'Piso e fechamentos', gradil_tenda: 'Gradil e tendas', barricada: 'Barricadas',
  banheiro: 'Banheiros químicos', painel_led: 'Painel de LED', com_visual: 'Comunicação visual',
  forracao: 'Forração', cenografia: 'Cenografia geral', mesas_cadeiras: 'Mesas e cadeiras', mobilia: 'Mobília',
};

/** Linha do molde que ninguém preencheu: status Pendente (ou vazio) e nada de valor, fornecedor, descritivo ou responsável. */
export function linhaVazia(l) {
  const qtdPropria = l.qtd > 0 && !l.ref;
  return !qtdPropria && !(l.unit > 0) && !(l.total > 0) && !l.fornecedor && !l.descritivo && !l.observacao && !l.responsavel
    && ['', 'pendente'].includes(chave(l.status));
}

// ---------- situação ----------
export function situacaoDe(l) {
  const s = chave(l.status), pg = chave(l.pagamento);
  const temValor = (l.unit > 0) || (l.total > 0);
  if (s === 'contratado') return pg === 'solicitado' ? 'pagamento_solicitado' : pg === 'concluido' ? 'concluido' : 'contratado';
  if (s === 'contratar') return 'aprovado';
  if (s === 'orcado' || s === 'confirmar') return 'orcado';
  if (s === 'nao contratado') return 'cancelado';
  return temValor ? 'estimado' : 'sem_valor'; // PENDENTE, EM NEGOCIAÇÃO, vazio ou outro
}
export const STATUS_CONHECIDOS = new Set(['', 'contratado', 'contratar', 'orcado', 'confirmar', 'nao contratado', 'pendente', 'em negociacao']);

export function producaoDe(txt) {
  const k = chave(txt);
  if (k === 'em andamento' || k === 'solicitado') return 'em_andamento';
  if (k === 'concluido') return 'concluido';
  return 'pendente';
}

// ---------- pessoas ----------
/** Liga um nome da planilha a um usuário pelas palavras do nome ("Fernando Olliver" → Olliver). Sem par único → null. */
export function acharUsuario(nome, usuarios) {
  const tokens = new Set(chave(nome).split(' ').filter((t) => t.length >= 3));
  if (!tokens.size) return null;
  let melhor = null, pontos = 0, empate = false;
  for (const u of usuarios) {
    const p = chave(u.nome).split(' ').filter((t) => tokens.has(t)).length;
    if (p > pontos) { melhor = u; pontos = p; empate = false; } else if (p && p === pontos) empate = true;
  }
  return pontos && !empate ? melhor : null;
}

// ---------- quantidades ----------
/** Quantidade, diárias e valor unitário de uma linha (quando falta um, deduz pelo valor total). */
export function valoresDe(l) {
  let q = l.qtd, f = l.freq > 0 ? l.freq : 1, u = l.unit;
  const t = l.total;
  if (!(u > 0) && t > 0) {
    if (q > 0) u = t / (q * f);
    else { q = 1; f = 1; u = t; }
  }
  if (!(q > 0) && u > 0 && t > 0) q = t / (u * f);
  return { quantidade: q > 0 ? q : 0, frequencia: f, valor_unitario: u > 0 ? Math.round(u * 100) / 100 : 0 };
}

// ---------- datas ----------
export function faseDoDia(dia, duracao) {
  if (dia < 0) return 'montagem';
  return dia <= duracao ? 'operacao' : 'desmontagem';
}
