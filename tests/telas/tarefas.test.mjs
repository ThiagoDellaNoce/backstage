// Uso das tarefas: aba Tarefas do evento, Controle de tarefas e o painel lateral que as duas abrem (UC03, UC04 e UC42).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const tar = (id, extra) => ({ id, tipo: 'manual', titulo_final: `Tarefa ${id}`, evento_id: 25, evento_nome: 'Festival Horizonte', data_evento: '2026-12-13', status: 'aberta',
  responsavel_id: '20000000-0000-4000-8000-000000000005', responsavel_nome: 'Júlia Rocha', criado_em: '2026-11-20T10:00:00-03:00', prazo: '2026-11-28', concluida_em: null, ...extra });
const MAIS = { v_tarefas: [
  tar(301), tar(302, { status: 'cancelada' }),
  tar(303, { evento_id: 24, evento_nome: 'Corrida das Luzes', data_evento: '2026-11-21' }),   // evento encerrado
  tar(304, { evento_id: null, evento_nome: null, data_evento: null }),                         // geral
] };
const nas = (url, nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(url, { mais: MAIS, ...opcoes });
  const { pagina } = tela;
  const mensagens = [];
  pagina.on('dialog', (d) => { mensagens.push(d.message()); d.accept(); });
  const main = pagina.locator('main');
  const gravou = async () => (await tela.gravacoes()).map((g) => (g.rpc ? { rpc: g.rpc, ...g.args } : { [g.escrita]: g.tab, ...g.payload }));
  try {
    await passo({ ...tela, main, gravou, mensagens, linhas: main.locator('div.tarefa'), cartoes: main.locator('.cartao-t'), painel: pagina.locator('dialog.gaveta') });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});
const noEvento = (...a) => nas('tarefas.html?id=25', ...a);
const noControle = (...a) => nas('controle-tarefas.html', ...a);
const criar = async (pagina, titulo) => {
  await pagina.getByRole('button', { name: 'Criar tarefa' }).last().click();
  await pagina.getByText('Escreva o que precisa ser feito.').waitFor();
  await pagina.getByLabel('O que precisa ser feito?').fill(titulo);
  await pagina.getByRole('button', { name: 'Criar tarefa' }).last().click();
};

noEvento('evento: filtrar por responsável', async ({ main, cartoes }) => {
  const total = await cartoes.count();
  await main.getByRole('button', { name: 'Marina', exact: true }).click();
  assert.deepEqual(await cartoes.locator('b').allInnerTexts(), ['Térmicas']);
  await main.getByRole('button', { name: 'Gestão', exact: true }).click();
  assert.equal(await cartoes.count(), 4);
  await main.getByRole('button', { name: 'Planejamento', exact: true }).click();
  assert.match((await cartoes.allInnerTexts()).join(), /^Defina brigadistas/);
  await main.getByRole('button', { name: 'Todos', exact: true }).click();
  assert.equal(await cartoes.count(), total);
});

noEvento('evento: quadro com atraso e concluídas; lista por situação', async ({ main, linhas }) => {
  await main.getByText('17 abertas · 1 atrasadas · 1 concluídas').waitFor();
  await main.locator('.cartao-t.atrasada').getByText('Tarefa 301').waitFor();
  await main.getByTitle('1 concluída(s)').waitFor();
  await main.getByRole('button', { name: 'Ver lista' }).click();
  assert.equal(await linhas.count(), 17);
  assert.match(await linhas.first().innerText(), /Tarefa 301/);
  await main.getByRole('button', { name: 'Concluídas e canceladas' }).click();
  assert.deepEqual(await linhas.locator('.t-check').allInnerTexts(), ['–', '✓']);
  await main.getByRole('button', { name: 'Todas', exact: true }).click();
  assert.equal(await linhas.count(), 19);
  await main.getByRole('button', { name: 'Ver quadro' }).click();
  await main.locator('.kanban').waitFor();
});

noEvento('evento: concluir na lista grava e atualiza', async ({ main, linhas, gravou, painel }) => {
  await main.getByRole('button', { name: 'Ver lista' }).click();
  await linhas.filter({ hasText: 'Tarefa 301' }).getByRole('button', { name: 'Concluir' }).click();
  await main.getByText('16 abertas · 0 atrasadas · 2 concluídas').waitFor();
  assert.deepEqual(await gravou(), [{ rpc: 'fn_tarefa_responder', p_tarefa: 301, p_acao: 'concluir', p_motivo: null }]);
  assert.equal(await painel.count(), 0);
}, { mais: { ...MAIS, tarefas: [tar(301)] } });

