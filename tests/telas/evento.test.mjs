// Uso da Visão geral do evento (UC09, UC12, UC13): cartões, pontos, valores por responsável, status, equipe e excluir.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noEvento = (nome, passo, { id = 25, ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(`evento.html?id=${id}`, opcoes);
  const { pagina } = tela;
  const secao = (titulo) => pagina.locator('main section').filter({ has: pagina.getByRole('heading', { name: titulo }) });
  const gravou = async () => (await tela.gravacoes()).map((g) => [g.escrita, g.tab, g.payload]);
  try {
    await passo({ ...tela, secao, gravou, status: pagina.getByLabel('Status', { exact: true }) });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});
const quebrar = (pagina, tabela) => pagina.evaluate((t) => localStorage.setItem('__quebrar', t), tabela);

noEvento('mudar o status grava e avisa', async ({ pagina, status, gravou }) => {
  await status.selectOption('montagem');
  await pagina.getByText('Status alterado para Montagem.', { exact: true }).waitFor();
  assert.deepEqual(await gravou(), [['update', 'eventos', { status: 'montagem' }]]);
  assert.equal(await status.inputValue(), 'montagem');
});
noEvento('encerrar diz quantas tarefas foram concluídas', async ({ pagina, status }) => {
  await status.selectOption('encerrado');
  await pagina.getByText('Status alterado para Encerrado. 16 tarefas em aberto foram concluídas.').waitFor();
});
noEvento('se o banco recusa, o status volta', async ({ pagina, status }) => {
  await quebrar(pagina, 'eventos');
  await status.selectOption('montagem');
  await pagina.getByText('Não foi possível alterar o status.').waitFor();
  assert.equal(await status.inputValue(), 'planejamento');
  assert.equal(await status.isEnabled(), true);
}, { quebrar: 'nenhuma' });

noEvento('pôr uma pessoa na equipe já sugere a função dela', async ({ pagina, secao, gravou }) => {
  const equipe = secao('Equipe');
  await equipe.getByRole('button', { name: '+ Adicionar' }).click();
  const pessoa = equipe.getByLabel('Pessoa'), adicionar = equipe.getByRole('button', { name: 'Adicionar', exact: true });
  assert.deepEqual(await pessoa.locator('option').allInnerTexts(), ['Escolha a pessoa…', 'Bruno Alves']);
  await adicionar.click();
  assert.deepEqual(await gravou(), []);   // sem pessoa, nada
  await pessoa.selectOption({ label: 'Bruno Alves' });
  assert.equal(await equipe.getByLabel('Função', { exact: true }).inputValue(), 'gestor');
  await adicionar.click();
  await equipe.getByRole('cell', { name: 'Bruno Alves', exact: true }).waitFor();
  assert.deepEqual((await gravou())[0], ['insert', 'evento_equipe', { evento_id: 25, usuario_id: '20000000-0000-4000-8000-000000000004', papel: 'gestor' }]);
  assert.equal(await pagina.getByRole('button', { name: '+ Adicionar' }).count(), 0);   // todos já estão na equipe
});
noEvento('tirar da equipe pede confirmação', async ({ pagina, secao, gravou }) => {
  const x = secao('Equipe').getByRole('button', { name: 'Tirar Caio Mendes da equipe' });
  pagina.once('dialog', (d) => d.dismiss());
  await x.click();
  assert.deepEqual(await gravou(), []);
  pagina.once('dialog', (d) => { assert.match(d.message(), /^Tirar Caio Mendes da equipe\? Ela deixa de ver o evento/); d.accept(); });
  await x.click();
  await x.waitFor({ state: 'detached' });
  assert.deepEqual((await gravou()).map((g) => g.slice(0, 2)), [['delete', 'evento_equipe']]);
});
noEvento('erro ao mexer na equipe avisa', async ({ pagina, secao }) => {
  await quebrar(pagina, 'evento_equipe');
  pagina.once('dialog', (d) => d.accept());
  await secao('Equipe').getByRole('button', { name: 'Tirar Caio Mendes da equipe' }).click();
  await pagina.getByText('Não foi possível tirar a pessoa da equipe.').waitFor();
  await secao('Equipe').getByRole('button', { name: '+ Adicionar' }).click();
  await secao('Equipe').getByLabel('Pessoa').selectOption({ label: 'Bruno Alves' });
  await secao('Equipe').getByRole('button', { name: 'Adicionar', exact: true }).click();
  await pagina.getByText('Não foi possível adicionar a pessoa.').waitFor();
}, { quebrar: 'nenhuma' });

noEvento('excluir apaga o evento e volta para Eventos', async ({ pagina, gravou }) => {
  await pagina.getByRole('button', { name: 'Excluir', exact: true }).click();
  await pagina.getByLabel('Para confirmar, digite o nome do evento:').fill('festival horizonte');
  await pagina.getByRole('button', { name: 'Excluir definitivamente' }).click();
  await pagina.waitForURL('**/eventos.html');
  assert.ok((await gravou()).some(([e, t]) => e === 'delete' && t === 'eventos'));
});

