// Uso da Conferência em campo (UC25), no computador e no celular.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { ligar } from './apoio.mjs';

let app;
before(async () => { app = await ligar(); });
after(() => app.fechar());

const TELA = 'conferencia.html?id=25';
const ANA = '20000000-0000-4000-8000-000000000002';
const conf = (planilha_item_id, campos) => ({ id: 700 + planilha_item_id, evento_id: 25, planilha_item_id, fase: 'montagem', qtd_contratada: 168, qtd_recebida: null, status: 'a_conferir', observacao: null, conferido_por: null, conferido_em: null, ...campos });

/** Abre a tela, usa e confere que nada quebrou nem vazou. */
async function usar(opcoes, passos, { esperados = [], url = TELA } = {}) {
  const t = await app.abrir(url, opcoes);
  const cartao = (nome) => t.pagina.locator('.conf').filter({ has: t.pagina.getByRole('heading', { name: nome, exact: true }) });
  const gravou = async () => (await t.gravacoes()).filter((g) => g.tab === 'conferencias' && g.escrita).map((g) => g.payload);
  const espera = (nome, selo) => cartao(nome).locator('.tag', { hasText: selo }).waitFor();
  try {
    await passos({ ...t, cartao, gravou, espera, botao: (n, onde = t.pagina) => onde.getByRole('button', { name: n }), topo: () => t.pagina.locator('.conf-progresso').innerText() });
    assert.equal(await t.pagina.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'algo vaza da tela');
    assert.deepEqual(t.erros.filter((e) => !esperados.some((x) => e.includes(x))), []);
  } finally { await t.fechar(); }
}

for (const tamanho of ['computador', 'celular']) {
  test(`conforme com um toque, com quem conferiu e quando (${tamanho})`, () => usar({ tamanho }, async ({ botao, cartao, gravou, espera, topo }) => {
    assert.match(await topo(), /^0 de \d+ itens conferidos/);
    const c = cartao('Piso e fechamentos');
    await botao('Conforme', c).click();
    await espera('Piso e fechamentos', 'Conforme');
    assert.equal(await c.getByLabel(/Chegou/).inputValue(), '168');
    assert.match(await c.innerText(), /hoje \d\d:\d\d/);
    assert.match(await topo(), /^1 de \d+ itens conferidos/);
    const [g] = await gravou();
    assert.deepEqual([g.evento_id, g.planilha_item_id, g.fase, g.status, g.qtd_contratada, g.qtd_recebida], [25, 90, 'montagem', 'conforme', 168, 168]);
    assert.ok(g.conferido_por && g.conferido_em);
  }));
}

test('número diferente vira divergente e pergunta o que aconteceu; apagar volta a conferir', () => usar({ tamanho: 'celular' }, async ({ cartao, gravou, espera, topo }) => {
  const c = cartao('Gerador'), chegou = c.getByLabel(/Chegou/);
  await chegou.fill('1');
  await chegou.blur();
  await espera('Gerador', 'Divergente');
  await c.getByLabel(/O que aconteceu/).fill('Faltou um gerador');
  await c.getByLabel(/O que aconteceu/).blur();
  await c.page().waitForFunction(() => sessionStorage.getItem('__gravacoes').includes('Faltou um gerador'));
  assert.match(await topo(), /1 divergência/);
  await chegou.fill('');
  await chegou.blur();
  await espera('Gerador', 'A conferir');
  assert.equal(await c.getByLabel(/O que aconteceu/).count(), 0);
  const g = await gravou();
  assert.deepEqual(g.map((x) => x.status ?? x.observacao), ['divergente', 'Faltou um gerador', 'a_conferir']);
  assert.equal(g[2].conferido_por, null);
}));

test('botão Divergente abre a pergunta sem mudar a quantidade', () => usar({}, async ({ botao, cartao, gravou, espera }) => {
  await botao('Divergente', cartao('Gerador')).click();
  await espera('Gerador', 'Divergente');
  await cartao('Gerador').getByLabel(/O que aconteceu/).waitFor();
  assert.equal('qtd_recebida' in (await gravou())[0], false);
}));

test('número que não dá para ler não é gravado', () => usar({}, async ({ cartao, gravou }) => {
  const chegou = cartao('Gerador').getByLabel(/Chegou/);
  await chegou.fill('dois');
  await chegou.blur();
  await cartao('Gerador').getByRole('alert').waitFor();
  assert.deepEqual(await gravou(), []);
}));