noEvento('evento: erro ao concluir avisa', async ({ main, linhas, pagina, mensagens }) => {
  await main.getByRole('button', { name: 'Ver lista' }).click();
  await linhas.filter({ hasText: 'Tarefa 301' }).getByRole('button', { name: 'Concluir' }).click();
  await pagina.waitForTimeout(100);
  assert.deepEqual(mensagens, ['Não foi possível concluir "Tarefa 301". falha de teste']);
}, { quebrar: 'fn_tarefa_responder' });

noEvento('evento: nova tarefa exige o título, grava no evento e abre o painel', async ({ main, pagina, gravou, painel, cartoes }) => {
  await main.getByRole('button', { name: '+ Nova tarefa' }).click();
  await criar(pagina, 'Conferir portão 2');
  await painel.getByRole('heading', { name: 'Conferir portão 2' }).waitFor();
  assert.deepEqual(await gravou(), [{ insert: 'tarefas', tipo: 'manual', titulo: 'Conferir portão 2', descricao: null, responsavel_id: '10ac05ac-7334-4798-9199-c2c192841b56', prazo: '2026-12-04', evento_id: 25 }]);
  assert.equal(await cartoes.filter({ hasText: 'Conferir portão 2' }).count(), 1);
});

noEvento('evento: tarefa criada pelo botão + aparece sem recarregar', async ({ pagina, painel, cartoes }) => {
  await pagina.getByTitle('Atalhos').click();
  await pagina.getByRole('menuitem', { name: 'Criar tarefa' }).click();
  await criar(pagina, 'Pelo atalho');
  await painel.getByRole('heading', { name: 'Pelo atalho' }).waitFor();
  await cartoes.filter({ hasText: 'Pelo atalho' }).waitFor();
});

noEvento('painel: negociar pede fornecedor e valor, mostra o total e envia para aprovação', async ({ cartoes, painel, gravou, main }) => {
  await cartoes.filter({ hasText: 'Ambulância' }).click();
  const enviar = painel.getByRole('button', { name: /Enviar para aprovação/ });
  await painel.getByLabel('Fornecedor').fill('');
  await enviar.click();
  await painel.getByText('Diga o fornecedor.').waitFor();
  await painel.getByLabel('Fornecedor').fill('Vida Resgate');
  await painel.getByLabel(/Valor unitário/).fill('');
  await enviar.click();
  await painel.getByText('Diga o valor unitário negociado.').waitFor();
  await painel.getByLabel(/Valor unitário/).fill('1.200,50');
  await painel.getByText('Total:').waitFor();
  await enviar.click();
  await painel.getByText('Enviado para aprovação: o item virou Orçado.').waitFor();
  const [item, resposta] = await gravou();
  assert.deepEqual(item, { update: 'planilha_itens', fornecedor_nome: 'Vida Resgate', valor_unitario: 1200.5 });
  assert.deepEqual(resposta, { rpc: 'fn_tarefa_responder', p_tarefa: 1, p_acao: 'concluir', p_motivo: null });
  await main.getByText('16 abertas').waitFor();
});

noEvento('painel no celular: todo campo cabe na tela, também no custo do artista', async ({ cartoes, painel, pagina }) => {
  const { width } = pagina.viewportSize();
  for (const titulo of ['Ambulância', 'Cachê inventado']) {
    await cartoes.filter({ hasText: titulo }).first().click();
    await painel.getByLabel(/Valor unitário/).waitFor();
    const fora = await painel.locator('input, textarea, button').evaluateAll((els, w) => els.filter((e) => e.getBoundingClientRect().right > w - 8).map((e) => e.id || e.textContent), width);
    assert.deepEqual(fora, [], titulo);
    await painel.getByRole('button', { name: 'Fechar' }).click();
  }
}, { tamanho: 'celular', mais: { v_tarefas: [tar(310, { tipo: 'negociar', titulo_final: 'Negocie o item Cachê inventado', planilha_item_id: 90, item_nome: 'Cachê inventado', atracao_id: 1, item_unidade: 'Diária', item_quantidade: 1, item_frequencia: 1 })] } });

noEvento('painel: devolver exige motivo; comentar e mudar o prazo gravam', async ({ cartoes, painel, gravou }) => {
  await cartoes.filter({ hasText: 'Banheiros químicos' }).click();
  await painel.getByLabel('Prazo').fill('2026-12-08');
  await painel.getByText('Prazo alterado.').waitFor();
  await painel.getByLabel('Comentar').fill('Olhei o orçamento');
  await painel.getByRole('button', { name: 'Comentar' }).click();
  await painel.getByText('Comentário enviado.').waitFor();
  await painel.getByRole('button', { name: 'Devolver para negociar' }).click();
  await painel.getByText('Para devolver, escreva o motivo.').waitFor();
  await painel.getByLabel(/Motivo/).fill('Está caro');
  await painel.getByRole('button', { name: 'Devolver para negociar' }).click();
  await painel.getByText(/Devolvido: o item voltou a Estimado/).waitFor();
  assert.deepEqual(await gravou(), [
    { update: 'tarefas', prazo: '2026-12-08' },
    { insert: 'tarefas_atividade', tarefa_id: 5, texto: 'Olhei o orçamento' },
    { rpc: 'fn_tarefa_responder', p_tarefa: 5, p_acao: 'devolver', p_motivo: 'Está caro' },
  ]);
});