noEvento('pontos: os 5 de maior prioridade e o aviso do que ficou de fora', async ({ secao }) => {
  const pontos = secao('Pontos de atenção');
  assert.deepEqual(await pontos.locator('.selo-prio').allInnerTexts(), ['☠ 99', '☠ 98', '☠ 97', '☠ 96', '☠ 95']);
  assert.match(await pontos.innerText(), /· 8 abertos · 7 de prioridade alta/);
  assert.match(await pontos.innerText(), /Mais 3 pontos abertos fora desta lista · 2 de prioridade alta/);
  assert.equal(await pontos.locator('a.ponto-mini').first().getAttribute('href'), 'pontos.html?id=25&item=100');
}, { mais: { pontos_atencao: [99, 98, 97, 96, 95, 94].map((prioridade, i) => ({ id: 50 + i, evento_id: 25, planilha_item_id: 100, mensagem: `Ponto ${i}`, prioridade, status: 'aberto', edicoes: [], criado_em: '2026-11-30T10:00:00-03:00' })) } });
noEvento('sem ponto aberto, ensina a levantar', async ({ secao }) => {
  await secao('Pontos de atenção').getByText('Nenhum ponto aberto. Levante pelo ☠').waitFor();
}, { vazias: ['pontos_atencao'] });

noEvento('passar o mouse na barra mostra o valor', async ({ pagina, secao }) => {
  const barra = secao('Por responsável').getByRole('img', { name: /^Júlia Rocha/ });
  await barra.locator('.seg').first().hover();
  await pagina.locator('.tip-graf').getByText(/^Júlia Rocha · (Fechado|Orçado): R\$/).waitFor();
  await secao('Equipe').hover();
  assert.equal(await pagina.locator('.tip-graf').isVisible(), false);
});
noEvento('ver em tabela', async ({ secao }) => {
  await secao('Por responsável').getByText('Ver em tabela').click();
  assert.match(await secao('Por responsável').getByRole('row').filter({ hasText: 'Sem responsável' }).innerText(), /^Sem responsável\s+2\s+R\$\s0,00\s+R\$\s0,00\s+R\$\s950,00\s+R\$\s950,00$/);
});

noEvento('fornecedores sem cadastro aparecem juntos', async ({ secao }) => {
  assert.equal((await secao('Fornecedores sem cadastro (1)').locator('li').innerText()).trim(), 'Resgate Já · Ambulância, UTI');
}, { mais: { v_planilha: ['Ambulância', 'UTI'].map((item_nome, i) => ({ id: 950 + i, evento_id: 25, item_nome, categoria_nome: 'Estrutura geral', categoria_ordem: 1, situacao: 'estimado', valor_total: 1, fornecedor_nome: i ? 'resgate já ' : 'Resgate Já', fornecedor_sem_cadastro: true })) } });

noEvento('agenda: montagem, show e prazo de documento nos próximos 3 dias', async ({ secao }) => {
  const agenda = await secao('Próximos 3 dias').innerText();
  assert.match(agenda, /Montagem: Tenda VIP · manhã, tarde/);
  assert.match(agenda, /Show: Banda Modelo · 22:30/);
}, { mais: {
  v_cronograma: ['tarde', 'manha'].map((periodo) => ({ evento_id: 25, titulo: 'Tenda VIP', data: '2026-12-02', periodo, fase: 'montagem' })),
  v_cronograma_marcos: [{ evento_id: 25, tipo: 'show', titulo: 'Banda Modelo', dia_relativo: -10, horario: '2026-12-03T22:30:00-03:00' }] } });

noEvento('produtor vê só os próprios valores e não mexe no evento', async ({ pagina, secao, status }) => {
  await pagina.getByText('Fechado por você').waitFor();
  assert.equal(await secao('Os seus itens').locator('.resp-linha').count(), 1);
  assert.equal(await status.isDisabled(), true);
  for (const t of ['Valor estimado', 'Orçamento por categoria', '✎ Editar evento']) assert.equal(await pagina.getByText(t, { exact: true }).filter({ visible: true }).count(), 0, t);
  for (const t of ['Excluir', '+ Adicionar']) assert.equal(await pagina.getByRole('button', { name: t, exact: true }).count(), 0, t);
}, { tipo: 'produtor' });

noEvento('evento que não existe avisa', async ({ pagina }) => { await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor(); }, { id: 999 });
noEvento('erro ao carregar avisa', async ({ pagina }) => { await pagina.getByText('Não foi possível carregar o evento. Recarregue a página em instantes.').waitFor(); }, { quebrar: 'v_planilha' });
