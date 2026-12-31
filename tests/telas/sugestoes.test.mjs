// Uso de Sugestões dos agentes (UC43): filtrar, aprovar e recusar.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const sug = (id, evento_id, acao, dados, extra = {}) => ({ id, empresa_id: 1, evento_id, agente: 'briefing', chave: `x:${id}`, acao, titulo: `Sugestão <${id}>`, motivo: null, dados, status: 'pendente', criado_em: '2026-12-01T08:00:00-03:00', ...extra });
const MAIS = { agente_sugestoes: [
  sug(2, 24, 'item_criar', {}),
  sug(3, 25, 'item_criar', {}, { status: 'aprovada', decidido_por: '20000000-0000-4000-8000-000000000004', decidido_em: '2026-11-30T09:00:00-03:00' }),
] };
const nasSugestoes = (nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir('sugestoes.html', { mais: MAIS, ...opcoes });
  const { pagina } = tela;
  const cartao = (id) => pagina.locator(`.sug-card[data-id="${id}"]`);
  const decisoes = async () => (await tela.gravacoes()).filter((g) => g.rpc === 'fn_sugestao_decidir').map((g) => g.args);
  const selo = pagina.locator('.side a[href="sugestoes.html"] .conta');
  try { await passo({ ...tela, cartao, decisoes, selo }); } finally { await tela.fechar(); }
});

nasSugestoes('pendentes agrupadas por evento, do mais próximo ao mais distante', async ({ pagina, erros }) => {
  assert.deepEqual(await pagina.locator('.sug-grupo h2 a:first-child').allInnerTexts(), ['Corrida das Luzes', 'Festival Horizonte']);
  assert.equal(await pagina.getByText('Sugestão <2>').count(), 1);
  assert.deepEqual(erros, []);
});

nasSugestoes('aprovar grava, avisa com o link e baixa o número do menu', async ({ pagina, cartao, decisoes, selo, erros }) => {
  assert.equal(await selo.innerText(), '2');
  await cartao(1).getByRole('button', { name: 'Aprovar' }).click();
  await pagina.getByRole('status').getByText('Aprovada em Festival Horizonte.').waitFor();
  assert.equal(await pagina.getByRole('link', { name: 'Abrir Pontos de atenção →' }).getAttribute('href'), 'pontos.html?id=25');
  assert.deepEqual(await decisoes(), [{ p_id: 1, p_aprovar: true }]);
  assert.equal(await selo.innerText(), '1');
  assert.equal(await cartao(1).count(), 0);
  await pagina.getByRole('button', { name: 'Aprovadas (2)' }).click();
  await cartao(1).getByText('por Della · 01/12, 10:00').waitFor();
  await cartao(3).getByText('por Bruno Alves · 30/11, 09:00').waitFor();
  assert.equal(await cartao(3).getByRole('link', { name: 'abrir Planilha de trabalho →' }).getAttribute('href'), 'planilha.html?id=25');
  assert.equal(await pagina.getByRole('status').count(), 0);
  assert.deepEqual(erros, []);
});

nasSugestoes('recusar as duas esvazia a lista e tira o número do menu', async ({ pagina, cartao, decisoes, selo }) => {
  for (const id of [1, 2]) {
    await cartao(id).getByRole('button', { name: 'Recusar' }).click();
    await cartao(id).waitFor({ state: 'detached' });
  }
  await pagina.getByText('Recusada. O agente não vai sugerir isso de novo.').waitFor();
  await pagina.getByText('Nenhuma sugestão esperando aprovação. 🎉').waitFor();
  assert.deepEqual((await decisoes()).map((d) => d.p_aprovar), [false, false]);
  assert.equal(await selo.count(), 0);
});

nasSugestoes('erro ao decidir avisa e deixa tentar de novo', async ({ pagina, cartao, selo }) => {
  await cartao(1).getByRole('button', { name: 'Aprovar' }).click();
  await pagina.getByText('falha de teste').waitFor();
  assert.equal(await cartao(1).getByRole('button', { name: 'Aprovar' }).isEnabled(), true);
  assert.equal(await selo.innerText(), '2');
}, { quebrar: 'fn_sugestao_decidir' });

nasSugestoes('sem a tabela, avisa que os agentes não estão ligados', async ({ pagina }) => {
  await pagina.getByText('Os agentes ainda não foram ligados neste banco').waitFor();
}, { quebrar: 'agente_sugestoes' });

nasSugestoes('corrigir antes de aprovar, só no que tem quantidade', async ({ pagina, cartao, gravacoes, erros }) => {
  assert.equal(await cartao(1).getByRole('button', { name: 'Corrigir' }).count(), 0);
  await cartao(2).getByRole('button', { name: 'Corrigir' }).click();
  await pagina.getByLabel('Quantidade').fill('48');
  await pagina.getByRole('dialog').getByRole('button', { name: 'Salvar' }).click();
  await cartao(2).getByText('Corrigido: 48 · Entrada').waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.rpc, g.args]), [['fn_sugestao_corrigir', { p_id: 2, p_mudancas: { quantidade: 48 } }]]);
  assert.deepEqual(erros, []);
});
