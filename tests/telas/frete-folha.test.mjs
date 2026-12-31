// Uso da folha A4 de controle de estoque: preenchida pela lista de frete ou em branco.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const naFolha = (nome, url, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  try {
    await passo({ ...tela, linhas: tela.pagina.locator('.folha tbody tr') });
    if (!opcoes.erro) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

naFolha('traz os itens da lista de frete, na ordem dos grupos', 'frete-folha.html?id=25', async ({ pagina, linhas }) => {
  await pagina.getByText('Festival Horizonte: 7 itens da lista de frete, em 1 folha.').waitFor();
  assert.equal(await linhas.count(), 30);
  assert.match(await linhas.nth(6).innerText(), /7\s+Copos descartáveis \(caixa\)\s+Festival Horizonte\s+15/);
  assert.equal(await pagina.title(), 'Folha de estoque · Festival Horizonte');
  await pagina.evaluate(() => { window.print = () => { window.imprimiu = true; }; });
  await pagina.getByRole('button', { name: 'Imprimir' }).click();
  assert.equal(await pagina.evaluate(() => window.imprimiu), true);
});

naFolha('mais de 30 itens continuam em outra folha', 'frete-folha.html?id=25', async ({ pagina, linhas }) => {
  await pagina.getByText('Festival Horizonte: 32 itens da lista de frete, em 2 folhas.').waitFor();
  assert.equal(await linhas.count(), 60);
  await pagina.getByText('Folha 2 de 2').waitFor();
}, { mais: { v_frete_itens: Array.from({ length: 25 }, (_, i) => ({ id: 800 + i, evento_id: 25, grupo_id: 2, ordem: 100 + i, item_nome: `Item ${i}`, quantidade: 1 })) } });

naFolha('sem evento, sai em branco', 'frete-folha.html', async ({ pagina, linhas }) => {
  await pagina.getByText('Folha em branco (30 linhas).').waitFor();
  assert.equal(await linhas.count(), 30);
});

naFolha('evento que não existe', 'frete-folha.html?id=999', async ({ pagina }) => {
  await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor();
}, { erro: true });