noEvento('evento: freelancer não vê valor nem cria tarefa', async ({ main }) => {
  assert.equal(await main.getByRole('button', { name: '+ Nova tarefa' }).isVisible(), false);
  assert.doesNotMatch(await main.innerText(), /R\$/);
}, { tipo: 'freelancer' });

noControle('controle: situação, busca e eventos encerrados', async ({ main, linhas }) => {
  await main.getByRole('button', { name: 'Atrasadas (2)' }).click();
  assert.deepEqual(await linhas.locator('.t-txt b').allInnerTexts(), ['Tarefa 301', 'Tarefa 304']);
  await main.getByLabel('Eventos encerrados e cancelados').check();
  await main.getByRole('button', { name: 'Atrasadas (3)' }).waitFor();
  await main.getByRole('button', { name: /^Todas \(/ }).click();
  await main.getByLabel('Buscar').pressSequentially('júlia tarefa'.slice(6));
  await main.getByLabel('Buscar').fill('tarefa 30');
  assert.equal(await linhas.count(), 4);
  await main.getByLabel('Buscar').fill('nada disso');
  await main.getByText('Nenhuma tarefa com esses filtros.').waitFor();
});

noControle('controle: etapa, evento e agrupar por produtor', async ({ main, linhas }) => {
  await main.getByLabel('Etapa').selectOption({ label: 'Aprovar' });
  assert.equal(await linhas.count(), 4);
  await main.getByLabel('Etapa').selectOption('');
  await main.getByLabel('Evento', { exact: true }).selectOption({ label: 'Tarefas gerais (sem evento)' });
  assert.deepEqual(await linhas.locator('.t-txt b').allInnerTexts(), ['Tarefa 304']);
  await main.getByLabel('Evento', { exact: true }).selectOption('');
  await main.getByLabel('Agrupar').selectOption('produtor');
  assert.deepEqual(await main.locator('.grupo-gaveta b').allInnerTexts(), ['Gestão (aprovações)', 'Júlia Rocha', 'Marina Costa', 'Planejamento (artístico sem logística)', 'Rafael Lima', 'Sem responsável']);
});

noControle('controle: recolher uma gaveta e todas; a escolha fica guardada', async ({ main, linhas, pagina }) => {
  const total = await linhas.count();
  await main.locator('.grupo-gaveta').first().click();
  assert.ok(await linhas.count() < total);
  await main.getByRole('button', { name: '▸ Recolher todos' }).click();
  assert.equal(await linhas.count(), 0);
  await pagina.reload();
  await main.getByRole('button', { name: '▾ Abrir todos' }).click();
  assert.equal(await linhas.count(), total);
});

noControle('controle: abrir com Enter, concluir e criar', async ({ main, linhas, painel, pagina, gravou }) => {
  await linhas.filter({ hasText: 'Tarefa 301' }).press('Enter');
  await painel.getByRole('heading', { name: 'Tarefa 301' }).waitFor();
  await painel.getByRole('button', { name: 'Fechar' }).click();
  await linhas.filter({ hasText: 'Tarefa 301' }).getByRole('button', { name: 'Concluir' }).click();
  await main.getByRole('button', { name: 'Atrasadas (1)' }).waitFor();
  await main.getByRole('button', { name: '+ Nova tarefa' }).click();
  await pagina.getByLabel('Evento', { exact: true }).last().selectOption({ label: 'Réveillon da Praia' });
  await criar(pagina, 'Ver gerador');
  await painel.getByRole('heading', { name: 'Ver gerador' }).waitFor();
  assert.deepEqual((await gravou()).map((g) => g.evento_id ?? g.p_tarefa), [301, 26]);
}, { mais: { ...MAIS, tarefas: [tar(301)] } });

for (const url of ['tarefas.html?id=25', 'controle-tarefas.html']) {
  nas(url, `${url.split('.')[0]}: erro ao carregar`, async ({ main }) => { await main.getByText('Não foi possível carregar as tarefas. falha de teste').waitFor(); }, { quebrar: 'v_tarefas' });
}
