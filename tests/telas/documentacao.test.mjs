// Uso da aba Documentação (UC30) e dos arquivos de um documento (UC24).
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const TELA = 'documentacao.html?id=25';
const doc = (id, campos) => ({ id, evento_id: 25, tipo_id: null, descricao: `Documento ${id}`, protocolo: null, status: 'pendente', data_solicitacao: null,
  prazo_dia_relativo: null, data_emissao: null, validade: null, vistoria_em: null, depende_de_id: null, responsavel_id: null, ...campos });

/** Abre a tela, usa e confere que nada quebrou. `responder`: respostas às perguntas do navegador, em ordem. */
async function usar(opcoes, passos, { esperados = [], url = TELA, responder = [] } = {}) {
  const t = await app.abrir(url, opcoes);
  const perguntas = [];
  t.pagina.on('dialog', async (d) => {
    perguntas.push(d.message());
    const r = responder.shift();
    if (r === false || r === undefined) await d.dismiss(); else await d.accept(r === true ? undefined : r);
  });
  const cartao = (nome) => t.pagina.locator('section.doc').filter({ has: t.pagina.getByRole('heading', { name: nome, exact: true }) });
  const mexeu = async (tab = 'documentos') => (await t.gravacoes()).filter((g) => g.tab === tab && g.escrita).map((g) => [g.escrita, g.payload]);
  try {
    await passos({ ...t, cartao, mexeu, perguntas, janela: t.pagina.getByRole('dialog'), botao: (n, onde = t.pagina) => onde.getByRole('button', { name: n }),
      kpis: async () => Object.fromEntries(await t.pagina.locator('.kpi').evaluateAll((l) => l.map((k) => [k.querySelector('span').textContent, k.querySelector('b').textContent]))) });
    assert.equal(await t.pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'algo vaza da tela');
    assert.deepEqual(t.erros.filter((e) => !esperados.some((x) => e.includes(x))), []);
  } finally { await t.fechar(); }
}

test('cartões por prazo, com situação, dependência e indicadores', () => usar({ mais: { documentos: [
  doc(50, { prazo_dia_relativo: -14 }), doc(51, { prazo_dia_relativo: -12 }), doc(52, { prazo_dia_relativo: -9 }), doc(53, { prazo_dia_relativo: -11 }),
  doc(54, { status: 'indeferido', validade: '2027-01-02' })] } }, async ({ pagina, cartao, kpis }) => {
  assert.deepEqual(await pagina.locator('section.doc h2').allTextContents(),
    ['Documento 50', 'Documento 51', 'Documento 53', 'CEMIG', 'Documento 52', 'AVCB', 'CODAU', 'Alvará', 'Documento 54']);
  assert.deepEqual(await kpis(), { Aprovados: '1 / 9', Atrasados: '1', 'Vencendo em até 5 dias': '3', Indeferidos: '1' });
  await cartao('Documento 50').getByText('29/11/2026 · atrasado 2 dias').waitFor();
  await cartao('Documento 51').getByText('01/12/2026 · vence hoje').waitFor();
  await cartao('Documento 53').getByText('02/12/2026 · vence em 1 dia').waitFor();
  await cartao('Documento 52').getByText('04/12/2026 · vence em 3 dias').waitFor();
  await cartao('CEMIG').getByText('03/12/2026 · D-10').waitFor();
  await cartao('AVCB').getByText('11/12, 14:00 · D-2').waitFor();
  await cartao('Documento 54').getByText('02/01/2027').waitFor();
  assert.equal(await cartao('Documento 54').locator('.etapas.indeferido i.f').count(), 4);
  assert.equal(await cartao('AVCB').locator('.etapas i.f').count(), 3);
  await cartao('Alvará').getByText('AVCB (em análise)').waitFor();
  await cartao('Alvará').getByText('⏳ Aguardando AVCB aprovado').waitFor();
  await cartao('CEMIG').getByRole('button', { name: '📎 1' }).waitFor();
}));

test('protocolar: avisa a dependência, pede o número e guarda a data', () => usar({}, async ({ cartao, botao, mexeu, perguntas, pagina }) => {
  await botao('Protocolar', cartao('Alvará')).click();   // desiste na dependência
  await botao('Protocolar', cartao('Alvará')).click();   // desiste no número
  assert.deepEqual(perguntas, ['AVCB ainda não foi aprovado. Protocolar Alvará mesmo assim?', 'AVCB ainda não foi aprovado. Protocolar Alvará mesmo assim?', 'Número do protocolo de Alvará:']);
  assert.deepEqual(await mexeu(), []);
  await botao('Protocolar', cartao('Alvará')).click();
  await pagina.getByText('Alvará protocolado.').waitFor();
  assert.deepEqual(await mexeu(), [['update', { status: 'protocolado', protocolo: '2026-999', data_solicitacao: '2026-12-01' }]]);
  await cartao('Alvará').getByText('2026-999').waitFor();
  await cartao('Alvará').getByText('Protocolado', { exact: true }).waitFor();
}, { responder: [false, true, false, true, ' 2026-999 '] }));

