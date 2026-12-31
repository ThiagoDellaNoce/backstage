// Uso da aba Pontos de atenção (UC39 e UC40): levantar, filtrar, comentar, editar, mudar o status e apagar.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const nosPontos = (nome, passo, { url = 'pontos.html?id=25', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const perguntas = [];
  pagina.on('dialog', (d) => { perguntas.push(d.message()); d.accept(); });
  const cartoes = pagina.locator('.pt-card');
  const cartao = (texto) => cartoes.filter({ hasText: texto });
  const abrir = async (texto) => { await cartao(texto).locator('.ponto-msg').click(); return cartao(texto); };
  const gravou = async () => (await tela.gravacoes()).map((g) => ({ [g.escrita]: g.tab, ...g.payload }));
  const kpis = () => pagina.locator('.kpis .kpi b').allInnerTexts();
  const mensagens = () => cartoes.locator('.ponto-msg').allInnerTexts();
  try {
    await passo({ ...tela, cartoes, cartao, abrir, gravou, kpis, mensagens, perguntas });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

nosPontos('filtrar por status, prioridade e busca (também nos comentários)', async ({ pagina, cartoes, mensagens }) => {
  assert.equal(await cartoes.count(), 2);
  await pagina.getByRole('button', { name: 'Todos', exact: true }).click();
  assert.match((await mensagens())[2], /^Banheiros PNE/);
  await pagina.getByRole('button', { name: 'Baixa (0–39)' }).click();
  assert.equal(await cartoes.count(), 1);
  await pagina.getByRole('button', { name: 'Baixa (0–39)' }).click();
  await pagina.getByRole('button', { name: 'Só abertos' }).click();
  await pagina.getByRole('button', { name: /^Aberto \(/ }).click();
  assert.match((await mensagens()).join(), /^Acesso de carga/);
  await pagina.getByRole('button', { name: /^Aberto \(/ }).click();
  await pagina.getByLabel('Buscar').pressSequentially('pedi o orçamento');
  assert.match((await mensagens()).join(), /^Gerador sem/);
  await pagina.getByLabel('Buscar').fill('xyz');
  await pagina.getByText('Nenhum ponto com esses filtros.').waitFor();
});

nosPontos('vindo de um item, mostra todos os pontos dele até limpar o filtro', async ({ pagina, cartoes }) => {
  assert.equal(await cartoes.count(), 1);
  await pagina.getByTitle('Tirar o filtro do item').click();
  assert.equal(await cartoes.count(), 3);
  assert.match(pagina.url(), /pontos\.html\?id=25$/);
}, { url: 'pontos.html?id=25&item=92' });

nosPontos('levantar um ponto exige mensagem, grava e já abre', async ({ pagina, cartao, gravou, kpis }) => {
  await pagina.getByRole('button', { name: '+ Ponto de atenção' }).click();
  await pagina.getByRole('button', { name: 'Levantar ponto' }).click();
  await pagina.getByText('Escreva a mensagem.').waitFor();
  await pagina.getByLabel('Mensagem').fill('Portão 2 <fechado>');
  await pagina.getByLabel(/^Prioridade/).fill('90');
  await pagina.getByRole('button', { name: 'Levantar ponto' }).click();
  await pagina.getByRole('status').getByText('Ponto de atenção levantado.').waitFor();
  await cartao('Portão 2 <fechado>').getByText('Nenhum comentário ainda.').waitFor();
  assert.deepEqual(await gravou(), [{ insert: 'pontos_atencao', evento_id: 25, mensagem: 'Portão 2 <fechado>', prioridade: 90 }]);
  assert.deepEqual((await kpis()).slice(0, 2), ['3', '2']);
});

nosPontos('comentar e apagar o comentário', async ({ abrir, gravou, perguntas, pagina }) => {
  const c = await abrir('Gerador sem');
  await c.getByRole('button', { name: 'Comentar' }).click();   // vazio não grava
  await c.getByLabel('Comentário', { exact: true }).fill('Chega amanhã');
  await c.getByRole('button', { name: 'Comentar' }).click();
  await c.getByText('💬 2').waitFor();
  assert.equal(await c.getByLabel('Comentário', { exact: true }).inputValue(), '');
  assert.ok(await c.getByLabel('Comentário', { exact: true }).evaluate((e) => e === document.activeElement));
  await c.locator('.coment').filter({ hasText: 'Chega amanhã' }).getByRole('button').click();
  await c.getByText('💬 1').waitFor();
  assert.deepEqual(perguntas, ['Apagar este comentário?']);
  assert.deepEqual((await gravou()).map((g) => Object.keys(g)[0]), ['insert', 'delete']);
  assert.equal(await pagina.locator('.coment').count(), 1);
});

nosPontos('editar a mensagem, mudar o status e apagar', async ({ abrir, cartao, cartoes, gravou, perguntas, pagina, kpis }) => {
  const c = await abrir('Acesso de carga');
  await c.getByRole('button', { name: /Editar mensagem/ }).click();
  await pagina.getByLabel('Mensagem').fill('Acesso liberado às 15h');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Ponto de atenção atualizado.').waitFor();
  await cartao('Acesso liberado').getByLabel('Status').selectOption('descartado');
  await pagina.getByText('Status: Descartado.').waitFor();
  assert.equal(await cartoes.count(), 1);   // descartado sai dos abertos
  assert.equal((await kpis())[0], '1');
  await abrir('Gerador sem');
  await cartao('Gerador sem').getByRole('button', { name: 'Apagar', exact: true }).click();
  await pagina.getByText('Ponto de atenção apagado.').waitFor();
  assert.deepEqual(perguntas, ['Apagar este ponto de atenção e os comentários dele? Não dá para desfazer.']);
  assert.deepEqual(await gravou(), [
    { update: 'pontos_atencao', mensagem: 'Acesso liberado às 15h', prioridade: 50 },
    { update: 'pontos_atencao', status: 'descartado' },
    { delete: 'pontos_atencao' },
  ]);
});

nosPontos('produtor edita só o dele e não muda status', async ({ abrir }) => {
  const dele = await abrir('Acesso de carga'), outro = await abrir('Gerador sem');
  assert.equal(await dele.getByRole('button', { name: /Editar mensagem/ }).count(), 1);
  assert.equal(await outro.getByRole('button', { name: /Editar mensagem/ }).count(), 0);
  assert.equal(await dele.getByLabel('Status').count(), 0);
  assert.equal(await dele.getByRole('button', { name: 'Apagar', exact: true }).count(), 0);
}, { tipo: 'produtor' });

nosPontos('mensagem editada mostra o texto anterior; teclado abre o ponto', async ({ cartao }) => {
  await cartao('Texto novo').locator('.ponto-cab').press('Enter');
  await cartao('Texto novo').getByText('(editada)').waitFor();
  await cartao('Texto novo').getByText('Ver texto anterior (1 edição)').click();
  await cartao('Texto novo').getByText('“Texto velho”').waitFor();
}, { mais: { pontos_atencao: [{ id: 9, evento_id: 25, planilha_item_id: null, mensagem: 'Texto novo', prioridade: 60, status: 'aberto', criado_por: null, criado_em: '2026-11-30T10:00:00-03:00',
  edicoes: [{ em: '2026-11-30T12:00:00-03:00', por: '20000000-0000-4000-8000-000000000002', texto: 'Texto velho' }] }] } });

nosPontos('sem a tabela, diz qual migration falta', async ({ pagina }) => { await pagina.getByText('Não foi possível carregar os pontos de atenção.').waitFor(); }, { quebrar: 'pontos_atencao' });
