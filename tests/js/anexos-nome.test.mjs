import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nomeSeguro, caminhoAnexo, validarArquivo, tamanhoBr, LIMITE_ANEXO } from '../../app/js/anexos-nome.js';

test('nomeSeguro', () => {
  assert.equal(nomeSeguro('Contrato Assinado – Seguranças.PDF'), 'contrato-assinado-segurancas.pdf');
  assert.equal(nomeSeguro('../../etc/passwd'), 'etc-passwd');
  assert.equal(nomeSeguro('###'), 'arquivo');
  const longo = nomeSeguro('a'.repeat(200) + '.pdf');
  assert.ok(longo.length <= 80 && longo.endsWith('.pdf'));
});
test('caminhoAnexo', () => {
  assert.equal(caminhoAnexo({ eventoId: 7, entidade: 'planilha_item', entidadeId: 42, nome: 'Orçamento 1.pdf', uid: 'ab12' }),
    '7/planilha_item/42/ab12-orcamento-1.pdf');
});
test('validarArquivo', () => {
  assert.equal(validarArquivo({ name: 'a.pdf', size: 1000 }), null);
  assert.equal(validarArquivo({ name: 'a.pdf', size: LIMITE_ANEXO + 1 }), 'a.pdf tem mais de 25 MB.');
  assert.equal(validarArquivo({ name: 'a.pdf', size: 0 }), 'a.pdf está vazio.');
});
test('tamanhoBr', () => {
  assert.equal(tamanhoBr(500), '500 B');
  assert.equal(tamanhoBr(2048), '2 KB');
  assert.equal(tamanhoBr(3565158), '3,4 MB');
});
