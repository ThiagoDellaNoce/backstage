// Uso do Importar planilha: arquivo, dados, itens, telas e equipe, resumo e gravação.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar, RAIZ } from './apoio.mjs';

const EXEMPLO = `${RAIZ}/tests/fixtures/importar-exemplo.xlsx`;
let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noImportar = (nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir('importar.html', opcoes);
  const { pagina } = tela;
  const botao = (name) => pagina.getByRole('button', { name });
  const escolher = async (arquivo = EXEMPLO) => { await pagina.locator('#arquivo').setInputFiles(arquivo); };
  const ateItens = async () => {
    await escolher();
    await pagina.getByText('O que encontrei').waitFor();
    await botao('Avançar →').click();
    await pagina.getByLabel('Nome do evento *').fill('Importado');
    await pagina.getByLabel('Data do evento *').fill('2027-03-27');
    await botao('Avançar →').click();
    await pagina.getByText('Itens a criar').waitFor();
  };
  try {
    await passo({ ...tela, botao, escolher, ateItens });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noImportar('arquivo que não é planilha é recusado, e dá para escolher outro', async ({ pagina, botao, escolher }) => {
  assert.equal(await botao('Avançar →').isDisabled(), true);
  await escolher({ name: 'lista.csv', mimeType: 'text/csv', buffer: Buffer.from('a;b') });
  await pagina.getByRole('alert').getByText('Use um arquivo .xlsx').waitFor();
  assert.equal(await botao('Avançar →').isDisabled(), true);
  await escolher();
  await pagina.getByText('O que encontrei').waitFor();
  assert.equal(await pagina.getByRole('alert').filter({ visible: true }).count(), 0);
  await pagina.getByText('importar-exemplo.xlsx').waitFor();
  assert.equal(await botao('Avançar →').isDisabled(), false);
});

noImportar('do arquivo ao evento criado, com os itens que a planilha tem', async ({ pagina, botao, ateItens, gravacoes }) => {
  await ateItens();
  const kpi = async (titulo) => Number((await pagina.locator('.kpi').filter({ hasText: titulo }).locator('b').innerText()));
  const [itens, fora] = [await kpi('Itens a criar'), await kpi('Fora do catálogo')];
  assert.ok(itens > 0 && fora > 1, `${itens} itens, ${fora} fora do catálogo`);
  const decisoes = pagina.getByLabel(/^O que fazer com/);
  assert.equal(await decisoes.count(), fora);
  await decisoes.first().selectOption('ignorar');
  assert.ok(await kpi('Itens a criar') < itens);
  assert.equal(await decisoes.first().inputValue(), 'ignorar');
  await decisoes.nth(1).selectOption({ index: 4 });
  assert.match(await decisoes.nth(1).inputValue(), /^ligar:\d+$/);
  const criar = await kpi('Itens a criar');
  await pagina.getByText(`Ver os ${criar} itens`).click();
  assert.equal(await pagina.locator('.det-itens tbody tr').count(), criar);
  await botao('Avançar →').click();

  await pagina.getByLabel('Mobília').check();
  await pagina.getByLabel('Adicionar pessoa').selectOption({ label: 'Caio Mendes · Freelancer' });
  await botao('Tirar da equipe').last().click();
  await pagina.getByLabel('Adicionar pessoa').selectOption({ label: 'Marina Costa · Produtor de logística' });
  assert.equal(await pagina.getByLabel('Mobília').isChecked(), true);
  await botao('← Voltar').click();
  await botao('Avançar →').click();
  assert.equal(await pagina.getByLabel('Mobília').isChecked(), true);
  await botao('Avançar →').click();

  const resumo = await pagina.locator('dl.resumo').innerText();
  for (const t of ['Importado', '27/03/2027', 'importar-exemplo.xlsx', `${criar} itens`, 'sem tarefas', 'Mobília', 'Marina Costa (Produtor de logística)']) assert.ok(resumo.includes(t), `${t} em ${resumo}`);
  await botao('Importar').click();
  await pagina.waitForURL(/\/evento\.html/);
  const [g, ...resto] = await gravacoes();
  assert.equal(resto.length, 0);
  assert.equal(g.rpc, 'fn_importar_planilha');
  assert.equal(g.args.p_evento.nome, 'Importado');
  assert.equal(g.args.p_itens.length, criar);
  assert.equal(g.args.p_criar_tarefas, false);
  assert.ok(g.args.p_modulos.includes('mobilia'));
  assert.ok(g.args.p_equipe.some((e) => e.papel === 'produtor_logistica'));
});

noImportar('criar tarefas e trazer também as linhas vazias do molde', async ({ pagina, botao, ateItens, gravacoes }) => {
  await ateItens();
  const itens = () => pagina.locator('.kpi').filter({ hasText: 'Itens a criar' }).locator('b').innerText().then(Number);
  const antes = await itens();
  await botao('← Voltar').click();
  await pagina.getByLabel('Pular as linhas do molde que ninguém preencheu').uncheck();
  await pagina.getByLabel('Criar as tarefas automáticas dos itens').check();
  await botao('Avançar →').click();
  assert.ok(await itens() > antes);
  await botao('Avançar →').click();
  await botao('Avançar →').click();
  await pagina.getByText('com tarefas automáticas').waitFor();
  await botao('Importar').click();
  await pagina.getByRole('alert').getByText('Não foi possível importar. Nada foi gravado. falha de teste').waitFor();
  assert.equal((await gravacoes())[0].args.p_criar_tarefas, true);
  assert.equal(await botao('Importar').isEnabled(), true);
}, { quebrar: 'fn_importar_planilha' });

noImportar('produtor não importa', async ({ pagina }) => {
  await pagina.getByText('Só gestor e planejamento podem importar planilhas.').waitFor();
}, { tipo: 'produtor' });

noImportar('se o banco falhar ao abrir, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar a importação.').waitFor();
}, { quebrar: 'categorias' });
