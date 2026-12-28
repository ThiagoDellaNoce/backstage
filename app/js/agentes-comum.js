// Agentes: nomes, o que cada aprovação faz e para onde ela leva (usado na aba Agentes e em Sugestões dos agentes).
const ICONE = '☠';   // o mesmo de pontos-comum.js, sem importar o banco

export const AGENTES = {
  vigia: 'Vigia', briefing: 'Briefing', dimensionamento: 'Dimensionamento', cronograma: 'Cronograma reverso', documentacao: 'Documentação',
  rider: 'Rider', mudanca_data: 'Mudança de data', check: 'Check', fechamento: 'Fechamento',
};

/** acao → { faz(dados): texto depois de "Ao aprovar:", tela: nome da tela, href(sugestão) } */
export const ACOES = {
  ponto_atencao: { faz: (d) => `vira ponto de atenção do evento (${ICONE} ${Number(d.prioridade) || 70})`, tela: 'Pontos de atenção', href: (s) => `pontos.html?id=${s.evento_id}` },
  mover_datas: { faz: () => 'muda as datas no Artístico', tela: 'Artístico', href: (s) => `artistico.html?id=${s.evento_id}` },
  documento_dados: { faz: () => 'grava no documento', tela: 'Documentação', href: (s) => `documentacao.html?id=${s.evento_id}` },
  ligar_modulo: { faz: () => 'a tela aparece no evento', tela: 'Editar evento', href: (s) => `editar-evento.html?id=${s.evento_id}` },
  item_criar: { faz: () => 'entra na planilha, sem valor', tela: 'Planilha de trabalho', href: (s) => `planilha.html?id=${s.evento_id}` },
  item_atualizar: { faz: () => 'atualiza o item da planilha', tela: 'Planilha de trabalho', href: (s) => `planilha.html?id=${s.evento_id}` },
  banheiro_linha: { faz: () => 'entra na memória Banheiros químicos', tela: 'Banheiros químicos', href: (s) => `memoria.html?id=${s.evento_id}&tipo=banheiro` },
  cronograma_linha: { faz: () => 'entra no cronograma', tela: 'Cronograma', href: (s) => `cronograma.html?id=${s.evento_id}` },
  conferencia: { faz: (d) => `registra a conferência como ${d.status === 'divergente' ? 'divergente' : 'conforme'}`, tela: 'Detalhe do item', href: (s) => `item.html?id=${s.evento_id}&item=${Number(s.dados?.planilha_item_id)}` },
  preco_catalogo: { faz: () => 'guarda o preço fechado no catálogo', tela: 'Catálogo de itens', href: () => 'cadastros.html' },
};
export const oQueFaz = (s) => ACOES[s.acao]?.faz(s.dados || {}) ?? s.acao;
