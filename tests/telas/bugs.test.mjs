// Uso da tela Bugs (UC44): filtrar, ver detalhes, resolver, ignorar e reabrir.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const nosBugs = (nome, passo) => test(nome, async () => {
  const tela = await app.abrir('bugs.html');
  const { pagina } = tela;
  const cartoes = () => pagina.locator('.bug .bug-msg').allInnerTexts();
  const situacao = (n) => pagina.locator('.bug-chips').getByRole('button', { name: n }).click();
  /** Responde à pergunta do navegador; devolve o texto dela. */
  const responder = (nota) => new Promise((ok) => pagina.once('dialog', (d) => { ok(d.message()); return nota === null ? d.dismiss() : d.accept(nota); }));
  const pedidos = async () => (await tela.gravacoes()).filter((g) => g.rpc === 'fn_bug_status').map((g) => g.args);
  try {
    await passo({ ...tela, cartoes, situacao, responder, pedidos });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

nosBugs('abre só com os abertos; os botões trocam a situação', async ({ cartoes, situacao }) => {
  assert.deepEqual(await cartoes(), ['Erro de exemplo na planilha']);
  await situacao(/Resolvidos/);
  assert.deepEqual(await cartoes(), ['Tempo esgotado ao somar <itens>']);
  await situacao(/Todos/);
  assert.equal((await cartoes()).length, 3);
});

nosBugs('busca e origem filtram juntas, sem perder o cursor', async ({ pagina, cartoes, situacao }) => {
  await situacao(/Todos/);
  const busca = pagina.getByLabel('Buscar');
  await busca.pressSequentially('FUNC');
  assert.deepEqual(await cartoes(), []);
  await busca.fill('funç');
  assert.deepEqual(await cartoes(), ['Função demorou']);
  assert.equal(await busca.inputValue(), 'funç');
  assert.ok(await busca.evaluate((e) => e === document.activeElement));
  await busca.fill('');
  await pagina.getByLabel('Origem').selectOption('banco');
  assert.deepEqual(await cartoes(), ['Tempo esgotado ao somar <itens>']);
  await busca.fill('nada disso');
  await pagina.getByText('Nada com esses filtros.').waitFor();
});

nosBugs('resolver grava a nota, avisa, tira da lista e do contador do menu', async ({ pagina, cartoes, responder, pedidos }) => {
  const menu = pagina.locator('.side a[href="bugs.html"] .conta');
  assert.equal(await menu.innerText(), '1');
  const pergunta = responder('Corrigido');
  await pagina.getByRole('button', { name: 'Resolvido', exact: true }).click();
  assert.equal(await pergunta, 'O que foi feito? (opcional)');
  await pagina.getByText('Bug marcado como resolvido.').waitFor();
  await pagina.getByText('Nenhum bug aberto. 🎉').waitFor();
  assert.deepEqual(await pedidos(), [{ p_id: 1, p_status: 'resolvido', p_nota: 'Corrigido' }]);
  assert.deepEqual(await cartoes(), []);
  assert.equal(await menu.count(), 0);
});

nosBugs('cancelar a pergunta não grava nada', async ({ pagina, cartoes, responder, pedidos }) => {
  const pergunta = responder(null);
  await pagina.getByRole('button', { name: 'Ignorar', exact: true }).click();
  await pergunta;
  assert.deepEqual(await pedidos(), []);
  assert.equal((await cartoes()).length, 1);
});

nosBugs('reabrir sem nota volta para os abertos e soma no menu', async ({ pagina, situacao, responder, pedidos }) => {
  await situacao(/Ignorados/);
  const pergunta = responder('');
  await pagina.getByRole('button', { name: 'Reabrir' }).click();
  await pergunta;
  await pagina.getByText('Bug reaberto.').waitFor();
  assert.deepEqual(await pedidos(), [{ p_id: 3, p_status: 'aberto', p_nota: null }]);
  assert.equal(await pagina.locator('.side a[href="bugs.html"] .conta').innerText(), '2');
  await situacao(/Abertos/);
  await pagina.getByText('Reaberto por Della em 01/12/2026').waitFor();
});

nosBugs('detalhes técnicos continuam abertos ao trocar o filtro', async ({ pagina, situacao }) => {
  await situacao(/Resolvidos/);
  await pagina.getByText('Detalhes técnicos').click();
  await pagina.getByText('"codigo": "57014"').waitFor();
  await pagina.getByText('navegador: Chrome').waitFor();
  assert.equal(await pagina.getByText('vazio').count(), 0);
  await situacao(/Todos/);
  assert.equal(await pagina.locator('.bug[data-id="2"] details').evaluate((d) => d.open), true);
  assert.equal(await pagina.locator('.bug[data-id="1"] details').evaluate((d) => d.open), false);
});

test('erro ao carregar mostra o aviso', async () => {
  const tela = await app.abrir('bugs.html', { quebrar: 'bugs' });
  try { await tela.pagina.getByText('Não foi possível carregar os bugs.').waitFor(); } finally { await tela.fechar(); }
});
