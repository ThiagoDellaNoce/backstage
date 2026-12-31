// Uso de Novos usuários (UC17): aceitar, recusar, trocar papel, revogar e devolver acesso.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const LIA = '20000000-0000-4000-8000-000000000007', RAFAEL = '20000000-0000-4000-8000-000000000002';
const IVO = '20000000-0000-4000-8000-000000000008', NARA = '20000000-0000-4000-8000-000000000009';
const MAIS = {
  usuarios: [{ id: IVO, empresa_id: 1, nome: 'Ivo Prado', email: 'ivo.exemplo@exp.rec.br', papel: 'arquiteto', ativo: false, criado_em: '2026-10-14T10:00:00-03:00' }],
  usuario_acessos: [{ usuario_id: IVO, ultimo_acesso: '2026-10-20T09:00:00-03:00', acessos: 2 }],
  acesso_pedidos: [{ id: NARA, email: 'nara.exemplo@exp.rec.br', nome: 'Nara Dias', status: 'recusado', pedido_em: '2026-11-01T09:00:00-03:00', ultimo_login: '2026-11-20T09:00:00-03:00', tentativas: 3, decidido_por: '10ac05ac-7334-4798-9199-c2c192841b56', decidido_em: '2026-11-02T09:00:00-03:00' }],
};

const emUsuarios = (nome, passo) => test(nome, async () => {
  const tela = await app.abrir('novos-usuarios.html', { mais: MAIS });
  const { pagina } = tela;
  const caixa = (titulo) => pagina.locator('section.box', { has: pagina.getByRole('heading', { name: titulo }) });
  const linha = (id) => pagina.locator(`tr[data-id="${id}"]`);
  const responder = (sim) => new Promise((ok) => pagina.once('dialog', (d) => { ok(d.message()); return sim ? d.accept() : d.dismiss(); }));
  const pedidos = async () => (await tela.gravacoes()).filter((g) => /_acesso$/.test(g.rpc) && g.rpc !== 'fn_registrar_acesso').map((g) => [g.rpc, g.args]);
  try {
    await passo({ ...tela, caixa, linha, responder, pedidos });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

emUsuarios('cada pessoa cai na sua lista', async ({ caixa }) => {
  await caixa('Esperando liberação (1)').getByText('lia.exemplo@exp.rec.br').waitFor();
  await caixa('Usuários com acesso (6)').getByText('(você)').waitFor();
  await caixa('Acesso revogado (1)').getByText('Ivo Prado').waitFor();
  await caixa('Acesso revogado (1)').getByText('20/10/2026').waitFor();
  await caixa('Recusados (1)').getByText('tentou de novo em 20/11/26, 09:00').waitFor();
});

emUsuarios('aceitar exige o papel', async ({ pagina, linha, pedidos }) => {
  await linha(LIA).getByRole('button', { name: 'Aceitar' }).click();
  await pagina.getByText('Escolha o papel antes de aceitar.').waitFor();
  assert.deepEqual(await pedidos(), []);
});

emUsuarios('aceitar com nome corrigido e papel libera a pessoa e zera o selo do menu', async ({ pagina, linha, caixa, pedidos }) => {
  const selo = pagina.locator('.side a[href="novos-usuarios.html"] .conta');
  assert.equal(await selo.innerText(), '1');
  await linha(LIA).getByLabel('Nome').fill('  Lia S. Prado ');
  await linha(LIA).getByLabel('Papel').selectOption('arquiteto');
  await linha(LIA).getByRole('button', { name: 'Aceitar' }).click();
  await pagina.getByText('Lia S. Prado: acesso liberado como Arquiteto.').waitFor();
  assert.deepEqual(await pedidos(), [['fn_aceitar_acesso', { p_usuario: LIA, p_papel: 'arquiteto', p_nome: 'Lia S. Prado' }]]);
  await caixa('Usuários com acesso (7)').getByText('Lia S. Prado').waitFor();
  await pagina.getByText('Nenhum pedido esperando.').waitFor();
  assert.equal(await selo.count(), 0);
});

emUsuarios('recusar pede confirmação', async ({ pagina, linha, responder, pedidos, caixa }) => {
  let pergunta = responder(false);
  await linha(LIA).getByRole('button', { name: 'Recusar' }).click();
  assert.equal(await pergunta, 'Recusar o acesso de Lia Souza?');
  assert.deepEqual(await pedidos(), []);
  pergunta = responder(true);
  await linha(LIA).getByRole('button', { name: 'Recusar' }).click();
  await pergunta;
  await pagina.getByText('Lia Souza: acesso recusado.').waitFor();
  assert.deepEqual(await pedidos(), [['fn_recusar_acesso', { p_usuario: LIA }]]);
  await caixa('Recusados (2)').getByText('Lia Souza').waitFor();
});

emUsuarios('trocar o papel grava na hora', async ({ pagina, linha, pedidos }) => {
  await linha(RAFAEL).getByLabel('Papel').selectOption('gestor');
  await pagina.getByText('Rafael Lima: papel trocado para Gestor.').waitFor();
  assert.deepEqual(await pedidos(), [['fn_aceitar_acesso', { p_usuario: RAFAEL, p_papel: 'gestor', p_nome: null }]]);
  assert.equal(await linha(RAFAEL).getByLabel('Papel').inputValue(), 'gestor');
});

emUsuarios('revogar e devolver o acesso', async ({ pagina, linha, responder, pedidos, caixa }) => {
  const pergunta = responder(true);
  await linha(RAFAEL).getByRole('button', { name: 'Revogar acesso' }).click();
  assert.match(await pergunta, /^Revogar o acesso de Rafael Lima\?/);
  await pagina.getByText('Rafael Lima: acesso revogado.').waitFor();
  await caixa('Acesso revogado (2)').getByText('Rafael Lima').waitFor();
  await linha(IVO).getByRole('button', { name: 'Devolver acesso' }).click();
  await pagina.getByText('Ivo Prado: acesso liberado como Arquiteto.').waitFor();
  assert.deepEqual(await pedidos(), [['fn_revogar_acesso', { p_usuario: RAFAEL }], ['fn_aceitar_acesso', { p_usuario: IVO, p_papel: 'arquiteto', p_nome: null }]]);
});

emUsuarios('recusado pode ser aceito depois', async ({ pagina, linha }) => {
  await linha(NARA).getByLabel('Papel').selectOption('freelance');
  await linha(NARA).getByRole('button', { name: 'Aceitar' }).click();
  await pagina.getByText('Nara Dias: acesso liberado como Freelancer.').waitFor();
});

test('sem a tabela de acessos a tela abre; sem a de pedidos, avisa', async () => {
  for (const [tabela, texto] of [['usuario_acessos', 'Usuários com acesso'], ['acesso_pedidos', 'Não foi possível carregar os usuários.']]) {
    const tela = await app.abrir('novos-usuarios.html', { quebrar: tabela });
    try { await tela.pagina.getByText(texto).first().waitFor(); } finally { await tela.fechar(); }
  }
});