test('avançar as etapas até aprovado preenche a emissão e libera quem dependia', () => usar({ tipo: 'produtor', tamanho: 'celular' }, async ({ cartao, botao, mexeu, pagina, kpis }) => {
  await botao('→ Em análise', cartao('CODAU')).click();
  await pagina.getByText('CODAU: Em análise.').waitFor();
  await botao('→ Aprovado', cartao('AVCB')).click();
  await pagina.getByText('AVCB: Aprovado.').waitFor();
  assert.deepEqual(await mexeu(), [['update', { status: 'em_analise' }], ['update', { status: 'aprovado', data_emissao: '2026-12-01' }]]);
  await cartao('Alvará').getByText('✓ aprovado').waitFor();
  assert.equal(await cartao('Alvará').getByText('⏳').count(), 0);
  assert.equal((await kpis()).Aprovados, '2 / 4');
  assert.equal(await botao(/^→/, cartao('AVCB')).count(), 0);
}));

for (const tamanho of ['computador', 'celular']) {
  test(`editar no ${tamanho}: prazo em D-x, sem ciclo de dependência, aprovar preenche a emissão`, () => usar({ tamanho }, async ({ cartao, botao, janela, mexeu, pagina }) => {
    await botao('✎ Editar', cartao('AVCB')).click();
    assert.equal(await janela.getByRole('heading').textContent(), 'Editar AVCB');
    assert.equal(await janela.getByLabel('Vistoria').inputValue(), '2026-12-11T14:00');
    assert.equal(await janela.getByLabel('Prazo').inputValue(), '2026-12-08');
    await janela.getByLabel('Prazo').fill('');
    await janela.getByText('Sem prazo').waitFor();
    await janela.getByLabel('Prazo').fill('2026-12-09');
    await janela.getByText('D-4', { exact: true }).waitFor();
    await janela.getByLabel('Depende de').selectOption({ label: 'Alvará' });
    await botao('Salvar', janela).click();
    await janela.getByText('Essa dependência faria um documento depender dele mesmo.').waitFor();
    assert.deepEqual(await mexeu(), []);
    await janela.getByLabel('Depende de').selectOption({ label: 'CEMIG' });
    await janela.getByLabel('Status').selectOption('aprovado');
    await janela.getByLabel('Validade').fill('2027-12-01');
    await janela.getByLabel('Protocolo').fill('  ');
    await janela.getByLabel('Responsável').selectOption('');
    await botao('Salvar', janela).click();
    await pagina.getByText('AVCB salvo.').waitFor();
    assert.deepEqual(await mexeu(), [['update', { status: 'aprovado', protocolo: null, prazo_dia_relativo: -4, data_solicitacao: '2026-11-23', data_emissao: '2026-12-01',
      validade: '2027-12-01', vistoria_em: '2026-12-11T17:00:00.000Z', responsavel_id: null, depende_de_id: 1, descricao: 'Projeto e vistoria' }]]);
    await cartao('AVCB').getByText('09/12/2026 · D-4').waitFor();
    await cartao('AVCB').getByText('01/12/2027').waitFor();
  }));
}

test('apagar solta quem dependia; Cancelar e × não gravam', () => usar({}, async ({ cartao, botao, janela, mexeu, perguntas, pagina }) => {
  await botao('✎ Editar', cartao('AVCB')).click();
  await botao('Cancelar', janela).click();
  await botao('✎ Editar', cartao('AVCB')).click();
  await botao('Fechar', janela).click();
  await botao('✎ Editar', cartao('AVCB')).click();
  await botao('Apagar', janela).click();
  assert.deepEqual(await mexeu(), []);
  await botao('Apagar', janela).click();
  await pagina.getByText('AVCB apagado.').waitFor();
  assert.equal(perguntas[1], 'Apagar AVCB deste evento? Os dados dele são perdidos.');
  assert.deepEqual(await mexeu(), [['update', { depende_de_id: null }], ['delete', null]]);
  assert.equal(await cartao('AVCB').count(), 0);
  assert.equal(await cartao('Alvará').getByText('Depende de').count(), 0);
}, { responder: [false, true] }));

