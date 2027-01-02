// Uso dos relatórios: o do evento (UC46) e o que compara eventos (UC47).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const em = (url, nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  await pagina.evaluate(() => { navigator.clipboard.writeText = async (t) => { window.__copiado = t; }; window.print = () => { window.__imprimiu = true; }; });
  const kpis = async () => (await pagina.locator('.kpis .kpi b').allInnerTexts()).map((t) => t.replace(/\u00a0/g, ' '));
  const caixa = (titulo) => pagina.locator('section.box', { has: pagina.getByRole('heading', { name: titulo }) });
  try {
    await passo({ ...tela, kpis, caixa });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

em('relatorio.html?id=25', 'evento: Fechado e Estimado mudam as contas', async ({ pagina, kpis, caixa }) => {
  const total = (await kpis())[0];
  assert.equal((await kpis())[3], 'R$ 12,64');
  await pagina.getByRole('button', { name: 'Estimado' }).click();
  assert.equal(await pagina.getByRole('button', { name: 'Estimado' }).getAttribute('aria-pressed'), 'true');
  await pagina.getByText('Conta tudo, menos os cancelados').waitFor();
  assert.deepEqual([(await kpis())[0], (await kpis())[3]], [total, 'R$ 28,13']);
  await caixa('Medidas físicas (das memórias de cálculo, estimado)').waitFor();
  await pagina.getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await pagina.evaluate(() => window.__imprimiu), true);
});

em('relatorio.html?id=999', 'evento que não existe', async ({ pagina }) => { await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor(); });
em('relatorio.html?id=25', 'evento: erro ao carregar', async ({ pagina }) => { await pagina.getByText('Não foi possível carregar o relatório.').waitFor(); }, { quebrar: 'v_planilha' });

em('relatorios.html', 'escolher eventos refaz os números', async ({ pagina, kpis }) => {
  assert.deepEqual((await kpis()).slice(0, 2), ['3', '16.000']);
  await pagina.getByRole('checkbox', { name: /Corrida das Luzes/ }).uncheck();
  await pagina.getByText('· 2 de 3 no relatório').waitFor();
  assert.deepEqual((await kpis()).slice(0, 2), ['2', '11.000']);
  await pagina.getByRole('button', { name: 'Desmarcar todos' }).click();
  await pagina.getByText('Escolha pelo menos um evento.').waitFor();
  await pagina.getByRole('button', { name: 'Marcar todos', exact: true }).click();
  assert.equal((await kpis())[0], '3');
});

em('relatorios.html', 'ano, período e valor considerado', async ({ pagina, kpis, caixa }) => {
  await pagina.getByLabel('Período').selectOption('semestre');
  assert.deepEqual((await caixa('Pacotes por item').locator('th').allInnerTexts()).slice(1, 3), ['1º sem. 26', '2º sem. 26']);
  await pagina.getByRole('button', { name: 'Estimado' }).click();
  await pagina.getByText('Total estimado').waitFor();
  await pagina.getByRole('button', { name: '2027', exact: true }).click();
  assert.equal((await kpis())[0], '1');
  await pagina.getByText('Feira Sabores do Sul').first().waitFor();
});

em('relatorios.html', 'filtrar pacotes não perde o cursor; copiar leva números de verdade', async ({ pagina, caixa }) => {
  const busca = pagina.getByLabel('Filtrar itens');
  await busca.pressSequentially('hotel');
  assert.deepEqual(await caixa('Pacotes por item').locator('tbody tr:not(.rel-cat) td:first-child b').allInnerTexts(), ['Hotel']);
  assert.ok(await busca.evaluate((e) => e === document.activeElement));
  await caixa('Pacotes por item').getByRole('button', { name: 'Copiar p/ Excel' }).click();
  await pagina.getByText('Tabela copiada.').waitFor();
  const linhas = (await pagina.evaluate(() => window.__copiado)).split('\n').map((l) => l.split('\t'));
  assert.equal(linhas.length, 3);
  assert.equal(linhas[2][0], 'Hotel UND');
  assert.deepEqual(linhas[2].slice(7, 9), ['2', '2']);
});

em('relatorios.html?ev=27', 'vindo de um evento, abre no ano dele com destaque', async ({ pagina }) => {
  assert.equal(await pagina.getByRole('button', { name: '2027', exact: true }).getAttribute('aria-pressed'), 'true');
  assert.match(await pagina.locator('.destaque').innerText(), /Feira Sabores do Sul/);
});
em('relatorios.html', 'os anos são botões; ano sem evento avisa', async ({ pagina }) => {
  const anos = pagina.getByRole('group', { name: 'Ano' }).getByRole('button');
  assert.deepEqual(await anos.allInnerTexts(), ['2025', '2026', '2027']);
  assert.deepEqual(await anos.evaluateAll((l) => l.map((b) => b.getAttribute('aria-pressed'))), ['false', 'true', 'false']);
  await anos.first().click();
  await pagina.getByText('Nenhum evento em 2025. Escolha outro ano acima.').waitFor();
  assert.equal(await pagina.getByText('Escolha pelo menos um evento.').count(), 0);
});
em('relatorios.html', 'erro ao buscar os dados dos eventos', async ({ pagina }) => { await pagina.getByText('Não foi possível carregar os dados. falha de teste').waitFor(); }, { quebrar: 'v_planilha' });
