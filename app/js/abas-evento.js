// Abas do evento, na ordem combinada.
export const ABAS_EVENTO = [
  { codigo: 'visao_geral', nome: 'Visão geral', href: 'evento.html' },
  { codigo: 'pontos', nome: 'Pontos de atenção', href: 'pontos.html', fixa: true },   // não depende do checklist
  { codigo: 'tarefas', nome: 'Tarefas', href: 'tarefas.html', fixa: true },
  { codigo: 'planilha', nome: 'Planilha de trabalho', href: 'planilha.html' },
  { codigo: 'cronograma', nome: 'Cronograma', href: 'cronograma.html' },
  { codigo: 'mao_de_obra', nome: 'Mão de obra', href: 'mao-de-obra.html' },
  { codigo: 'artistico', nome: 'Artístico', href: 'artistico.html' },
  { codigo: 'documentacao', nome: 'Documentação', href: 'documentacao.html' },
  { codigo: 'frete', nome: 'Lista de frete', href: 'frete.html' },
  { codigo: 'agentes', nome: 'Agentes', href: 'agentes.html', fixa: true, admin: true },   // blocos 2 a 4: só gestão e planejamento
  { codigo: 'relatorio', nome: 'Relatório (beta)', href: 'relatorio.html', fixa: true, admin: true },   // item 9: só gestão e planejamento
];
