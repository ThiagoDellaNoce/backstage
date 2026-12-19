import { test } from 'node:test';
import assert from 'node:assert/strict';
import { devoIgnorar, resumoFalha, deArgumentos } from '../../app/js/captura-bugs.js';

test('devoIgnorar: rede, extensões e ruídos do navegador', () => {
  assert.equal(devoIgnorar('TypeError: Failed to fetch'), true);
  assert.equal(devoIgnorar('Load failed'), true);
  assert.equal(devoIgnorar('ResizeObserver loop completed with undelivered notifications.'), true);
  assert.equal(devoIgnorar('x is undefined', 'at chrome-extension://abc/content.js:1'), true);
  assert.equal(devoIgnorar(''), true);
  assert.equal(devoIgnorar("Cannot read properties of null (reading 'nome')"), false);
});

test('resumoFalha: falha do banco vira bug', () => {
  const r = resumoFalha({ status: 400, metodo: 'patch', url: 'https://p.supabase.co/rest/v1/planilha_itens?id=eq.5',
    corpo: { code: '42703', message: 'column planilha_itens.xx does not exist' } });
  assert.equal(r.mensagem, 'PATCH rest/planilha_itens: column planilha_itens.xx does not exist');
  assert.match(r.detalhe, /"code":"42703"/);
});

test('resumoFalha: regras do banco, sessão vencida e o próprio registro não são bug', () => {
  assert.equal(resumoFalha({ status: 400, url: 'https://p/rest/v1/estoque', corpo: { code: 'P0001', message: 'Saldo negativo' } }), null);
  assert.equal(resumoFalha({ status: 409, url: 'https://p/rest/v1/x', corpo: { code: '23505', message: 'duplicate' } }), null);
  assert.equal(resumoFalha({ status: 401, url: 'https://p/rest/v1/x' }), null);
  assert.equal(resumoFalha({ status: 400, url: 'https://p/auth/v1/token?grant_type=refresh_token' }), null);
  assert.equal(resumoFalha({ status: 500, url: 'https://p/rest/v1/rpc/fn_registrar_bug' }), null);
  assert.equal(resumoFalha({ status: 200, url: 'https://p/rest/v1/x' }), null);
});

test('resumoFalha: função e armazenamento', () => {
  assert.equal(resumoFalha({ status: 500, metodo: 'POST', url: 'https://p/functions/v1/agente-vigia', corpo: null }).mensagem,
    'POST functions/agente-vigia: HTTP 500');
  assert.equal(resumoFalha({ status: 404, url: 'https://p/storage/v1/object/anexos/7/a.pdf', corpo: { error: 'not_found', message: 'Object not found' } }).mensagem,
    'GET storage/object/anexos/7/a.pdf: Object not found');
});

test('deArgumentos: Error, objeto de erro do Supabase e texto', () => {
  const e = new Error('quebrou');
  assert.equal(deArgumentos(['Falha ao salvar', e]).mensagem, 'Falha ao salvar: quebrou');
  assert.equal(deArgumentos([{ message: 'permission denied', code: '42501' }]).mensagem, 'permission denied');
  assert.equal(deArgumentos(['só texto', 'mais']).mensagem, 'só texto mais');
});
