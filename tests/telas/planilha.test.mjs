// Uso da Planilha de trabalho (UC21): o que a pessoa faz na tela e o que é gravado.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

/** Abre a Planilha, roda o passo e confere que nada quebrou. */
const naPlanilha = (nome, opcoes, passo) => test(nome, async () => {
  const tela = await app.abrir('planilha.html?id=25', opcoes);
  const linha = (item) => tela.pagina.locator('table.planilha tr[data-id]', { has: tela.pagina.getByText(item, { exact: true }) }).first();
  const gravou = async () => (await tela.gravacoes()).filter((g) => g.tab === 'planilha_itens').map(({ escrita, payload }) => ({ escrita, payload }));
  try {
    await passo({ ...tela, linha, gravou });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

naPlanilha('mudar a quantidade grava só a quantidade', {}, async ({ linha, gravou, pagina }) => {
  const campo = linha('Ambulância').locator('[data-campo="quantidade"]');
  await campo.fill('1.234,5');
  await campo.press('Enter');
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita));
  assert.deepEqual((await gravou())[0], { escrita: 'update', payload: { quantidade: 1234.5 } });
});

naPlanilha('texto no lugar de número avisa e não grava', {}, async ({ linha, gravou, pagina }) => {
  const campo = linha('Ambulância').locator('[data-campo="quantidade"]');
  await campo.fill('abc');
  await campo.press('Enter');
  await pagina.getByText('Use só números').waitFor();
  assert.deepEqual(await gravou(), []);
});

naPlanilha('buscar mostra só os itens com o nome, sem ligar para acento', {}, async ({ pagina }) => {
  await pagina.locator('#busca-pl').fill('ambulancia');
  const nomes = await pagina.locator('table.planilha tr[data-id]').count();
  assert.equal(nomes, await pagina.locator('table.planilha tr[data-id]', { hasText: 'Ambulância' }).count());
  assert.ok(nomes > 0);
});

naPlanilha('selecionar uma linha mostra a soma dela', {}, async ({ linha, pagina }) => {
  const total = (await linha('Gerador').locator('[data-total] b').innerText()).trim();
  await linha('Gerador').locator('[data-sel]').check();
  const soma = await pagina.locator('#soma-sel').innerText();
  assert.match(soma, /1 selecionado/);
  assert.ok(soma.includes(total), `${soma} deveria ter ${total}`);
});

naPlanilha('recolher a categoria esconde os itens dela', {}, async ({ linha, pagina }) => {
  await pagina.locator('tr.cat').filter({ hasText: 'Estrutura geral' }).locator('td').first().click({ position: { x: 200, y: 10 } });
  assert.equal(await linha('Ambulância').isVisible(), false);
});

naPlanilha('duplicar cria outra linha do mesmo item, com o descritivo novo', {}, async ({ linha, gravou, pagina }) => {
  await linha('Gerador').locator('[data-duplicar]').click();
  await pagina.locator('#d-nova').fill('2ª parcela');
  await pagina.locator('[data-sim]').click();
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita === 'insert'));
  const nova = (await gravou()).find((g) => g.escrita === 'insert').payload;
  assert.equal(nova.descritivo, '2ª parcela');
  assert.equal(nova.evento_id, 25);
  await pagina.getByText('(2ª parcela) criada').waitFor();
  assert.equal(await pagina.locator('tr.destaque [data-campo="descritivo"]').inputValue(), '2ª parcela');
});

naPlanilha('tirar um item pede confirmação e arquiva, sem apagar', {}, async ({ linha, gravou, pagina }) => {
  pagina.on('dialog', (d) => d.accept());
  await linha('Ambulância').locator('[data-remover]').click();
  await pagina.getByText('saiu da planilha').waitFor();
  assert.deepEqual(await gravou(), [{ escrita: 'update', payload: { arquivado: true } }]);
});

naPlanilha('desistir de tirar o item não grava nada', {}, async ({ linha, gravou, pagina }) => {
  pagina.on('dialog', (d) => d.dismiss());
  await linha('Ambulância').locator('[data-remover]').click();
  assert.ok(await linha('Ambulância').isVisible());
  assert.deepEqual(await gravou(), []);
});

naPlanilha('gestão aprova um item orçado', { tipo: 'gestor' }, async ({ gravou, pagina }) => {
  await pagina.locator('[data-aprovar]').first().click();
  await pagina.waitForFunction(() => window.__falso.consultas.some((c) => c.escrita));
  assert.deepEqual((await gravou())[0], { escrita: 'update', payload: { situacao: 'aprovado' } });
});

naPlanilha('produtor não aprova', { tipo: 'produtor' }, async ({ pagina }) => {
  assert.equal(await pagina.locator('[data-aprovar]').count(), 0);
});

naPlanilha('freelancer não muda quantidade nem duplica', { tipo: 'freelancer' }, async ({ linha }) => {
  assert.equal(await linha('Ambulância').locator('input[data-campo="quantidade"]').count(), 0);
  assert.equal(await linha('Ambulância').locator('[data-duplicar]').isVisible(), false);
});
