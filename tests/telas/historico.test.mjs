// Uso do Histórico (UC19): filtros, detalhes, agrupamento, gráficos e período.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const DELLA = '10ac05ac-7334-4798-9199-c2c192841b56', RAFAEL = '20000000-0000-4000-8000-000000000002';
const reg = (id, tabela, acao, antes, depois, extra = {}) => ({ id, tabela, registro_id: String(id), acao, antes, depois, usuario_id: DELLA, evento_id: 25, empresa_id: 1, em: '2026-11-30T10:00:00-03:00', ...extra });
const NOVO = { registro_id: '90', evento_id: 90, em: '2026-11-29T08:00:00-03:00' };
const MAIS = { historico: [
  reg(2, 'cronograma_marcacoes', 'INSERT', null, { dia_relativo: -2, periodo: 'manha', fase: 'M' }, { usuario_id: RAFAEL }),
  reg(3, 'planilha_itens', 'UPDATE', { situacao: 'estimado', valor_unitario: 10, atualizado_em: 'a' }, { situacao: 'aprovado', valor_unitario: 12, atualizado_em: 'b' }),
  reg(4, 'eventos', 'DELETE', { nome: 'Festa Antiga' }, null, NOVO),
  reg(5, 'setores', 'DELETE', { nome: 'Palco' }, null, NOVO),
  reg(6, 'setores', 'DELETE', { nome: 'VIP' }, null, NOVO),
  reg(7, 'fornecedores', 'INSERT', null, { nome: 'Luz <Boa>' }, { usuario_id: null, evento_id: null, em: '2026-09-01T08:00:00-03:00' }),
] };

const noHistorico = (nome, passo, { dias = 0, mais = MAIS } = {}) => test(nome, async () => {
  const tela = await app.abrir(`historico.html?dias=${dias}`, { mais });
  const { pagina } = tela;
  const registros = () => pagina.locator('table.hist-tabela td.w-reg').allInnerTexts();
  const kpis = () => pagina.locator('.kpis .kpi b').allInnerTexts();
  try {
    await passo({ ...tela, registros, kpis });
    assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noHistorico('lista do mais novo para o mais velho, com o apagado junto do evento', async ({ pagina, registros, kpis }) => {
  const lista = await registros();
  assert.equal(lista.length, 5);
  assert.equal(lista.at(-1), 'Luz <Boa>');
  assert.equal(lista.at(-2), 'Festa Antiga');
  assert.ok(lista.includes('D-2 · manha · M'));
  assert.deepEqual(await kpis(), ['5', '2', '2', '1']);
  await pagina.getByRole('button', { name: '+ 2 junto' }).click();
  await pagina.getByText('Setor: 2').waitFor();
  await pagina.getByRole('cell', { name: 'Sistema / SQL' }).waitFor();
});

noHistorico('abre e fecha o que mudou, sem os campos automáticos', async ({ pagina }) => {
  await pagina.getByRole('button', { name: '2 campos' }).click();
  await pagina.getByText('V. unit.: 10 → 12').waitFor();
  assert.match(await pagina.locator('tr.hist-det').innerText(), /Situação: Estimado → Aprovado/);
  await pagina.getByRole('button', { name: '2 campos' }).click();
  assert.equal(await pagina.locator('tr.hist-det').count(), 0);
});

noHistorico('filtros por pessoa, ação, área, evento e texto', async ({ pagina, registros, kpis }) => {
  const usar = async (campo, valor, esperado) => {
    await pagina.getByLabel(campo, { exact: true }).selectOption(valor);
    assert.deepEqual(await registros(), esperado);
    await pagina.getByLabel(campo, { exact: true }).selectOption('');
  };
  await usar('Usuário', RAFAEL, ['D-2 · manha · M']);
  await usar('Ação', 'DELETE', ['Festa Antiga']);
  await usar('Área', 'Cadastros', ['Luz <Boa>']);
  await usar('Evento', '90', ['Festa Antiga']);
  await pagina.getByLabel('Buscar').pressSequentially('fornecedor');
  assert.deepEqual(await registros(), ['Luz <Boa>']);
  assert.deepEqual(await kpis(), ['1', '0', '0', '0']);
  await pagina.getByLabel('Buscar').fill('nada disso');
  await pagina.getByText('Nenhum registro com esses filtros.').waitFor();
});

noHistorico('gráficos: barra por pessoa e dica ao passar o mouse', async ({ pagina }) => {
  assert.deepEqual(await pagina.locator('.resp-nome b').allInnerTexts(), ['Della', 'Rafael Lima', 'Sistema / SQL']);
  await pagina.locator('.resp-linha .seg').first().hover();
  assert.match(await pagina.locator('.tip-graf').innerText(), /^Della · (Criou|Editou|Apagou): \d+$/);
  await pagina.getByRole('heading', { name: 'Histórico' }).hover();
  assert.equal(await pagina.locator('.tip-graf').isVisible(), false);
});

noHistorico('trocar o período recarrega com o endereço novo', async ({ pagina, registros }) => {
  await pagina.getByLabel('Período').selectOption('7');
  await pagina.waitForURL(/dias=7/);
  await pagina.locator('table.hist-tabela').waitFor();
  assert.equal(await pagina.getByLabel('Período').inputValue(), '7');
  assert.equal((await registros()).length, 4);
});

noHistorico('mostra 50 por vez', async ({ pagina, registros }) => {
  assert.equal((await registros()).length, 50);
  await pagina.getByRole('button', { name: 'Mostrar mais 11' }).click();
  assert.equal((await registros()).length, 61);
}, { mais: { historico: Array.from({ length: 60 }, (_, i) => reg(100 + i, 'setores', 'INSERT', null, { nome: `Setor ${i}` })) } });

test('erro ao carregar mostra o aviso', async () => {
  const tela = await app.abrir('historico.html', { quebrar: 'historico' });
  try { await tela.pagina.getByText('Não foi possível carregar o histórico.').waitFor(); } finally { await tela.fechar(); }
});
