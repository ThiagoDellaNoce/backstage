// Escolher tema (UC05): vale na hora, fica guardado no navegador e aparece nas outras telas.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());
const temaDa = (pagina) => pagina.evaluate(() => document.documentElement.dataset.tema);

for (const [onde, url, tipo] of [['no login', 'index.html', null], ['no menu', 'painel.html', 'produtor']]) {
  test(`escolher o tema ${onde} vale na hora e continua ao abrir a tela de novo`, async () => {
    const { pagina, erros, fechar } = await app.abrir(url, { tipo });
    try {
      assert.equal(await temaDa(pagina), 'roxo');
      const botao = pagina.getByTitle('Escolher o tema');
      await botao.click();
      assert.equal(await pagina.getByRole('menuitemradio').count(), 7);
      await pagina.getByRole('menuitemradio', { name: /Palmeiras/ }).click();
      assert.equal(await temaDa(pagina), 'verde');
      assert.match(await botao.innerText(), /Palmeiras/);
      await pagina.reload();
      assert.equal(await temaDa(pagina), 'verde');
      assert.deepEqual(erros, []);
    } finally { await fechar(); }
  });
}

test('teclado: seta escolhe, Esc fecha sem mudar', async () => {
  const { pagina, fechar } = await app.abrir('index.html', { tipo: null });
  try {
    const botao = pagina.getByTitle('Escolher o tema'), menu = pagina.getByRole('menu', { name: 'Tema' });
    await botao.click();
    await pagina.keyboard.press('Escape');
    assert.equal(await menu.isVisible(), false);
    const antes = await temaDa(pagina);
    await botao.click();
    await pagina.keyboard.press('ArrowDown');
    await pagina.keyboard.press('Enter');
    assert.notEqual(await temaDa(pagina), antes);
    assert.equal(await menu.isVisible(), false);
  } finally { await fechar(); }
});
