// Uso do Novo evento: Dados → Telas → Equipe → Resumo → criar.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noNovo = (nome, passo, opcoes = {}) => test(nome, async () => {
  const tela = await app.abrir('novo-evento.html', opcoes);
  const { pagina } = tela;
  const campo = (rotulo) => pagina.getByLabel(rotulo);
  const avancar = () => pagina.getByRole('button', { name: 'Avançar →' }).click();
  const preencher = async (campos) => { for (const [rotulo, valor] of Object.entries(campos)) await campo(rotulo).fill(valor); };
  const passoAtual = () => pagina.locator('.passos [aria-current="step"]').innerText();
  try {
    await passo({ ...tela, campo, avancar, preencher, passoAtual });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

const MINIMO = { 'Nome do evento *': 'Festa Teste', 'Data do evento *': '2027-03-06' };

noNovo('o caminho todo: dados, telas de um modelo, equipe, resumo e criação', async ({ pagina, campo, avancar, preencher, passoAtual, gravacoes }) => {
  await preencher({ ...MINIMO, 'Nome do evento *': ' Festa <Teste> ', Contratante: 'Cliente X', Local: 'Parque', Cidade: 'Uberaba',
    'Data de término': '2027-03-07', 'Horário de início': '22:00', 'Horário de término': '08:00' });
  await campo('Público estimado').pressSequentially('8.100');
  assert.equal((await pagina.locator('#dimens').innerText()).replace(/\n/g, ' '), '8.100 pessoas Baias de entrada 33 Banheiros 102 Seguranças 81 Metragem de bar 81 m');
  await campo('Exigir contratos?').check();
  await avancar();

  assert.equal(await passoAtual(), 'Telas do evento');
  assert.equal(await campo('Visão geral').isDisabled(), true);
  assert.equal(await campo(/^Pagamentos/).isDisabled(), true);
  await campo('Começar de um modelo').selectOption('Show em espaço aberto');
  assert.equal(await campo('Mão de obra').isChecked(), false);
  assert.equal(await campo('Painel de LED').isChecked(), true);
  await pagina.getByRole('button', { name: 'Limpar' }).click();
  await campo('Documentação').check();
  await campo('Cronograma').check();
  await avancar();

  assert.equal(await passoAtual(), 'Equipe');
  await campo('Pessoa').selectOption({ label: 'Marina Costa · Produtor de logística' });
  await campo('Pessoa').selectOption({ label: 'Rafael Lima · Produtor geral' });
  await campo('Função').first().selectOption('produtor_bar');
  await pagina.getByRole('button', { name: 'Tirar da equipe' }).nth(1).click();
  assert.equal(await campo('Função').count(), 1);
  await avancar();

  assert.equal(await passoAtual(), 'Resumo');
  const resumo = await pagina.locator('dl.resumo').innerText();
  for (const t of ['Festa <Teste>', '06/03/2027 a 07/03/2027 · 22:00 às 08:00', 'Parque, Uberaba', 'Exige contrato acima de', 'Cliente X · 8.100 pessoas', 'Telas (4)', 'Marina Costa (Produtor de bar)']) assert.ok(resumo.includes(t), `${t} em ${resumo}`);
  await pagina.getByText('Os documentos padrão (CEMIG, AVCB, CODAU, Alvará) serão criados.').waitFor();
  await pagina.getByRole('button', { name: 'Criar evento' }).click();
  await pagina.waitForURL(/eventos\.html$/);
  await pagina.getByRole('status').getByText('Evento “Festa <Teste>” criado.').waitFor();
  const [g, ...resto] = await gravacoes();
  assert.equal(resto.length, 0);
  assert.equal(g.rpc, 'fn_criar_evento');
  assert.deepEqual(g.args.p_evento, { nome: 'Festa <Teste>', contratante: 'Cliente X', local: 'Parque', cidade: 'Uberaba', data_evento: '2027-03-06', data_fim: '2027-03-07',
    hora_inicio: '22:00', hora_fim: '08:00', publico_estimado: '8100', exige_contratos: true });
  assert.deepEqual([...g.args.p_modulos].sort(), ['cronograma', 'documentacao']);
  assert.deepEqual(g.args.p_equipe, [{ usuario_id: '20000000-0000-4000-8000-000000000003', papel: 'produtor_bar' }]);
});

noNovo('dados errados não passam do primeiro passo', async ({ pagina, avancar, preencher, passoAtual }) => {
  await avancar();
  await pagina.getByText('Dê um nome ao evento.').waitFor();
  await pagina.getByText('Informe a data do evento (dia 0).').waitFor();
  await preencher({ ...MINIMO, 'Data de término': '2027-03-01', 'Horário de término': '08:00', 'Público estimado': 'muita' });
  await avancar();
  for (const t of ['O término não pode ser antes do início.', 'Informe também o horário de início.', 'Use só números.']) await pagina.getByText(t).waitFor();
  assert.equal(await pagina.getByText('Dê um nome ao evento.').count(), 0);
  await preencher({ 'Data do evento *': '2047-03-06' });
  await avancar();
  await pagina.getByText('Confira o ano (2047).').waitFor();
  assert.equal(await passoAtual(), 'Dados do evento');
});

noNovo('voltar mantém o que foi preenchido', async ({ pagina, campo, avancar, preencher }) => {
  assert.equal(await pagina.getByRole('button', { name: '← Voltar' }).filter({ visible: true }).count(), 0);
  await preencher(MINIMO);
  await avancar();
  await pagina.getByRole('button', { name: 'Marcar todas' }).click();
  await avancar();
  await pagina.getByRole('button', { name: '← Voltar' }).click();
  assert.equal(await campo('Mobília').isChecked(), true);
  await pagina.getByRole('button', { name: '← Voltar' }).click();
  assert.equal(await campo('Nome do evento *').inputValue(), 'Festa Teste');
});

noNovo('se o banco recusar, avisa e deixa tentar de novo', async ({ pagina, avancar, preencher }) => {
  await preencher(MINIMO);
  for (let i = 0; i < 3; i++) await avancar();
  await pagina.getByRole('button', { name: 'Criar evento' }).click();
  await pagina.getByRole('alert').getByText('Não foi possível criar o evento. falha de teste').waitFor();
  assert.equal(await pagina.getByRole('button', { name: 'Criar evento' }).isEnabled(), true);
}, { quebrar: 'fn_criar_evento' });

noNovo('produtor não cria evento', async ({ pagina }) => {
  await pagina.getByText('Só gestor e planejamento podem criar eventos.').waitFor();
  await pagina.getByRole('link', { name: 'Voltar para Eventos' }).waitFor();
}, { tipo: 'produtor' });

noNovo('se o banco falhar ao abrir, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o formulário.').waitFor();
}, { quebrar: 'modulos' });
