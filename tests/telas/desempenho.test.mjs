// Uso do Desempenho das tarefas (UC42): filtros, contas na tela e gráfico por evento.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const RAFAEL = '20000000-0000-4000-8000-000000000002', JULIA = '20000000-0000-4000-8000-000000000005';
const tar = (id, extra) => ({ id, tipo: 'manual', titulo_final: `T${id}`, evento_id: 24, status: 'concluida', responsavel_id: JULIA, criado_em: '2026-11-10T10:00:00-03:00', prazo: '2026-11-15', concluida_em: '2026-11-12T10:00:00-03:00', ...extra });
const MAIS = { v_tarefas: [
  tar(201, {}),                                                                                  // no prazo, 2 dias
  tar(202, { concluida_em: '2026-11-20T10:00:00-03:00' }),                                       // com atraso, 10 dias
  tar(203, { status: 'aberta', concluida_em: null, responsavel_id: RAFAEL }),                    // atrasada
  tar(204, { status: 'cancelada', concluida_em: null }),                                         // não conta
  tar(205, { evento_id: null, criado_em: '2026-03-01T10:00:00-03:00', prazo: '2026-03-05', concluida_em: '2026-03-01T12:00:00-03:00' }),   // geral, antiga
] };
const noDesempenho = (nome, passo) => test(nome, async () => {
  const tela = await app.abrir('desempenho.html', { mais: MAIS });
  const { pagina } = tela;
  const kpis = () => pagina.locator('.kpis .kpi b').allInnerTexts();
  const nomes = (grafico) => pagina.locator('section.box', { has: pagina.getByRole('heading', { name: grafico, exact: true }) }).locator('.resp-nome b').allInnerTexts();
  try {
    await passo({ ...tela, kpis, nomes });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noDesempenho('escolher evento e produtor refaz os números', async ({ pagina, kpis, nomes }) => {
  await pagina.getByLabel('Evento', { exact: true }).selectOption({ label: 'Corrida das Luzes' });
  assert.deepEqual(await kpis(), ['3', '2', '33%', '1', '6 dias']);
  assert.deepEqual(await nomes('Por evento'), ['Corrida das Luzes']);
  assert.deepEqual(await nomes('Por produtor no evento'), ['Júlia Rocha', 'Rafael Lima']);
  await pagina.getByLabel('Produtor', { exact: true }).selectOption({ label: 'Rafael Lima' });
  assert.deepEqual(await kpis(), ['1', '0', '0%', '1', 'sem conclusões']);
  await pagina.getByText('1 atrasada', { exact: true }).first().waitFor();
});

noDesempenho('"Sem responsável" é uma escolha do filtro, não o começo', async ({ pagina, kpis }) => {
  const produtor = pagina.getByLabel('Produtor', { exact: true });
  assert.equal(await produtor.evaluate((e) => e.selectedOptions[0].textContent), 'Todos os produtores');
  const total = Number((await kpis())[0]);
  await produtor.selectOption({ label: 'Sem responsável' });
  assert.ok(Number((await kpis())[0]) < total);
});

noDesempenho('período maior traz as antigas; tarefas gerais ficam no fim', async ({ pagina, nomes }) => {
  assert.deepEqual(await nomes('Por evento'), ['Réveillon da Praia', 'Festival Horizonte', 'Corrida das Luzes']);
  await pagina.getByLabel('Período').selectOption('0');
  assert.deepEqual(await nomes('Por evento'), ['Réveillon da Praia', 'Festival Horizonte', 'Corrida das Luzes', 'Tarefas gerais (sem evento)']);
  await pagina.getByLabel('Período').selectOption('30');
  assert.equal((await nomes('Por evento')).length, 3);
});

noDesempenho('clicar ou dar Enter no evento mostra os produtores dele', async ({ pagina, nomes }) => {
  await pagina.getByRole('button', { name: /Corrida das Luzes/ }).click();
  assert.equal(await pagina.getByLabel('Evento do gráfico').inputValue(), '24');
  assert.deepEqual(await nomes('Por produtor no evento'), ['Júlia Rocha', 'Rafael Lima']);
  await pagina.getByRole('button', { name: /Réveillon da Praia/ }).press('Enter');
  assert.equal(await pagina.getByLabel('Evento do gráfico').inputValue(), '26');
  await pagina.getByLabel('Evento do gráfico').selectOption('24');
  assert.deepEqual(await nomes('Por produtor no evento'), ['Júlia Rocha', 'Rafael Lima']);
});

noDesempenho('dica ao passar o mouse na barra', async ({ pagina }) => {
  await pagina.locator('.seg').first().hover();
  assert.match(await pagina.locator('.tip-graf').innerText(), /^Réveillon da Praia · Aberta no prazo: 2$/);
});

test('erro ao carregar mostra o aviso', async () => {
  const tela = await app.abrir('desempenho.html', { quebrar: 'v_tarefas' });
  try { await tela.pagina.getByText('Não foi possível carregar as tarefas.').waitFor(); } finally { await tela.fechar(); }
});

test('no Controle de tarefas, o filtro também separa as sem responsável', async () => {
  const tela = await app.abrir('controle-tarefas.html');
  try {
    const produtor = tela.pagina.getByLabel('Produtor', { exact: true });
    assert.equal(await produtor.evaluate((e) => e.selectedOptions[0].textContent), 'Todos os produtores');
    const lista = tela.pagina.locator('main .tarefa'), total = await lista.count();
    await produtor.selectOption({ label: 'Sem responsável' });
    assert.ok(await lista.count() < total, `${total} tarefas antes e depois do filtro`);
  } finally { await tela.fechar(); }
});
