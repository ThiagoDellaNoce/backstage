// Uso do Editar evento: mudar dados, status e telas, com um "Salvar" só.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const noEditar = (nome, passo, { url = 'editar-evento.html?id=25', ...opcoes } = {}) => test(nome, async () => {
  const tela = await app.abrir(url, opcoes);
  const { pagina } = tela;
  const salvar = () => pagina.getByRole('button', { name: 'Salvar alterações' }).click();
  try {
    await passo({ ...tela, campo: (rotulo) => pagina.getByLabel(rotulo), salvar });
    if (!opcoes.quebrar) assert.deepEqual(tela.erros, []);
  } finally { await tela.fechar(); }
});

noEditar('salva os dados e só as telas que mudaram, e volta para o evento', async ({ pagina, campo, salvar, gravacoes }) => {
  assert.match(await pagina.title(), /Editar Festival Horizonte/);
  await campo('Nome do evento *').fill(' Festival Novo ');
  await campo('Status').selectOption('montagem');
  await campo('Público estimado').fill('9.000');
  await campo('Local').fill('');
  await campo('Exigir contratos?').uncheck();
  await campo('Mobília').uncheck();
  await campo('Barricadas').uncheck();
  await campo('Barricadas').check();
  await salvar();
  await pagina.waitForURL(/\/evento\.html\?id=25$/);
  await pagina.getByText('Alterações salvas.', { exact: true }).waitFor();
  const [ev, telas, ...resto] = await gravacoes();
  assert.equal(resto.length, 0);
  assert.deepEqual([ev.escrita, ev.tab], ['update', 'eventos']);
  assert.deepEqual(ev.payload, { nome: 'Festival Novo', contratante: 'Prefeitura Exemplo', local: null, cidade: 'Uberaba', data_evento: '2026-12-13', data_fim: null,
    hora_inicio: '16:00', hora_fim: '02:00', publico_estimado: 9000, exige_contratos: false, status: 'montagem' });
  assert.equal(telas.tab, 'evento_modulos');
  assert.deepEqual(telas.payload.map((l) => [l.evento_id, l.modulo, l.ativo]), [[25, 'mobilia', false]]);
});

noEditar('mudar a data avisa dos prazos e conta o que espera aprovação', async ({ pagina, campo, salvar, gravacoes }) => {
  await campo('Data do evento *').fill('2026-12-20');
  await pagina.getByText('A data do evento (dia 0) mudou').waitFor();
  await campo('Data do evento *').fill('2026-12-13');
  await pagina.getByText('A data do evento (dia 0) mudou').waitFor({ state: 'hidden' });
  await campo('Data do evento *').fill('2026-12-20');
  await salvar();
  await pagina.getByText('Alterações salvas. 2 datas de hotel, transporte ou show esperam sua aprovação na aba Agentes.').waitFor();
  assert.equal((await gravacoes()).length, 1);
}, { mais: { agente_sugestoes: [1, 2].map((i) => ({ id: 700 + i, empresa_id: 1, evento_id: 25, agente: 'mudanca_data', status: 'pendente', acao: 'x', titulo: 't', motivo: 'm', dados: {}, criado_em: '2026-12-01T09:00:00-03:00' })) } });

noEditar('dado errado não salva', async ({ pagina, campo, salvar, gravacoes }) => {
  await campo('Nome do evento *').fill('');
  await salvar();
  await pagina.getByText('Dê um nome ao evento.').waitFor();
  assert.equal(await campo('Nome do evento *').evaluate((e) => e === document.activeElement), true);
  assert.equal((await gravacoes()).length, 0);
});

noEditar('sair sem salvar pede confirmação; sem mudança, não', async ({ pagina, campo }) => {
  const avisos = [];
  pagina.on('dialog', (d) => { avisos.push(d.type()); d.accept(); });
  await pagina.reload();
  assert.deepEqual(avisos, []);
  await campo('Cidade').pressSequentially('x');
  await pagina.getByRole('link', { name: 'Cancelar' }).click();
  await pagina.waitForURL(/\/evento\.html\?id=25$/);
  assert.deepEqual(avisos, ['beforeunload']);
});

noEditar('se o banco recusar, avisa e mantém o que foi digitado', async ({ pagina, campo, salvar }) => {
  await campo('Mobília').uncheck();
  await campo('Cidade').fill('Uberlândia');
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'evento_modulos'));
  await salvar();
  await pagina.getByRole('alert').getByText('Os dados foram salvos, mas as telas não: falha de teste').waitFor();
  assert.equal(await campo('Cidade').inputValue(), 'Uberlândia');
  assert.equal(await campo('Mobília').isChecked(), false);
  assert.equal(await pagina.getByRole('button', { name: 'Salvar alterações' }).isEnabled(), true);
}, { quebrar: 'nenhuma' });

noEditar('produtor não edita o evento', async ({ pagina }) => {
  await pagina.getByText('Editar evento é só para gestores e planejamento.').waitFor();
  assert.equal(await pagina.getByLabel('Nome do evento').count(), 0);
}, { tipo: 'produtor' });

noEditar('evento que não existe', async ({ pagina }) => {
  await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor();
}, { url: 'editar-evento.html?id=999' });

noEditar('se o banco falhar ao abrir, avisa', async ({ pagina }) => {
  await pagina.getByText('Não foi possível carregar o evento.').waitFor();
}, { quebrar: 'modulos' });
