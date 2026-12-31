// Uso do Item do estoque (UC37): cadastrar, editar, lugares, foto, movimentos e excluir.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noItem = (nome, passo, { url = 'estoque-item.html?id=1', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const secao = (titulo) => pagina.locator('main section').filter({ has: pagina.getByRole('heading', { name: titulo, exact: true }) });
  const lugares = secao('Onde está guardado').locator('tbody tr');
  const kpi = async (titulo) => (await pagina.locator('.kpi').filter({ hasText: titulo }).innerText()).split('\n').filter(Boolean).slice(1);
  try {
    await passo({ ...tela, secao, lugares, kpi, janela: pagina.locator('dialog.janela') });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noItem('mostra saldos, reservas, o que está fora e o histórico', async ({ pagina, secao, kpi }) => {
  assert.equal(await pagina.title(), 'Backstage · Rádio HT · Estoque');
  assert.deepEqual(await kpi('Total'), ['30', 'soma dos depósitos']);
  assert.deepEqual(await kpi('Reservado'), ['12', 'Festival Horizonte']);
  const linhas = async (s) => (await secao(s).locator('tbody tr').allInnerTexts()).map((t) => t.replace(/\s+/g, ' ').trim());
  assert.deepEqual(await linhas('Reservas e saídas'), ['Festival Horizonte · lista de frete 12 Reservado 4º andar', 'Corrida das Luzes 6 Fora —']);
  const historico = await linhas('Histórico');
  assert.match(historico[0], /Retorno 4 4º andar Corrida das Luzes/);
  assert.match(historico[1], /Saída 10 4º andar Corrida das Luzes João \(depósito\)/);
}, { url: 'estoque-item.html?id=8' });

noItem('editar os dados e o lugar grava tudo e mostra o novo', async ({ pagina, lugares, gravacoes }) => {
  await pagina.getByLabel('Custo und. (R$)').fill('1.000,50');
  await pagina.getByText('Custo total: R$ 12.006,00').waitFor();
  await pagina.getByLabel('Nome do item').fill('Caixa térmica grande');
  await pagina.getByLabel('Tipo', { exact: true }).selectOption('Bebidas');
  await pagina.getByLabel('Observação').fill(' com alça ');
  await lugares.first().getByLabel('caixa').fill('C7');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Item salvo.').waitFor();
  await pagina.getByRole('heading', { name: 'Caixa térmica grande' }).waitFor();
  const [item, lugar] = await gravacoes();
  assert.deepEqual(item.payload, { nome: 'Caixa térmica grande', tipo: 'Bebidas', tipo_produto: 'Permanente', grupo: 'Bar', subgrupo: 'Refrigeração', valor: null,
    custo_unitario: 1000.5, situacao: 'ativo', unidade: 'UND', lote: null, validade: null, observacao: 'com alça' });
  assert.deepEqual(lugar.payload, { estoque_item_id: 1, deposito_id: 1, local: 'Sala B', prateleira: '2', caixa: 'C7' });
});

noItem('sem nome não salva', async ({ pagina, gravacoes }) => {
  await pagina.getByLabel('Nome do item').fill('  ');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Dê um nome ao item.').waitFor();
  assert.deepEqual(await gravacoes(), []);
});

noItem('guardar em outro depósito entra como Entrada', async ({ pagina, lugares, gravacoes }) => {
  const mais = pagina.getByRole('button', { name: '+ Guardar em outro depósito' });
  await mais.click();
  assert.equal(await lugares.count(), 2);
  await mais.click();
  await pagina.getByText('O item já está em todos os depósitos ativos.').waitFor();
  await lugares.last().getByRole('button', { name: 'Tirar este depósito' }).click();
  assert.equal(await lugares.count(), 1);
  await mais.click();
  await lugares.last().getByLabel('Quantidade').fill('-1');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Quantidade inválida.').waitFor();
  await lugares.last().getByLabel('Quantidade').fill('3');
  await lugares.last().getByLabel('prateleira').fill('9');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('Item salvo.').waitFor();
  const g = (await gravacoes()).filter((x) => x.tab !== 'estoque_itens');
  assert.deepEqual(g.map((x) => x.payload).slice(1), [
    { estoque_item_id: 1, deposito_id: 2, local: null, prateleira: '9', caixa: null },
    [{ tipo: 'entrada', estoque_item_id: 1, para_deposito_id: 2, quantidade: 3, observacao: 'Guardado em outro depósito' }]]);
});

noItem('depósito vazio pode ser tirado do item', async ({ pagina, lugares, gravacoes }) => {
  const x = lugares.getByRole('button', { name: 'Tirar este depósito' });
  assert.equal(await x.count(), 1);   // só o vazio
  await x.click();
  await pagina.getByText('Depósito tirado do item.').waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab]), [['delete', 'estoque_posicoes']]);
}, { mais: { v_estoque_deposito: [{ item_id: 1, deposito_id: 2, guardado: true, qtd: 0, reservado: 0, disponivel: 0 }] } });