test('adicionar documento: tipo que ainda não está no evento', () => usar({}, async ({ botao, janela, cartao, mexeu, pagina }) => {
  await botao('+ Documento').click();
  assert.deepEqual(await janela.getByLabel('Tipo de documento').locator('option').allTextContents(), ['AVCB', 'CEMIG', 'CODAU', '+ Novo tipo…']);
  assert.equal(await janela.getByLabel('Nome do novo tipo').isVisible(), false);
  await janela.getByLabel('Tipo de documento').selectOption({ label: 'CODAU' });
  await botao('Adicionar', janela).click();
  await pagina.getByText('CODAU adicionado.').waitFor();
  assert.deepEqual(await mexeu(), [['insert', { evento_id: 26, tipo_id: 3 }]]);
  await cartao('CODAU').getByText('Pendente').waitFor();
}, { url: 'documentacao.html?id=26' }));

test('todos os tipos usados: gestão cadastra um tipo novo', () => usar({ tipo: 'gestor' }, async ({ botao, janela, cartao, mexeu, pagina }) => {
  await botao('+ Documento').click();
  await janela.getByText('Todos os tipos cadastrados já estão neste evento.').waitFor();
  await botao('Adicionar', janela).click();   // sem nome não faz nada
  await janela.getByLabel('Nome do novo tipo').fill(' Vigilância Sanitária ');
  await botao('Adicionar', janela).click();
  await pagina.getByText('Vigilância Sanitária adicionado.').waitFor();
  assert.deepEqual(await mexeu('tipos_documento'), [['insert', { empresa_id: 1, nome: 'Vigilância Sanitária', padrao: false }]]);
  await cartao('Vigilância Sanitária').waitFor();
}));

for (const tipo of ['produtor', 'freelancer']) {
  test(`${tipo}: edita, mas não apaga nem cria tipo de documento`, () => usar({ tipo }, async ({ botao, janela, cartao }) => {
    await botao('+ Documento').click();
    await janela.getByText('Peça ao gestor ou ao planejamento para cadastrar um tipo novo.').waitFor();
    assert.equal(await janela.getByLabel('Nome do novo tipo').count(), 0);
    await botao('Cancelar', janela).click();
    await botao('✎ Editar', cartao('AVCB')).click();
    await botao('Salvar', janela).waitFor();
    assert.equal(await botao('Apagar', janela).count(), 0);
    await botao('Fechar', janela).click();
    await botao('📎 1', cartao('CEMIG')).click();
    await janela.getByText('protocolo.pdf').waitFor();
    assert.equal(await botao('Apagar protocolo.pdf', janela).count(), 0);
  }));
}

test('anexos: enviar um arquivo muda o número no cartão', () => usar({}, async ({ botao, janela, cartao, mexeu, pagina }) => {
  await botao('Anexar', cartao('CODAU')).click();
  await janela.getByRole('heading', { name: 'Anexos · CODAU' }).waitFor();
  await janela.getByText('Nenhum arquivo ainda.').waitFor();
  await janela.locator('input[type=file]').setInputFiles({ name: 'laudo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('teste') });
  await janela.getByText('Arquivo enviado.').waitFor();
  const [[, enviado]] = await mexeu('anexos');
  assert.deepEqual([enviado.evento_id, enviado.entidade, enviado.entidade_id, enviado.nome_arquivo, enviado.tipo], [25, 'documento', 3, 'laudo.pdf', 'outro']);
  await botao('Fechar', janela).click();
  await botao('📎 1', cartao('CODAU')).waitFor();
  await pagina.keyboard.press('Tab');
}));

test('sem documentos, tela desligada e evento que não existe', async () => {
  await usar({ vazias: ['documentos', 'evento_modulos'] }, async ({ pagina, kpis }) => {
    await pagina.getByText('Nenhum documento neste evento.').waitFor();
    await pagina.getByText('A tela Documentação está desligada neste evento').waitFor();
    assert.equal((await kpis()).Aprovados, '0 / 0');
  });
  await usar({}, async ({ pagina }) => { await pagina.getByText('Evento não encontrado, ou você não está na equipe dele.').waitFor(); }, { url: 'documentacao.html?id=999' });
});

test('erro do banco: ao abrir avisa; ao salvar mostra e não muda o cartão; sem anexos a tela abre', async () => {
  await usar({ quebrar: 'documentos' }, async ({ pagina }) => { await pagina.getByText('Não foi possível carregar a documentação.').waitFor(); }, { esperados: ['falha de teste', 'console:'] });
  await usar({ quebrar: 'anexos' }, async ({ cartao, botao }) => { await botao('Anexar', cartao('CEMIG')).waitFor(); });
  await usar({}, async ({ pagina, cartao, botao }) => {
    await pagina.evaluate(() => localStorage.setItem('__quebrar', 'documentos'));
    await botao('→ Aprovado', cartao('AVCB')).click();
    await pagina.getByText('Não foi possível salvar AVCB. falha de teste').waitFor();
    await cartao('AVCB').getByText('Em análise', { exact: true }).waitFor();
  }, { esperados: ['falha de teste', 'console:'] });
});
