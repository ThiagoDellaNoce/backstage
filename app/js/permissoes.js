// Permissões por tipo de usuário: o que cada tipo vê e usa nas telas.
// Quem garante é o banco (migration 42); aqui a tela só esconde o que a pessoa não pode usar.
// Mapa completo, tela por tela: docs/permissoes.md. Mudou uma permissão? Mude aqui, no banco e no mapa.
//
// Uso nas telas: data-pode="chave" no HTML (some para quem não pode) ou pode('chave') no código.

/** Tipos: G = gestor · P = planejamento · R = produtores (todos, com arquiteto) · F = freelancer */
export function tipoDe(papel) {
  return { gestor: 'G', planejamento: 'P', freelance: 'F' }[papel] || 'R';
}

export const PERMISSOES = {
  'valores': 'GPR',                 // qualquer valor em R$ (planilha, memórias, cachê, catálogo, estoque, tarefas)
  'alteracoes': 'GP',               // quem alterou e quando
  'historico': 'GP',
  'sugestoes': 'GP',                // Vigia e sugestões dos agentes

  'painel.indicadores': 'GPR',
  'painel.prioridade': 'GP',        // pontos de atenção de prioridade alta

  'tarefa.criar': 'GPR',            // criar, editar e mudar o prazo
  'tarefa.apagar': 'GP',

  'evento.editar': 'GP',            // dados, status e telas do evento
  'evento.valores': 'GP',           // cartões de valor e orçamento por categoria
  'evento.meus-valores': 'R',       // produtor: só os valores fechados por ele
  'evento.pontos': 'GP',            // cartão de pontos na Visão geral
  'ponto.pelo-item': 'GP',          // ☠ na planilha e na tarefa (na aba Pontos de atenção, todos levantam)

  'conferencia': 'GPRF',            // conferir em campo e mandar fotos
  'exportar': 'P',                  // planilha para o Sheets, em breve
  'item.adicionar': 'GPR',          // adicionar, duplicar e ordenar
  'item.quantidade': 'GPR',         // quantidade, diárias e valor
  'item.tirar': 'GPR',              // na planilha
  'item.editar': 'GPR',             // na tela do item
  'item.tirar-detalhe': 'GP',       // na tela do item
  'contratos': 'GPR',               // enviar e abrir contratos e orçamentos do item
  'contratos.apagar': 'GP',

  'apagar': 'GP',                   // linhas de memória, setores, estruturas, atrações, documentos, frete, pedidos do estoque…
  'parceiro.editar': 'GPR',         // cadastrar e editar fornecedor e hotel
  'parceiro.dados': 'GP',           // CNPJ/CPF, PIX, dados bancários; desativar
};

let tipoAtual = null;   // definido no login; sem ele (testes), nada é escondido

/** Quem está usando a tela pode? Chave desconhecida é erro de digitação: não pode. */
export function pode(chave) {
  if (!tipoAtual) return true;
  if (!PERMISSOES[chave]) { console.error(`Permissão desconhecida: ${chave}`); return false; }
  return PERMISSOES[chave].includes(tipoAtual);
}

/** Tabelas trocadas pelas visões que escondem valores e dados bancários (migration 42). O banco recusa as originais. */
const COM_VALOR = ['planilha_itens', 'v_planilha', 'v_tarefas', 'fornecedores', 'estoque_itens', 'mem_piso_fechamento',
  'mem_gradil_tenda', 'mem_banheiro', 'mem_com_visual', 'mem_forracao', 'mem_cenografia'];
export function tabelaPara(tipo, tabela) {
  const troca = tipo === 'F' ? COM_VALOR.includes(tabela) : tipo === 'R' && tabela === 'fornecedores';
  return troca ? `r_${tabela}` : tabela;
}

/** Liga as permissões de quem entrou: regras de esconder (data-pode) e as tabelas certas. Uma vez por página. */
export function aplicarPermissoes(usuario, supabase) {
  tipoAtual = tipoDe(usuario.papel);
  const fora = Object.keys(PERMISSOES).filter((k) => !pode(k));
  const estilo = document.createElement('style');
  estilo.id = 'permissoes';
  estilo.textContent = fora.length ? `${fora.map((k) => `[data-pode="${k}"]`).join(',')}{display:none!important}` : '';
  document.getElementById('permissoes')?.remove();
  document.head.append(estilo);
  if (!supabase.semPermissoes) supabase.semPermissoes = supabase.from.bind(supabase);
  supabase.from = (tabela) => supabase.semPermissoes(tabelaPara(tipoAtual, tabela));
}

/** Tela que o tipo não usa: mostra o aviso e devolve true. */
export function barrarTela(main, chave, nome, quem = 'gestores e planejamento') {
  if (pode(chave)) return false;
  main.innerHTML = `<div class="msg msg-info">${nome} é só para ${quem}. <a href="painel.html">Voltar para o Painel</a></div>`;
  return true;
}

// ---------- "Visualizar como" (só planejamento) ----------
// Muda só a tela, nesta aba do navegador. O banco continua vendo o planejamento: o que for salvo é de verdade.
const CHAVE_VER = 'backstage-ver-como';
export const VER_COMO = { produtor: { nome: 'produtor', papel: 'produtor_geral' }, gestor: { nome: 'gestor', papel: 'gestor' },
  freelancer: { nome: 'freelancer', papel: 'freelance' } };

export function lerVerComo() {
  try { const v = sessionStorage.getItem(CHAVE_VER); return Object.hasOwn(VER_COMO, v) ? v : null; } catch { return null; }
}
/** @param {'produtor'|'gestor'|'freelancer'|null} v  null = voltar ao normal */
export function trocarVerComo(v) {
  try { if (v) sessionStorage.setItem(CHAVE_VER, v); else sessionStorage.removeItem(CHAVE_VER); } catch { return; }
  location.reload();
}
/** Usuário como a tela deve tratá-lo. Só quem é do planejamento no banco pode visualizar como outro. */
export function comVisualizacao(usuario, verComo) {
  if (usuario.papel !== 'planejamento' || !VER_COMO[verComo]) return usuario;
  const { papel } = VER_COMO[verComo];
  return { ...usuario, papel, admin: papel === 'gestor', podeVerComo: true, verComo };
}