test('erro ao gravar aparece no cartão', () => usar({ mais: {} }, async ({ botao, cartao, pagina }) => {
  await pagina.evaluate(() => localStorage.setItem('__quebrar', 'conferencias'));
  await botao('Conforme', cartao('Gerador')).click();
  assert.match(await cartao('Gerador').getByRole('alert').innerText(), /Não foi possível salvar/);
  assert.match(await cartao('Gerador').innerText(), /A conferir/);
}, { esperados: ['falha de teste'] }));

test('cada fase tem a sua conferência, e o que já foi conferido aparece', () => usar({ mais: { conferencias: [
  conf(90, { status: 'divergente', qtd_recebida: 150, observacao: 'Faltou piso', conferido_por: ANA, conferido_em: '2026-12-01T09:40:00-03:00' })] } }, async ({ botao, cartao, espera, topo }) => {
  const c = cartao('Piso e fechamentos');
  await espera('Piso e fechamentos', 'Divergente');
  assert.equal(await c.getByLabel(/O que aconteceu/).inputValue(), 'Faltou piso');
  await botao('Desmontagem').click();
  await espera('Piso e fechamentos', 'A conferir');
  assert.match(await topo(), /^0 de/);
}));

test('contratado mudou depois de conferido: mostra o de agora', () => usar({ mais: { conferencias: [conf(90, { status: 'conforme', qtd_contratada: 150, qtd_recebida: 150 })] } }, async ({ cartao }) => {
  assert.match(await cartao('Piso e fechamentos').innerText(), /150 M²[\s\S]*Na planilha agora: 168 M²/);
}));

test('o filtro mostra também os itens não fechados', () => usar({}, async ({ botao, cartao }) => {
  assert.equal(await cartao('Gradil e tendas').count(), 0);
  await botao(/não fechados/).click();
  await cartao('Gradil e tendas').waitFor();
}));

test('foto: cria o registro do item se ainda não existe e conta no botão', () => usar({ tipo: 'freelancer', tamanho: 'celular' }, async ({ pagina, botao, cartao, gravacoes, espera }) => {
  await botao(/foto/i, cartao('Gerador')).click();
  const janela = pagina.getByRole('dialog');
  await janela.getByText('Nenhum arquivo ainda').waitFor();
  assert.equal(await janela.locator('input[type=file]').getAttribute('accept'), 'image/*');
  await janela.locator('input[type=file]').setInputFiles({ name: 'gerador.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') });
  await janela.getByText('gerador.jpg', { exact: true }).waitFor();
  assert.equal(await janela.getByRole('button', { name: /Apagar/ }).count(), 0);   // só gestão apaga
  const g = await gravacoes(), registro = g.find((x) => x.tab === 'conferencias' && x.escrita).payload, anexo = g.find((x) => x.tab === 'anexos' && x.escrita).payload;
  assert.deepEqual(registro, { evento_id: 25, planilha_item_id: 100, fase: 'montagem' });
  assert.deepEqual([anexo.entidade, anexo.tipo], ['conferencia', 'foto']);
  await pagina.keyboard.press('Escape');
  assert.match(await botao(/foto/i, cartao('Gerador')).innerText(), /1/);
  await espera('Gerador', 'A conferir');
}));

test('a fase vem no endereço quando o link pede', () => usar({}, async ({ pagina }) => {
  assert.equal(await pagina.getByRole('button', { name: 'Operação' }).getAttribute('aria-pressed'), 'true');
}, { url: `${TELA}&fase=operacao` }));

for (const tipo of ['gestor', 'planejamento', 'produtor', 'freelancer']) {
  test(`${tipo} chega pela Planilha`, () => usar({ tipo }, async ({ pagina, botao, cartao, espera }) => {
    await pagina.getByRole('link', { name: 'Conferência' }).click();
    await pagina.getByRole('heading', { name: 'Conferência em campo' }).waitFor();
    await botao('Conforme', cartao('Gerador')).click();
    await espera('Gerador', 'Conforme');
    assert.doesNotMatch(await pagina.locator('main').innerText(), /R\$/);
  }, { url: 'planilha.html?id=25' }));
}

test('evento sem item fechado explica o que fazer', () => usar({ vazias: ['v_planilha', 'r_v_planilha'] }, async ({ pagina }) => {
  await pagina.getByText(/Nenhum item fechado/).waitFor();
}));
