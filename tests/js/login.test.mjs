import test from 'node:test';
import assert from 'node:assert/strict';
import { avisoDoLogin, erroDaVolta } from '../../telas/login-regras.js';

const email = 'nova@exp.rec.br';
test('cada situação do pedido de acesso tem o seu aviso', () => {
  const aviso = (pedido) => avisoDoLogin({ motivo: 'nao_cadastrado', email }, pedido);
  assert.match(aviso('pendente').texto, /Pedido de acesso enviado/);
  assert.match(aviso('recusado').texto, /recusou/);
  assert.match(aviso('revogado').texto, /revogado/);
  assert.deepEqual(['pendente', 'recusado', 'revogado', 'ativo', null].map((p) => aviso(p).tipo), ['info', 'erro', 'erro', 'info', 'erro']);
});

test('sem pedido, ou com situação desconhecida, manda pedir o cadastro', () => {
  for (const p of [null, undefined, 'outra']) assert.match(avisoDoLogin({ motivo: 'nao_cadastrado', email }, p).texto, /ainda não tem acesso/);
});

test('conta de fora da EXP e falha na conferência não falam de pedido', () => {
  assert.match(avisoDoLogin({ motivo: 'dominio', email: 'a@gmail.com' }, 'pendente').texto, /a@gmail\.com não é da EXP/);
  assert.match(avisoDoLogin({ motivo: 'erro', email }).texto, /conferir seu cadastro/);
});

test('erro da volta do Google vem do ? ou do #', () => {
  assert.equal(erroDaVolta({ search: '', hash: '' }), null);
  assert.equal(erroDaVolta({ search: '?code=1', hash: '' }), null);
  assert.equal(erroDaVolta({ search: '?error=x&error_description=Acesso%20negado', hash: '' }).texto, 'Acesso negado');
  assert.equal(erroDaVolta({ search: '', hash: '#error=x' }).texto, 'O login foi cancelado.');
});