noItem('movimentos partem do item', async ({ pagina, janela, gravacoes }) => {
  await pagina.getByRole('button', { name: 'Mandar p/ manutenção' }).click();
  await janela.getByRole('button', { name: 'Mandar para manutenção' }).click();
  await pagina.getByText('Movimento registrado.').waitFor();
  assert.deepEqual([(await gravacoes())[0].payload[0].tipo, (await gravacoes())[0].payload[0].estoque_item_id], ['manutencao', 1]);
  await pagina.getByRole('button', { name: 'Transferir' }).click();
  assert.equal(await janela.getByLabel('Item').inputValue(), '1');
  await janela.getByRole('button', { name: 'Transferir' }).click();
  await janela.getByText('Escolha depósitos diferentes.').waitFor();
});

noItem('foto: só imagem; a nova fica gravada', async ({ pagina, gravacoes }) => {
  const foto = pagina.locator('input[type=file]');
  await foto.setInputFiles({ name: 'nota.pdf', mimeType: 'application/pdf', buffer: Buffer.from('x') });
  await pagina.getByText('Envie uma imagem (foto).').waitFor();
  await foto.setInputFiles({ name: 'Caixa térmica.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await pagina.getByText('Foto salva.').waitFor();
  assert.match((await gravacoes())[0].payload.foto_caminho, /^estoque\/1\/[a-z0-9]+-.*caixa.*\.png$/i);
});

noItem('excluir pede confirmação e volta para o Estoque', async ({ pagina, janela, gravacoes }) => {
  const excluir = pagina.getByRole('button', { name: 'Excluir item' });
  await excluir.click();
  await janela.getByRole('button', { name: 'Cancelar' }).click();
  assert.deepEqual(await gravacoes(), []);
  await excluir.click();
  await janela.getByRole('button', { name: 'Excluir' }).click();
  await pagina.waitForURL(/estoque\.html/);
  await pagina.getByText('Item excluído.').waitFor();
  assert.deepEqual((await gravacoes()).map((g) => [g.escrita, g.tab]), [['delete', 'estoque_itens']]);
});

noItem('se o banco recusar, avisa e deixa tentar de novo', async ({ pagina }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'estoque_itens'));
  await pagina.getByLabel('Nome do item').fill('Outro nome');
  await pagina.getByRole('button', { name: 'Salvar' }).click();
  await pagina.getByText('falha de teste').waitFor();
  assert.equal(await pagina.getByLabel('Nome do item').inputValue(), 'Outro nome');
  assert.equal(await pagina.getByRole('button', { name: 'Salvar' }).isEnabled(), true);
}, { quebrar: 'nenhuma' });

// ---------- item novo ----------
noItem('cadastrar: a quantidade entra no depósito escolhido', async ({ pagina, lugares, gravacoes }) => {
  await pagina.getByLabel('Nome do item').fill('Escada 3 m');
  await lugares.getByLabel('Depósito').selectOption({ label: '4º andar' });
  await lugares.getByLabel('Quantidade').fill('2');
  await pagina.getByRole('button', { name: 'Cadastrar item' }).click();
  await pagina.waitForURL(/estoque-item\.html\?id=\d+$/);
  const g = await gravacoes();
  assert.deepEqual([g[0].payload.nome, g[0].payload.unidade, g[0].payload.empresa_id], ['Escada 3 m', 'UND', 1]);
  assert.equal(g[1].payload.deposito_id, 2);
  assert.deepEqual([g[2].payload[0].quantidade, g[2].payload[0].para_deposito_id, g[2].payload[0].observacao], [2, 2, 'Cadastro do item']);
}, { url: 'estoque-item.html?novo' });

noItem('produtor não cadastra', async ({ pagina }) => {
  await pagina.getByText('Só gestor e planejamento cadastram itens.').waitFor();
}, { url: 'estoque-item.html?novo', tipo: 'produtor' });

noItem('produtor consulta e movimenta, sem editar', async ({ pagina }) => {
  assert.equal(await pagina.getByLabel('Nome do item').isDisabled(), true);
  for (const nome of ['Salvar', '+ Guardar em outro depósito', 'Excluir item']) assert.equal(await pagina.getByRole('button', { name: nome }).count(), 0);
  await pagina.getByRole('button', { name: 'Registrar movimento' }).waitFor();
}, { tipo: 'produtor' });

noItem('freelancer não vê valores', async ({ pagina }) => {
  await pagina.getByLabel('Nome do item').waitFor();
  assert.equal(await pagina.getByLabel('Custo und. (R$)').filter({ visible: true }).count(), 0);
}, { tipo: 'freelancer' });

noItem('item que não existe', async ({ pagina }) => {
  await pagina.getByText('Item não encontrado.').waitFor();
}, { url: 'estoque-item.html?id=999' });

noItem('se o banco falhar, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o item.').waitFor();
}, { quebrar: 'estoque_itens' });
