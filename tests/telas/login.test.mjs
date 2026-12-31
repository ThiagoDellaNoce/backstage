// Uso do Login (UC01): só conta da EXP com cadastro entra; quem não entra sabe por quê.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

/** Abre o Login, roda o passo e confere que só apareceu no console o que `erros` espera. */
const noLogin = (nome, { url = 'index.html', erros = [], ...opcoes }, passo) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  try {
    await passo({ ...tela, botao: pagina.locator('#google'), aviso: pagina.getByRole('alert') });
    assert.deepEqual(tela.erros.map((e) => erros.find((x) => x.test(e)) ? 'esperado' : e), erros.map(() => 'esperado'));
  } finally { await tela.fechar(); }
});
const chamadas = (pagina) => pagina.evaluate(() => window.__falso.consultas.filter((c) => c.auth || c.rpc).map((c) => c.auth || c.rpc));

noLogin('sem sessão mostra só o botão do Google, sem aviso', { tipo: null }, async ({ pagina, botao, aviso }) => {
  assert.equal(await botao.innerText(), 'Entrar com Google');
  assert.equal(await botao.isEnabled(), true);
  assert.equal(await aviso.count(), 0);
  assert.deepEqual(await chamadas(pagina), []);
});

noLogin('o botão abre o login do Google restrito à conta da EXP e volta para esta página', { tipo: null }, async ({ pagina, botao }) => {
  await botao.click();
  await pagina.getByText('Entrando…').waitFor();
  assert.equal(await botao.isDisabled(), true);
  const { args } = await pagina.evaluate(() => window.__falso.consultas.find((c) => c.auth === 'signInWithOAuth'));
  assert.equal(args.provider, 'google');
  assert.equal(args.options.redirectTo, `${app.base}index.html`);
  assert.deepEqual(args.options.queryParams, { hd: 'exp.rec.br', prompt: 'select_account' });
});

noLogin('se o Google não abre, avisa e libera o botão', { tipo: null, quebrar: 'google', erros: [/falha de teste|console/] }, async ({ botao, aviso }) => {
  await botao.click();
  await aviso.getByText('Não foi possível abrir o login do Google. Tente de novo.').waitFor();
  assert.equal(await botao.isEnabled(), true);
  assert.equal(await botao.innerText(), 'Entrar com Google');
});

for (const tipo of ['planejamento', 'gestor', 'produtor', 'freelancer']) {
  test(`quem já entrou (${tipo}) vai direto para o Painel`, async () => {
    const { pagina, fechar } = await app.abrir('index.html', { tipo });
    try { await pagina.waitForURL('**/painel.html'); } finally { await fechar(); }
  });
}

noLogin('conta de fora da EXP não entra nem faz pedido de acesso', { email: 'alguem@gmail.com' }, async ({ pagina, botao, aviso }) => {
  await aviso.getByText('A conta alguem@gmail.com não é da EXP. Entre com uma conta @exp.rec.br.').waitFor();
  assert.match(await aviso.getAttribute('class'), /msg-erro/);
  assert.deepEqual(await chamadas(pagina), ['signOut']);
  assert.equal(await botao.isEnabled(), true);
});

const nova = { tipo: 'semCadastro', email: 'nova@exp.rec.br' };
for (const [pedido, texto, tipo] of [
  ['pendente', 'Pedido de acesso enviado para a conta nova@exp.rec.br. Assim que o planejamento liberar, é só entrar de novo.', 'info'],
  ['recusado', 'O planejamento recusou o acesso da conta nova@exp.rec.br. Se for engano, fale com eles.', 'erro'],
  ['revogado', 'O acesso da conta nova@exp.rec.br foi revogado. Se for engano, fale com o planejamento.', 'erro'],
  ['ativo', 'Seu acesso acabou de ser liberado. Entre de novo.', 'info'],
]) {
  noLogin(`sem cadastro, pedido ${pedido}: explica e encerra a sessão`, { ...nova, pedido }, async ({ pagina, aviso }) => {
    await aviso.getByText(texto).waitFor();
    assert.match(await aviso.getAttribute('class'), new RegExp(`msg-${tipo}`));
    assert.deepEqual(await chamadas(pagina), ['fn_pedir_acesso', 'signOut']);
    assert.deepEqual(await pagina.evaluate(() => window.__falso.consultas.find((c) => c.rpc).args), { p_nome: 'Pessoa Nova' });
  });
}

noLogin('sem cadastro e sem conseguir pedir acesso: manda procurar o planejamento', { ...nova, quebrar: 'fn_pedir_acesso' }, async ({ aviso }) => {
  await aviso.getByText('A conta nova@exp.rec.br ainda não tem acesso ao Backstage. Peça o cadastro ao gestor ou ao planejamento.').waitFor();
});

noLogin('falha ao conferir o cadastro: avisa para tentar de novo', { quebrar: 'usuarios', erros: [/console/] }, async ({ pagina, aviso }) => {
  await aviso.getByText('Não foi possível conferir seu cadastro agora. Tente de novo em instantes.').waitFor();
  assert.deepEqual((await chamadas(pagina)).filter((c) => c !== 'fn_registrar_bug'), ['signOut']);
});

noLogin('volta do Google com erro: mostra o motivo e limpa o endereço', { tipo: null, url: 'index.html?error=access_denied&error_description=Acesso%20negado' }, async ({ pagina, aviso }) => {
  await aviso.getByText('Acesso negado').waitFor();
  assert.equal(pagina.url(), `${app.base}index.html`);
});

noLogin('erro no # do endereço, sem descrição: login cancelado', { tipo: null, url: 'index.html#error=access_denied' }, async ({ aviso }) => {
  await aviso.getByText('O login foi cancelado.').waitFor();
});
