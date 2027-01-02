// Todas as telas do sistema. Tela nova? Acrescente aqui (o teste acusa página de app/ fora desta lista).
// quem: tipos de usuário que entram (docs/permissoes.md); sem `quem`, todos entram.
// inteira: confere também o menu (nas outras, só o conteúdo).
const E = 25;
const GESTAO = ['planejamento', 'gestor'];
const PLANEJAMENTO = ['planejamento'];
export const TELAS = {
  login: { url: 'index.html', semLogin: true, inteira: true },
  painel: { url: 'painel.html', inteira: true },
  sugestoes: { url: 'sugestoes.html', quem: GESTAO },
  eventos: { url: 'eventos.html' },
  'novo-evento': { url: 'novo-evento.html', quem: GESTAO },
  importar: { url: 'importar.html', quem: GESTAO },
  'controle-tarefas': { url: 'controle-tarefas.html', quem: GESTAO },
  desempenho: { url: 'desempenho.html', quem: GESTAO },
  relatorios: { url: 'relatorios.html', quem: GESTAO },
  estoque: { url: 'estoque.html' },
  'estoque-item': { url: 'estoque-item.html?id=1' },
  catalogo: { url: 'cadastros.html' },
  fornecedores: { url: 'cadastros.html?aba=fornecedores' },
  hoteis: { url: 'cadastros.html?aba=hoteis' },
  'novos-usuarios': { url: 'novos-usuarios.html', quem: PLANEJAMENTO },
  historico: { url: 'historico.html?dias=0', quem: GESTAO },
  bugs: { url: 'bugs.html', quem: PLANEJAMENTO },
  evento: { url: `evento.html?id=${E}`, inteira: true },
  'editar-evento': { url: `editar-evento.html?id=${E}`, quem: GESTAO },
  pontos: { url: `pontos.html?id=${E}` },
  tarefas: { url: `tarefas.html?id=${E}` },
  planilha: { url: `planilha.html?id=${E}` },
  item: { url: `item.html?id=${E}&item=96` },
  conferencia: { url: `conferencia.html?id=${E}` },
  'adicionar-itens': { url: `adicionar-itens.html?id=${E}`, quem: [...GESTAO, 'produtor'] },
  ...Object.fromEntries(['piso_fechamento', 'gradil_tenda', 'barricada', 'banheiro', 'painel_led', 'com_visual', 'forracao', 'cenografia', 'mesas_cadeiras', 'mobilia']
    .map((m) => [`memoria-${m}`, { url: `memoria.html?id=${E}&tipo=${m}` }])),
  cronograma: { url: `cronograma.html?id=${E}` },
  'mao-de-obra': { url: `mao-de-obra.html?id=${E}` },
  artistico: { url: `artistico.html?id=${E}&at=1` },
  documentacao: { url: `documentacao.html?id=${E}` },
  frete: { url: `frete.html?id=${E}` },
  'frete-folha': { url: `frete-folha.html?id=${E}` },
  relatorio: { url: `relatorio.html?id=${E}`, quem: GESTAO },
  agentes: { url: `agentes.html?id=${E}`, quem: GESTAO },
};
