import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  montarPedido, lerResposta, validarSaida, extrairJson, resumoSemIA, saudacao, temFatos, compactar, MAX_PRIORIDADES,
} from '../../supabase/functions/agente-vigia/vigia.js';

const fatos = {
  hoje: '2026-12-11',
  usuario: { nome: 'Della Noce', papel: 'planejamento' },
  eventos: [
    { id: 1, nome: 'Festival', status: 'planejamento', data_evento: '2026-12-16', dias_para_evento: 5,
      fatos: [
        { chave: 'alteracoes:1', tipo: 'alteracoes', gravidade: 'info', texto: '1 item alterado por Diego: Gerador' },
        { chave: 'documento_atrasado:3', tipo: 'documento', gravidade: 'alta', texto: 'CEMIG atrasado', sugerir: true, prioridade: 85 },
        { chave: 'sem_valor:1', tipo: 'sem_valor', gravidade: 'media', texto: '2 itens sem orçamento' },
      ],
      pontos_abertos: [{ mensagem: 'Gerador sem confirmação', prioridade: 80 }] },
    { id: 2, nome: 'Outro', status: 'planejamento', data_evento: '2026-12-14', dias_para_evento: 3,
      fatos: [{ chave: 'sem_contrato:2', tipo: 'sem_contrato', gravidade: 'alta', texto: 'Seguranças sem contrato' }],
      pontos_abertos: [] },
  ],
};

test('saudacao pela hora', () => {
  assert.equal(saudacao(8, 'Della Noce'), 'Bom dia, Della.');
  assert.equal(saudacao(14, 'Della'), 'Boa tarde, Della.');
  assert.equal(saudacao(20, ''), 'Boa noite.');
});

test('temFatos', () => {
  assert.equal(temFatos(fatos), true);
  assert.equal(temFatos({ eventos: [{ id: 1, fatos: [] }] }), false);
  assert.equal(temFatos(null), false);
});

test('compactar leva só o necessário (sem chaves internas)', () => {
  const c = compactar(fatos);
  assert.equal(c.pessoa, 'Della Noce');
  assert.deepEqual(c.eventos[0].fatos[1], { gravidade: 'alta', texto: 'CEMIG atrasado' });
  assert.deepEqual(c.eventos[0].pontos_abertos, ['Gerador sem confirmação']);
  assert.ok(!JSON.stringify(c).includes('documento_atrasado:3'));
});

test('montarPedido', () => {
  const p = montarPedido(fatos, 'modelo-x', 9);
  assert.equal(p.model, 'modelo-x');
  assert.ok(p.system.includes('Use SÓ os fatos recebidos'));
  assert.equal(p.messages.length, 1);
  assert.ok(p.messages[0].content.startsWith('Agora são 9h.'));
  assert.ok(p.messages[0].content.includes('"Festival"'));
});

test('resumoSemIA: urgentes primeiro, evento mais próximo primeiro', () => {
  const r = resumoSemIA(fatos, 8);
  assert.equal(r.origem, 'regras');
  assert.equal(r.saudacao, 'Bom dia, Della.');
  assert.equal(r.resumo, '2 pontos urgentes e 1 para acompanhar em 2 eventos.');
  assert.deepEqual(r.prioridades.map((p) => [p.evento_id, p.gravidade]), [[2, 'alta'], [1, 'alta'], [1, 'media'], [1, 'info']]);
  assert.equal(r.prioridades[0].texto, 'Outro: Seguranças sem contrato');
});

test('resumoSemIA sem fatos e só informação', () => {
  assert.equal(resumoSemIA({ eventos: [] }).resumo, 'Nada pedindo atenção nos seus eventos dos próximos 30 dias.');
  const so = { eventos: [{ id: 1, nome: 'A', dias_para_evento: 1, fatos: [{ gravidade: 'info', texto: 'x' }] }] };
  assert.equal(resumoSemIA(so).resumo, 'Nada urgente. Só novidades para acompanhar.');
});

test('resumoSemIA limita a quantidade', () => {
  const muitos = { eventos: [{ id: 1, nome: 'A', dias_para_evento: 1, fatos: Array.from({ length: 10 }, (_, i) => ({ gravidade: 'media', texto: `f${i}` })) }] };
  assert.equal(resumoSemIA(muitos).prioridades.length, MAX_PRIORIDADES);
});

test('extrairJson aceita cerca e texto em volta', () => {
  assert.deepEqual(extrairJson('Claro!\n```json\n{"a":1}\n```'), { a: 1 });
  assert.throws(() => extrairJson('sem json'), /sem JSON/);
});

test('validarSaida descarta evento inventado e gravidade desconhecida', () => {
  const s = validarSaida({
    saudacao: 'Bom dia, Della.',
    resumo: 'Dois pontos urgentes.',
    prioridades: [
      { evento_id: 1, texto: 'Cobre o CEMIG do Festival', gravidade: 'alta' },
      { evento_id: 99, texto: 'Evento que não existe', gravidade: 'alta' },
      { evento_id: 2, texto: 'Anexe o contrato', gravidade: 'urgentissimo' },
      { evento_id: 2, texto: '   ' },
    ],
  }, fatos);
  assert.equal(s.origem, 'ia');
  assert.deepEqual(s.prioridades, [
    { evento_id: 1, texto: 'Cobre o CEMIG do Festival', gravidade: 'alta' },
    { evento_id: 2, texto: 'Anexe o contrato', gravidade: 'info' },
  ]);
  assert.throws(() => validarSaida([], fatos), /formato/);
  assert.throws(() => validarSaida({ resumo: '', prioridades: [] }, fatos), /vazia/);
});

test('validarSaida corta textos longos', () => {
  const s = validarSaida({ resumo: 'x'.repeat(1000), prioridades: [{ evento_id: 1, texto: 'y'.repeat(500), gravidade: 'alta' }] }, fatos);
  assert.equal(s.resumo.length, 400);
  assert.equal(s.prioridades[0].texto.length, 220);
  assert.ok(s.prioridades[0].texto.endsWith('…'));
});

test('lerResposta lê texto e tokens da API', () => {
  const resp = {
    content: [{ type: 'text', text: '{"saudacao":"Bom dia, Della.","resumo":"Tudo certo.","prioridades":[]}' }],
    usage: { input_tokens: 812, output_tokens: 64 },
  };
  const r = lerResposta(resp, fatos);
  assert.equal(r.saida.resumo, 'Tudo certo.');
  assert.equal(r.tokensEntrada, 812);
  assert.equal(r.tokensSaida, 64);
  assert.throws(() => lerResposta({ content: [] }, fatos), /sem JSON/);
});
